import { toNodeHandler } from 'better-auth/node';
import cors from 'cors';
import express, { type Express, type RequestHandler } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { createSessionResolver, type Auth } from './lib/auth.js';
import type { Config } from './lib/config.js';
import type { Logger } from './lib/logger.js';
import { docs } from './lib/openapi.js';
import type { PrismaClient } from './lib/prisma.js';
import type { LlmProvider } from './providers/llm/index.js';
import { createTtsProvider } from './providers/tts/index.js';
import type { SttProvider } from './providers/stt/types.js';
import type { TtsProvider } from './providers/tts/types.js';
import { createUsageService, usageSemLimite, type UsageGate } from './modules/usage/usage.service.js';
import { createErrorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { createRateLimit } from './middlewares/rate-limit.js';
import { createRequestLogger } from './middlewares/request-logger.js';
import { createRequireAuth, type SessionResolver } from './middlewares/require-auth.js';
import './modules/auth/auth.docs.js';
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
  /** Voz natural (GRA-09). Padrão: o provedor de TTS_PROVIDER; os testes passam o FakeTtsProvider. */
  tts?: TtsProvider;
  /** Transcrição de áudio (MAR-03). Sem ele, a rota de áudio dos materiais não é registrada. */
  stt?: SttProvider;
  /** Limite diário. Padrão: o serviço real (createUsageService) quando há banco; sem banco, sem limite. */
  usage?: UsageGate;
  /** IA de texto (MAR-06). Sem ele, listar e ler resumos funcionam e o POST responde 503. */
  llm?: LlmProvider;
}

export const API_PREFIX = '/api/v1';

/** Monta o app Express sem abrir a porta, para os testes usarem com Supertest. */
export function createApp({ config, logger, auth, resolveSession, prisma, tts, stt, usage, llm }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  // Atrás de proxies (Vercel e Render), o IP real vem de X-Forwarded-For; o rate limit depende disso.
  app.set('trust proxy', config.TRUST_PROXY ?? 0);

  app.use(createRequestLogger(logger));
  // Cabeçalhos de segurança (nosniff, HSTS, frame-ancestors, CSP restritiva etc.). A API só devolve JSON.
  app.use(helmet());
  // CORS só para o front (WEB_ORIGIN), com cookies. Em produção o front usa o rewrite /api e fica no mesmo domínio.
  app.use(cors({ origin: config.WEB_ORIGIN, credentials: true }));

  // Rate limit: geral por IP e, nas rotas que testam senha, um limite bem menor (força bruta).
  app.use(
    API_PREFIX,
    createRateLimit({ janelaMs: 60_000, max: config.API_RATE_LIMIT_MAX, ignorar: (p) => p === '/health' }),
  );
  // Todo POST de /auth (login, cadastro e o que um plugin futuro acrescentar), menos sair, que não testa senha.
  app.post(
    `${API_PREFIX}/auth/*splat`,
    createRateLimit({
      janelaMs: 15 * 60_000,
      max: config.AUTH_RATE_LIMIT_MAX,
      ignorar: (p) => p.endsWith('/sign-out'),
    }),
  );

  // Documentação OpenAPI: as rotas se registram em `docs` (lib/openapi.ts) com os mesmos schemas Zod da validação.
  app.get(`${API_PREFIX}/openapi.json`, (_req, res) => {
    res.json(
      docs.gerar({ titulo: 'FOCA API', versao: '1.0.0', descricao: 'API da plataforma de organização de estudos.' }),
    );
  });
  // swagger-ui-express tipa com o Express da raiz (v4); na prática é um middleware comum.
  const interfaceDeDocs = [
    swaggerUi.serve,
    swaggerUi.setup(undefined, { swaggerUrl: `${API_PREFIX}/openapi.json` }),
  ] as unknown as RequestHandler[];
  app.use(`${API_PREFIX}/docs`, ...interfaceDeDocs);

  // O Better Auth lê o corpo sozinho: as rotas dele entram ANTES do express.json.
  if (auth) app.all(`${API_PREFIX}/auth/*splat`, toNodeHandler(auth));

  app.use(express.json({ limit: '1mb' }));

  const requireAuth = createRequireAuth(config, resolveSession ?? (auth && createSessionResolver(auth)));
  // Sem `usage` explícito, o limite real vale sempre que há banco: ele não fica desligado por esquecimento.
  const usageEfetivo = usage ?? (prisma ? createUsageService(prisma, config) : usageSemLimite);
  app.use(
    API_PREFIX,
    createModulesRouter({
      requireAuth,
      config,
      logger,
      prisma,
      tts: tts ?? createTtsProvider(config),
      stt,
      usage: usageEfetivo,
      llm,
    }),
  );

  app.use(notFoundHandler);
  // Os valores configurados que nunca podem aparecer no log, em qualquer formato (TLM-07).
  app.use(createErrorHandler(logger, [config.GEMINI_API_KEY, config.GROQ_API_KEY, config.BETTER_AUTH_SECRET]));
  return app;
}
