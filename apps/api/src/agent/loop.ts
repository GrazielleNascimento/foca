import { AiUnavailableError } from '../lib/errors.js';
import type { Config } from '../lib/config.js';
import type { LlmMessage, LlmProvider } from '../providers/llm/types.js';
import { estimarCusto } from './runs/custo.js';
import type { AgentRunsRepository } from './runs/agent-runs.repository.js';
import type { ToolCallsRepository } from './runs/tool-calls.repository.js';
import { executeTool, serializarResultado, toDeclaration, type ToolContext } from './tools/index.js';
import {
  MENSAGEM_ERRO_TOOLS,
  MENSAGEM_FALHA,
  MENSAGEM_LIMITE_ITERACOES,
  MENSAGEM_TIMEOUT,
  type AgentContext,
  type AgentDefinition,
  type AgentInput,
  type AgentResult,
  type RunStatus,
} from './types.js';

/** Quantas tools seguidas podem falhar antes de a execução parar (parada 2). */
export const MAX_ERROS_SEGUIDOS = 3;

export interface LoopDeps {
  llm: LlmProvider;
  runs: AgentRunsRepository;
  toolCalls: ToolCallsRepository;
  config: Pick<Config, 'AGENT_TIMEOUT_MS' | 'AI_PRICE_INPUT_USD_PER_MTOK' | 'AI_PRICE_OUTPUT_USD_PER_MTOK'>;
}

function promptDeSistema(texto: string, agora: Date): string {
  const data = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(agora);
  return `${texto}\n\nData e hora atuais: ${data} (fuso America/Sao_Paulo).`;
}

/**
 * Loop genérico dos agentes (docs/agentes/visao-geral.md): o modelo decide, a tool executa, o
 * resultado volta ao modelo e o código decide quando parar. As paradas são:
 * 1. resposta final do modelo (completed);
 * 2. três erros de tool seguidos (tool_errors);
 * 3. tool de `stopOn` que deu certo (status da definição);
 * 4. limite de iterações (max_iterations);
 * e o timeout total (AGENT_TIMEOUT_MS), que termina como failed.
 *
 * A execução nunca fica em `running`: qualquer falha (provedor fora do ar, banco) finaliza como
 * failed e o erro é relançado para a rota responder (503 AI_UNAVAILABLE no caso do provedor).
 */
export async function runAgent(
  agent: AgentDefinition,
  input: AgentInput,
  ctx: AgentContext,
  deps: LoopDeps,
): Promise<AgentResult> {
  const { llm, runs, toolCalls, config } = deps;
  const agora = ctx.now ?? (() => new Date());

  const run = await runs.iniciar({
    userId: ctx.userId,
    agente: agent.name,
    mensagem: input.message,
    modelo: llm.model,
    versaoPrompt: agent.prompt.version,
  });

  const timeout = AbortSignal.timeout(config.AGENT_TIMEOUT_MS);
  const signal = ctx.signal ? AbortSignal.any([ctx.signal, timeout]) : timeout;
  const toolCtx: ToolContext = {
    userId: ctx.userId,
    runId: run.id,
    services: ctx.services,
    signal,
    logger: ctx.logger,
  };

  const encerrar = async (status: RunStatus, text: string, data?: unknown): Promise<AgentResult> => {
    const final = await runs.finalizar(ctx.userId, run.id, { status, resposta: text || null, finalizadoEm: agora() });
    const result: AgentResult = { runId: run.id, status, text, iterations: final.iteracoes };
    if (data !== undefined) result.data = data;
    return result;
  };
  const estourouTempo = () => timeout.aborted && !ctx.signal?.aborted;

  try {
    const messages: LlmMessage[] = [
      { role: 'system', content: promptDeSistema(agent.prompt.text, agora()) },
      { role: 'user', content: input.message },
    ];
    const declarations = agent.tools.map(toDeclaration);
    let errosSeguidos = 0;

    for (let iteracao = 1; iteracao <= agent.maxIterations; iteracao++) {
      if (estourouTempo()) return await encerrar('failed', MENSAGEM_TIMEOUT);

      const response = await llm.generate({ messages, tools: declarations, signal });
      await runs.somarUso(ctx.userId, run.id, {
        tokensEntrada: response.usage.inputTokens,
        tokensSaida: response.usage.outputTokens,
        latenciaMs: response.latencyMs,
        custoEstimadoUsd: estimarCusto(response.usage, {
          inputUsdPorMtok: config.AI_PRICE_INPUT_USD_PER_MTOK,
          outputUsdPorMtok: config.AI_PRICE_OUTPUT_USD_PER_MTOK,
        }),
      });

      if (response.toolCalls.length === 0) return await encerrar('completed', response.text); // parada 1

      messages.push(response.assistantMessage);
      for (const call of response.toolCalls) {
        const inicio = performance.now();
        const result = await executeTool(agent.tools, call, toolCtx);
        await toolCalls.registrar({
          userId: ctx.userId,
          runId: run.id,
          iteracao,
          tool: call.name,
          argumentos: call.args,
          resultado: result,
          duracaoMs: performance.now() - inicio,
        });
        messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content: serializarResultado(result) });

        if (estourouTempo()) return await encerrar('failed', MENSAGEM_TIMEOUT);

        errosSeguidos = result.ok ? 0 : errosSeguidos + 1;
        if (errosSeguidos >= MAX_ERROS_SEGUIDOS) return await encerrar('tool_errors', MENSAGEM_ERRO_TOOLS); // parada 2

        const parada = agent.stopOn?.find((s) => s.tool === call.name);
        if (parada && result.ok) return await encerrar(parada.status, response.text, result.data); // parada 3
      }
    }
    return await encerrar('max_iterations', MENSAGEM_LIMITE_ITERACOES); // parada 4
  } catch (erro) {
    if (erro instanceof AiUnavailableError && estourouTempo()) return await encerrar('failed', MENSAGEM_TIMEOUT);
    // Nunca deixa a execução em `running`. Se nem isso der (banco fora), o erro original segue.
    await encerrar('failed', MENSAGEM_FALHA).catch((falha: unknown) => {
      ctx.logger?.error({ err: falha, runId: run.id }, 'não foi possível finalizar a execução do agente');
    });
    throw erro;
  }
}
