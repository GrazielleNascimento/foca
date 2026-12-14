import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AiUnavailableError, NotFoundError } from '../lib/errors.js';
import { FakeLlmProvider, step } from '../providers/llm/fake.js';
import type { GenerateParams, LlmResponse } from '../providers/llm/types.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../test/banco.js';
import { runAgent, type LoopDeps } from './loop.js';
import { AgentRunsRepository, ToolCallsRepository } from './runs/index.js';
import { defineTool } from './tools/index.js';
import {
  MENSAGEM_ERRO_TOOLS,
  MENSAGEM_LIMITE_ITERACOES,
  MENSAGEM_TIMEOUT,
  type AgentContext,
  type AgentDefinition,
} from './types.js';

let banco: BancoDeTeste;
let runs: AgentRunsRepository;
let toolCalls: ToolCallsRepository;

beforeAll(async () => {
  banco = await criarBancoDeTeste();
  runs = new AgentRunsRepository(banco.prisma);
  toolCalls = new ToolCallsRepository(banco.prisma);
}, 60_000);
afterAll(() => banco.fechar());
beforeEach(() => banco.limpar());

const ok = defineTool({
  name: 'consultar',
  description: 'Consulta algo. Não altera nada.',
  parameters: z.object({ q: z.string().optional() }),
  execute: (args) => ({ achou: args.q ?? 'tudo' }),
});
const quebra = defineTool({
  name: 'quebra',
  description: 'Sempre falha. Não altera nada.',
  parameters: z.object({}),
  execute: () => {
    throw new Error('detalhe interno secreto');
  },
});
const alheia = defineTool({
  name: 'alheia',
  description: 'Busca um recurso de outra pessoa. Não altera nada.',
  parameters: z.object({ id: z.string() }),
  execute: () => {
    throw new NotFoundError();
  },
});
const propor = defineTool({
  name: 'propor',
  description: 'Salva uma proposta pendente.',
  parameters: z.object({}),
  execute: () => ({ propostaId: 'p1' }),
});

function agente(parcial: Partial<AgentDefinition> = {}): AgentDefinition {
  return {
    name: 'planejador',
    prompt: { version: 'v7', text: 'Você é um agente de teste.' },
    tools: [ok, quebra, alheia, propor],
    maxIterations: 6,
    ...parcial,
  };
}

const ctx: AgentContext = { userId: 'u1', services: {} };

function deps(llm: FakeLlmProvider | LoopDeps['llm'], config: Partial<LoopDeps['config']> = {}): LoopDeps {
  return {
    llm,
    runs,
    toolCalls,
    config: { AGENT_TIMEOUT_MS: 5000, AI_PRICE_INPUT_USD_PER_MTOK: 0, AI_PRICE_OUTPUT_USD_PER_MTOK: 0, ...config },
  };
}

