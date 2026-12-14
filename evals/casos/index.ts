import type { Eval } from '../tipos.js';
import { evalsDeConteudos } from './conteudos.js';
import { evalsDoPlanejador } from './planejador.js';

/**
 * Todos os evals. Para acrescentar os de outro agente, crie `casos/<agente>.ts`, exporte a lista e some aqui; depois
 * registre o executor do agente em `executar.ts` (veja docs/agentes/evals.md). O C4 (vídeo) entra com o vídeo ilustrativo.
 */
export const TODOS_OS_EVALS: Eval[] = [...evalsDoPlanejador, ...evalsDeConteudos];
