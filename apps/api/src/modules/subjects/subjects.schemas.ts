import { z } from 'zod';

export const criarMateriaSchema = z.object({
  nome: z.string().trim().min(1, 'obrigatório').max(100),
  cor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'use o formato #RRGGBB'),
});

export type CriarMateriaInput = z.infer<typeof criarMateriaSchema>;

/** Matéria como a API devolve: só o que o contrato da GRA-04 prevê. */
export interface Materia {
  id: string;
  nome: string;
  cor: string;
}
