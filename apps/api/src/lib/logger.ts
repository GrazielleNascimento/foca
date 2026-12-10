import { pino, type Logger } from 'pino';
import type { Config } from './config.js';

/**
 * Logger estruturado (JSON). Cookies e cabeçalhos de autorização nunca são registrados.
 * Não registre corpo de requisição nem conteúdo dos materiais do usuário (privacidade).
 */
export function createLogger(config: Pick<Config, 'LOG_LEVEL' | 'NODE_ENV'>): Logger {
  return pino({
    level: config.NODE_ENV === 'test' ? 'silent' : config.LOG_LEVEL,
    redact: [
      'req.headers.cookie',
      'req.headers.authorization',
      'req.headers["x-test-user-id"]',
      // Erros de SDKs (ex.: Gemini) podem carregar a requisição, com URL e cabeçalhos.
      'cause.config',
      'cause.request',
      'cause.headers',
      '*.apiKey',
    ],
  });
}

export type { Logger };
