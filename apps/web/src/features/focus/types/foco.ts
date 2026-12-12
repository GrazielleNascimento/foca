import { z } from 'zod';

/** Contrato da API de foco (GRA-05), ver specs/GRA-05-api-foco.md, seção 2. */
export const sessaoDeFocoSchema = z.object({
  id: z.string(),
  iniciadaEm: z.string(),
  encerradaEm: z.string().nullable(),
  segundosEfetivos: z.number().int(),
  distracoes: z.number().int(),
});
export type SessaoDeFoco = z.infer<typeof sessaoDeFocoSchema>;

export const diaDeFocoSchema = z.object({
  dia: z.string(),
  minutosFocados: z.number().int(),
  distracoes: z.number().int(),
  sessoes: z.number().int(),
});
export type DiaDeFoco = z.infer<typeof diaDeFocoSchema>;
