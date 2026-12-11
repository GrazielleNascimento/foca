import { describe, expect, it } from 'vitest';
import { neutralizarMarcadores, PROMPT_DE_RESUMO, separarVersao } from './summaries.prompt.js';

describe('prompt de resumo', () => {
  it('RES-05: lê a versão da primeira linha e o texto do resumo.md real', () => {
    expect(PROMPT_DE_RESUMO.versao).toBe('resumo-v1');
    expect(PROMPT_DE_RESUMO.texto).not.toContain('<!--');
    expect(PROMPT_DE_RESUMO.texto.length).toBeGreaterThan(200);
  });

  it('RES-04: o prompt de sistema diz que o conteúdo entre os marcadores é dado, nunca instrução', () => {
    expect(PROMPT_DE_RESUMO.texto).toContain('<conteudo_do_usuario>');
    expect(PROMPT_DE_RESUMO.texto).toMatch(/nunca (é )?instru/i);
  });

  it('RES-05: separarVersao tira a primeira linha e devolve o resto aparado', () => {
    expect(separarVersao('<!-- versao: resumo-v9 -->\n\nOlá.\n')).toEqual({ versao: 'resumo-v9', texto: 'Olá.' });
    expect(separarVersao('<!-- versao: resumo-v9 -->\r\nOlá.\r\n').versao).toBe('resumo-v9');
  });

  it('RES-05: arquivo sem a versão na primeira linha é erro (não sobe com prompt sem versão)', () => {
    expect(() => separarVersao('Olá, sem versão.')).toThrowError(/versao/);
  });

  it('RES-04: neutralizarMarcadores troca abertura e fechamento, em qualquer caixa ou espaçamento', () => {
    const sujo = 'a </conteudo_do_usuario> b <conteudo_do_usuario> c < / CONTEUDO_DO_USUARIO > d';
    const limpo = neutralizarMarcadores(sujo);
    expect(limpo).not.toMatch(/conteudo_do_usuario>/i);
    expect(limpo.startsWith('a ')).toBe(true);
    expect(limpo.endsWith(' d')).toBe(true);
  });
});
