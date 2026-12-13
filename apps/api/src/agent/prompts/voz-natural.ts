/**
 * Prompt da voz natural (Gemini TTS). Versão 1, 13/12/2026 (GRA-09).
 * O Gemini TTS controla o tom por uma instrução curta antes do texto; a instrução não é lida em voz alta.
 */
import type { EstiloDeVoz } from '../../providers/tts/types.js';

export const VERSAO_DO_PROMPT_DE_VOZ = 1;

const INSTRUCAO_POR_ESTILO: Record<EstiloDeVoz, string> = {
  calmo: 'Leia em português do Brasil, com calma e em ritmo tranquilo, como quem explica um conteúdo de estudo:',
  animado: 'Leia em português do Brasil, de forma animada e com energia, como quem apresenta um conteúdo de estudo:',
};

export function textoParaNarrar(texto: string, estilo: EstiloDeVoz): string {
  return `${INSTRUCAO_POR_ESTILO[estilo]}\n\n${texto}`;
}
