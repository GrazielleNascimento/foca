/** Tamanho máximo de cada fala: o Chrome interrompe falas longas depois de uns 15 segundos. */
export const TAMANHO_DO_TRECHO = 200;

/** Quebra uma frase longa demais nas palavras, sem passar do tamanho. */
function quebrarNasPalavras(frase: string, tamanho: number): string[] {
  const partes: string[] = [];
  let atual = '';
  for (const palavra of frase.split(' ')) {
    const junto = atual ? `${atual} ${palavra}` : palavra;
    if (junto.length > tamanho && atual) {
      partes.push(atual);
      atual = palavra;
    } else {
      atual = junto;
    }
  }
  if (atual) partes.push(atual);
  return partes;
}

/** Divide o texto em trechos de até `tamanho` caracteres, juntando frases inteiras sempre que couberem. */
export function dividirEmTrechos(texto: string, tamanho = TAMANHO_DO_TRECHO): string[] {
  const limpo = texto.replace(/\s+/g, ' ').trim();
  if (!limpo) return [];

  const frases = limpo
    .match(/[^.!?…]+[.!?…]*/g)
    ?.map((f) => f.trim())
    .filter(Boolean) ?? [limpo];
  const trechos: string[] = [];
  let atual = '';
  for (const frase of frases.flatMap((f) => (f.length > tamanho ? quebrarNasPalavras(f, tamanho) : [f]))) {
    const junto = atual ? `${atual} ${frase}` : frase;
    if (junto.length > tamanho) {
      trechos.push(atual);
      atual = frase;
    } else {
      atual = junto;
    }
  }
  if (atual) trechos.push(atual);
  return trechos;
}

/** Junta a fala ditada ao texto que já está no campo, com um espaço entre os dois. */
export function acrescentarDitado(atual: string, fala: string): string {
  const nova = fala.trim();
  if (!nova) return atual;
  const base = atual.trimEnd();
  return base ? `${base} ${nova}` : nova;
}
