import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '../lib/prisma.js';
import type { SttProvider } from '../providers/stt/types.js';
import type { TtsProvider } from '../providers/tts/types.js';
import { createAudioRouter } from './audio/audio.routes.js';
import { createFocusRouter } from './focus/focus.routes.js';
import type { UsageGate } from './usage/usage.service.js';
import { createHealthRouter } from './health/health.routes.js';
import { createMaterialsRouter } from './materials/materials.routes.js';
import { createSubjectsRouter } from './subjects/subjects.routes.js';
import { createTasksRouter } from './tasks/tasks.routes.js';

export interface ModuleDeps {
  requireAuth: RequestHandler;
  prisma?: PrismaClient;
  /** Voz natural. Sem ele, a rota de áudio não é registrada. */
  tts?: TtsProvider;
  /** Transcrição (MAR-03). Sem ele, a rota de áudio dos materiais não é registrada. */
  stt?: SttProvider;
  /** Limite diário de uso. */
  usage: UsageGate;
}

/**
 * Registro dos módulos: cada módulo novo adiciona UMA linha aqui.
 * Rotas privadas recebem o requireAuth; rotas públicas (health, auth) não.
 */
export function createModulesRouter({ requireAuth, prisma, tts, stt, usage }: ModuleDeps): Router {
  const router = Router();
  router.use(createHealthRouter());
  if (prisma) {
    router.use(createSubjectsRouter(requireAuth, prisma));
    router.use(createTasksRouter(requireAuth, prisma));
    router.use(createMaterialsRouter(requireAuth, prisma, { stt, usage })); // MAR-01, MAR-03
    router.use(createFocusRouter(requireAuth, prisma)); // GRA-05
    if (tts) router.use(createAudioRouter(requireAuth, prisma, tts)); // GRA-09
  }
  return router;
}
