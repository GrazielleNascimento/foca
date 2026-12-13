import { z } from 'zod';

/** Contrato da API de materiais e resumos (MAR-01 e MAR-06), ver specs/MAR-06-botao-resumir.md, seção 4. */
export const TIPOS_DE_MATERIAL = ['texto', 'pdf', 'audio'] as const;

export const NOMES_DOS_TIPOS: Record<(typeof TIPOS_DE_MATERIAL)[number], string> = {
  texto: 'Texto',
  pdf: 'PDF',
  audio: 'Áudio',
};

export const materialSchema = z.object({
  id: z.string(),
  tipo: z.enum(TIPOS_DE_MATERIAL),
  titulo: z.string(),
  subjectId: z.string().nullable(),
  criadoEm: z.string(),
});
export type Material = z.infer<typeof materialSchema>;

/** Item de `GET /summaries`: sem o conteúdo. A lista vem do mais recente ao mais antigo. */
export const resumoNaListaSchema = z.object({
  id: z.string(),
  materialId: z.string(),
  titulo: z.string(),
  criadoEm: z.string(),
});
export type ResumoNaLista = z.infer<typeof resumoNaListaSchema>;

/** `GET /summaries/:id` e a resposta 201 de `POST /summaries`. */
export const resumoSchema = resumoNaListaSchema.extend({
  resumo: z.string(),
  pontosChave: z.array(z.string()),
  perguntasRevisao: z.array(z.string()),
});
export type Resumo = z.infer<typeof resumoSchema>;

export type TamanhoDoResumo = 'curto' | 'medio';
