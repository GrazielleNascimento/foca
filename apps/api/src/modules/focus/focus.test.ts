import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { testarIsolamentoEntreUsuarios } from '../../test/autorizacao.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { buildTestApp, como, request } from '../../test/helpers.js';
import { FocusRepository } from './focus.repository.js';
import { FocusService } from './focus.service.js';

const BASE = '/api/v1/focus-sessions';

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

/** Inicia uma sessão como a pessoa e, se pedido, a faz parecer iniciada há `minutosAtras` minutos. */
async function iniciar(userId: string, minutosAtras = 0): Promise<string> {
  const res = await como(app, userId).post(BASE).send({});
  expect(res.status).toBe(201);
  if (minutosAtras > 0) {
    await banco.prisma.focusSession.update({
      where: { id: res.body.id },
      data: { iniciadaEm: new Date(Date.now() - minutosAtras * 60_000) },
    });
  }
  return res.body.id;
}

const sessaoNoBanco = (id: string) => banco.prisma.focusSession.findUniqueOrThrow({ where: { id } });

describe('foco: acesso', () => {
  it('FAP-01: POST, GET, PATCH e resumo sem sessão respondem 401 UNAUTHORIZED', async () => {
    const id = randomUUID();
    for (const res of [
      await request(app).post(BASE).send({}),
      await request(app).get(`${BASE}/${id}`),
      await request(app).patch(`${BASE}/${id}`).send({ segundosEfetivos: 1, distracoes: 0 }),
      await request(app).get(`${BASE}/resumo?de=2026-12-01&ate=2026-12-02`),
    ]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });
});

describe('foco: iniciar', () => {
  it('FAP-02 (FOC-01): POST registra o início com a hora do servidor e responde 201 com a sessão aberta', async () => {
    const antes = Date.now();
    const res = await como(app, 'u1').post(BASE).send({ iniciadaEm: '2020-01-01T00:00:00Z' });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      iniciadaEm: expect.stringMatching(/Z$/),
      encerradaEm: null,
      segundosEfetivos: 0,
      distracoes: 0,
    });
    // A data enviada pelo navegador é ignorada: vale a hora do servidor.
    expect(new Date(res.body.iniciadaEm).getTime()).toBeGreaterThanOrEqual(antes - 1000);
    expect((await sessaoNoBanco(res.body.id)).userId).toBe('u1');
  });

  it('FAP-09: userId enviado no corpo é ignorado, o dono vem da sessão', async () => {
    const res = await como(app, 'u1').post(BASE).send({ userId: 'u2' });
    expect((await sessaoNoBanco(res.body.id)).userId).toBe('u1');
  });
});

describe('foco: uma sessão aberta por vez', () => {
  it('FAP-10: iniciar com outra sessão aberta encerra a anterior com 0 segundos, sem inflar o foco', async () => {
    const anterior = await iniciar('u1', 60);
    const daOutraPessoa = await iniciar('u2', 60);

    const nova = await iniciar('u1');

    expect(await sessaoNoBanco(anterior)).toMatchObject({ segundosEfetivos: 0, distracoes: 0 });
    expect((await sessaoNoBanco(anterior)).encerradaEm).not.toBeNull();
    expect((await sessaoNoBanco(nova)).encerradaEm).toBeNull();
    // A sessão de outra pessoa não é tocada.
    expect((await sessaoNoBanco(daOutraPessoa)).encerradaEm).toBeNull();
    // A anterior não pode mais ser encerrada com tempo: a pessoa só tem uma sessão contando.
    const res = await como(app, 'u1').patch(`${BASE}/${anterior}`).send({ segundosEfetivos: 3000, distracoes: 0 });
    expect(res.status).toBe(400);
  });
});

