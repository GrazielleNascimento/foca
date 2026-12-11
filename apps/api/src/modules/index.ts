import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '../lib/prisma.js';
import type { Providers } from '../lib/providers.js';
import { createHealthRouter } from './health/health.routes.js';
import { createMaterialsRouter } from './materials/materials.routes.js';
import { createSubjectsRouter } from './subjects/subjects.routes.js';
import { createTasksRouter } from './tasks/tasks.routes.js';

export interface ModuleDeps {
  requireAuth: RequestHandler;
  prisma?: PrismaClient;
  providers: Providers;
}

/**
 * Registro dos módulos: cada módulo novo adiciona UMA linha aqui.
 * Rotas privadas recebem o requireAuth; rotas públicas (health, auth) não.
 */
export function createModulesRouter({ requireAuth, prisma, providers }: ModuleDeps): Router {
  const router = Router();
  router.use(createHealthRouter());
  if (prisma) {
    router.use(createSubjectsRouter(requireAuth, prisma));
    router.use(createTasksRouter(requireAuth, prisma));
    router.use(createMaterialsRouter(requireAuth, prisma, providers)); // MAR-01, MAR-03
  }
  return router;
}
