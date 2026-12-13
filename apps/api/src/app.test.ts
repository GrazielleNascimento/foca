import express from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadConfig } from './lib/config.js';
import { createLogger, type Logger } from './lib/logger.js';
import {
  AiUnavailableError,
  AppError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from './lib/errors.js';
import { createErrorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { criarBancoDeTeste, type BancoDeTeste } from './test/banco.js';
import { buildTestApp, request } from './test/helpers.js';

let banco: BancoDeTeste;
beforeAll(async () => {
  banco = await criarBancoDeTeste();
}, 60_000);
afterAll(async () => {
  await banco.fechar();
});

describe('app', () => {
  it('API-01: GET /api/v1/health responde 200 sem sessão', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('API-03: rota inexistente responde 404 no formato padrão', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/v1/nao-existe');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Rota não encontrada.' } });
  });

  it('API-05: JSON malformado responde 400 INVALID_JSON', async () => {
    const { app } = buildTestApp({}, banco.prisma);
    const res = await request(app)
      .post('/api/v1/subjects')
      .set('x-test-user-id', 'u1')
      .set('Content-Type', 'application/json')
      .send('{"nome": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('API-12: o x-powered-by não é exposto', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('error handler', () => {
  function appComRotaQueFalha(erro: unknown) {
    const config = loadConfig({ NODE_ENV: 'test' });
    const app = express();
    app.get('/falha', () => {
      throw erro;
    });
    app.use(notFoundHandler);
    app.use(createErrorHandler(createLogger(config)));
    return app;
  }

  it.each([
    [new ValidationError(), 400, 'VALIDATION_ERROR'],
    [new UnauthorizedError(), 401, 'UNAUTHORIZED'],
    [new ForbiddenError(), 403, 'FORBIDDEN'],
    [new NotFoundError(), 404, 'NOT_FOUND'],
    [new AppError(429, 'RATE_LIMITED', 'Limite excedido.'), 429, 'RATE_LIMITED'],
  ])('API-02: %s vira { error: { code, message } } com o status certo', async (erro, status, code) => {
    const res = await request(appComRotaQueFalha(erro)).get('/falha');
    expect(res.status).toBe(status);
    expect(res.body).toEqual({ error: { code, message: erro.message } });
  });

  it('API-04 e TLM-08: AiUnavailableError é registrado no log com a causa descrita e o cliente recebe só a mensagem genérica', async () => {
    const causa = new Error('429 quota exceeded for gemini');
    const erro = new AiUnavailableError(undefined, { cause: causa });
    const error = vi.fn();
    const app = express();
    app.get('/falha', () => {
      throw erro;
    });
    app.use(createErrorHandler({ error } as unknown as Logger));

    const res = await request(app).get('/falha');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: { code: 'AI_UNAVAILABLE', message: erro.message } });
    expect(JSON.stringify(res.body)).not.toContain('quota');
    // TLM-08: a causa vai descrita (tipo e classe), nunca crua: a mensagem do erro não vai ao log.
    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'AI_UNAVAILABLE',
        status: 503,
        causa: { tipo: 'desconhecido', classe: 'Error' },
      }),
      expect.any(String),
    );
    expect(JSON.stringify(error.mock.calls)).not.toContain('quota');
  });

  it('API-04: AppError 4xx não é registrado como erro de servidor', async () => {
    const error = vi.fn();
    const app = express();
    app.get('/falha', () => {
      throw new NotFoundError();
    });
    app.use(createErrorHandler({ error } as unknown as Logger));

    await request(app).get('/falha');

    expect(error).not.toHaveBeenCalled();
  });

  it('API-04: erro inesperado vira 500 genérico, sem vazar a mensagem interna', async () => {
    const res = await request(appComRotaQueFalha(new Error('SELECT * FROM user WHERE senha = 123'))).get('/falha');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('SELECT');
    expect(JSON.stringify(res.body)).not.toContain('stack');
  });
});
