import type { Eval } from '../tipos.js';
import { evalsDoPlanejador } from './planejador.js';

/**
 * Todos os evals. Para acrescentar os do Agente de Conteúdos (C1 a C8), crie `casos/conteudos.ts`, exporte a lista
 * e some aqui; depois registre o executor do agente em `executar.ts` (veja docs/agentes/evals.md).
 */
export const TODOS_OS_EVALS: Eval[] = [...evalsDoPlanejador];
