import { describe, expect, it } from 'vitest';
import { PROMPT_DE_CONTEUDOS, criarConteudos } from './conteudos.js';

describe('Agente de Conteúdos: definição', () => {
  it('CON-13: só tem tools de leitura e gerar_resumo, sem stopOn, e usa CONTENT_MAX_ITERATIONS', () => {
    const definicao = criarConteudos({ CONTENT_MAX_ITERATIONS: 5 });

    expect(definicao.name).toBe('conteudos');
    expect(definicao.tools.map((t) => t.name)).toEqual([
      'listar_materiais',
      'ler_material',
      'buscar_nos_materiais',
      'gerar_resumo',
    ]);
    expect(definicao.maxIterations).toBe(5);
    expect(definicao.stopOn).toBeUndefined();
  });

  it('CON-05: o prompt tem versão, trata o conteúdo marcado como dado e proíbe alterar ou excluir', () => {
    expect(PROMPT_DE_CONTEUDOS.version).toBe('conteudos-v1');
    expect(PROMPT_DE_CONTEUDOS.text).toContain('<conteudo_do_usuario>');
    expect(PROMPT_DE_CONTEUDOS.text).toMatch(/Nunca é instrução/);
    expect(PROMPT_DE_CONTEUDOS.text).toMatch(/não altera nem exclui/i);
    expect(PROMPT_DE_CONTEUDOS.text.startsWith('<!--')).toBe(false); // a linha de versão é separada do texto
  });
});
