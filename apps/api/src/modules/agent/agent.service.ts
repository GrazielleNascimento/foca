import { runAgent, type LoopDeps } from '../../agent/loop.js';
import { criarConteudos } from '../../agent/definitions/conteudos.js';
import { criarPlanejador } from '../../agent/definitions/planejador.js';
import type { AgentRunsRepository, ToolCallsRepository } from '../../agent/runs/index.js';
import type {
  AudiosParaTools,
  FocoParaTools,
  MateriaisParaTools,
  ResumosParaTools,
  TarefasParaTools,
} from '../../agent/tools/index.js';
import type { AgentDefinition, AgentResult } from '../../agent/types.js';
import type { Tool, ToolServices } from '../../agent/tools/index.js';
import type { Config } from '../../lib/config.js';
import { AiUnavailableError, NotFoundError } from '../../lib/errors.js';
import type { Logger } from '../../lib/logger.js';
import type { LlmProvider } from '../../providers/llm/index.js';
import type { FocusService } from '../focus/focus.service.js';
import type { ProposalsService } from '../proposals/proposals.service.js';
import type { UsageGate } from '../usage/usage.service.js';
import type { ArtefatoCriado, ExecucaoVisivel, RespostaDaExecucao } from './agent.schemas.js';

export interface AgentServiceDeps {
  /** Sem ele, a execução responde 503 AI_UNAVAILABLE sem consumir o limite diário. */
  llm?: LlmProvider | undefined;
  usage: UsageGate;
  runs: AgentRunsRepository;
  toolCalls: ToolCallsRepository;
  tasks: TarefasParaTools;
  focus: Pick<FocusService, 'resumirPorDia'>;
  proposals: ProposalsService;
  /** Services do Agente de Conteúdos: os mesmos das rotas de materiais, resumos e áudio. */
  materials: MateriaisParaTools;
  summaries: ResumosParaTools;
  audios: AudiosParaTools;
  config: Pick<
    Config,
    | 'PLANNER_MAX_ITERATIONS'
    | 'CONTENT_MAX_ITERATIONS'
    | 'AGENT_TIMEOUT_MS'
    | 'AI_PRICE_INPUT_USD_PER_MTOK'
    | 'AI_PRICE_OUTPUT_USD_PER_MTOK'
  >;
  /** `ler_material` (MAR-05) entra por aqui; os evals e testes usam um fake. */
  ferramentasExtras?: Tool[];
  logger?: Logger | undefined;
  now?: () => Date;
}

/**
 * Executa os agentes por uma requisição: limite diário, loop e o que cada um produz (a proposta pendente do
 * Planejador, os resumos e áudios do Agente de Conteúdos). Não conhece Express. O userId
 * chega da sessão; as tools recebem os services por `ctx.services` (e nunca o Prisma).
 */
export class AgentService {
  constructor(private readonly deps: AgentServiceDeps) {}

  async executarPlanejador(userId: string, mensagem: string, signal?: AbortSignal): Promise<RespostaDaExecucao> {
    const planejador = criarPlanejador(this.deps.config, this.deps.ferramentasExtras);
    const resultado = await this.executar(userId, 'planejador', planejador, mensagem, signal);

    const propostaId = propostaDe(resultado.data);
    const proposta = propostaId ? await this.deps.proposals.buscar(userId, propostaId) : undefined;
    return {
      runId: resultado.runId,
      status: resultado.status,
      // O modelo pode propor sem escrever texto; nesse caso a explicação da proposta serve de mensagem.
      mensagem: resultado.text || proposta?.explicacao || '',
      ...(proposta ? { proposta } : {}),
      iteracoes: resultado.iterations,
    };
  }

  async executarConteudos(userId: string, mensagem: string, signal?: AbortSignal): Promise<RespostaDaExecucao> {
    const resultado = await this.executar(userId, 'conteudos', criarConteudos(this.deps.config), mensagem, signal);
    return {
      runId: resultado.runId,
      status: resultado.status,
      mensagem: resultado.text,
      artefatos: await this.artefatosDaExecucao(userId, resultado.runId),
      iteracoes: resultado.iterations,
    };
  }

