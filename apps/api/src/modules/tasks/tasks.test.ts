import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { buildTestApp, como, request } from '../../test/helpers.js';

const BASE = '/api/v1/tasks';
const MATERIAS = '/api/v1/subjects';
const PRAZO = '2026-12-10T21:00:00-03:00';
const PRAZO_UTC = '2026-12-11T00:00:00.000Z';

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

async function criarMateria(userId: string, nome = 'Redes'): Promise<string> {
  const res = await como(app, userId).post(MATERIAS).send({ nome, cor: '#0EA5E9' });
  return res.body.id;
}

async function criarTarefa(userId: string, corpo: Record<string, unknown> = {}) {
  return como(app, userId)
    .post(BASE)
    .send({ titulo: 'Estudar', prazo: PRAZO, ...corpo });
}

describe('tarefas: acesso', () => {
  it('TAP-01 (TAR-02): GET, POST e PATCH sem sessão respondem 401 UNAUTHORIZED', async () => {
    const id = randomUUID();
    for (const res of [
      await request(app).get(BASE),
      await request(app).post(BASE).send({}),
      await request(app).patch(`${BASE}/${id}`).send({ titulo: 'x' }),
    ]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });
});

describe('tarefas: criar', () => {
  it('TAP-06 (TAR-03): POST válido responde 201 com a tarefa, status pendente e vinculada ao usuário', async () => {
    const subjectId = await criarMateria('u1');
    const res = await criarTarefa('u1', {
      titulo: '  Lista de exercícios  ',
      subjectId,
      dataPlanejada: '2026-12-09T12:00:00Z',
      duracaoEstimadaMin: 90,
    });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      titulo: 'Lista de exercícios',
      subjectId,
      prazo: PRAZO_UTC,
      dataPlanejada: '2026-12-09T12:00:00.000Z',
      duracaoEstimadaMin: 90,
      status: 'pendente',
    });
    const salva = await banco.prisma.task.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(salva.userId).toBe('u1');
  });

  it('TAP-06: só título e prazo bastam; os opcionais voltam null', async () => {
    const res = await criarTarefa('u1');
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ subjectId: null, dataPlanejada: null, duracaoEstimadaMin: null });
  });

  it('TAP-06: os campos opcionais aceitam null explícito', async () => {
    const res = await criarTarefa('u1', { subjectId: null, dataPlanejada: null, duracaoEstimadaMin: null });
    expect(res.status).toBe(201);
  });

  it('TAP-06: status enviado no corpo é ignorado, a tarefa nasce pendente', async () => {
    const res = await criarTarefa('u1', { status: 'concluida' });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('pendente');
  });

  it.each([
    ['título vazio', { titulo: '   ' }, 'Dados inválidos: titulo.'],
    ['título ausente', { titulo: undefined }, 'Dados inválidos: titulo.'],
    ['prazo ausente', { prazo: undefined }, 'Dados inválidos: prazo.'],
    ['prazo nulo', { prazo: null }, 'Dados inválidos: prazo.'],
    ['prazo que não é data', { prazo: 'amanhã' }, 'Dados inválidos: prazo.'],
    ['data planejada inválida', { dataPlanejada: '31/12/2026' }, 'Dados inválidos: dataPlanejada.'],
    ['duração zero', { duracaoEstimadaMin: 0 }, 'Dados inválidos: duracaoEstimadaMin.'],
    ['duração acima de 1.440', { duracaoEstimadaMin: 1441 }, 'Dados inválidos: duracaoEstimadaMin.'],
    ['duração fracionada', { duracaoEstimadaMin: 1.5 }, 'Dados inválidos: duracaoEstimadaMin.'],
    ['duração em texto', { duracaoEstimadaMin: '30' }, 'Dados inválidos: duracaoEstimadaMin.'],
    ['matéria que não é UUID', { subjectId: 'abc' }, 'Dados inválidos: subjectId.'],
  ])('TAP-07 (TAR-05): %s responde 400 com o nome do campo e não cria nada', async (_caso, parcial, mensagem) => {
    const res = await criarTarefa('u1', parcial);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'VALIDATION_ERROR', message: mensagem } });
    expect(await banco.prisma.task.count()).toBe(0);
  });

  it('TAP-07: o limite da duração é de 1 a 1.440 minutos, inclusive', async () => {
    expect((await criarTarefa('u1', { duracaoEstimadaMin: 1 })).status).toBe(201);
    expect((await criarTarefa('u1', { duracaoEstimadaMin: 1440 })).status).toBe(201);
  });

  it('TAP-07: a resposta de erro não repete o valor enviado', async () => {
    const res = await criarTarefa('u1', { prazo: 'valor-secreto-123' });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain('valor-secreto-123');
  });

  it('TAP-08 (TAR-08): data com fuso é gravada em UTC e devolvida em ISO terminada em Z', async () => {
    const res = await criarTarefa('u1', { prazo: PRAZO, dataPlanejada: '2026-12-09T09:30:00+02:00' });
    expect(res.body.prazo).toBe(PRAZO_UTC);
    expect(res.body.dataPlanejada).toBe('2026-12-09T07:30:00.000Z');

    const salva = await banco.prisma.task.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(salva.prazo?.toISOString()).toBe(PRAZO_UTC);
  });

  it('TAP-08: data sem fuso é recusada com 400, sem adivinhar o fuso', async () => {
    const res = await criarTarefa('u1', { prazo: '2026-12-10T21:00:00' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Dados inválidos: prazo.');
  });

  it('TAP-10 (TAR-13): matéria de outro usuário responde 404 NOT_FOUND e não cria a tarefa', async () => {
    const doOutro = await criarMateria('u1');
    const res = await criarTarefa('u2', { subjectId: doOutro });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(await banco.prisma.task.count()).toBe(0);
  });

  it('TAP-10: matéria inexistente também responde 404', async () => {
    const res = await criarTarefa('u1', { subjectId: randomUUID() });
    expect(res.status).toBe(404);
    expect(await banco.prisma.task.count()).toBe(0);
  });

  it('TAP-15: userId enviado no corpo é ignorado, o dono vem da sessão', async () => {
    const res = await criarTarefa('u1', { userId: 'u2' });
    expect(res.status).toBe(201);
    expect(res.body.userId).toBeUndefined();
    const salva = await banco.prisma.task.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(salva.userId).toBe('u1');
    expect((await como(app, 'u2').get(BASE)).body).toEqual([]);
  });
});

