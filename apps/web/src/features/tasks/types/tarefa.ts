import { z } from 'zod';

/** Contrato da API de tarefas (GRA-03), ver specs/GRA-04-tela-tarefas.md, seção 6. */
export const STATUS_DE_TAREFA = ['pendente', 'em_andamento', 'concluida'] as const;

export const statusDeTarefaSchema = z.enum(STATUS_DE_TAREFA);
export type StatusDeTarefa = z.infer<typeof statusDeTarefaSchema>;

export const NOMES_DOS_STATUS: Record<StatusDeTarefa, string> = {
  pendente: 'Pendente',
  em_andamento: 'Em andamento',
  concluida: 'Concluída',
};

export const materiaSchema = z.object({
  id: z.string(),
  nome: z.string(),
  cor: z.string(),
});
export type Materia = z.infer<typeof materiaSchema>;

export const tarefaSchema = z.object({
  id: z.string(),
  titulo: z.string(),
  subjectId: z.string().nullable(),
  /** A tela sempre envia o prazo, mas o banco aceita null (tarefas criadas pelo Planejador ou pelo seed). */
  prazo: z.string().nullable(),
  dataPlanejada: z.string().nullable(),
  duracaoEstimadaMin: z.number().int().nullable(),
  status: statusDeTarefaSchema,
});
export type Tarefa = z.infer<typeof tarefaSchema>;

/** Campos que a pessoa preenche no formulário, já no formato da API (datas em UTC). O prazo é obrigatório na API. */
export type DadosDeTarefa = Omit<Tarefa, 'id' | 'status' | 'prazo'> & { prazo: string };
