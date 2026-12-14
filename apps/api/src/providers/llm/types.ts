import type { z } from 'zod';

/**
 * Contrato do provedor de IA de texto (ADR 0001). Agentes, resumos e roteiros dependem só deste
 * arquivo; nada fora de apps/api/src/providers fala com o Gemini ou com a Groq.
 *
 * Qualquer falha do provedor (cota, rede, timeout, resposta fora do schema) vira AiUnavailableError
 * (lib/errors.ts), que o error handler converte em 503 AI_UNAVAILABLE (AGE-11).
 */

/** Pedido de execução de uma tool feito pelo modelo. */
export interface LlmToolCall {
  /** Identificador da chamada. Devolva o mesmo valor em `toolCallId` da mensagem `tool`. */
  id: string;
  name: string;
  /** Argumentos como o modelo mandou. Ainda não validados: quem executa a tool valida com Zod. */
  args: Record<string, unknown>;
  /** Dado interno do provedor (ex.: assinatura de raciocínio do Gemini). Reenvie sem alterar. */
  providerData?: unknown;
}

export type LlmAssistantMessage = {
  role: 'assistant';
  content: string;
  toolCalls?: LlmToolCall[];
};

export type LlmMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | LlmAssistantMessage
  /** Resultado de uma tool. `content` é o texto devolvido ao modelo (normalmente JSON). */
  | { role: 'tool'; toolCallId: string; name: string; content: string };

/** Declaração de uma tool para o modelo. `parameters` é um JSON Schema (ex.: `z.toJSONSchema(schema)`). */
export interface LlmToolDeclaration {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface GenerateParams {
  messages: LlmMessage[];
  /** Sem tools, o modelo só responde texto. */
  tools?: LlmToolDeclaration[];
  /** Cancela a chamada (ex.: timeout total do agente). Cancelar também vira AiUnavailableError. */
  signal?: AbortSignal;
}

export interface LlmResponse {
  /** Texto da resposta. Vazio quando o modelo só pediu tools. */
  text: string;
  /** Vazio quando o modelo respondeu de vez. */
  toolCalls: LlmToolCall[];
  /** Mensagem pronta para entrar em `messages` antes dos resultados das tools. */
  assistantMessage: LlmAssistantMessage;
  usage: LlmUsage;
  latencyMs: number;
}

export interface GenerateStructuredParams<T> {
  messages: LlmMessage[];
  /** Schema Zod do resultado. O provedor pede JSON ao modelo e valida a resposta com ele. */
  schema: z.ZodType<T>;
  signal?: AbortSignal;
}

export interface StructuredResponse<T> {
  data: T;
  usage: LlmUsage;
  latencyMs: number;
}

export interface LlmProvider {
  /** 'gemini', 'groq' ou 'fake' (valor de AI_PROVIDER). */
  readonly name: string;
  /** Valor de AI_MODEL. Vai para o log da execução (AgentRun.model). */
  readonly model: string;
  /** Uma volta do modelo: texto, pedidos de tools ou os dois. */
  generate(params: GenerateParams): Promise<LlmResponse>;
  /** Resposta em JSON validada pelo schema, para resumos e roteiros. */
  generateStructured<T>(params: GenerateStructuredParams<T>): Promise<StructuredResponse<T>>;
}
