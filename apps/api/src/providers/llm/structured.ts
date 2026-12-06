import type { z } from 'zod';
import { AiUnavailableError } from '../../lib/errors.js';

/**
 * Converte o texto do modelo em dado do schema. Texto que não é JSON ou que não segue o schema
 * vira AiUnavailableError (o detalhe fica em `cause`, só para o log). A nova tentativa (CON-12)
 * é decisão de quem chama.
 */
export function parseStructured<T>(text: string, schema: z.ZodType<T>): T {
  let bruto: unknown;
  try {
    bruto = JSON.parse(text);
  } catch (cause) {
    throw new AiUnavailableError(undefined, { cause });
  }
  const resultado = schema.safeParse(bruto);
  if (!resultado.success) {
    throw new AiUnavailableError(undefined, { cause: resultado.error });
  }
  return resultado.data;
}

/** Estimativa grosseira (4 caracteres por token), usada só pelo fake. */
export function estimarTokens(texto: string): number {
  return Math.ceil(texto.length / 4);
}
