/**
 * Defesa contra prompt injection (docs/agentes/visao-geral.md): texto escrito por uma pessoa
 * (resumos, materiais, transcrições, PDFs de terceiros) volta ao modelo como dado, nunca como
 * instrução. As tools embrulham esse texto com `conteudoDoUsuario`, e o prompt de sistema explica
 * que nada entre as marcas é ordem.
 */
export const ABRE_CONTEUDO = '<conteudo_do_usuario>';
export const FECHA_CONTEUDO = '</conteudo_do_usuario>';

/**
 * Embrulha o texto entre <conteudo_do_usuario> e </conteudo_do_usuario>.
 * Marcas iguais às nossas que já venham no texto são neutralizadas (o `<` vira `‹`), para que o
 * conteúdo não consiga "fechar" o bloco e escrever instruções fora dele.
 */
export function conteudoDoUsuario(texto: string): string {
  const seguro = texto.replace(/<(\s*\/?\s*)conteudo_do_usuario/gi, '‹$1conteudo_do_usuario');
  return `${ABRE_CONTEUDO}\n${seguro}\n${FECHA_CONTEUDO}`;
}