describe('foco: encerrar', () => {
  it('FAP-03 (FOC-04): PATCH grava segundos efetivos, distrações e encerramento e responde 200', async () => {
    const id = await iniciar('u1', 30);

    const res = await como(app, 'u1').patch(`${BASE}/${id}`).send({ segundosEfetivos: 1500, distracoes: 2 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, segundosEfetivos: 1500, distracoes: 2 });
    expect(res.body.encerradaEm).toMatch(/Z$/);
    const salva = await sessaoNoBanco(id);
    expect(salva).toMatchObject({ segundosEfetivos: 1500, distracoes: 2 });
    expect(salva.encerradaEm).not.toBeNull();
  });

  it.each([
    ['segundos negativos', { segundosEfetivos: -1, distracoes: 0 }],
    ['distrações negativas', { segundosEfetivos: 10, distracoes: -1 }],
    ['segundos fracionados', { segundosEfetivos: 1.5, distracoes: 0 }],
    ['campo faltando', { segundosEfetivos: 10 }],
    ['texto no lugar de número', { segundosEfetivos: '10', distracoes: 0 }],
  ])('FAP-04: %s responde 400 VALIDATION_ERROR e não encerra', async (_caso, corpo) => {
    const id = await iniciar('u1', 30);

    const res = await como(app, 'u1').patch(`${BASE}/${id}`).send(corpo);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect((await sessaoNoBanco(id)).encerradaEm).toBeNull();
  });

  it('FAP-04: segundos efetivos maiores que o tempo decorrido respondem 400 e não encerram', async () => {
    const id = await iniciar('u1', 10);

    const res = await como(app, 'u1')
      .patch(`${BASE}/${id}`)
      .send({ segundosEfetivos: 20 * 60, distracoes: 0 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect((await sessaoNoBanco(id)).encerradaEm).toBeNull();
  });

  it('FAP-03: sessão de mais de 24 horas também pode ser encerrada', async () => {
    const id = await iniciar('u1', 26 * 60);
    const res = await como(app, 'u1')
      .patch(`${BASE}/${id}`)
      .send({ segundosEfetivos: 25 * 3600, distracoes: 0 });
    expect(res.status).toBe(200);
  });

  it('FAP-05: encerrar de novo responde 400 e mantém os valores gravados', async () => {
    const id = await iniciar('u1', 30);
    await como(app, 'u1').patch(`${BASE}/${id}`).send({ segundosEfetivos: 600, distracoes: 1 });

    const res = await como(app, 'u1').patch(`${BASE}/${id}`).send({ segundosEfetivos: 900, distracoes: 3 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await sessaoNoBanco(id)).toMatchObject({ segundosEfetivos: 600, distracoes: 1 });
  });

  it('FAP-06 (FOC-05): encerrar a sessão de outra pessoa responde 404, igual a um id inexistente, e não altera nada', async () => {
    const id = await iniciar('u2', 30);

    const cruzada = await como(app, 'u1').patch(`${BASE}/${id}`).send({ segundosEfetivos: 60, distracoes: 0 });
    const inexistente = await como(app, 'u1')
      .patch(`${BASE}/${randomUUID()}`)
      .send({ segundosEfetivos: 60, distracoes: 0 });

    expect(cruzada.status).toBe(404);
    expect(cruzada.body.error.code).toBe('NOT_FOUND');
    expect(cruzada.body).toEqual(inexistente.body);
    expect(await sessaoNoBanco(id)).toMatchObject({ encerradaEm: null, segundosEfetivos: 0 });
  });
});

describe('foco: resumo por dia', () => {
  const RESUMO = `${BASE}/resumo`;

  async function sessao(
    userId: string,
    iniciadaEm: string,
    segundosEfetivos: number,
    distracoes: number,
    aberta = false,
  ) {
    const inicio = new Date(iniciadaEm);
    await banco.prisma.focusSession.create({
      data: {
        userId,
        iniciadaEm: inicio,
        encerradaEm: aberta ? null : new Date(inicio.getTime() + segundosEfetivos * 1000),
        segundosEfetivos: aberta ? 0 : segundosEfetivos,
        distracoes: aberta ? 0 : distracoes,
      },
    });
  }

  it('FAP-07: soma por dia de São Paulo só as sessões encerradas da pessoa, em ordem de data', async () => {
    await sessao('u1', '2026-12-10T02:00:00Z', 900, 5); // 23h do dia 09 em SP: fora do período
    await sessao('u1', '2026-12-10T12:00:00Z', 1500, 1); // 09h do dia 10
    await sessao('u1', '2026-12-10T23:30:00Z', 600, 0); // 20h30 do dia 10
    await sessao('u1', '2026-12-11T02:30:00Z', 130, 2); // 23h30 do dia 10 em SP (já é dia 11 em UTC)
    await sessao('u1', '2026-12-11T15:00:00Z', 1200, 0); // dia 11
    await sessao('u1', '2026-12-11T18:00:00Z', 0, 0, true); // aberta: não entra
    await sessao('u1', '2026-12-12T15:00:00Z', 600, 0); // dia 12: fora do período
    await sessao('u2', '2026-12-10T15:00:00Z', 3000, 9); // outra pessoa

    const res = await como(app, 'u1').get(`${RESUMO}?de=2026-12-10&ate=2026-12-11`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { dia: '2026-12-10', minutosFocados: 37, distracoes: 3, sessoes: 3 }, // 2230 s
      { dia: '2026-12-11', minutosFocados: 20, distracoes: 0, sessoes: 1 },
    ]);
  });

  it('FAP-07: período sem sessões devolve lista vazia', async () => {
    const res = await como(app, 'u1').get(`${RESUMO}?de=2026-12-01&ate=2026-12-07`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('FAP-09: userId na consulta é ignorado, o resumo é sempre de quem está na sessão', async () => {
    await sessao('u2', '2026-12-10T15:00:00Z', 3000, 9);
    const res = await como(app, 'u1').get(`${RESUMO}?de=2026-12-10&ate=2026-12-10&userId=u2`);
    expect(res.body).toEqual([]);
  });

  it.each([
    ['sem de', '?ate=2026-12-10'],
    ['sem ate', '?de=2026-12-10'],
    ['data fora do formato', '?de=10/12/2026&ate=2026-12-11'],
    ['data inexistente', '?de=2026-02-30&ate=2026-03-01'],
    ['de depois de ate', '?de=2026-12-11&ate=2026-12-10'],
    ['mais de 92 dias', '?de=2026-01-01&ate=2026-04-03'],
  ])('FAP-08: %s responde 400 VALIDATION_ERROR', async (_caso, consulta) => {
    const res = await como(app, 'u1').get(`${RESUMO}${consulta}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('FAP-08: o service aplica os mesmos limites para quem o chama direto (tool consultar_foco)', async () => {
    const service = new FocusService(new FocusRepository(banco.prisma));
    await expect(service.resumirPorDia('u1', { de: '2020-01-01', ate: '2026-12-31' })).rejects.toThrow();
    await expect(service.resumirPorDia('u1', { de: '2026-12-11', ate: '2026-12-10' })).rejects.toThrow();
    await expect(service.resumirPorDia('u1', { de: 'ontem', ate: 'hoje' })).rejects.toThrow();
  });

  it('FAP-08: 92 dias contando os dois extremos são aceitos', async () => {
    const res = await como(app, 'u1').get(`${RESUMO}?de=2026-01-01&ate=2026-04-02`);
    expect(res.status).toBe(200);
  });
});

testarIsolamentoEntreUsuarios({
  id: 'FAP-06',
  recurso: 'sessão de foco',
  criar: (dono) => dono.post(BASE).send({}),
  caminhoDoRecurso: (id) => `${BASE}/${id}`,
  get app() {
    return app;
  },
});
