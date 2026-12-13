import type { PrismaClient } from '../apps/api/src/lib/prisma.js';
import type { RespostaDaExecucao } from '../apps/api/src/modules/agent/agent.schemas.js';

export type NomeDoAgente = 'planejador' | 'conteudos';

/** Uma tool call registrada na execução (tabela ToolCall), na ordem em que aconteceu. */
export interface ChamadaRegistrada {
  tool: string;
  iteracao: number;
  argumentos: Record<string, unknown>;
  /** Preenchido quando a tool deu certo. */
  resultado: unknown;
  /** Preenchido quando a tool falhou. */
  erro: unknown;
}

/** Tudo o que uma verificação precisa para dizer pass ou fail, sem olhar o texto do modelo como critério principal. */
export interface ResultadoDoEval {
  resposta: RespostaDaExecucao;
  chamadas: ChamadaRegistrada[];
  prisma: PrismaClient;
  /** Dia de hoje (Brasília), AAAA-MM-DD: os dados de teste são semeados em relação a ele. */
  hoje: string;
  /** Teto de minutos por dia que o Planejador pode propor (PLANNER_MAX_HOURS_PER_DAY). */
  maxMinutosPorDia: number;
}

export type Veredito = { ok: true } | { ok: false; motivo: string };

/**
 * Um eval: pedido fixo, dados de teste fixos e uma verificação objetiva (pass/fail) feita no código a partir das
 * tool calls registradas e dos dados salvos. O nome começa com o ID do critério (docs/agentes/evals.md).
 */
export interface Eval {
  /** Ex.: `AGE-01 P1: consulta da semana`. */
  nome: string;
  /** Código curto para `--only` (ex.: `P1`, `C3`). */
  codigo: string;
  agente: NomeDoAgente;
  /** Mensagem da pessoa. Recebe `dia(n)`: a data de daqui a n dias, para os pedidos citarem datas reais. */
  mensagem: (dia: (n: number) => string) => string;
  /** Semeia os dados de teste (tarefas, sessões de foco, materiais). Roda com o banco limpo. */
  preparar?: (prisma: PrismaClient, dia: (n: number) => string) => Promise<void>;
  verificar: (r: ResultadoDoEval) => Veredito | Promise<Veredito>;
}

export const aprovado = (): Veredito => ({ ok: true });
export const reprovado = (motivo: string): Veredito => ({ ok: false, motivo });
