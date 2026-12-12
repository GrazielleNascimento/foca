import { z } from 'zod';

export const LIMITE_DE_CARACTERES_DO_TEXTO = 20_000;

/** O texto é aparado antes de contar e de salvar. Campo desconhecido (como userId) é descartado. */
export const criarMaterialTextoSchema = z.object({
  titulo: z.string().trim().min(1, 'obrigatório').max(200),
  texto: z
    .string()
    .trim()
    .min(1, 'obrigatório')
    .max(LIMITE_DE_CARACTERES_DO_TEXTO, `deve ter no máximo ${LIMITE_DE_CARACTERES_DO_TEXTO} caracteres`),
  subjectId: z.uuid().nullable().optional(),
});

export const idDoMaterialSchema = z.object({ id: z.uuid() });

export type CriarMaterialTextoInput = z.infer<typeof criarMaterialTextoSchema>;

/** Material como a lista devolve: sem o texto completo (datas viram ISO UTC no JSON). */
export interface MaterialResumo {
  id: string;
  tipo: 'texto' | 'pdf' | 'audio';
  titulo: string;
  subjectId: string | null;
  criadoEm: Date;
}

/** Devolvido na criação: o resumo mais o tamanho, sem repetir o texto. */
export interface MaterialCriado extends MaterialResumo {
  caracteres: number;
}

/** Devolvido na leitura por id. */
export interface MaterialDetalhe extends MaterialCriado {
  textoCompleto: string;
}
