import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AiUnavailableError, AppError, NotFoundError } from '../lib/errors.js';
import { descreverCausa } from '../lib/log-seguro.js';
import type { Logger } from '../lib/logger.js';
import { registrarErro } from '../lib/sentry.js';

function enviar(res: Parameters<ErrorRequestHandler>[2], status: number, code: string, message: string) {
  res.status(status).json({ error: { code, message } });
}

/** Rota que não existe: responde no mesmo formato de erro das demais. */
export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new NotFoundError('Rota não encontrada.'));
};

/**
 * Último middleware. Converte qualquer erro em { "error": { "code", "message" } }.
 * Erros inesperados viram 500 genérico e só o log do servidor guarda o detalhe.
 */
export function createErrorHandler(
  logger: Logger,
  segredos: readonly (string | undefined)[] = [],
): ErrorRequestHandler {
  return (err, _req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }

    if (err instanceof AppError) {
      // Falha do servidor (ex.: AI_UNAVAILABLE 503): o cliente recebe só a mensagem genérica,
      // mas o log guarda o erro com a `cause` (cota, chave inválida, timeout, JSON fora do schema).
      if (err instanceof AiUnavailableError) {
        // A causa vai descrita (tipo, status, códigos), nunca crua: a mensagem de um SyntaxError traz trecho da resposta
        // do modelo, que vem do material da pessoa, e um erro de rede pode trazer a chave (TLM-07, TLM-08).
        logger.error(
          { code: err.code, status: err.status, causa: descreverCausa(err.cause, segredos) },
          'erro de servidor',
        );
      } else if (err.status >= 500) {
        logger.error({ err, code: err.code, status: err.status, cause: err.cause }, 'erro de servidor');
      }
      enviar(res, err.status, err.code, err.message);
      return;
    }

    if (err instanceof ZodError) {
      // Só os nomes dos campos vão ao cliente, nunca os valores enviados.
      const campos = [...new Set(err.issues.map((issue) => issue.path.join('.')).filter(Boolean))];
      const message = campos.length > 0 ? `Dados inválidos: ${campos.join(', ')}.` : 'Dados inválidos.';
      enviar(res, 400, 'VALIDATION_ERROR', message);
      return;
    }

    // Erros do body parser do Express (JSON malformado, corpo grande demais).
    const tipo = (err as { type?: string } | null)?.type;
    if (tipo === 'entity.parse.failed') {
      enviar(res, 400, 'INVALID_JSON', 'O corpo da requisição não é um JSON válido.');
      return;
    }
    if (tipo === 'entity.too.large') {
      enviar(res, 413, 'PAYLOAD_TOO_LARGE', 'O corpo da requisição é grande demais.');
      return;
    }

    logger.error({ err }, 'erro inesperado');
    registrarErro(err);
    enviar(res, 500, 'INTERNAL_ERROR', 'Erro interno. Tente novamente em instantes.');
  };
}
