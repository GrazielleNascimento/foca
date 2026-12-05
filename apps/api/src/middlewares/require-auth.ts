import type { Request, RequestHandler } from 'express';
import type { Config } from '../lib/config.js';
import { UnauthorizedError } from '../lib/errors.js';

export interface AuthUser {
  id: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- aumento de tipo oficial do Express para req.user
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

/** Lê a sessão da requisição e devolve o usuário, ou null se não houver sessão válida. O ANI-05 implementa com o Better Auth. */
export type SessionResolver = (req: Request) => Promise<AuthUser | null>;

/** Cabeçalho aceito só com NODE_ENV=test, para testes de rota sem login real. */
export const TEST_USER_HEADER = 'x-test-user-id';

/**
 * Protege rotas privadas. Depois dele, req.user.id existe e é a única fonte do userId:
 * controllers e services nunca leem userId do corpo, da URL ou dos argumentos de tools.
 *
 * O bypass de teste só funciona com NODE_ENV=test. Como NODE_ENV é validado pela config
 * (development, test ou production), ele não pode estar ligado em produção.
 */
export function createRequireAuth(
  config: Pick<Config, 'NODE_ENV'>,
  resolveSession?: SessionResolver,
): RequestHandler {
  return async (req, _res, next) => {
    if (config.NODE_ENV === 'test') {
      const id = req.get(TEST_USER_HEADER)?.trim();
      if (id) {
        req.user = { id };
        next();
        return;
      }
    }

    const user = resolveSession ? await resolveSession(req) : null;
    if (!user) {
      next(new UnauthorizedError());
      return;
    }
    req.user = user;
    next();
  };
}

/** Para controllers de rotas privadas: devolve o usuário ou falha com 401 se o middleware não rodou. */
export function currentUser(req: Request): AuthUser {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}
