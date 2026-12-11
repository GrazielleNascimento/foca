/** Tamanho máximo de um trecho (MaterialChunk), de docs/agentes/conteudos.md: cerca de 1.500 caracteres. */
export const TAMANHO_DO_TRECHO = 1500;

/** Um corte em parágrafo ou frase só vale se o trecho ficar com pelo menos metade do teto (evita trechos minúsculos). */
const MINIMO_PARA_CORTE_NATURAL = TAMANHO_DO_TRECHO / 2;

const FIM_DE_FRASE = /[.!?…]+["')\]”’]*(?=\s)/g;

/** Posição de corte em `janela` (que tem no máximo `max + 1` caracteres): parágrafo, frase, espaço ou corte seco. */
function acharCorte(janela: string, max: number): number {
  const minimo = Math.min(MINIMO_PARA_CORTE_NATURAL, max / 2);

  const paragrafo = janela.lastIndexOf('\n\n');
  if (paragrafo >= minimo) return paragrafo;

  let fraseAte = -1;
  for (const m of janela.matchAll(FIM_DE_FRASE)) {
    const fim = m.index + m[0].length;
    if (fim <= max) fraseAte = fim;
  }
  if (fraseAte >= minimo) return fraseAte;

  for (let i = janela.length - 1; i > 0; i--) {
    if (/\s/.test(janela[i]!)) return i;
  }

  // Palavra maior que o teto: corta seco, sem separar um par substituto (emoji) ao meio.
  const ultimo = janela.charCodeAt(max - 1);
  return ultimo >= 0xd800 && ultimo <= 0xdbff ? max - 1 : max;
}

/**
 * Divide o texto em trechos de até `max` caracteres, em ordem e sem sobreposição.
 * Prefere cortar em fim de parágrafo, depois em fim de frase, depois em espaço; só corta no meio de uma
 * palavra quando não há nenhum espaço no trecho. Os trechos saem aparados e nunca vazios.
 */
export function dividirEmTrechos(texto: string, max: number = TAMANHO_DO_TRECHO): string[] {
  const trechos: string[] = [];
  let resto = texto.trim();
  while (resto.length > max) {
    const corte = acharCorte(resto.slice(0, max + 1), max);
    const trecho = resto.slice(0, corte).trim();
    if (trecho) trechos.push(trecho);
    resto = resto.slice(corte).trim();
  }
  if (resto) trechos.push(resto);
  return trechos;
}
