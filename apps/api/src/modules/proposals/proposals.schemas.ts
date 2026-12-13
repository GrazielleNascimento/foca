import { z } from 'zod';

/** Quantos itens uma proposta pode ter (docs/agentes/planejador.md). */
export const MAX_ITENS_DA_PROPOSTA = 20;

/**
 * Item de uma proposta, como o modelo o envia. Objeto plano (e não união por `acao`) porque o function calling do
 * Gemini lida mal com `anyOf`; as regras que dependem da ação ficam no ProposalsService.
 * `dataPlanejada` é um dia (AAAA-MM-DD) no horário de Brasília.
 */
export const itemDePropostaSchema = z.object({
  acao: z.enum(['criar', 'reagendar']).describe('`criar` uma tarefa nova ou `reagendar` uma tarefa existente.'),
  tarefaId: z
    .uuid()
    .optional()
    .describe('Obrigatório em `reagendar` (id devolvido por listar_tarefas). Não use em `criar`.'),
  titulo: z.string().trim().min(1).max(200).optional().describe('Obrigatório em `criar`: título da tarefa nova.'),
  materia: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional()
    .describe('Em `criar`: nome de uma matéria que a pessoa já tem (opcional).'),
  dataPlanejada: z.iso.date().describe('Dia em que a pessoa vai estudar, formato AAAA-MM-DD. Não pode ser no passado.'),
  duracaoMin: z.number().int().min(5).max(480).describe('Duração em minutos, de 5 a 480.'),
});

export const proporPlanoSchema = z.object({
  explicacao: z
    .string()
    .trim()
    .min(1)
    .max(1500)
    .describe('Por que este plano: o diagnóstico e a lógica das mudanças, em linguagem simples.'),
  itens: z.array(itemDePropostaSchema).min(1).max(MAX_ITENS_DA_PROPOSTA),
});

export const idDaPropostaSchema = z.object({ id: z.uuid() });

export type PropostaInput = z.infer<typeof proporPlanoSchema>;

/** Item guardado na proposta (coluna `itens`): o do modelo mais o que o cartão precisa para mostrar a mudança. */
export interface ItemSalvo {
  acao: 'criar' | 'reagendar';
  tarefaId?: string;
  titulo?: string;
  materia?: string;
  dataPlanejada: string;
  duracaoMin: number;
  /** Só em `reagendar`: a data planejada que a tarefa tinha ao propor (ISO), ou null se não tinha. */
  dataAnterior?: string | null;
}

export type StatusDaProposta = 'pendente' | 'aplicada' | 'rejeitada';

/** O que a tool devolve ao modelo. */
export interface PropostaCriada {
  propostaId: string;
  status: 'pendente';
}

/** Proposta como a API devolve. */
export interface Proposta {
  id: string;
  explicacao: string;
  itens: ItemSalvo[];
  status: StatusDaProposta;
  criadaEm: Date;
  decididaEm: Date | null;
}

export interface ResultadoDaDecisao {
  id: string;
  status: Exclude<StatusDaProposta, 'pendente'>;
  /** Só ao confirmar. */
  criadas?: number;
  reagendadas?: number;
}
