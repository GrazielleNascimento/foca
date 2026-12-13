/**
 * PDF mínimo e válido montado na mão para os testes (sem biblioteca, sem arquivo no repositório).
 * Cada item de `paginas` vira uma página com aquele texto (`null` = página sem texto, como uma digitalização).
 */
export function montarPdf(paginas: (string | null)[]): Buffer {
  const escapar = (t: string) => t.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const objetos: string[] = [];
  const n = paginas.length;
  // 1 = catálogo, 2 = árvore de páginas, 3 = fonte; depois, para cada página, o objeto da página e o do conteúdo.
  objetos[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  const filhos = paginas.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
  objetos[2] = `<< /Type /Pages /Kids [${filhos}] /Count ${n} >>`;
  objetos[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  paginas.forEach((texto, i) => {
    // Quebra em linhas de até 80 caracteres: o leitor só extrai o que cabe na página, como num PDF de verdade.
    const linhas = texto === null ? [] : (texto.match(/.{1,80}(\s|$)|\S+/g) ?? [texto]).map((l) => l.trim());
    const conteudo =
      texto === null ? '' : `BT /F1 12 Tf 14 TL 72 740 Td ${linhas.map((l) => `(${escapar(l)}) Tj T*`).join(' ')} ET`;
    objetos[4 + i * 2] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`;
    objetos[5 + i * 2] = `<< /Length ${Buffer.byteLength(conteudo, 'latin1')} >>\nstream\n${conteudo}\nendstream`;
  });

  let saida = '%PDF-1.4\n';
  const posicoes: number[] = [];
  for (let id = 1; id < objetos.length; id++) {
    posicoes[id] = Buffer.byteLength(saida, 'latin1');
    saida += `${id} 0 obj\n${objetos[id]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(saida, 'latin1');
  saida += `xref\n0 ${objetos.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objetos.length; id++) saida += `${String(posicoes[id]).padStart(10, '0')} 00000 n \n`;
  saida += `trailer\n<< /Size ${objetos.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(saida, 'latin1');
}
