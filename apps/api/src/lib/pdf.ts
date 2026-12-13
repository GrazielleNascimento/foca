import { extractText, getDocumentProxy } from 'unpdf';
import { FileTooLargeError, InvalidPdfError, NoExtractableTextError } from './errors.js';

/** Limites do PDF (MAT-02, docs/escopo.md): 5 MB e 30 páginas. */
export const LIMITE_DO_PDF_BYTES = 5 * 1024 * 1024;
export const LIMITE_DE_PAGINAS_DO_PDF = 30;

export interface PdfExtraido {
  texto: string;
  paginas: number;
}

/** Tira caracteres de controle (o Postgres recusa o NUL em texto) e arruma os espaços, mantendo parágrafos. */
function limpar(texto: string): string {
  return (
    texto
      // eslint-disable-next-line no-control-regex -- remover caracteres de controle é o objetivo
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
      .replace(/\r\n?/g, '\n')
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ ?\n ?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

/**
 * Extrai o texto selecionável de um PDF que está só em memória. A entrada é não confiável: qualquer falha do
 * leitor (arquivo corrompido, protegido por senha) vira `InvalidPdfError`; mais de 30 páginas vira
 * `FileTooLargeError` (conferido antes de ler o texto); sem nenhum texto (PDF digitalizado) vira
 * `NoExtractableTextError`. Os detalhes do leitor ficam só em `cause`, para o log.
 */
export async function extrairTextoDePdf(arquivo: Buffer): Promise<PdfExtraido> {
  // O leitor pode mexer no buffer que recebe; passamos uma cópia para o original seguir intacto.
  const bytes = new Uint8Array(arquivo);
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | undefined;
  try {
    pdf = await getDocumentProxy(bytes, { verbosity: 0 });
    const paginas = pdf.numPages;
    if (paginas > LIMITE_DE_PAGINAS_DO_PDF) {
      throw new FileTooLargeError(`O PDF tem ${paginas} páginas. O máximo é ${LIMITE_DE_PAGINAS_DO_PDF}.`);
    }
    const { text } = await extractText(pdf, { mergePages: false });
    const texto = limpar(text.map(limpar).filter(Boolean).join('\n\n'));
    if (!texto) throw new NoExtractableTextError();
    return { texto, paginas };
  } catch (erro) {
    if (erro instanceof FileTooLargeError || erro instanceof NoExtractableTextError) throw erro;
    throw new InvalidPdfError(undefined, { cause: erro });
  } finally {
    await pdf?.loadingTask.destroy().catch(() => undefined);
  }
}
