import type { RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { TooManyRequestsError } from '../lib/errors.js';

export interface RateLimitOptions {
  /** Tamanho da janela em milissegundos. */
  janelaMs: number;
  /** Máximo de requisições por chave dentro da janela. */
  max: number;
  /** Conta por usuário logado (use depois do requireAuth). Sem isso, conta por IP. */
  porUsuario?: boolean;
  /** Rotas que não contam (ex.: /health, chamada de tempos em tempos pelo Render). */
  ignorar?: (path: string) => boolean;
}

/**
 * Cria um limitador de requisições. Ao estourar, responde 429 no formato padrão de erro
 * ({ "error": { "code": "RATE_LIMITED", ... } }) com o cabeçalho Retry-After.
 * Os contadores ficam em memória: valem para uma instância só, o que basta no plano gratuito (um serviço).
 */
export function createRateLimit({ janelaMs, max, porUsuario = false, ignorar }: RateLimitOptions): RequestHandler {
  const limitador = rateLimit({
    windowMs: janelaMs,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => ignorar?.(req.path) ?? false,
    keyGenerator: (req) => (porUsuario && req.user ? `u:${req.user.id}` : ipKeyGenerator(req.ip ?? '')),
    handler: (_req, _res, next) => {
      next(new TooManyRequestsError());
    },
  });
  // O express-rate-limit resolve os tipos do Express da raiz (v4, do Docusaurus), diferentes dos da API (v5).
  return limitador as unknown as RequestHandler;
}

/**
 * Limite para as rotas pesadas ou que gastam cota de IA (materiais, resumo, áudio e agentes): 10 por minuto por pessoa.
 * Uso no router do módulo, depois do requireAuth: `router.use('/materials', requireAuth, criarLimiteDeUsoPesado())`.
 * Vem somado aos limites diários por pessoa (AiUsage), que são regra de negócio.
 */
export function criarLimiteDeUsoPesado(): RequestHandler {
  return createRateLimit({ janelaMs: 60_000, max: 10, porUsuario: true });
}