describe('tarefas: listar', () => {
  it('TAP-09: GET devolve só as tarefas do usuário, com os campos do contrato', async () => {
    const subjectId = await criarMateria('u1');
    await criarTarefa('u1', { titulo: 'minha', subjectId, duracaoEstimadaMin: 30 });
    await criarTarefa('u2', { titulo: 'do outro' });

    const res = await como(app, 'u1').get(BASE);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        id: expect.any(String),
        titulo: 'minha',
        subjectId,
        prazo: PRAZO_UTC,
        dataPlanejada: null,
        duracaoEstimadaMin: 30,
        status: 'pendente',
      },
    ]);
  });

  it('TAP-09: sem tarefas, GET devolve lista vazia', async () => {
    const res = await como(app, 'u1').get(BASE);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('TAP-09: ordena por prazo crescente; prazo igual mantém a ordem de criação', async () => {
    await criarTarefa('u1', { titulo: 'terceira', prazo: '2026-12-20T12:00:00Z' });
    await criarTarefa('u1', { titulo: 'primeira', prazo: '2026-12-01T12:00:00Z' });
    await criarTarefa('u1', { titulo: 'segunda A', prazo: '2026-12-10T12:00:00Z' });
    await criarTarefa('u1', { titulo: 'segunda B', prazo: '2026-12-10T12:00:00Z' });

    const res = await como(app, 'u1').get(BASE);
    expect(res.body.map((t: { titulo: string }) => t.titulo)).toEqual([
      'primeira',
      'segunda A',
      'segunda B',
      'terceira',
    ]);
  });

  it('TAP-09: tarefa sem prazo no banco (a API não grava, mas o banco permite) vai para o fim', async () => {
    await criarTarefa('u1', { titulo: 'com prazo' });
    await banco.prisma.task.create({ data: { userId: 'u1', titulo: 'sem prazo' } });

    const res = await como(app, 'u1').get(BASE);
    expect(res.body.map((t: { titulo: string }) => t.titulo)).toEqual(['com prazo', 'sem prazo']);
    expect(res.body[1].prazo).toBeNull();
  });
});

