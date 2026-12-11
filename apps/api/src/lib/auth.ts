import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { fromNodeHeaders } from 'better-auth/node';
import type { SessionResolver } from '../middlewares/require-auth.js';
import type { Config } from './config.js';
import type { PrismaClient } from './prisma.js';

export const AUTH_BASE_PATH = '/api/v1/auth';

/** Segredo só para desenvolvimento local. Em produção a config exige BETTER_AUTH_SECRET de 32+ caracteres. */
const SEGREDO_DE_DESENVOLVIMENTO = 'segredo-somente-para-desenvolvimento-local-0123456789';

type AuthConfig = Pick<Config, 'NODE_ENV' | 'PORT' | 'WEB_ORIGIN' | 'BETTER_AUTH_SECRET' | 'BETTER_AUTH_URL'>;

/** Banco do Better Auth: o adaptador do Prisma em produção; os testes passam o adaptador de memória. */
type BancoDoAuth = Parameters<typeof betterAuth>[0]['database'];

export function prismaParaAuth(prisma: PrismaClient): BancoDoAuth {
  return prismaAdapter(prisma, { provider: 'postgresql' });
}

/**
 * Instância do Better Auth (cadastro e login por e-mail e senha, sessão em cookie).
 * Rotas em /api/v1/auth/*. O cookie é httpOnly e, em produção, Secure e SameSite=Lax:
 * funciona porque o front usa o rewrite /api da Vercel e fica no mesmo domínio.
 */
export function createAuth(config: AuthConfig, database: BancoDoAuth) {
  const emProducao = config.NODE_ENV === 'production';
  return betterAuth({
    appName: 'FOCA',
    database,
    basePath: AUTH_BASE_PATH,
    baseURL: config.BETTER_AUTH_URL ?? `http://localhost:${String(config.PORT)}`,
    secret: config.BETTER_AUTH_SECRET ?? (emProducao ? undefined : SEGREDO_DE_DESENVOLVIMENTO),
    trustedOrigins: [config.WEB_ORIGIN],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    advanced: {
      useSecureCookies: emProducao,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** Liga o requireAuth à sessão real: lê o cookie da requisição e devolve só o id do usuário. */
export function createSessionResolver(auth: Auth): SessionResolver {
  return async (req) => {
    const sessao = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });
    return sessao ? { id: sessao.user.id } : null;
  };
}
