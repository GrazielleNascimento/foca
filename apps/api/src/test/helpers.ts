import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../app.js';
import { loadConfig, type Config } from '../lib/config.js';
import { createLogger } from '../lib/logger.js';
import type { PrismaClient } from '../lib/prisma.js';
import type { Providers } from '../lib/providers.js';
import { TEST_USER_HEADER } from '../middlewares/require-auth.js';

/** Monta o app para testes de rota. O padrão é NODE_ENV=test (logger silencioso e bypass de autenticação ligado). */
export function buildTestApp(
  env: Record<string, string> = {},
  prisma?: PrismaClient,
  providers?: Partial<Providers>,
): { app: Express; config: Config } {
  const config = loadConfig({ NODE_ENV: 'test', ...env });
  const app = createApp({ config, logger: createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' }), prisma, providers });
  return { app, config };
}

/** Atalho para chamar a API como um usuário: `como(app, 'u1').get('/api/v1/...')`. */
export function como(app: Express, userId: string) {
  const agente = request(app);
  return {
    get: (url: string) => agente.get(url).set(TEST_USER_HEADER, userId),
    post: (url: string) => agente.post(url).set(TEST_USER_HEADER, userId),
    patch: (url: string) => agente.patch(url).set(TEST_USER_HEADER, userId),
    delete: (url: string) => agente.delete(url).set(TEST_USER_HEADER, userId),
  };
}

export { request };
