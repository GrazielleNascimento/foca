import { z } from 'zod';
import { AiUnavailableError } from '../../lib/errors.js';
import { parseStructured } from './structured.js';
import type {
  GenerateParams,
  GenerateStructuredParams,
  LlmAssistantMessage,
  LlmMessage,
  LlmProvider,
  LlmResponse,
  LlmToolCall,
  LlmToolDeclaration,
  LlmUsage,
  StructuredResponse,
} from './types.js';

const URL_DA_GROQ = 'https://api.groq.com/openai/v1/chat/completions';
/** Uma volta do modelo demora segundos; passou disso, a chamada é cancelada e vira 503. */
export const TIMEOUT_DA_CHAMADA_MS = 60_000;

/** Quantas vezes repetir uma chamada recusada por limite de uso (429) e quanto esperar, no máximo, por vez. */
export const TENTATIVAS_APOS_429 = 3;
export const ESPERA_MAXIMA_APOS_429_MS = 30_000;
const ESPERA_PADRAO_APOS_429_MS = 5_000;

export interface GroqLlmOptions {
  apiKey: string;
  model: string;
  /** Só para testes (fetch simulado). Em produção vale o fetch nativo do Node. */
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** Quantas vezes repetir depois de um 429 (padrão 3). 0 desliga. */
  tentativasApos429?: number;
  /** Maior espera aceita por vez; se a Groq pedir mais que isso, falha na hora. */
  esperaMaximaApos429Ms?: number;
}

/** Só o que lemos da resposta (formato compatível com a API de chat da OpenAI). O resto é ignorado. */
const respostaSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullish(),
          tool_calls: z
            .array(
              z.object({
                id: z.string().optional(),
                function: z.object({ name: z.string(), arguments: z.string().nullish() }),
              }),
            )
            .nullish(),
        }),
      }),
    )
    .min(1),
  usage: z.object({ prompt_tokens: z.number().optional(), completion_tokens: z.number().optional() }).optional(),
});
type RespostaDaGroq = z.infer<typeof respostaSchema>;

/**
 * LlmProvider da Groq (modelos abertos, plano gratuito) por `fetch`, sem SDK, com function calling e JSON mode.
 * Toda falha (cota, rede, timeout, chave inválida, resposta fora do formato) vira AiUnavailableError com mensagem
 * genérica: a chave e o corpo da resposta nunca chegam ao cliente. A `cause` guarda só o status HTTP ou o nome do
 * erro, nunca cabeçalhos nem o corpo. É um dos lugares onde se chama a Groq (AGENTS.md, seção Nunca).
 */
export class GroqLlmProvider implements LlmProvider {
  readonly name = 'groq';
  readonly model: string;
  private readonly apiKey: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly tentativasApos429: number;
  private readonly esperaMaximaApos429Ms: number;

  constructor({
    apiKey,
    model,
    fetch: fetchImpl = globalThis.fetch,
    timeoutMs = TIMEOUT_DA_CHAMADA_MS,
    tentativasApos429 = TENTATIVAS_APOS_429,
    esperaMaximaApos429Ms = ESPERA_MAXIMA_APOS_429_MS,
  }: GroqLlmOptions) {
    this.apiKey = apiKey;
    this.model = model;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
    this.tentativasApos429 = tentativasApos429;
    this.esperaMaximaApos429Ms = esperaMaximaApos429Ms;
  }

  async generate({ messages, tools, signal }: GenerateParams): Promise<LlmResponse> {
    const corpo: Record<string, unknown> = { messages: paraMensagens(messages) };
    if (tools && tools.length > 0) {
      corpo.tools = tools.map(paraDeclaracao);
      corpo.tool_choice = 'auto';
    }
    const { resposta, latencyMs } = await this.chamar(corpo, signal);

    const mensagem = resposta.choices[0]!.message;
    const text = mensagem.content ?? '';
    const toolCalls: LlmToolCall[] = (mensagem.tool_calls ?? []).map((chamada, i) => ({
      id: chamada.id ?? `groq-call-${i + 1}`,
      name: chamada.function.name,
      args: lerArgumentos(chamada.function.arguments),
    }));

    const assistantMessage: LlmAssistantMessage = { role: 'assistant', content: text };
    if (toolCalls.length > 0) assistantMessage.toolCalls = toolCalls;
    return { text, toolCalls, assistantMessage, usage: paraUso(resposta), latencyMs };
  }

  async generateStructured<T>({
    messages,
    schema,
    signal,
  }: GenerateStructuredParams<T>): Promise<StructuredResponse<T>> {
    // O modo JSON garante um objeto JSON, mas não o formato: o schema vai no prompt e a resposta é validada com ele.
    const instrucao: LlmMessage = {
      role: 'system',
      content:
        'Responda somente com um objeto JSON válido, sem texto antes ou depois, que siga este JSON Schema:\n' +
        JSON.stringify(z.toJSONSchema(schema)),
    };
    const { resposta, latencyMs } = await this.chamar(
      { messages: paraMensagens([...messages, instrucao]), response_format: { type: 'json_object' } },
      signal,
    );
    return {
      data: parseStructured(resposta.choices[0]!.message.content ?? '', schema),
      usage: paraUso(resposta),
      latencyMs,
    };
  }

