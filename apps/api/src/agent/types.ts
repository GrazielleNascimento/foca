import type { Logger } from '../lib/logger.js';
import type { RunStatus } from '../generated/prisma/enums.js';
import type { Tool, ToolServices } from './tools/index.js';

export type { RunStatus };

/** Prompt lido de agent/prompts/, com a versão que vai para o log da execução. */
export interface PromptFile {
  version: string;
  text: string;
}

/** Definição de um agente: o loop é o mesmo para todos (decisão 28, ADR 0004). */
export interface AgentDefinition {
  name: 'planejador' | 'conteudos';
  prompt: PromptFile;
  /** Só as tools deste agente. */
  tools: Tool[];
  /** De PLANNER_MAX_ITERATIONS ou CONTENT_MAX_ITERATIONS. */
  maxIterations: number;
  /** Tools que encerram a execução quando dão certo (ex.: checkpoint humano do Planejador). */
  stopOn?: { tool: string; status: RunStatus }[];
}

export interface AgentInput {
  /** Mensagem da pessoa. */
  message: string;
}

export interface AgentContext {
  /** Dono da execução, vindo da sessão. */
  userId: string;
  /** Serviços que as tools usam; quem chama o loop monta. */
  services: ToolServices;
  /** Cancelamento externo (ex.: cliente desconectou). O timeout total é somado a ele pelo loop. */
  signal?: AbortSignal;
  logger?: Logger;
  /** Relógio injetável para os testes. */
  now?: () => Date;
}

export interface AgentResult {
  runId: string;
  status: RunStatus;
  /** Texto final ao usuário (resposta do modelo ou mensagem de parada). */
  text: string;
  /** Dado devolvido pela tool de parada (`stopOn`), quando houve. */
  data?: unknown;
  iterations: number;
}

export const MENSAGEM_ERRO_TOOLS =
  'Não consegui concluir: as ferramentas falharam três vezes seguidas. Tente de novo em instantes.';
export const MENSAGEM_LIMITE_ITERACOES =
  'Não consegui terminar dentro do limite de passos. Tente pedir algo mais específico.';
export const MENSAGEM_TIMEOUT = 'A execução demorou demais e foi interrompida. Tente de novo em instantes.';
export const MENSAGEM_FALHA = 'A execução falhou. Tente de novo em instantes.';
