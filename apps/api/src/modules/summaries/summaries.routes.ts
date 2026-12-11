import { Router, type RequestHandler } from 'express';
import type { Config } from '../../lib/config.js';
import type { PrismaClient } from '../../lib/prisma.js';
import type { UsageService } from '../../lib/usage.js';
import type { LlmProvider } from '../../providers/llm/index.js';
import { SummariesController } from './summaries.controller.js';
import { SummariesRepository } from './summaries.repository.js';
import { SummaryService } from './summary.service.js';

export function createSummariesRouter(
  requireAuth: RequestHandler,
  prisma: PrismaClient,
  llm: LlmProvider,
  usage: UsageService,
  config: Pick<Config, 'SUMMARY_MAX_INPUT_CHARS'>,
): Router {
  const service = new SummaryService(new SummariesRepository(prisma), llm, usage, {
    maxInputChars: config.SUMMARY_MAX_INPUT_CHARS,
  });
  const controller = new SummariesController(service);
  const router = Router();
  router.use('/summaries', requireAuth);
  router.post('/summaries', controller.criar);
  router.get('/summaries', controller.listar);
  router.get('/summaries/:id', controller.buscar);
  return router;
}
