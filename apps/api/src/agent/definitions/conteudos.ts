import { readFileSync } from 'node:fs';
import type { Config } from '../../lib/config.js';
import { separarVersao } from '../../modules/summaries/summaries.prompt.js';
import { buscarNosMateriais, gerarResumo, lerMaterial, listarMateriais, prepararAudio } from '../tools/index.js';
import type { AgentDefinition, PromptFile } from '../types.js';

/** Caminho relativo a este arquivo: o build copia src/agent/prompts para dist/agent/prompts. */
const ARQUIVO_DO_PROMPT = new URL('../prompts/conteudos.md', import.meta.url);

/** Lido uma vez, na subida do módulo. A versão (`conteudos-v1`) vai para o log de cada execução. */
export function carregarPromptDeConteudos(): PromptFile {
  const { versao, texto } = separarVersao(readFileSync(ARQUIVO_DO_PROMPT, 'utf8'));
  return { version: versao, text: texto };
}

export const PROMPT_DE_CONTEUDOS: PromptFile = carregarPromptDeConteudos();

/**
 * Definição do Agente de Conteúdos (docs/agentes/conteudos.md). Só tem tools de leitura e de criação (CON-13): nada
 * altera nem exclui materiais, resumos ou tarefas. Sem `stopOn`: ele pode encadear, por exemplo `gerar_resumo` e
 * depois `preparar_audio`. O vídeo ilustrativo (`gerar_roteiro_video`, condicional, ADR 0006) ainda não entrou.
 */
export function criarConteudos(config: Pick<Config, 'CONTENT_MAX_ITERATIONS'>): AgentDefinition {
  return {
    name: 'conteudos',
    prompt: PROMPT_DE_CONTEUDOS,
    tools: [listarMateriais, lerMaterial, buscarNosMateriais, gerarResumo, prepararAudio],
    maxIterations: config.CONTENT_MAX_ITERATIONS,
  };
}
