import { describe, expect, it } from 'vitest';
import { testarIsolamentoEntreUsuarios } from '../../test/autorizacao.js';
import { buildTestApp, como } from '../../test/helpers.js';

const BASE = '/api/v1/exemplo/notas';

describe('módulo de exemplo (modelo para os módulos reais)', () => {
  it('API-11: usuário não lê a nota de outro usuário (404) e a nota continua intacta', async () => {
    const { app } = buildTestApp();
    const criada = await como(app, 'u1').post(BASE).send({ titulo: 'só minha' });
    expect(criada.status).toBe(201);

    const cruzada = await como(app, 'u2').get(`${BASE}/${criada.body.id}`);
    expect(cruzada.status).toBe(404);
    expect(cruzada.body.error.code).toBe('NOT_FOUND');

    const dona = await como(app, 'u1').get(`${BASE}/${criada.body.id}`);
    expect(dona.status).toBe(200);
    expect(dona.body.titulo).toBe('só minha');
  });

  it('API-11: a listagem só traz as notas do próprio usuário', async () => {
    const { app } = buildTestApp();
    await como(app, 'u1').post(BASE).send({ titulo: 'do u1' });
    await como(app, 'u2').post(BASE).send({ titulo: 'do u2' });

    const lista = await como(app, 'u2').get(BASE);
    expect(lista.body.map((n: { titulo: string }) => n.titulo)).toEqual(['do u2']);
  });

  it('API-11: o userId vem da sessão, nunca do corpo', async () => {
    const { app } = buildTestApp();
    const res = await como(app, 'u1').post(BASE).send({ titulo: 'x', userId: 'u2' });
    expect(res.status).toBe(201);
    expect(res.body.userId).toBe('u1');
  });

  it('API-12: título vazio responde 400 com o nome do campo e sem repetir valores', async () => {
    const { app } = buildTestApp();
    const res = await como(app, 'u1').post(BASE).send({ titulo: '   ' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'VALIDATION_ERROR', message: 'Dados inválidos: titulo.' } });
  });

  it('API-12: id que não é UUID responde 400', async () => {
    const { app } = buildTestApp();
    const res = await como(app, 'u1').get(`${BASE}/abc`);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('id');
  });
});

// Modelo de teste de autorização: todo módulo novo repete esta chamada com o seu recurso.
testarIsolamentoEntreUsuarios({
  id: 'API-11',
  recurso: 'nota',
  criar: (dono) => dono.post(BASE).send({ titulo: 'só minha' }),
  caminhoDoRecurso: (id) => `${BASE}/${id}`,
  caminhoDaLista: BASE,
});
