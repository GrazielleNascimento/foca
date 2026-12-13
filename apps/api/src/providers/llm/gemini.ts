import {
  GoogleGenAI,
  type Content,
  type GenerateContentConfig,
  type GenerateContentParameters,
  type GenerateContentResponse,
  type Part,
} from '@google/genai';
import { z } from 'zod';
import { AiUnavailableError } from '../../lib/errors.js';
import { LlmTimeoutError } from './erros.js';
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

/** Só o que usamos do SDK, para os testes passarem um cliente falso sem rede. */
export interface GeminiClient {
  models: { generateContent(params: GenerateContentParameters): Promise<GenerateContentResponse> };
}

/** Tempo limite padrão de cada chamada (AI_CALL_TIMEOUT_MS). */
export const TEMPO_LIMITE_PADRAO_DA_CHAMADA_MS = 60_000;

/** Folga do prazo do SDK sobre o nosso: o nosso estoura primeiro, e o do SDK fica só como segunda trava. */
const FOLGA_DO_SDK_MS = 5_000;

/**
 * Opções HTTP do cliente do Gemini (TLM-01, TLM-02): sem repetição automática do SDK (uma tentativa só, mesmo que o
 * padrão do SDK mude numa atualização) e um prazo por tentativa, que o SDK também envia ao servidor (X-Server-Timeout).
 */
export function opcoesHttpDoGemini(tempoLimiteMs: number) {
  return { timeout: tempoLimiteMs + FOLGA_DO_SDK_MS, retryOptions: { attempts: 1 } };
}

export interface GeminiProviderOptions {
  apiKey: string;
  model: string;
  /** Tempo limite de cada chamada, em ms (AI_CALL_TIMEOUT_MS). */
  callTimeoutMs?: number;
  /** Padrão: o cliente oficial. Existe para testes. */
  client?: GeminiClient;
}

/** Dado do Gemini que precisa voltar junto da tool call no turno seguinte. */
interface GeminiProviderData {
  thoughtSignature?: string;
}

/**
 * LlmProvider do Gemini (Google AI Studio) com function calling e saída estruturada.
 * É o único lugar do código que chama o Gemini para texto (AGENTS.md, seção Nunca).
 */
export class GeminiLlmProvider implements LlmProvider {
  readonly name = 'gemini';
  readonly model: string;
  readonly callTimeoutMs: number;
  private readonly client: GeminiClient;

  constructor({ apiKey, model, client, callTimeoutMs = TEMPO_LIMITE_PADRAO_DA_CHAMADA_MS }: GeminiProviderOptions) {
    this.model = model;
    this.callTimeoutMs = callTimeoutMs;
    this.client = client ?? new GoogleGenAI({ apiKey, httpOptions: opcoesHttpDoGemini(callTimeoutMs) });
  }

  async generate({ messages, tools, signal }: GenerateParams): Promise<LlmResponse> {
    const config: GenerateContentConfig = {};
    if (tools && tools.length > 0) {
      config.tools = [{ functionDeclarations: tools.map(paraDeclaracao) }];
    }
    const { resposta, latencyMs } = await this.chamar(messages, config, signal);

    const partes = resposta.candidates?.[0]?.content?.parts;
    if (!partes) {
      // Sem candidato: bloqueio de segurança ou resposta vazia. Para quem chama, a IA não respondeu.
      throw new AiUnavailableError(undefined, {
        cause: new Error(`Gemini sem candidato (bloqueio: ${resposta.promptFeedback?.blockReason ?? 'nenhum'})`),
      });
    }

    const text = partes
      .filter((parte) => typeof parte.text === 'string' && !parte.thought)
      .map((parte) => parte.text)
      .join('');
    const toolCalls: LlmToolCall[] = partes.flatMap((parte, i) => {
      if (!parte.functionCall?.name) return [];
      const chamada: LlmToolCall = {
        id: parte.functionCall.id ?? `gemini-call-${i + 1}`,
        name: parte.functionCall.name,
        args: parte.functionCall.args ?? {},
      };
      if (parte.thoughtSignature) {
        chamada.providerData = { thoughtSignature: parte.thoughtSignature } satisfies GeminiProviderData;
      }
      return [chamada];
    });

    const assistantMessage: LlmAssistantMessage = { role: 'assistant', content: text };
    if (toolCalls.length > 0) assistantMessage.toolCalls = toolCalls;
    return { text, toolCalls, assistantMessage, usage: paraUso(resposta), latencyMs };
  }

  async generateStructured<T>({
    messages,
    schema,
    signal,
  }: GenerateStructuredParams<T>): Promise<StructuredResponse<T>> {
    const config: GenerateContentConfig = {
      responseMimeType: 'application/json',
      responseJsonSchema: z.toJSONSchema(schema),
    };
    const { resposta, latencyMs } = await this.chamar(messages, config, signal);
    return { data: parseStructured(resposta.text ?? '', schema), usage: paraUso(resposta), latencyMs };
  }