describe('runAgent: paradas', () => {
  it('AGE-09: resposta final encerra como completed e guarda o texto', async () => {
    const llm = new FakeLlmProvider([step.text('Tudo certo')], 'fake-modelo');
    const r = await runAgent(agente(), { message: 'oi' }, ctx, deps(llm));
    expect(r).toMatchObject({ status: 'completed', text: 'Tudo certo', iterations: 1 });
    const run = await runs.buscar('u1', r.runId);
    expect(run).toMatchObject({ status: 'completed', resposta: 'Tudo certo', mensagem: 'oi', agente: 'planejador' });
    expect(run?.finalizadoEm).not.toBeNull();
  });

  it('AGE-07: erro de tool volta ao modelo, que se recupera, sem vazar o detalhe', async () => {
    const llm = new FakeLlmProvider([step.toolCalls('quebra'), step.text('Expliquei o problema')]);
    const r = await runAgent(agente(), { message: 'x' }, ctx, deps(llm));
    expect(r.status).toBe('completed');
    const mensagemTool = llm.calls[1]?.params.messages.at(-1);
    expect(mensagemTool).toMatchObject({ role: 'tool', name: 'quebra' });
    expect(JSON.stringify(mensagemTool)).toContain('INTERNAL_ERROR');
    expect(JSON.stringify(mensagemTool)).not.toContain('detalhe interno secreto');
    const run = await runs.buscar('u1', r.runId);
    expect(run?.toolCalls[0]?.erro).toMatchObject({ code: 'INTERNAL_ERROR' });
  });

  it('CON-07: tool desconhecida também volta como erro e a execução continua', async () => {
    const llm = new FakeLlmProvider([step.toolCalls('nao_existe'), step.text('ok')]);
    const r = await runAgent(agente({ name: 'conteudos' }), { message: 'x' }, ctx, deps(llm));
    expect(r.status).toBe('completed');
    expect(JSON.stringify(llm.calls[1]?.params.messages.at(-1))).toContain('TOOL_NOT_FOUND');
  });

  it('AGE-07: três erros seguidos encerram como tool_errors', async () => {
    const llm = new FakeLlmProvider([step.toolCalls('quebra'), step.toolCalls('quebra'), step.toolCalls('quebra')]);
    const r = await runAgent(agente(), { message: 'x' }, ctx, deps(llm));
    expect(r).toMatchObject({ status: 'tool_errors', text: MENSAGEM_ERRO_TOOLS });
    expect(llm.pending).toBe(0);
    expect((await runs.buscar('u1', r.runId))?.toolCalls).toHaveLength(3);
  });

  it('AGE-07: um sucesso no meio zera a contagem de erros seguidos', async () => {
    const llm = new FakeLlmProvider([
      step.toolCalls('quebra'),
      step.toolCalls('quebra'),
      step.toolCalls('consultar'),
      step.toolCalls('quebra'),
      step.toolCalls('quebra'),
      step.text('fim'),
    ]);
    const r = await runAgent(agente({ maxIterations: 8 }), { message: 'x' }, ctx, deps(llm));
    expect(r.status).toBe('completed');
  });

  it('AGE-08: limite de iterações encerra como max_iterations com a mensagem', async () => {
    const llm = new FakeLlmProvider(Array.from({ length: 10 }, () => step.toolCalls('consultar')));
    const r = await runAgent(agente({ maxIterations: 3 }), { message: 'x' }, ctx, deps(llm));
    expect(r).toMatchObject({ status: 'max_iterations', text: MENSAGEM_LIMITE_ITERACOES, iterations: 3 });
    expect(llm.calls).toHaveLength(3);
  });

  it('CON-08: o limite vale também para o agente de conteúdos', async () => {
    const llm = new FakeLlmProvider(Array.from({ length: 10 }, () => step.toolCalls('consultar')));
    const r = await runAgent(agente({ name: 'conteudos', maxIterations: 2 }), { message: 'x' }, ctx, deps(llm));
    expect(r.status).toBe('max_iterations');
    expect((await runs.buscar('u1', r.runId))?.status).toBe('max_iterations');
  });

  it('AGE-05: stopOn bem-sucedido encerra com o status da definição e devolve os dados', async () => {
    const llm = new FakeLlmProvider([step.toolCalls('propor'), step.text('nunca chega aqui')]);
    const def = agente({ stopOn: [{ tool: 'propor', status: 'awaiting_confirmation' }] });
    const r = await runAgent(def, { message: 'x' }, ctx, deps(llm));
    expect(r).toMatchObject({ status: 'awaiting_confirmation', data: { propostaId: 'p1' } });
    expect(llm.pending).toBe(1);
  });

  it('AGE-05: stopOn com a tool falhando não encerra', async () => {
    const falha = defineTool({
      name: 'propor',
      description: 'Falha. Não altera nada.',
      parameters: z.object({}),
      execute: () => {
        throw new NotFoundError();
      },
    });
    const llm = new FakeLlmProvider([step.toolCalls('propor'), step.text('desisti')]);
    const def = agente({ tools: [falha], stopOn: [{ tool: 'propor', status: 'awaiting_confirmation' }] });
    expect((await runAgent(def, { message: 'x' }, ctx, deps(llm))).status).toBe('completed');
  });

  it('AGE-12: id de outro usuário volta como NOT_FOUND e o modelo segue', async () => {
    const llm = new FakeLlmProvider([step.toolCalls({ name: 'alheia', args: { id: 'x' } }), step.text('não achei')]);
    const r = await runAgent(agente(), { message: 'x' }, ctx, deps(llm));
    expect(r.status).toBe('completed');
    expect((await runs.buscar('u1', r.runId))?.toolCalls[0]?.erro).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('runAgent: falhas', () => {
  it('AGE-11: provedor indisponível finaliza como failed e relança AiUnavailableError', async () => {
    const llm = new FakeLlmProvider([step.error()]);
    await expect(runAgent(agente(), { message: 'x' }, ctx, deps(llm))).rejects.toBeInstanceOf(AiUnavailableError);
    const [run] = await banco.prisma.agentRun.findMany();
    expect(run).toMatchObject({ status: 'failed' });
    expect(run?.finalizadoEm).not.toBeNull();
  });

  it('AGE-08: timeout total encerra como failed com a mensagem de timeout', async () => {
    const lento = {
      name: 'lento',
      model: 'lento',
      generateStructured: () => Promise.reject(new Error('não usado')),
      generate: (p: GenerateParams) =>
        new Promise<LlmResponse>((_, rejeita) => {
          p.signal?.addEventListener('abort', () =>
            rejeita(new AiUnavailableError(undefined, { cause: p.signal?.reason })),
          );
        }),
    };
    const r = await runAgent(agente(), { message: 'x' }, ctx, deps(lento, { AGENT_TIMEOUT_MS: 30 }));
    expect(r).toMatchObject({ status: 'failed', text: MENSAGEM_TIMEOUT });
  });

  it('AGE-08: cancelamento externo não é timeout: finaliza failed e relança', async () => {
    const parar = new AbortController();
    parar.abort();
    const llm = new FakeLlmProvider([step.text('x')]);
    await expect(
      runAgent(agente(), { message: 'x' }, { ...ctx, signal: parar.signal }, deps(llm)),
    ).rejects.toBeInstanceOf(AiUnavailableError);
    expect((await banco.prisma.agentRun.findMany())[0]?.status).toBe('failed');
  });
});

describe('runAgent: registro', () => {
  it('AGE-09: grava tokens, latência, custo, modelo, versão do prompt e cada tool call', async () => {
    const llm = new FakeLlmProvider(
      [
        step.toolCalls({ name: 'consultar', args: { q: 'prova' } }),
        step.toolCalls('quebra'),
        step.text('Resposta final'),
      ],
      'modelo-x',
    );
    const r = await runAgent(
      agente(),
      { message: 'planeje' },
      ctx,
      deps(llm, { AI_PRICE_INPUT_USD_PER_MTOK: 1000, AI_PRICE_OUTPUT_USD_PER_MTOK: 1000 }),
    );
    const run = await runs.buscar('u1', r.runId);
    expect(run).toMatchObject({ modelo: 'modelo-x', versaoPrompt: 'v7', iteracoes: 3, status: 'completed' });
    expect(run!.tokensEntrada).toBeGreaterThan(0);
    expect(run!.tokensSaida).toBeGreaterThan(0);
    expect(Number(run!.custoEstimadoUsd)).toBeGreaterThan(0);
    expect(run!.toolCalls.map((t) => [t.iteracao, t.tool])).toEqual([
      [1, 'consultar'],
      [2, 'quebra'],
    ]);
    const [certa, errada] = run!.toolCalls;
    expect(certa).toMatchObject({
      userId: 'u1',
      argumentos: { q: 'prova' },
      resultado: { achou: 'prova' },
      erro: null,
    });
    expect(errada).toMatchObject({ resultado: null, erro: { code: 'INTERNAL_ERROR' } });
    expect(certa!.duracaoMs).toBeGreaterThanOrEqual(0);
  });

  it('CON-09: o prompt de sistema leva a data atual no fuso de São Paulo', async () => {
    const llm = new FakeLlmProvider([step.text('ok')]);
    await runAgent(agente(), { message: 'x' }, { ...ctx, now: () => new Date('2026-12-11T15:00:00Z') }, deps(llm));
    const sistema = llm.calls[0]?.params.messages[0];
    expect(sistema?.content).toContain('Você é um agente de teste.');
    expect(sistema?.content).toMatch(/11 de dezembro de 2026/);
    expect(sistema?.content).toContain('America/Sao_Paulo');
  });

  it('AGE-12: buscar respeita o userId e o loop usa o usuário da sessão nas tools', async () => {
    const ver = vi.fn();
    const espia = defineTool({
      name: 'espia',
      description: 'Espia o contexto. Não altera nada.',
      parameters: z.object({}),
      execute: (_a, c) => ver(c.userId),
    });
    const llm = new FakeLlmProvider([step.toolCalls({ name: 'espia', args: { userId: 'u2' } }), step.text('ok')]);
    const r = await runAgent(agente({ tools: [espia] }), { message: 'x' }, ctx, deps(llm));
    expect(ver).toHaveBeenCalledWith('u1');
    expect(await runs.buscar('u2', r.runId)).toBeNull();
  });
});

describe('retenção', () => {
  it('AGE-09: apagarAntigas remove execuções com mais de 30 dias e seus tool calls', async () => {
    const llm = new FakeLlmProvider([step.toolCalls('consultar'), step.text('a'), step.text('b')]);
    const velha = await runAgent(agente(), { message: 'velha' }, ctx, deps(llm));
    const nova = await runAgent(agente(), { message: 'nova' }, ctx, deps(llm));
    await banco.prisma.agentRun.update({
      where: { id: velha.runId },
      data: { criadoEm: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) },
    });

    expect(await runs.apagarAntigas(30)).toBe(1);
    expect(await runs.buscar('u1', velha.runId)).toBeNull();
    expect(await banco.prisma.toolCall.count({ where: { runId: velha.runId } })).toBe(0);
    expect(await runs.buscar('u1', nova.runId)).not.toBeNull();
  });
});
