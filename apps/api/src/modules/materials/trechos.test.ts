import { describe, expect, it } from 'vitest';
import { dividirEmTrechos, TAMANHO_DO_TRECHO } from './trechos.js';

const frase = (n: number) => `Frase número ${n} sobre redes de computadores.`;
const texto = (qtd: number, sep = ' ') => Array.from({ length: qtd }, (_, i) => frase(i)).join(sep);
const palavras = (s: string) => s.split(/\s+/).filter(Boolean);

describe('dividirEmTrechos', () => {
  it('MAT-12: texto vazio ou só com espaços não gera trechos', () => {
    expect(dividirEmTrechos('')).toEqual([]);
    expect(dividirEmTrechos('  \n\n  ')).toEqual([]);
  });

  it('MAT-12: texto curto vira um único trecho', () => {
    expect(dividirEmTrechos('  Um texto curto.  ')).toEqual(['Um texto curto.']);
  });

  it('MAT-12: texto no limite exato continua em um trecho', () => {
    const exato = 'a '.repeat(TAMANHO_DO_TRECHO / 2 - 1) + 'aa';
    expect(exato).toHaveLength(TAMANHO_DO_TRECHO);
    expect(dividirEmTrechos(exato)).toHaveLength(1);
  });

  it('MAT-12: nenhum trecho passa de 1.500 caracteres, nenhum é vazio e nenhuma palavra se perde', () => {
    const original = texto(200);
    const trechos = dividirEmTrechos(original);
    expect(trechos.length).toBeGreaterThan(1);
    for (const t of trechos) {
      expect(t.length).toBeLessThanOrEqual(TAMANHO_DO_TRECHO);
      expect(t.trim()).toBe(t);
      expect(t).not.toBe('');
    }
    expect(palavras(trechos.join(' '))).toEqual(palavras(original));
  });

  it('MAT-12: prefere cortar no fim do parágrafo', () => {
    const p1 = texto(20); // cerca de 900 caracteres
    const p2 = texto(20);
    const trechos = dividirEmTrechos(`${p1}\n\n${p2}`);
    expect(trechos).toEqual([p1, p2]);
  });

  it('MAT-12: sem parágrafo, corta no fim de uma frase', () => {
    const trechos = dividirEmTrechos(texto(100));
    for (const t of trechos) expect(t.endsWith('.')).toBe(true);
  });

  it('MAT-12: sem pontuação, corta em espaço e não no meio de uma palavra', () => {
    const original = Array.from({ length: 600 }, (_, i) => `palavra${i}`).join(' ');
    const trechos = dividirEmTrechos(original);
    expect(trechos.length).toBeGreaterThan(1);
    expect(palavras(trechos.join(' '))).toEqual(palavras(original));
  });

  it('MAT-12: palavra maior que 1.500 caracteres é cortada em pedaços de até 1.500, sem perder nada', () => {
    const gigante = 'x'.repeat(3200);
    const trechos = dividirEmTrechos(gigante);
    expect(trechos.map((t) => t.length)).toEqual([1500, 1500, 200]);
    expect(trechos.join('')).toBe(gigante);
  });

  it('MAT-12: palavra gigante no meio do texto não perde o que vem antes nem depois', () => {
    const gigante = 'y'.repeat(1700);
    const original = `Começo do texto. ${gigante} fim do texto.`;
    const trechos = dividirEmTrechos(original);
    for (const t of trechos) expect(t.length).toBeLessThanOrEqual(TAMANHO_DO_TRECHO);
    expect(trechos[0]).toBe('Começo do texto.');
    expect(trechos.join('').replace(/\s/g, '')).toBe(original.replace(/\s/g, ''));
  });

  it('MAT-12: o corte seco não separa um emoji ao meio', () => {
    const original = '😀'.repeat(1000); // 2.000 unidades UTF-16, sem espaços
    const trechos = dividirEmTrechos(original);
    for (const t of trechos) {
      expect(t.length).toBeLessThanOrEqual(TAMANHO_DO_TRECHO);
      expect(t).toMatch(/^(?:😀)+$/u);
    }
    expect(trechos.join('')).toBe(original);
  });

  it('MAT-12: um texto de 20.000 caracteres gera trechos todos dentro do limite', () => {
    const original = texto(1000).slice(0, 20_000);
    const trechos = dividirEmTrechos(original);
    expect(trechos.length).toBeGreaterThanOrEqual(Math.ceil(20_000 / TAMANHO_DO_TRECHO));
    for (const t of trechos) expect(t.length).toBeLessThanOrEqual(TAMANHO_DO_TRECHO);
  });
});
