import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, como, request } from '../../test/helpers.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';

const BASE = '/api/v1/subjects';
const VALIDA = { nome: 'Banco de Dados', cor: '#10B981' };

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

describe('matérias', () => {
  it('TAP-01 (TAR-02): GET e POST sem sessão respondem 401 UNAUTHORIZED', async () => {
    for (const res of [await request(app).get(BASE), await request(app).post(BASE).send(VALIDA)]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('TAP-02 (TAR-09): GET devolve só as matérias do usuário, com id, nome e cor, em ordem alfabética', async () => {
    await como(app, 'u1').post(BASE).send({ nome: 'Redes', cor: '#0EA5E9' });
    await como(app, 'u1').post(BASE).send({ nome: 'Algoritmos', cor: '#F59E0B' });
    await como(app, 'u2').post(BASE).send({ nome: 'Do outro', cor: '#000000' });

    const res = await como(app, 'u1').get(BASE);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { id: expect.any(String), nome: 'Algoritmos', cor: '#F59E0B' },
      { id: expect.any(String), nome: 'Redes', cor: '#0EA5E9' },
    ]);
  });

  it('TAP-02: sem matérias, GET devolve lista vazia', async () => {
    const res = await como(app, 'u1').get(BASE);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('TAP-03 (TAR-11): POST válido responde 201, salva vinculada ao usuário e devolve só id, nome e cor', async () => {
    const res = await como(app, 'u1').post(BASE).send(VALIDA);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: expect.any(String), ...VALIDA });

    const salva = await banco.prisma.subject.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(salva.userId).toBe('u1');
  });

  it('TAP-03: espaços em volta do nome são aparados', async () => {
    const res = await como(app, 'u1').post(BASE).send({ nome: '  Redes  ', cor: '#0EA5E9' });
    expect(res.status).toBe(201);
    expect(res.body.nome).toBe('Redes');
  });

  it.each([
    ['nome vazio', { nome: '   ', cor: '#10B981' }, 'Dados inválidos: nome.'],
    ['nome ausente', { cor: '#10B981' }, 'Dados inválidos: nome.'],
    ['cor sem #', { nome: 'X', cor: '10B981' }, 'Dados inválidos: cor.'],
    ['cor curta', { nome: 'X', cor: '#FFF' }, 'Dados inválidos: cor.'],
    ['cor com letra fora do hexadecimal', { nome: 'X', cor: '#GGGGGG' }, 'Dados inválidos: cor.'],
    ['cor ausente', { nome: 'X' }, 'Dados inválidos: cor.'],
  ])('TAP-04 (TAR-12): %s responde 400 com o nome do campo e não cria nada', async (_caso, corpo, mensagem) => {
    const res = await como(app, 'u1').post(BASE).send(corpo);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'VALIDATION_ERROR', message: mensagem } });
    expect(await banco.prisma.subject.count()).toBe(0);
  });

  it('TAP-04: a resposta de erro não repete o valor enviado', async () => {
    const res = await como(app, 'u1').post(BASE).send({ nome: 'X', cor: 'valor-secreto-123' });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain('valor-secreto-123');
  });

  it('TAP-05: nome repetido do mesmo usuário responde 400 em português e não cria outra', async () => {
    await como(app, 'u1').post(BASE).send(VALIDA);
    const res = await como(app, 'u1').post(BASE).send({ nome: 'Banco de Dados', cor: '#000000' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'Você já tem uma matéria com esse nome.' },
    });
    expect(await banco.prisma.subject.count()).toBe(1);
  });

  it('TAP-05: o mesmo nome em usuários diferentes é permitido', async () => {
    expect((await como(app, 'u1').post(BASE).send(VALIDA)).status).toBe(201);
    expect((await como(app, 'u2').post(BASE).send(VALIDA)).status).toBe(201);
  });

  it('TAP-15: userId enviado no corpo é ignorado, o dono vem da sessão', async () => {
    const res = await como(app, 'u1')
      .post(BASE)
      .send({ ...VALIDA, userId: 'u2' });
    expect(res.status).toBe(201);
    expect(res.body.userId).toBeUndefined();
    const salva = await banco.prisma.subject.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(salva.userId).toBe('u1');
    expect(
      await como(app, 'u2')
        .get(BASE)
        .then((r) => r.body),
    ).toEqual([]);
  });
});
