import type { Express } from 'express';
import { describe, expect, it } from 'vitest';
import { buildTestApp, como, request, type ClienteComo } from './helpers.js';

export interface CasoDeIsolamento {
  /** ID do critério da spec (ex.: 'TAR-04'). Todo nome de teste começa com ele. */
  id: string;
  /** Nome do recurso no singular, para as mensagens (ex.: 'tarefa'). */
  recurso: string;
  /** Cria um recurso como a pessoa dona e devolve o id. Use o cliente: `(u) => u.post('/api/v1/tasks').send({...})`. */
  criar: (dono: ClienteComo) => Promise<{ status: number; body: { id: string } }>;
  /** Caminho de leitura de um recurso pelo id (ex.: `(id) => `/api/v1/tasks/${id}``). */
  caminhoDoRecurso: (id: string) => string;
  /** Caminho da listagem, se existir. Confere que a lista não traz recursos de outra pessoa. */
  caminhoDaLista?: string;
  /** App a testar. Padrão: buildTestApp(). */
  app?: Express;
}

/**
 * MODELO DE TESTE DE AUTORIZAÇÃO (docs/seguranca-e-qualidade.md: obrigatório em todo módulo novo).
 * Cria duas pessoas (u1 e u2) e confere, para o recurso do módulo:
 *   1. sem sessão: 401;
 *   2. a dona lê o próprio recurso: 200;
 *   3. outra pessoa lendo pelo id: 404 no formato padrão, sem revelar que existe (nunca 403);
 *   4. a listagem de outra pessoa não traz o recurso.
 *
 * Uso, no arquivo de teste do módulo:
 *   testarIsolamentoEntreUsuarios({
 *     id: 'TAR-04', recurso: 'tarefa',
 *     criar: (dono) => dono.post('/api/v1/tasks').send({ titulo: 'Estudar' }),
 *     caminhoDoRecurso: (id) => `/api/v1/tasks/${id}`,
 *     caminhoDaLista: '/api/v1/tasks',
 *   });
 */
export function testarIsolamentoEntreUsuarios(caso: CasoDeIsolamento): void {
  const { id, recurso, criar, caminhoDoRecurso, caminhoDaLista } = caso;
  const app = () => caso.app ?? buildTestApp().app;

  describe(`autorização: ${recurso}`, () => {
    it(`${id}: sem sessão, ${recurso} responde 401`, async () => {
      const a = app();
      const criado = await criar(como(a, 'u1'));
      expect(criado.status).toBeLessThan(300);
      const res = await request(a).get(caminhoDoRecurso(criado.body.id));
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it(`${id}: a dona lê a própria ${recurso}`, async () => {
      const a = app();
      const criado = await criar(como(a, 'u1'));
      const res = await como(a, 'u1').get(caminhoDoRecurso(criado.body.id));
      expect(res.status).toBe(200);
    });

    it(`${id}: ${recurso} de outra pessoa responde 404, sem revelar que existe`, async () => {
      const a = app();
      const criado = await criar(como(a, 'u1'));
      const cruzada = await como(a, 'u2').get(caminhoDoRecurso(criado.body.id));
      expect(cruzada.status).toBe(404);
      expect(cruzada.body.error.code).toBe('NOT_FOUND');

      // Mesma resposta de um id que nunca existiu: nada denuncia o recurso da outra pessoa.
      const inexistente = await como(a, 'u2').get(caminhoDoRecurso('00000000-0000-4000-8000-000000000000'));
      expect(cruzada.status).toBe(inexistente.status);
      expect(cruzada.body).toEqual(inexistente.body);
    });

    if (caminhoDaLista) {
      it(`${id}: a lista de outra pessoa não traz a ${recurso}`, async () => {
        const a = app();
        const criado = await criar(como(a, 'u1'));
        const lista = await como(a, 'u2').get(caminhoDaLista);
        expect(lista.status).toBe(200);
        expect(JSON.stringify(lista.body)).not.toContain(criado.body.id);
      });
    }
  });
}
