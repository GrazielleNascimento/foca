import { z } from 'zod';

export const criarNotaSchema = z.object({
  titulo: z.string().trim().min(1, 'obrigatório').max(100),
});

export const notaSchema = z.object({ id: z.uuid(), titulo: z.string(), criadaEm: z.iso.datetime() });

export const idSchema = z.object({ id: z.uuid() });

export type CriarNotaInput = z.infer<typeof criarNotaSchema>;
export interface Nota {
  id: string;
  userId: string;
  titulo: string;
  criadaEm: Date;
}
