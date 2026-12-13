import { describe, expect, it } from 'vitest';
import { montarPdf } from '../test/pdf.js';
import { FileTooLargeError, InvalidPdfError, NoExtractableTextError } from './errors.js';
import { extrairTextoDePdf, LIMITE_DE_PAGINAS_DO_PDF } from './pdf.js';

describe('extrairTextoDePdf', () => {
  it('MAT-02: extrai o texto das páginas, em ordem, e conta as páginas', async () => {
    const { texto, paginas } = await extrairTextoDePdf(montarPdf(['Primeira pagina', 'Segunda pagina']));
    expect(paginas).toBe(2);
    expect(texto).toBe('Primeira pagina\n\nSegunda pagina');
  });

  it('MAT-02: aceita exatamente 30 páginas', async () => {
    const { paginas } = await extrairTextoDePdf(
      montarPdf(Array.from({ length: LIMITE_DE_PAGINAS_DO_PDF }, (_, i) => `Pagina ${i + 1}`)),
    );
    expect(paginas).toBe(LIMITE_DE_PAGINAS_DO_PDF);
  });

  it('MAT-03: recusa mais de 30 páginas com FileTooLargeError', async () => {
    const pdf = montarPdf(Array.from({ length: LIMITE_DE_PAGINAS_DO_PDF + 1 }, () => 'texto'));
    await expect(extrairTextoDePdf(pdf)).rejects.toBeInstanceOf(FileTooLargeError);
  });

  it('MAT-03: PDF sem texto selecionável vira NoExtractableTextError', async () => {
    await expect(extrairTextoDePdf(montarPdf([null, null]))).rejects.toBeInstanceOf(NoExtractableTextError);
  });

  it('MAT-03: arquivo que só começa com %PDF- mas não é um PDF vira InvalidPdfError, sem vazar o erro do leitor', async () => {
    const erro = await extrairTextoDePdf(Buffer.from('%PDF-1.4\nisto nao e um pdf de verdade')).catch(
      (e: unknown) => e,
    );
    expect(erro).toBeInstanceOf(InvalidPdfError);
    expect((erro as InvalidPdfError).message).not.toMatch(/pdf\.js|Invalid PDF structure|Missing/i);
  });

  it('MPD-04: remove o caractere NUL e controla espaços, que o Postgres não aceita', async () => {
    const { texto } = await extrairTextoDePdf(montarPdf(['abc\u0000   def']));
    expect(texto).toBe('abc def');
    expect(texto).not.toContain('\u0000');
  });
});
