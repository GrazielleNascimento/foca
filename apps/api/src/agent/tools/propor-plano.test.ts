import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ProposalsRepository } from '../../modules/proposals/proposals.repository.js';
import { ProposalsService } from '../../modules/proposals/proposals.service.js';
import { FakeLlmProvider, step } from '../../providers/llm/fake.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { runAgent } from '../loop.js';
import { AgentRunsRepository, ToolCallsRepository } from '../runs/index.js';
import type { AgentDefinition } from '../types.js';
import { executeTool, type ToolContext } from './define-tool.js';
import { proporPlano } from './propor-plano.js';

const AGORA = new Date('2026-12-14T15:00:00Z');
const ITEM = { acao: 'criar', titulo: 'Revisar redes', dataPlanejada: '2026-12-16', duracaoMin: 60 };

let banco: BancoDeTeste;
let ctxDoU1: ToolContext;
let service: ProposalsService;

beforeAll(async () => {
  banco = await criarBancoDeTeste();
  service = new ProposalsService(new ProposalsRepository(banco.prisma), { maxMinutosPorDia: 240, now: () => AGORA });
}, 60_000);
beforeEach(async () => {
  await banco.limpar();
  ctxDoU1 = { userId: 'u1', services: { proposals: service } };
});
afterAll(() => banco.fechar());

const criarRun = (userId: string) =>
  banco.prisma.agentRun.create({
    data: { userId, agente: 'planejador', mensagem: 'x', modelo: 'fake', versaoPrompt: 'v1' },
    select: { id: true },
  });

describe('propor_plano', () => {
  it('AGE-02: salva uma proposta pendente, devolve o id e não altera nenhuma tarefa', async () => {
    const run = await criarRun('u1');

    const r = await executeTool(
      [proporPlano],
      { name: 'propor_plano', args: { explicacao: 'Revisão', itens: [ITEM] } },
      { ...ctxDoU1, runId: run.id },
    );

    expect(r.ok).toBe(true);
    const { propostaId } = (r as { data: { propostaId: string } }).data;
    const salva = await banco.prisma.planProposal.findUniqueOrThrow({ where: { id: propostaId } });
    expect(salva).toMatchObject({ userId: 'u1', runId: run.id, status: 'pendente' });
    expect(await banco.prisma.task.count()).toBe(0);
  });

  it('AGE-12: o userId vem do contexto; um userId nos argumentos é ignorado', async () => {
    const run = await criarRun('u1');
    await executeTool(
      [proporPlano],
      { name: 'propor_plano', args: { explicacao: 'x', itens: [ITEM], userId: 'u2' } },
      { ...ctxDoU1, runId: run.id },
    );
    expect(await banco.prisma.planProposal.count({ where: { userId: 'u2' } })).toBe(0);
    expect(await banco.prisma.planProposal.count({ where: { userId: 'u1' } })).toBe(1);
  });

  it('AGE-07: plano inválido volta ao modelo como erro da tool, sem lançar', async () => {
    const run = await criarRun('u1');
    const r = await executeTool(
      [proporPlano],
      { name: 'propor_plano', args: { explicacao: 'x', itens: [{ ...ITEM, dataPlanejada: '2026-12-01' }] } },
      { ...ctxDoU1, runId: run.id },
    );
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    expect(await banco.prisma.planProposal.count()).toBe(0);
  });

  it('AGE-14: argumentos fora do schema (0 itens, 21 itens, duração 0) viram VALIDATION_ERROR', async () => {
    const run = await criarRun('u1');
    const ctx = { ...ctxDoU1, runId: run.id };
    for (const itens of [[], Array.from({ length: 21 }, () => ITEM), [{ ...ITEM, duracaoMin: 0 }]]) {
      const r = await executeTool([proporPlano], { name: 'propor_plano', args: { explicacao: 'x', itens } }, ctx);
      expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    }
  });

  it('AGE-07: sem runId (erro de montagem) devolve INTERNAL_ERROR genérico, sem detalhe', async () => {
    const r = await executeTool(
      [proporPlano],
      { name: 'propor_plano', args: { explicacao: 'x', itens: [ITEM] } },
      ctxDoU1,
    );
    expect(r).toMatchObject({ ok: false, error: { code: 'INTERNAL_ERROR' } });
    expect(JSON.stringify(r)).not.toContain('runId');
  });
});

describe('propor_plano no loop (checkpoint humano)', () => {
  it('AGE-04: com stopOn, a execução termina em awaiting_confirmation e nenhuma tarefa muda até confirmar', async () => {
    const llm = new FakeLlmProvider([
      step.toolCalls({ name: 'propor_plano', args: { explicacao: 'Revisão', itens: [ITEM] } }),
      step.text('nunca chega aqui'),
    ]);
    const planejador: AgentDefinition = {
      name: 'planejador',
      prompt: { version: 'teste', text: 'Você planeja estudos.' },
      tools: [proporPlano],
      maxIterations: 4,
      stopOn: [{ tool: 'propor_plano', status: 'awaiting_confirmation' }],
    };

    const r = await runAgent(
      planejador,
      { message: 'monta um plano' },
      { userId: 'u1', services: { proposals: service }, now: () => AGORA },
      {
        llm,
        runs: new AgentRunsRepository(banco.prisma),
        toolCalls: new ToolCallsRepository(banco.prisma),
        config: { AGENT_TIMEOUT_MS: 5000, AI_PRICE_INPUT_USD_PER_MTOK: 0, AI_PRICE_OUTPUT_USD_PER_MTOK: 0 },
      },
    );

    expect(r.status).toBe('awaiting_confirmation');
    const { propostaId } = r.data as { propostaId: string };
    const proposta = await banco.prisma.planProposal.findUniqueOrThrow({ where: { id: propostaId } });
    expect(proposta).toMatchObject({ runId: r.runId, status: 'pendente' });
    expect(await banco.prisma.task.count()).toBe(0);
    expect(llm.pending).toBe(1);
  });
});
