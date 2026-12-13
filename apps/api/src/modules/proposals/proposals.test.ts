import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { testarIsolamentoEntreUsuarios } from '../../test/autorizacao.js';
import { buildTestApp, como } from '../../test/helpers.js';
import { ProposalsRepository } from './proposals.repository.js';
import type { ItemSalvo, PropostaInput } from './proposals.schemas.js';
import { ProposalsService } from './proposals.service.js';

const BASE = '/api/v1/agent/proposals';
/** 14/12/2026, 12:00 em Brasília. */
const AGORA = new Date('2026-12-14T15:00:00Z');
const ID_INEXISTENTE = '00000000-0000-4000-8000-000000000000';

let banco: BancoDeTeste;
let app: ReturnType<typeof buildTestApp>['app'];
let service: ProposalsService;

beforeAll(async () => {
  banco = await criarBancoDeTeste();
}, 60_000);

beforeEach(async () => {
  await banco.limpar();
  app = buildTestApp({}, banco.prisma).app;
  service = new ProposalsService(new ProposalsRepository(banco.prisma), { maxMinutosPorDia: 240, now: () => AGORA });
});

afterAll(async () => {
  await banco.fechar();
});

async function criarRun(userId: string) {
  return banco.prisma.agentRun.create({
    data: { userId, agente: 'planejador', mensagem: 'x', modelo: 'fake', versaoPrompt: 'v1' },
    select: { id: true },
  });
}
const criarTarefa = (userId: string, dados: Record<string, unknown> = {}) =>
  banco.prisma.task.create({ data: { userId, titulo: 'Capítulo 3', ...dados } as never, select: { id: true } });

/** Semeia uma proposta pendente direto no banco (as rotas só confirmam e rejeitam). */
async function semearProposta(
  userId: string,
  itens: ItemSalvo[],
  status: 'pendente' | 'aplicada' | 'rejeitada' = 'pendente',
) {
  const run = await criarRun(userId);
  return banco.prisma.planProposal.create({
    data: { userId, runId: run.id, explicacao: 'Plano de revisão', itens: itens as never, status },
    select: { id: true },
  });
}
const itemCriar = (extra: Partial<ItemSalvo> = {}): ItemSalvo => ({
  acao: 'criar',
  titulo: 'Revisar redes',
  dataPlanejada: '2026-12-16',
  duracaoMin: 60,
  ...extra,
});

const proposta = (itens: PropostaInput['itens']): PropostaInput => ({ explicacao: 'Porque sim', itens });
const tarefasDe = (userId: string) => banco.prisma.task.findMany({ where: { userId }, orderBy: { criadaEm: 'asc' } });

describe('propostas: confirmar aplica', () => {
  it('AGE-04: confirmar cria as tarefas novas e reagenda as existentes, e marca a proposta como aplicada', async () => {
    await banco.prisma.subject.create({ data: { userId: 'u1', nome: 'Redes' } });
    const existente = await criarTarefa('u1', {
      dataPlanejada: new Date('2026-12-15T03:00:00Z'),
      duracaoEstimadaMin: 30,
    });
    const p = await semearProposta('u1', [
      itemCriar({ materia: 'Redes' }),
      { acao: 'reagendar', tarefaId: existente.id, dataPlanejada: '2026-12-18', duracaoMin: 90 },
    ]);

    const res = await como(app, 'u1').post(`${BASE}/${p.id}/confirm`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: p.id, status: 'aplicada', criadas: 1, reagendadas: 1 });
    const tarefas = await tarefasDe('u1');
    expect(tarefas).toHaveLength(2);
    const reagendada = tarefas.find((t) => t.id === existente.id);
    expect(reagendada?.dataPlanejada?.toISOString()).toBe('2026-12-18T03:00:00.000Z');
    expect(reagendada?.duracaoEstimadaMin).toBe(90);
    const nova = tarefas.find((t) => t.titulo === 'Revisar redes');
    expect(nova).toMatchObject({ duracaoEstimadaMin: 60, status: 'pendente', prazo: null });
    expect(nova?.subjectId).not.toBeNull();
    expect(nova?.dataPlanejada?.toISOString()).toBe('2026-12-16T03:00:00.000Z');
    const salva = await banco.prisma.planProposal.findUniqueOrThrow({ where: { id: p.id } });
    expect(salva.status).toBe('aplicada');
    expect(salva.decididaEm).not.toBeNull();
  });

  it('AGE-04: confirmar de novo responde 409 e não cria nada em dobro', async () => {
    const p = await semearProposta('u1', [itemCriar()]);
    await como(app, 'u1').post(`${BASE}/${p.id}/confirm`);

    const segunda = await como(app, 'u1').post(`${BASE}/${p.id}/confirm`);

    expect(segunda.status).toBe(409);
    expect(segunda.body.error.code).toBe('CONFLICT');
    expect(await tarefasDe('u1')).toHaveLength(1);
  });

  it('AGE-04: se uma tarefa foi concluída depois da proposta, confirmar responde 409 e desfaz tudo', async () => {
    const existente = await criarTarefa('u1');
    const p = await semearProposta('u1', [
      itemCriar(),
      { acao: 'reagendar', tarefaId: existente.id, dataPlanejada: '2026-12-18', duracaoMin: 30 },
    ]);
    await banco.prisma.task.update({ where: { id: existente.id }, data: { status: 'concluida' } });

    const res = await como(app, 'u1').post(`${BASE}/${p.id}/confirm`);

    expect(res.status).toBe(409);
    expect(await tarefasDe('u1')).toHaveLength(1); // a tarefa nova não ficou
    const salva = await banco.prisma.planProposal.findUniqueOrThrow({ where: { id: p.id } });
    expect(salva.status).toBe('pendente'); // continua pendente
  });
});