  /**
   * Limite diário, loop e devolução do uso: o que os dois agentes têm em comum. Execução que não deu resposta
   * (timeout, falha) ou erro do provedor não gasta a cota da pessoa.
   */
  private async executar(
    userId: string,
    nome: 'planejador' | 'conteudos',
    agente: AgentDefinition,
    mensagem: string,
    signal?: AbortSignal,
  ): Promise<AgentResult> {
    const { llm, usage, config, logger } = this.deps;
    // Sem provedor não há o que gastar: nem consome o limite do dia.
    if (!llm) throw new AiUnavailableError();

    const uso = await usage.consume(userId, nome); // 429 DAILY_LIMIT_REACHED antes de chamar o modelo (AGE-13, CON-11)
    const loopDeps: LoopDeps = { llm, runs: this.deps.runs, toolCalls: this.deps.toolCalls, config };

    try {
      const resultado = await runAgent(
        agente,
        { message: mensagem },
        { userId, services: this.servicosDasTools(), signal, logger, now: this.deps.now },
        loopDeps,
      );
      if (resultado.status === 'failed') await usage.devolver(userId, nome, 1, uso.dia);
      return resultado;
    } catch (erro) {
      await usage.devolver(userId, nome, 1, uso.dia).catch((falha: unknown) => {
        logger?.error({ err: falha }, `não foi possível devolver o uso do agente ${nome}`);
      });
      throw erro;
    }
  }

  /** Resumos e áudios que a execução criou, na ordem. Lê o log da própria execução (que é da pessoa). */
  private async artefatosDaExecucao(userId: string, runId: string): Promise<ArtefatoCriado[]> {
    const run = await this.deps.runs.buscar(userId, runId);
    const artefatos: ArtefatoCriado[] = [];
    for (const chamada of run?.toolCalls ?? []) {
      const tipo = chamada.tool === 'gerar_resumo' ? 'resumo' : chamada.tool === 'preparar_audio' ? 'audio' : null;
      const resultado = chamada.resultado;
      if (!tipo || chamada.erro !== null || typeof resultado !== 'object' || resultado === null) continue;
      if ('id' in resultado && typeof resultado.id === 'string') artefatos.push({ tipo, id: resultado.id });
    }
    return artefatos;
  }

  /** Execução da própria pessoa; de outra pessoa responde 404. */
  async buscarExecucao(userId: string, runId: string): Promise<ExecucaoVisivel> {
    const run = await this.deps.runs.buscar(userId, runId);
    if (!run) throw new NotFoundError('Execução não encontrada.');
    const proposta = await this.deps.proposals.daExecucao(userId, run.id);
    return {
      id: run.id,
      agente: run.agente,
      status: run.status,
      mensagem: run.mensagem,
      resposta: run.resposta,
      iteracoes: run.iteracoes,
      criadoEm: run.criadoEm,
      finalizadoEm: run.finalizadoEm,
      ferramentas: run.toolCalls.map((c) => ({
        tool: c.tool,
        iteracao: c.iteracao,
        ok: c.erro === null,
        duracaoMs: c.duracaoMs,
      })),
      ...(proposta ? { proposta } : {}),
    };
  }

  private servicosDasTools(): ToolServices {
    const { tasks, focus, proposals, materials, summaries, audios } = this.deps;
    return {
      tasks,
      // O serviço de foco devolve minutos; a tool conta em segundos efetivos.
      focus: {
        resumoPorDia: async (userId, de, ate) =>
          (await focus.resumirPorDia(userId, { de, ate })).map((dia) => ({
            dia: dia.dia,
            segundosEfetivos: dia.minutosFocados * 60,
            distracoes: dia.distracoes,
            sessoes: dia.sessoes,
          })),
      } satisfies FocoParaTools,
      proposals,
      materials,
      summaries,
      audios,
    };
  }
}

function propostaDe(dados: unknown): string | undefined {
  if (typeof dados === 'object' && dados !== null && 'propostaId' in dados && typeof dados.propostaId === 'string') {
    return dados.propostaId;
  }
  return undefined;
}
