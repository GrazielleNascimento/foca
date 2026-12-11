import { z } from 'zod';

/** Formato que o modelo deve devolver (docs/agentes/conteudos.md, seção 3). */
export const ResumoSchema = z.object({
  titulo: z.string().max(120),
  resumo: z.string().max(4000),
  pontosChave: z.array(z.string()).min(3).max(10),
  perguntasRevisao: z.array(z.string()).min(2).max(8),
});

export type ResumoGerado = z.infer<typeof ResumoSchema>;

/** `foco` vazio (só espaços) vira ausente. Campo desconhecido, como `userId`, é descartado. */
export const criarResumoSchema = z.object({
  materialId: z.uuid(),
  foco: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((foco) => foco || undefined),
  tamanho: z.enum(['curto', 'medio']).default('medio'),
});

export const idDoResumoSchema = z.object({ id: z.uuid() });

export const listarResumosQuerySchema = z.object({ materialId: z.uuid().optional() });

export type CriarResumoInput = z.infer<typeof criarResumoSchema>;
export type Tamanho = CriarResumoInput['tamanho'];

/** Resumo completo, como `POST` e `GET /summaries/:id` devolvem (a data vira ISO UTC no JSON). */
export interface ResumoSalvo extends ResumoGerado {
  id: string;
  materialId: string;
  criadoEm: Date;
}

/** Item da lista: sem o conteúdo. */
export interface ResumoNaLista {
  id: string;
  materialId: string;
  titulo: string;
  criadoEm: Date;
}
