import express, { type Express } from 'express';
import type { Config } from './lib/config.js';
import type { Logger } from './lib/logger.js';
import { createErrorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { createRequestLogger } from './middlewares/request-logger.js';
import { createRequireAuth, type SessionResolver } from './middlewares/require-auth.js';
import { createModulesRouter } from './modules/index.js';

export interface AppDeps {
  config: Config;
  logger: Logger;
  /** Leitura da sessão real. Até o ANI-05 (Better Auth) não existe: só o bypass de teste autentica. */
  resolveSession?: SessionResolver;
}

export const API_PREFIX = '/api/v1';

/** Monta o app Express sem abrir a porta, para os testes usarem com Supertest. */
export function createApp({ config, logger, resolveSession }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(createRequestLogger(logger));
  app.use(express.json({ limit: '1mb' }));

  const requireAuth = createRequireAuth(config, resolveSession);
  app.use(API_PREFIX, createModulesRouter({ config, requireAuth }));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}
