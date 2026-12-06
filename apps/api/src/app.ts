import { toNodeHandler } from 'better-auth/node';
import cors from 'cors';
import express, { type Express } from 'express';
import { createSessionResolver, type Auth } from './lib/auth.js';
import type { Config } from './lib/config.js';
import type { Logger } from './lib/logger.js';
import type { PrismaClient } from './lib/prisma.js';
import { createErrorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { createRequestLogger } from './middlewares/request-logger.js';
import { createRequireAuth, type SessionResolver } from './middlewares/require-auth.js';
import { createModulesRouter } from './modules/index.js';

export interface AppDeps {
  config: Config;
  logger: Logger;
  /** Better Auth. Monta as rotas /api/v1/auth/* e lê a sessão real. Sem ele, só o bypass de teste autentica. */
  auth?: Auth;
  /** Leitura da sessão, para testes que não usam o Better Auth. Com `auth`, o padrão é a sessão do Better Auth. */
  resolveSession?: SessionResolver;
  /** Cliente do banco. Sem ele (dev sem DATABASE_URL), os módulos que dependem do banco não são registrados. */
  prisma?: PrismaClient;
}

export const API_PREFIX = '/api/v1';

/** Monta o app Express sem abrir a porta, para os testes usarem com Supertest. */
export function createApp({ config, logger, auth, resolveSession, prisma }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(createRequestLogger(logger));
  // CORS só para o front (WEB_ORIGIN), com cookies. Em produção o front usa o rewrite /api e fica no mesmo domínio.
  app.use(cors({ origin: config.WEB_ORIGIN, credentials: true }));

  // O Better Auth lê o corpo sozinho: as rotas dele entram ANTES do express.json.
  if (auth) app.all(`${API_PREFIX}/auth/*splat`, toNodeHandler(auth));

  app.use(express.json({ limit: '1mb' }));

  const requireAuth = createRequireAuth(config, resolveSession ?? (auth && createSessionResolver(auth)));
  app.use(API_PREFIX, createModulesRouter({ requireAuth, prisma }));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}