describe('propostas: rejeitar não muda nada', () => {
  it('AGE-04: rejeitar marca como rejeitada e não cria nem altera tarefas', async () => {
    const existente = await criarTarefa('u1', { dataPlanejada: new Date('2026-12-15T03:00:00Z') });
    const p = await semearProposta('u1', [
      itemCriar(),
      { acao: 'reagendar', tarefaId: existente.id, dataPlanejada: '2026-12-18', duracaoMin: 30 },
    ]);

    const res = await como(app, 'u1').post(`${BASE}/${p.id}/reject`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: p.id, status: 'rejeitada' });
    const tarefas = await tarefasDe('u1');
    expect(tarefas).toHaveLength(1);
    expect(tarefas[0]?.dataPlanejada?.toISOString()).toBe('2026-12-15T03:00:00.000Z');
    expect((await banco.prisma.planProposal.findUniqueOrThrow({ where: { id: p.id } })).status).toBe('rejeitada');
  });

  it('AGE-04: proposta rejeitada não pode mais ser confirmada (409)', async () => {
    const p = await semearProposta('u1', [itemCriar()]);
    await como(app, 'u1').post(`${BASE}/${p.id}/reject`);

    const res = await como(app, 'u1').post(`${BASE}/${p.id}/confirm`);

    expect(res.status).toBe(409);
    expect(await tarefasDe('u1')).toHaveLength(0);
  });
});