describe('tarefas: alterar', () => {
  const patch = (userId: string, id: string, corpo: Record<string, unknown>) =>
    como(app, userId).patch(`${BASE}/${id}`).send(corpo);

  it('TAP-11: PATCH altera só os campos enviados e devolve a tarefa atualizada', async () => {
    const subjectId = await criarMateria('u1');
    const criada = await criarTarefa('u1', { subjectId, duracaoEstimadaMin: 30 });

    const res = await patch('u1', criada.body.id, { titulo: '  Novo título  ' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...criada.body, titulo: 'Novo título' });
  });

  it('TAP-11: altera prazo e data planejada, devolvendo em UTC', async () => {
    const criada = await criarTarefa('u1');
    const res = await patch('u1', criada.body.id, {
      prazo: '2026-12-20T10:00:00-03:00',
      dataPlanejada: '2026-12-19T08:00:00Z',
    });
    expect(res.body.prazo).toBe('2026-12-20T13:00:00.000Z');
    expect(res.body.dataPlanejada).toBe('2026-12-19T08:00:00.000Z');
  });

  it('TAP-11: os opcionais aceitam null para limpar (matéria, data planejada e duração)', async () => {
    const subjectId = await criarMateria('u1');
    const criada = await criarTarefa('u1', {
      subjectId,
      dataPlanejada: '2026-12-09T12:00:00Z',
      duracaoEstimadaMin: 30,
    });
    const res = await patch('u1', criada.body.id, { subjectId: null, dataPlanejada: null, duracaoEstimadaMin: null });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ subjectId: null, dataPlanejada: null, duracaoEstimadaMin: null });
  });

  it('TAP-11: vincula a tarefa a uma matéria do próprio usuário', async () => {
    const subjectId = await criarMateria('u1');
    const criada = await criarTarefa('u1');
    const res = await patch('u1', criada.body.id, { subjectId });
    expect(res.status).toBe(200);
    expect(res.body.subjectId).toBe(subjectId);
  });

  it.each(['pendente', 'em_andamento', 'concluida'])(
    'TAP-12 (TAR-06): PATCH salva o status %s e o devolve',
    async (status) => {
      const criada = await criarTarefa('u1');
      const res = await patch('u1', criada.body.id, { status });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe(status);
      const salva = await banco.prisma.task.findUniqueOrThrow({ where: { id: criada.body.id } });
      expect(salva.status).toBe(status);
    },
  );

  it.each([
    ['corpo vazio', {}, 'Dados inválidos.'],
    ['só campos desconhecidos', { foo: 1 }, 'Dados inválidos.'],
    ['status fora da lista', { status: 'feita' }, 'Dados inválidos: status.'],
    ['prazo nulo', { prazo: null }, 'Dados inválidos: prazo.'],
    ['prazo inválido', { prazo: 'amanhã' }, 'Dados inválidos: prazo.'],
    ['título vazio', { titulo: '  ' }, 'Dados inválidos: titulo.'],
    ['duração fora do limite', { duracaoEstimadaMin: 1441 }, 'Dados inválidos: duracaoEstimadaMin.'],
    ['matéria que não é UUID', { subjectId: 'abc' }, 'Dados inválidos: subjectId.'],
  ])('TAP-13 (TAR-05): %s responde 400 e não altera nada', async (_caso, corpo, mensagem) => {
    const criada = await criarTarefa('u1');
    const res = await patch('u1', criada.body.id, corpo);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'VALIDATION_ERROR', message: mensagem } });
    const atual = await como(app, 'u1').get(BASE);
    expect(atual.body).toEqual([criada.body]);
  });

  it('TAP-13: id que não é UUID responde 400', async () => {
    const res = await patch('u1', 'abc', { titulo: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('id');
  });

  it('TAP-14 (TAR-04): tarefa de outro usuário responde 404 NOT_FOUND e continua intacta', async () => {
    const criada = await criarTarefa('u1', { titulo: 'só minha' });
    const res = await patch('u2', criada.body.id, { titulo: 'invadida', status: 'concluida' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect((await como(app, 'u1').get(BASE)).body).toEqual([criada.body]);
  });

  it('TAP-14: tarefa inexistente responde 404', async () => {
    const res = await patch('u1', randomUUID(), { titulo: 'x' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('TAP-10 (TAR-13): matéria de outro usuário no PATCH responde 404 e não altera nada', async () => {
    const doOutro = await criarMateria('u2');
    const criada = await criarTarefa('u1');
    const res = await patch('u1', criada.body.id, { subjectId: doOutro, titulo: 'mudou' });
    expect(res.status).toBe(404);
    expect((await como(app, 'u1').get(BASE)).body).toEqual([criada.body]);
  });

  it('TAP-15: userId enviado no PATCH é ignorado, o dono não muda', async () => {
    const criada = await criarTarefa('u1');
    const res = await patch('u1', criada.body.id, { titulo: 'novo', userId: 'u2' });
    expect(res.status).toBe(200);
    const salva = await banco.prisma.task.findUniqueOrThrow({ where: { id: criada.body.id } });
    expect(salva.userId).toBe('u1');
    expect((await como(app, 'u2').get(BASE)).body).toEqual([]);
  });
});

describe('rotas fora do escopo', () => {
  it('fora do escopo: DELETE /tasks/:id não existe e responde 404 de rota', async () => {
    const criada = await criarTarefa('u1');
    const res = await request(app).delete(`${BASE}/${criada.body.id}`).set('x-test-user-id', 'u1');
    expect(res.status).toBe(404);
    expect(await banco.prisma.task.count()).toBe(1);
  });
});
