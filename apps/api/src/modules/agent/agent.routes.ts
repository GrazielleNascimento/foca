import { Router, type RequestHandler } from 'express';
import { AgentRunsRepository, ToolCallsRepository } from '../../agent/runs/index.js';
import type { Config } from '../../lib/config.js';
import type { Logger } from '../../lib/logger.js';
import { docs } from '../../lib/openapi.js';
import type { PrismaClient } from '../../lib/prisma.js';
import { criarLimiteDeUsoPesado } from '../../middlewares/rate-limit.js';
import type { LlmProvider } from '../../providers/llm/index.js';
import { AudioRepository } from '../audio/audio.repository.js';
import { AudioScriptsService } from '../audio/audio-scripts.service.js';
import { FocusRepository } from '../focus/focus.repository.js';
import { FocusService } from '../focus/focus.service.js';
import { MaterialsRepository } from '../materials/materials.repository.js';
import { MaterialsService } from '../materials/materials.service.js';
import { createProposalsService } from '../proposals/proposals.routes.js';
import { SummariesRepository } from '../summaries/summaries.repository.js';
import { createSummaryService } from '../summaries/summaries.routes.js';
import { TasksRepository } from '../tasks/tasks.repository.js';
import { TasksService } from '../tasks/tasks.service.js';
import type { UsageGate } from '../usage/usage.service.js';
import { AgentController } from './agent.controller.js';
import { criarExecucaoSchema, idDaExecucaoSchema } from './agent.schemas.js';
import { AgentService, type AgentServiceDeps } from './agent.service.js';

const TAG = 'Agentes';

docs.registrar({
  metodo: 'post',
  caminho: '/agent/planejador/runs',
  resumo: 'Conversa com o Planejador: consulta os dados da pessoa e, se fizer sentido, devolve uma proposta pendente',
  tag: TAG,
  privada: true,
  corpo: criarExecucaoSchema,
  respostas: {
    200: {
      descricao:
        'Execução concluída. `status` pode ser completed, awaiting_confirmation (com `proposta`), tool_errors, max_iterations ou failed.',
    },
    400: { descricao: 'Corpo inválido (VALIDATION_ERROR).' },
    401: { descricao: 'Sem sessão.' },
    429: { descricao: 'Limite diário do Planejador atingido (DAILY_LIMIT_REACHED) ou excesso de requisições.' },
    503: { descricao: 'IA indisponível (sem provedor, cota, rede ou timeout) (AI_UNAVAILABLE).' },
  },
});
docs.registrar({
  metodo: 'post',
  caminho: '/agent/conteudos/runs',
  resumo: 'Conversa com o Agente de Conteúdos: busca, resume e prepara áudios a partir dos materiais da pessoa',
  tag: TAG,
  privada: true,
  corpo: criarExecucaoSchema,
  respostas: {
    200: {
      descricao:
        'Execução concluída. `status` pode ser completed, tool_errors, max_iterations ou failed. `artefatos` lista os resumos e áudios criados.',
    },
    400: { descricao: 'Corpo inválido (VALIDATION_ERROR).' },
    401: { descricao: 'Sem sessão.' },
    429: {
      descricao: 'Limite diário do Agente de Conteúdos atingido (DAILY_LIMIT_REACHED) ou excesso de requisições.',
    },
    503: { descricao: 'IA indisponível (sem provedor, cota, rede ou timeout) (AI_UNAVAILABLE).' },
  },
});
docs.registrar({
  metodo: 'get',
  caminho: '/agent/runs/{id}',
  resumo: 'Devolve uma execução de agente da pessoa: status, tools usadas e a proposta, se houver',
  tag: TAG,
  privada: true,
  parametros: idDaExecucaoSchema,
  respostas: {
    200: { descricao: 'Execução.' },
    400: { descricao: 'Id inválido.' },
    401: { descricao: 'Sem sessão.' },
    404: { descricao: 'Execução não encontrada.' },
  },
});

export interface AgentModuleDeps {
  llm?: LlmProvider | undefined;
  usage: UsageGate;
  config: Pick<
    Config,
    | 'PLANNER_MAX_ITERATIONS'
    | 'CONTENT_MAX_ITERATIONS'
    | 'PLANNER_MAX_HOURS_PER_DAY'
    | 'SUMMARY_MAX_INPUT_CHARS'
    | 'SUMMARY_TIMEOUT_MS'
    | 'AGENT_TIMEOUT_MS'
    | 'AI_PRICE_INPUT_USD_PER_MTOK'
    | 'AI_PRICE_OUTPUT_USD_PER_MTOK'
  > &
    Partial<Pick<Config, 'GEMINI_API_KEY'>>;
  logger?: Logger | undefined;
  ferramentasExtras?: AgentServiceDeps['ferramentasExtras'];
  now?: () => Date;
}

/** Monta o AgentService com os services reais. Os evals usam o mesmo ponto, para testarem o que roda em produção. */
export function createAgentService(prisma: PrismaClient, deps: AgentModuleDeps): AgentService {
  const materials = new MaterialsService(new MaterialsRepository(prisma));
  return new AgentService({
    llm: deps.llm,
    usage: deps.usage,
    runs: new AgentRunsRepository(prisma),
    toolCalls: new ToolCallsRepository(prisma),
    tasks: new TasksService(new TasksRepository(prisma)),
    focus: new FocusService(new FocusRepository(prisma)),
    proposals: createProposalsService(prisma, deps.config),
    materials,
    // O mesmo SummaryService da rota POST /summaries (CON-14): ele consome o uso de `resumo` e o devolve se falhar.
    summaries: createSummaryService(prisma, {
      llm: deps.llm,
      usage: deps.usage,
      config: deps.config,
      logger: deps.logger,
    }),
    audios: new AudioScriptsService(new AudioRepository(prisma), new SummariesRepository(prisma), materials),
    config: deps.config,
    ferramentasExtras: deps.ferramentasExtras,
    logger: deps.logger,
    now: deps.now,
  });
}

export function createAgentRouter(requireAuth: RequestHandler, prisma: PrismaClient, deps: AgentModuleDeps): Router {
  const controller = new AgentController(createAgentService(prisma, deps));
  const router = Router();
  router.use('/agent/planejador', requireAuth);
  router.use('/agent/conteudos', requireAuth);
  router.use('/agent/runs', requireAuth);
  // Gasta cota de IA: limite de uso pesado por pessoa (ANI-07), depois do requireAuth.
  router.post('/agent/planejador/runs', criarLimiteDeUsoPesado(), controller.executarPlanejador);
  router.post('/agent/conteudos/runs', criarLimiteDeUsoPesado(), controller.executarConteudos);
  router.get('/agent/runs/:id', controller.buscarExecucao);
  return router;
}