  private async chamar(
    corpo: Record<string, unknown>,
    signal: AbortSignal | undefined,
  ): Promise<{ resposta: RespostaDaGroq; latencyMs: number }> {
    const limite = AbortSignal.timeout(this.timeoutMs);
    const inicio = performance.now();
    let http: Response;
    for (let repeticoes = 0; ; repeticoes++) {
      try {
        http = await this.fetchImpl(URL_DA_GROQ, {
          method: 'POST',
          headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: this.model, ...corpo }),
          signal: signal ? AbortSignal.any([signal, limite]) : limite,
        });
      } catch (erro) {
        throw new AiUnavailableError(undefined, { cause: `falha de rede ou timeout: ${nomeDoErro(erro)}` });
      }
      if (http.status !== 429 || repeticoes >= this.tentativasApos429) break;
      // Limite por minuto do plano gratuito: a Groq diz em `Retry-After` quanto esperar. Pedido de espera longa demais
      // (por exemplo, limite do dia) não vale a pena: falha na hora.
      const espera = esperaDoRetryAfter(http.headers.get('retry-after'));
      if (espera > this.esperaMaximaApos429Ms) break;
      await dormir(espera, signal);
    }
    if (!http.ok) {
      throw new AiUnavailableError(undefined, { cause: `a Groq respondeu HTTP ${http.status}` });
    }

    let json: unknown;
    try {
      json = await http.json();
    } catch {
      throw new AiUnavailableError(undefined, { cause: 'resposta da Groq não é JSON' });
    }
    const lida = respostaSchema.safeParse(json);
    if (!lida.success) {
      throw new AiUnavailableError(undefined, { cause: 'resposta da Groq fora do formato esperado' });
    }
    return { resposta: lida.data, latencyMs: Math.round(performance.now() - inicio) };
  }
}

/** `Retry-After` em segundos (a Groq manda decimais, como "36.2"). Sem o cabeçalho, uma espera curta padrão. */
function esperaDoRetryAfter(valor: string | null): number {
  const segundos = valor === null ? Number.NaN : Number(valor);
  return Number.isFinite(segundos) && segundos >= 0 ? Math.ceil(segundos * 1000) + 250 : ESPERA_PADRAO_APOS_429_MS;
}

/** Espera `ms`, mas acorda na hora se a execução for cancelada (a chamada seguinte já falha com o signal). */
function dormir(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolver) => {
    if (signal?.aborted) return resolver();
    const fim = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', fim);
      resolver();
    };
    const timer = setTimeout(fim, ms);
    signal?.addEventListener('abort', fim, { once: true });
  });
}

function nomeDoErro(erro: unknown): string {
  return erro instanceof Error ? erro.name : 'erro desconhecido';
}

function paraDeclaracao(tool: LlmToolDeclaration) {
  return {
    type: 'function',
    function: { name: tool.name, description: tool.description, parameters: tool.parameters },
  };
}

function paraUso(resposta: RespostaDaGroq): LlmUsage {
  return {
    inputTokens: resposta.usage?.prompt_tokens ?? 0,
    outputTokens: resposta.usage?.completion_tokens ?? 0,
  };
}

/** Os argumentos chegam como texto JSON. Se o modelo escrever um JSON quebrado, vão vazios e a validação da tool avisa. */
function lerArgumentos(texto: string | null | undefined): Record<string, unknown> {
  if (!texto) return {};
  try {
    const valor: unknown = JSON.parse(texto);
    return valor !== null && typeof valor === 'object' && !Array.isArray(valor)
      ? (valor as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/** Mensagens do contrato viram o formato de chat da Groq (compatível com a OpenAI). */
export function paraMensagens(messages: LlmMessage[]): Record<string, unknown>[] {
  return messages.map((mensagem) => {
    switch (mensagem.role) {
      case 'system':
      case 'user':
        return { role: mensagem.role, content: mensagem.content };
      case 'assistant':
        return {
          role: 'assistant',
          // Com tool calls, o conteúdo pode ser vazio; a API aceita null.
          content: mensagem.content === '' && mensagem.toolCalls ? null : mensagem.content,
          ...(mensagem.toolCalls
            ? {
                tool_calls: mensagem.toolCalls.map((chamada) => ({
                  id: chamada.id,
                  type: 'function',
                  function: { name: chamada.name, arguments: JSON.stringify(chamada.args) },
                })),
              }
            : {}),
        };
      case 'tool':
        return { role: 'tool', tool_call_id: mensagem.toolCallId, content: mensagem.content };
    }
  });
}
