import { z } from 'zod';

/** ISO 8601 com fuso (Z ou deslocamento). Sem fuso é recusado, para a API não adivinhar. */
const dataComFuso = z.iso.datetime({ offset: true }).transform((valor) => new Date(valor));

export const criarTarefaSchema = z.object({
  titulo: z.string().trim().min(1, 'obrigatório').max(200),
  subjectId: z.uuid().nullable().optional(),
  prazo: dataComFuso,
  dataPlanejada: dataComFuso.nullable().optional(),
  duracaoEstimadaMin: z.number().int().min(1).max(1440).nullable().optional(),
});

export const STATUS_DA_TAREFA = ['pendente', 'em_andamento', 'concluida'] as const;

/** Qualquer subconjunto dos campos, mais o status. Campo desconhecido (como userId) é descartado. */
export const atualizarTarefaSchema = criarTarefaSchema
  .extend({ status: z.enum(STATUS_DA_TAREFA) })
  .partial()
  .refine((campos) => Object.keys(campos).length > 0);

export const idDaTarefaSchema = z.object({ id: z.uuid() });

export type CriarTarefaInput = z.infer<typeof criarTarefaSchema>;
export type AtualizarTarefaInput = z.infer<typeof atualizarTarefaSchema>;

/**
 * Filtros da busca usada pelas tools do Planejador (HOM-05). `de` e `ate` são dias YYYY-MM-DD em Brasília,
 * inclusivos: a tarefa entra se a data planejada OU o prazo cair no período. `materia` é o NOME da matéria.
 */
export interface FiltroDeTarefas {
  de?: string;
  ate?: string;
  status?: (typeof STATUS_DA_TAREFA)[number];
  materia?: string;
}

/** Tarefa com o nome da matéria, para quem não conhece ids (o modelo de IA). */
export interface TarefaDetalhada extends Tarefa {
  materia: string | null;
}

export interface ResultadoDaBusca {
  /** No máximo `limite` tarefas. */
  tarefas: TarefaDetalhada[];
  /** Quantas tarefas casam com o filtro no total, mesmo as que ficaram de fora do limite. */
  total: number;
}

/** Tarefa como a API devolve: só o que o contrato da GRA-04 prevê (datas viram ISO UTC no JSON). */
export interface Tarefa {
  id: string;
  titulo: string;
  subjectId: string | null;
  prazo: Date | null;
  dataPlanejada: Date | null;
  duracaoEstimadaMin: number | null;
  status: (typeof STATUS_DA_TAREFA)[number];
}
