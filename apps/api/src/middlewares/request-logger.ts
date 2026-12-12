import type { RequestHandler } from 'express';
import type { Logger } from '../lib/logger.js';

/** Registra método, caminho, status e duração. Não registra query string, corpo, cookies nem o usuário. */
export function createRequestLogger(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const inicio = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - inicio) / 1e6;
      logger.info(
        { method: req.method, path: req.originalUrl.split('?')[0], status: res.statusCode, ms: Math.round(ms) },
        'requisição',
      );
    });
    next();
  };
}