describe('propostas: autorização e validação', () => {
  it('AGE-12: confirmar ou rejeitar proposta de outra pessoa responde 404 e não muda nada', async () => {
    const p = await semearProposta('u1', [itemCriar()]);

    for (const acao of ['confirm', 'reject']) {
      const res = await como(app, 'u2').post(`${BASE}/${p.id}/${acao}`);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
    expect(await tarefasDe('u1')).toHaveLength(0);
    expect(await tarefasDe('u2')).toHaveLength(0);
    expect((await banco.prisma.planProposal.findUniqueOrThrow({ where: { id: p.id } })).status).toBe('pendente');
  });

  it('AGE-04: id que não é UUID responde 400, e id que não existe responde 404', async () => {
    expect((await como(app, 'u1').post(`${BASE}/abc/confirm`)).status).toBe(400);
    expect((await como(app, 'u1').post(`${BASE}/${ID_INEXISTENTE}/reject`)).status).toBe(404);
  });

  it('AGE-04: sem sessão, as três rotas respondem 401', async () => {
    const { default: request } = await import('supertest');
    for (const [metodo, caminho] of [
      ['get', `${BASE}/${ID_INEXISTENTE}`],
      ['post', `${BASE}/${ID_INEXISTENTE}/confirm`],
      ['post', `${BASE}/${ID_INEXISTENTE}/reject`],
    ] as const) {
      expect((await request(app)[metodo](caminho)).status).toBe(401);
    }
  });
});

describe('propostas: criar (service) recusa planos inválidos', () => {
  const recusa = async (itens: PropostaInput['itens'], trecho: string, userId = 'u1') => {
    const run = await criarRun(userId);
    await expect(service.criar(userId, run.id, proposta(itens))).rejects.toThrow(trecho);
    expect(await banco.prisma.planProposal.count()).toBe(0);
  };
  const novo = (extra: Partial<PropostaInput['itens'][number]> = {}): PropostaInput['itens'][number] => ({
    acao: 'criar',
    titulo: 'Estudar',
    dataPlanejada: '2026-12-15',
    duracaoMin: 60,
    ...extra,
  });

  it('AGE-14: salva uma proposta pendente com o que o cartão precisa e não altera nenhuma tarefa', async () => {
    const existente = await criarTarefa('u1', { dataPlanejada: new Date('2026-12-15T03:00:00Z') });
    const run = await criarRun('u1');

    const criada = await service.criar(
      'u1',
      run.id,
      proposta([novo(), { acao: 'reagendar', tarefaId: existente.id, dataPlanejada: '2026-12-17', duracaoMin: 45 }]),
    );

    expect(criada.status).toBe('pendente');
    const salva = await service.buscar('u1', criada.propostaId);
    expect(salva.itens[1]).toMatchObject({ titulo: 'Capítulo 3', dataAnterior: '2026-12-15T03:00:00.000Z' });
    const tarefas = await tarefasDe('u1');
    expect(tarefas).toHaveLength(1);
    expect(tarefas[0]?.dataPlanejada?.toISOString()).toBe('2026-12-15T03:00:00.000Z');
  });

  it('AGE-14: hoje (em Brasília) vale, ontem não', async () => {
    const run = await criarRun('u1');
    await expect(service.criar('u1', run.id, proposta([novo({ dataPlanejada: '2026-12-14' })]))).resolves.toBeDefined();
    await expect(service.criar('u1', run.id, proposta([novo({ dataPlanejada: '2026-12-13' })]))).rejects.toThrow(
      'já passou',
    );
    expect(await banco.prisma.planProposal.count()).toBe(1); // só a de hoje
  });

  it('AGE-14: recusa mais de 20 itens', async () => {
    await recusa(
      Array.from({ length: 21 }, () => novo({ duracaoMin: 5 })),
      '1 a 20 itens',
    );
  });

  it('AGE-14: recusa reagendar tarefa concluída', async () => {
    const feita = await criarTarefa('u1', { status: 'concluida' });
    await recusa([{ acao: 'reagendar', tarefaId: feita.id, dataPlanejada: '2026-12-16', duracaoMin: 30 }], 'concluída');
  });

  it('AGE-14: recusa um dia acima do limite de horas, somando os itens do mesmo dia', async () => {
    await recusa([novo({ duracaoMin: 150 }), novo({ duracaoMin: 100 })], 'acima do limite de 240 min');
  });

  it('AGE-14: aceita exatamente o limite do dia', async () => {
    const run = await criarRun('u1');
    await expect(
      service.criar('u1', run.id, proposta([novo({ duracaoMin: 120 }), novo({ duracaoMin: 120 })])),
    ).resolves.toBeDefined();
  });

  it('AGE-14: criar sem título, reagendar sem tarefaId, tarefa repetida e matéria inexistente são recusados', async () => {
    const t = await criarTarefa('u1');
    await recusa([novo({ titulo: undefined })], 'precisa de `titulo`');
    await recusa([{ acao: 'reagendar', dataPlanejada: '2026-12-16', duracaoMin: 30 }], 'precisa de `tarefaId`');
    await recusa(
      [
        { acao: 'reagendar', tarefaId: t.id, dataPlanejada: '2026-12-16', duracaoMin: 30 },
        { acao: 'reagendar', tarefaId: t.id, dataPlanejada: '2026-12-17', duracaoMin: 30 },
      ],
      'mais de uma vez',
    );
    await recusa([novo({ materia: 'Inexistente' })], 'não existe');
  });

  it('AGE-12: reagendar tarefa de outra pessoa responde "não encontrada" e não cria proposta', async () => {
    const dela = await criarTarefa('u2');
    await recusa(
      [{ acao: 'reagendar', tarefaId: dela.id, dataPlanejada: '2026-12-16', duracaoMin: 30 }],
      'não encontrada',
    );
  });

  it('AGE-12: a matéria de outra pessoa não vale', async () => {
    await banco.prisma.subject.create({ data: { userId: 'u2', nome: 'Segredo' } });
    await recusa([novo({ materia: 'Segredo' })], 'não existe');
  });
});

testarIsolamentoEntreUsuarios({
  id: 'AGE-12',
  recurso: 'proposta',
  // Não há rota de criação (a tool propor_plano cria): semeia no banco como a dona (u1).
  criar: async () => ({ status: 201, body: { id: (await semearProposta('u1', [itemCriar()])).id } }),
  caminhoDoRecurso: (id) => `${BASE}/${id}`,
  get app() {
    return app;
  },
});
