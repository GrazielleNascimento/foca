import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import type { Logger } from '../../lib/logger.js';
import type { LlmToolCall, LlmToolDeclaration } from '../../providers/llm/types.js';
import { ABRE_CONTEUDO, FECHA_CONTEUDO } from './conteudo-do-usuario.js';

/**
 * Contrato de todas as tools dos agentes (docs/agentes/visao-geral.md, "Regras de todas as tools").
 * - O userId vem sempre de `ctx` (sessão), nunca dos argumentos do modelo.
 * - Argumentos são validados com Zod antes de `execute`.
 * - `executeTool` nunca lança: devolve `{ ok: true, data }` ou `{ ok: false, error }` ao loop.
 * - O retorno é truncado a um tamanho máximo, para não estourar o contexto do modelo.
 */

/** Serviços que as tools usam. Cada módulo novo acrescenta o seu aqui; o loop monta o objeto. */
export type ToolServices = Record<string, unknown>;

export interface ToolContext {
  /** Dono da execução, vindo da sessão. Toda consulta das tools filtra por ele. */
  userId: string;
  /** Cancelamento (timeout total do agente). */
  signal?: AbortSignal;
  /** Registro de falhas inesperadas (o detalhe nunca vai ao modelo). */
  logger?: Logger;
  services: ToolServices;
}

export interface Tool<S extends z.ZodObject = z.ZodObject> {
  /** snake_case. É o nome que o modelo usa para chamar a tool. */
  readonly name: string;
  /** O que faz, quando usar e se altera algo. Escrita para o modelo entender. */
  readonly description: string;
  /** Só objeto: o modelo manda argumentos nomeados. Nunca declare `userId` aqui. */
  readonly parameters: S;
  execute(args: z.output<S>, ctx: ToolContext): Promise<unknown> | unknown;
}

export type ToolResult =
  { ok: true; data: unknown; truncated?: true } | { ok: false; error: { code: string; message: string } };

/**
 * Tamanho máximo do retorno de uma tool, em caracteres do JSON.
 * A MAR-05 permite até 8.000 caracteres de texto por parte do material. No JSON, cada quebra de
 * linha e cada aspa ocupam 2 caracteres, então o texto pode chegar a 16.000; o resto é folga para
 * as marcas de conteúdo do usuário e os metadados (título, tipo, parte e total de partes).
 */
export const TOOL_RESULT_MAX_CHARS = 20000;

const NOME_VALIDO = /^[a-z][a-z0-9_]*$/;

export function defineTool<S extends z.ZodObject>(tool: Tool<S>): Tool<S> {
  if (!NOME_VALIDO.test(tool.name)) {
    throw new Error(`Nome de tool inválido: "${tool.name}". Use snake_case.`);
  }
  if (tool.description.trim() === '') {
    throw new Error(`A tool ${tool.name} precisa de description.`);
  }
  if (Object.keys(tool.parameters.shape).some((chave) => /^user_?id$/i.test(chave))) {
    throw new Error(`A tool ${tool.name} não pode aceitar userId como parâmetro: ele vem de ctx.`);
  }
  const extras = tool.parameters.def.catchall;
  if (extras && extras._zod.def.type !== 'never') {
    throw new Error(`A tool ${tool.name} não pode aceitar chaves extras (passthrough ou catchall).`);
  }
  return tool;
}

/** Declaração enviada ao modelo: nome, description e o schema Zod convertido para JSON Schema. */
export function toDeclaration(tool: Tool): LlmToolDeclaration {
  const parameters: Record<string, unknown> = { ...z.toJSONSchema(tool.parameters, { io: 'input' }) };
  delete parameters.$schema;
  return { name: tool.name, description: tool.description, parameters };
}

function falha(code: string, message: string): ToolResult {
  return { ok: false, error: { code, message } };
}

function resumirIssues(erro: z.ZodError): string {
  return erro.issues
    .map((issue) => (issue.path.length > 0 ? `${issue.path.join('.')}: ${issue.message}` : issue.message))
    .join('; ');
}

/** Corta sem partir um par substituto (emoji) ao meio. */
function cortar(texto: string, max: number): string {
  let fim = max;
  const codigo = texto.charCodeAt(fim - 1);
  if (codigo >= 0xd800 && codigo <= 0xdbff) fim -= 1;
  return texto.slice(0, fim);
}

function contar(texto: string, trecho: string): number {
  return texto.split(trecho).length - 1;
}

/**
 * Se o corte caiu dentro de um bloco <conteudo_do_usuario>, tira o pedaço de marca de fechamento que
 * tenha sobrado e fecha o bloco. Sem isso, o modelo veria um bloco de dado aberto, sem fim.
 */
function fecharBlocoAberto(corte: string): string {
  if (contar(corte, ABRE_CONTEUDO) <= contar(corte, FECHA_CONTEUDO)) return corte;
  let base = corte;
  for (let n = FECHA_CONTEUDO.length - 1; n > 0; n -= 1) {
    if (base.endsWith(FECHA_CONTEUDO.slice(0, n))) {
      base = base.slice(0, -n);
      break;
    }
  }
  return `${base}${FECHA_CONTEUDO}`;
}

/** Limita o retorno ao tamanho máximo. Acima dele, `data` vira o começo do JSON, como texto. */
export function truncarResultado(data: unknown, max = TOOL_RESULT_MAX_CHARS): ToolResult {
  const json = JSON.stringify(data ?? null);
  if (json === undefined)
    return falha('INVALID_RESULT', 'A tool devolveu um valor que não pode ser enviado ao modelo.');
  if (json.length <= max) return { ok: true, data: data ?? null };
  return {
    ok: true,
    data: `${fecharBlocoAberto(cortar(json, max))}… [resultado cortado: era grande demais]`,
    truncated: true,
  };
}

/** Texto do resultado como o modelo o recebe na mensagem `tool`. */
export function serializarResultado(result: ToolResult): string {
  return JSON.stringify(result);
}

/**
 * Executa uma chamada do modelo. Nunca lança: tool desconhecida, argumento inválido, erro esperado
 * (AppError) e erro inesperado voltam como `{ ok: false, error }`, e o modelo decide o que fazer.
 */
export async function executeTool(
  tools: readonly Tool[],
  call: Pick<LlmToolCall, 'name' | 'args'>,
  ctx: ToolContext,
  options: { maxChars?: number } = {},
): Promise<ToolResult> {
  try {
    const tool = tools.find((t) => t.name === call.name);
    if (!tool) {
      return falha(
        'TOOL_NOT_FOUND',
        `A tool "${call.name}" não existe. Tools disponíveis: ${tools.map((t) => t.name).join(', ')}.`,
      );
    }
    if (ctx.signal?.aborted) return falha('ABORTED', 'A execução foi cancelada.');

    // O schema descarta chaves desconhecidas (inclusive um userId inventado pelo modelo).
    const parsed = tool.parameters.safeParse(call.args);
    if (!parsed.success) {
      return falha('VALIDATION_ERROR', `Argumentos inválidos para ${tool.name}: ${resumirIssues(parsed.error)}`);
    }

    const data = await tool.execute(parsed.data, ctx);
    return truncarResultado(data, options.maxChars);
  } catch (erro) {
    // Mensagem de AppError é segura por contrato (lib/errors.ts). O resto fica só no log.
    if (erro instanceof AppError) return falha(erro.code, erro.message);
    ctx.logger?.error({ err: erro, tool: call.name }, 'erro inesperado em tool do agente');
    return falha('INTERNAL_ERROR', 'A tool falhou por um erro interno. Tente outra abordagem ou explique à pessoa.');
  }
}