  private async chamar(
    messages: LlmMessage[],
    config: GenerateContentConfig,
    signal: AbortSignal | undefined,
  ): Promise<{ resposta: GenerateContentResponse; latencyMs: number }> {
    const { systemInstruction, contents } = paraConteudo(messages);
    const inicio = performance.now();
    // Já cancelado antes de começar: nem chama o cliente.
    if (signal?.aborted) throw new AiUnavailableError(undefined, { cause: signal.reason });

    // Um controle só junta o sinal de quem chamou (agente, orçamento do pedido) e o tempo limite desta chamada.
    const controle = new AbortController();
    let estourou = false;
    const limite = setTimeout(() => {
      estourou = true;
      controle.abort();
    }, this.callTimeoutMs);
    const aoCancelar = () => {
      controle.abort();
    };
    signal?.addEventListener('abort', aoCancelar, { once: true });
    // Garante o corte mesmo que o cliente não obedeça ao sinal (TLM-01): a corrida rejeita assim que o controle abortar.
    const interrompida = new Promise<never>((_, rejeitar) => {
      controle.signal.addEventListener('abort', () => {
        rejeitar(new DOMException('Chamada interrompida', 'AbortError'));
      });
    });
    interrompida.catch(() => undefined);

    try {
      const resposta = await Promise.race([
        this.client.models.generateContent({
          model: this.model,
          contents,
          config: {
            ...config,
            ...(systemInstruction ? { systemInstruction } : {}),
            abortSignal: controle.signal,
          },
        }),
        interrompida,
      ]);
      return { resposta, latencyMs: Math.round(performance.now() - inicio) };
    } catch (cause) {
      // Quem chamou cancelou (agente, orçamento do pedido): a causa é o motivo dele. Senão, estourou o prazo desta
      // chamada. O resto (cota, rede, chave inválida) segue como veio. O cliente só precisa saber que a IA falhou.
      if (signal?.aborted) throw new AiUnavailableError(undefined, { cause: signal.reason ?? cause });
      if (estourou) throw new AiUnavailableError(undefined, { cause: new LlmTimeoutError(this.callTimeoutMs) });
      throw new AiUnavailableError(undefined, { cause });
    } finally {
      clearTimeout(limite);
      signal?.removeEventListener('abort', aoCancelar);
    }
  }
}

function paraDeclaracao(tool: LlmToolDeclaration) {
  return { name: tool.name, description: tool.description, parametersJsonSchema: tool.parameters };
}

function paraUso(resposta: GenerateContentResponse): LlmUsage {
  const uso = resposta.usageMetadata;
  return {
    inputTokens: uso?.promptTokenCount ?? 0,
    // O raciocínio do modelo é cobrado como saída.
    outputTokens: (uso?.candidatesTokenCount ?? 0) + (uso?.thoughtsTokenCount ?? 0),
  };
}

/** Resultado de tool precisa ser um objeto para o Gemini. Texto que não é objeto JSON vai em `result`. */
function paraObjeto(texto: string): Record<string, unknown> {
  try {
    const valor: unknown = JSON.parse(texto);
    if (valor !== null && typeof valor === 'object' && !Array.isArray(valor)) {
      return valor as Record<string, unknown>;
    }
    return { result: valor };
  } catch {
    return { result: texto };
  }
}

/**
 * Mensagens do contrato viram o formato do Gemini: `system` vai para systemInstruction,
 * `assistant` vira role `model` e resultados de tools viram partes `functionResponse` do turno
 * `user`. Turnos seguidos do mesmo papel são juntados (chamadas paralelas exigem as respostas
 * no mesmo turno).
 */
export function paraConteudo(messages: LlmMessage[]): { systemInstruction?: string; contents: Content[] } {
  const sistema: string[] = [];
  const contents: Content[] = [];

  const acrescentar = (role: 'user' | 'model', partes: Part[]) => {
    if (partes.length === 0) return;
    const ultimo = contents.at(-1);
    if (ultimo?.role === role && ultimo.parts) {
      ultimo.parts.push(...partes);
    } else {
      contents.push({ role, parts: partes });
    }
  };

  for (const mensagem of messages) {
    switch (mensagem.role) {
      case 'system':
        sistema.push(mensagem.content);
        break;
      case 'user':
        acrescentar('user', [{ text: mensagem.content }]);
        break;
      case 'assistant': {
        const partes: Part[] = [];
        if (mensagem.content) partes.push({ text: mensagem.content });
        for (const chamada of mensagem.toolCalls ?? []) {
          const dado = chamada.providerData as GeminiProviderData | undefined;
          partes.push({
            functionCall: { id: chamada.id, name: chamada.name, args: chamada.args },
            ...(dado?.thoughtSignature ? { thoughtSignature: dado.thoughtSignature } : {}),
          });
        }
        acrescentar('model', partes);
        break;
      }
      case 'tool':
        acrescentar('user', [
          {
            functionResponse: { id: mensagem.toolCallId, name: mensagem.name, response: paraObjeto(mensagem.content) },
          },
        ]);
        break;
    }
  }

  return { ...(sistema.length > 0 ? { systemInstruction: sistema.join('\n\n') } : {}), contents };
}
