import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { buildTestApp, como, request } from '../../test/helpers.js';

const BASE = '/api/v1/materials';

let banco: BancoDeTeste;
let app: ReturnType<typeof buildTestApp>['app'];

beforeAll(async () => {
  banco = await criarBancoDeTeste();
  app = buildTestApp({}, banco.prisma).app;
}, 60_000);

beforeEach(async () => {
  await banco.limpar();
});

afterAll(async () => {
  await banco.fechar();
});

describe('materiais: autenticação e dono', () => {
  it('MMT-01: sem sessão, as quatro rotas respondem 401 UNAUTHORIZED', async () => {
    const id = '0b0e0f6e-3b7c-4f0a-9d0a-111111111111';
    const respostas = await Promise.all([
      request(app).post(`${BASE}/text`).send({ titulo: 'T', texto: 'x' }),
      request(app).get(BASE),
      request(app).get(`${BASE}/${id}`),
      request(app).delete(`${BASE}/${id}`),
    ]);
    for (const res of respostas) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('MMT-07: userId enviado no corpo é ignorado; o dono vem da sessão', async () => {
    const res = await como(app, 'u1')
      .post(`${BASE}/text`)
      .send({ titulo: 'Redes', texto: 'Conteúdo da aula.', userId: 'u-falso' });
    expect(res.status).toBe(201);

    const doFalso = await banco.prisma.material.count({ where: { userId: 'u-falso' } });
    const doU1 = await banco.prisma.material.count({ where: { userId: 'u1' } });
    expect(doFalso).toBe(0);
    expect(doU1).toBe(1);
    const trechos = await banco.prisma.materialChunk.findMany({ where: { materialId: res.body.id } });
    expect(trechos.every((t) => t.userId === 'u1')).toBe(true);
  });
});
