import express, { type Express } from 'express';
import type { Config } from './lib/config.js';
import type { Logger } from './lib/logger.js';
import type { PrismaClient } from './lib/prisma.js';
import type { Providers } from './lib/providers.js';
import { StubUsageService } from './lib/usage.js';
import { createErrorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { createRequestLogger } from './middlewares/request-logger.js';
import { createRequireAuth, type SessionResolver } from './middlewares/require-auth.js';
import { createModulesRouter } from './modules/index.js';

export interface AppDeps {
  config: Config;
  logger: Logger;
  /** Leitura da sessão real. Até o ANI-05 (Better Auth) não existe: só o bypass de teste autentica. */
  resolveSession?: SessionResolver;
  /** Cliente do banco. Sem ele (dev sem DATABASE_URL), os módulos que dependem do banco não são registrados. */
  prisma?: PrismaClient;
  /** Provedores e limite de uso. Sem `usage`, vale o StubUsageService (não limita nada). */
  providers?: Partial<Providers>;
}

export const API_PREFIX = '/api/v1';

/** Monta o app Express sem abrir a porta, para os testes usarem com Supertest. */
export function createApp({ config, logger, resolveSession, prisma, providers }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(createRequestLogger(logger));
  app.use(express.json({ limit: '1mb' }));

  const requireAuth = createRequireAuth(config, resolveSession);
  app.use(
    API_PREFIX,
    createModulesRouter({
      config,
      requireAuth,
      prisma,
      providers: { ...providers, usage: providers?.usage ?? new StubUsageService() },
    }),
  );

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}
