import { Router, type RequestHandler } from 'express';
import type { Config } from '../../lib/config.js';
import type { Logger } from '../../lib/logger.js';
import { docs } from '../../lib/openapi.js';
import type { PrismaClient } from '../../lib/prisma.js';
import { criarLimiteDeUsoPesado } from '../../middlewares/rate-limit.js';
import type { LlmProvider } from '../../providers/llm/index.js';
import type { UsageGate } from '../usage/usage.service.js';
import { SummariesController } from './summaries.controller.js';
import { SummariesRepository } from './summaries.repository.js';
import { criarResumoSchema, idDoResumoSchema, listarResumosQuerySchema } from './summaries.schemas.js';
import { SummaryService } from './summary.service.js';

docs.registrar({
  metodo: 'post',
  caminho: '/summaries',
  resumo: 'Gera e salva o resumo de um material seu (título, resumo, pontos-chave e perguntas de revisão)',
  tag: 'Resumos',
  privada: true,
  corpo: criarResumoSchema,
  respostas: {
    201: { descricao: 'Resumo gerado e salvo.' },
    400: { descricao: 'Corpo inválido ou material longo demais para resumir (VALIDATION_ERROR).' },
    401: { descricao: 'Sem sessão.' },
    404: { descricao: 'Material não encontrado.' },
    429: { descricao: 'Limite diário de resumos atingido (DAILY_LIMIT_REACHED) ou excesso de requisições.' },
    503: {
      descricao:
        'IA indisponível (sem provedor configurado, cota, rede ou timeout) ou resposta fora do formato depois de uma nova tentativa (AI_UNAVAILABLE).',
    },
  },
});

docs.registrar({
  metodo: 'get',
  caminho: '/summaries',
  resumo: 'Lista os resumos da pessoa, do mais recente para o mais antigo (filtro opcional ?materialId=)',
  tag: 'Resumos',
  privada: true,
  consulta: listarResumosQuerySchema,
  respostas: { 200: { descricao: 'Lista sem o conteúdo.' }, 401: { descricao: 'Sem sessão.' } },
});

docs.registrar({
  metodo: 'get',
  caminho: '/summaries/:id',
  resumo: 'Devolve um resumo completo',
  tag: 'Resumos',
  privada: true,
  parametros: idDoResumoSchema,
  respostas: {
    200: { descricao: 'Resumo completo.' },
    400: { descricao: 'Id inválido.' },
    401: { descricao: 'Sem sessão.' },
    404: { descricao: 'Resumo não encontrado.' },
  },
});

export interface SummaryServiceDeps {
  /** Sem ele, listar e ler resumos funcionam e o POST responde 503 AI_UNAVAILABLE sem consumir uso. */
  llm?: LlmProvider | undefined;
  usage: UsageGate;
  config: Pick<Config, 'SUMMARY_MAX_INPUT_CHARS' | 'SUMMARY_TIMEOUT_MS'> &
    Partial<Pick<Config, 'GEMINI_API_KEY' | 'GROQ_API_KEY'>>;
  logger?: Logger | undefined;
}

/**
 * Monta o SummaryService. A rota e a tool `gerar_resumo` (MAR-07) usam este mesmo ponto, para o botão e o
 * agente passarem pelo mesmo service, com o mesmo schema (CON-14).
 */
export function createSummaryService(
  prisma: PrismaClient,
  { llm, usage, config, logger }: SummaryServiceDeps,
): SummaryService {
  return new SummaryService(
    new SummariesRepository(prisma),
    llm,
    usage,
    { maxInputChars: config.SUMMARY_MAX_INPUT_CHARS, timeoutMs: config.SUMMARY_TIMEOUT_MS },
    { logger, segredos: [config.GEMINI_API_KEY, config.GROQ_API_KEY] },
  );
}

export function createSummariesRouter(
  requireAuth: RequestHandler,
  prisma: PrismaClient,
  deps: SummaryServiceDeps,
): Router {
  const controller = new SummariesController(createSummaryService(prisma, deps));
  const router = Router();
  router.use('/summaries', requireAuth);
  // Gasta cota de IA: limite de uso pesado por pessoa (ANI-07), depois do requireAuth.
  router.post('/summaries', criarLimiteDeUsoPesado(), controller.criar);
  router.get('/summaries', controller.listar);
  router.get('/summaries/:id', controller.buscar);
  return router;
}
