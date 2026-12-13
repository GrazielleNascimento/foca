import { readFileSync } from 'node:fs';
import type { Config } from '../../lib/config.js';
import { separarVersao } from '../../modules/summaries/summaries.prompt.js';
import { consultarFoco, listarTarefas, proporPlano, type Tool } from '../tools/index.js';
import type { AgentDefinition, PromptFile } from '../types.js';

/** Caminho relativo a este arquivo: o build copia src/agent/prompts para dist/agent/prompts. */
const ARQUIVO_DO_PROMPT = new URL('../prompts/planejador.md', import.meta.url);

/** Lido uma vez, na subida do módulo. A versão (`planejador-v1`) vai para o log de cada execução. */
export function carregarPromptDoPlanejador(): PromptFile {
  const { versao, texto } = separarVersao(readFileSync(ARQUIVO_DO_PROMPT, 'utf8'));
  return { version: versao, text: texto };
}

export const PROMPT_DO_PLANEJADOR: PromptFile = carregarPromptDoPlanejador();

/**
 * Definição do Planejador (docs/agentes/planejador.md). `propor_plano` encerra a execução com `awaiting_confirmation`:
 * é o checkpoint humano, a pessoa decide no cartão. `ferramentasExtras` recebe `ler_material` (MAR-05) quando ela
 * existir, e os evals e testes usam um fake; assim o Planejador não depende dela para funcionar.
 */
export function criarPlanejador(
  config: Pick<Config, 'PLANNER_MAX_ITERATIONS'>,
  ferramentasExtras: Tool[] = [],
): AgentDefinition {
  return {
    name: 'planejador',
    prompt: PROMPT_DO_PLANEJADOR,
    tools: [listarTarefas, consultarFoco, ...ferramentasExtras, proporPlano],
    maxIterations: config.PLANNER_MAX_ITERATIONS,
    stopOn: [{ tool: 'propor_plano', status: 'awaiting_confirmation' }],
  };
}
