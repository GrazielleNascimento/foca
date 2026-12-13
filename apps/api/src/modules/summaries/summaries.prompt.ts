import { readFileSync } from 'node:fs';

export interface PromptVersionado {
  /** Ex.: `resumo-v1`. Vai para o log; o Summary não guarda a versão. */
  versao: string;
  texto: string;
}

export const MARCADOR_DE_ABERTURA = '<conteudo_do_usuario>';
export const MARCADOR_DE_FECHAMENTO = '</conteudo_do_usuario>';

const PRIMEIRA_LINHA = /^<!--\s*versao:\s*([\w.-]+)\s*-->[ \t]*(?:\r?\n|$)/;

/** Separa a versão (primeira linha, `<!-- versao: resumo-v1 -->`) do texto do prompt. Sem versão, é erro. */
export function separarVersao(bruto: string): PromptVersionado {
  const achou = PRIMEIRA_LINHA.exec(bruto);
  if (!achou?.[1]) {
    throw new Error('Prompt sem a versão na primeira linha (esperado: <!-- versao: nome-v1 -->).');
  }
  return { versao: achou[1], texto: bruto.slice(achou[0].length).trim() };
}

/**
 * O caminho é relativo a este arquivo: src/modules/summaries/ em desenvolvimento (tsx e vitest) e
 * dist/modules/summaries/ no build. Nos dois casos, `../../agent/prompts/` aponta para a pasta certa,
 * porque o script `build` copia src/agent/prompts para dist/agent/prompts (o tsc não copia .md).
 */
const ARQUIVO_DO_PROMPT = new URL('../../agent/prompts/resumo.md', import.meta.url);

/** Lido uma vez, na subida do módulo. */
export const PROMPT_DE_RESUMO: PromptVersionado = separarVersao(readFileSync(ARQUIVO_DO_PROMPT, 'utf8'));

/**
 * O texto do material é dado e vai entre marcadores. Qualquer marcador escrito dentro do próprio texto
 * (aberto ou fechado, em qualquer caixa ou espaçamento) é trocado, para o texto não conseguir "fechar"
 * o bloco e fingir que o que vem depois é instrução.
 * A barra fica num grupo opcional com o seu próprio `\s*`: dois `\s*` vizinhos separados só por `\/?` disputariam
 * os mesmos espaços e o custo seria polinomial (ReDoS) num texto como "<" seguido de muitos espaços.
 */
export function neutralizarMarcadores(texto: string): string {
  return texto.replace(/<\s*(?:\/\s*)?conteudo_do_usuario\s*>/gi, '[marcador removido]');
}
