import { z } from 'zod';
import type { Proposta } from '../proposals/proposals.schemas.js';

export const MAX_CARACTERES_DA_MENSAGEM = 2000;

export const criarExecucaoSchema = z.object({
  mensagem: z.string().trim().min(1, 'obrigatória').max(MAX_CARACTERES_DA_MENSAGEM),
});

export const idDaExecucaoSchema = z.object({ id: z.uuid() });

export type CriarExecucaoInput = z.infer<typeof criarExecucaoSchema>;

/** Resposta de `POST /agent/planejador/runs`. */
export interface RespostaDaExecucao {
  runId: string;
  /** `completed`, `awaiting_confirmation`, `tool_errors`, `max_iterations` ou `failed`. */
  status: string;
  /** Texto para mostrar à pessoa (resposta do modelo ou mensagem de parada). */
  mensagem: string;
  /** Só quando o Planejador propôs algo: o cartão com Confirmar e Rejeitar. */
  proposta?: Proposta;
  iteracoes: number;
}

/** Resposta de `GET /agent/runs/:id`: o suficiente para o indicador de progresso e para reabrir a proposta. */
export interface ExecucaoVisivel {
  id: string;
  agente: string;
  status: string;
  mensagem: string;
  resposta: string | null;
  iteracoes: number;
  criadoEm: Date;
  finalizadoEm: Date | null;
  /** Tools usadas, em ordem. Sem argumentos nem resultados: eles ficam no log de operação. */
  ferramentas: { tool: string; iteracao: number; ok: boolean; duracaoMs: number }[];
  proposta?: Proposta;
}
