import { Router, type RequestHandler } from 'express';
import type { Config } from '../lib/config.js';
import { createExemploRouter } from './exemplo/exemplo.routes.js';
import { createHealthRouter } from './health/health.routes.js';

export interface ModuleDeps {
  config: Config;
  requireAuth: RequestHandler;
}

/**
 * Registro dos módulos: cada módulo novo adiciona UMA linha aqui.
 * Rotas privadas recebem o requireAuth; rotas públicas (health, auth) não.
 */
export function createModulesRouter({ config, requireAuth }: ModuleDeps): Router {
  const router = Router();
  router.use(createHealthRouter());
  if (config.NODE_ENV !== 'production') router.use(createExemploRouter(requireAuth));
  // router.use(createTasksRouter(requireAuth));   // GRA-03
  // router.use(createMaterialsRouter(requireAuth)); // MAR-01
  return router;
}
