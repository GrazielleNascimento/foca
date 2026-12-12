import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarBancoDeTeste, type BancoDeTeste } from '../test/banco.js';
import { buildTestApp as montarApp, como, request } from '../test/helpers.js';

const ROTA_PRIVADA = '/api/v1/subjects';

let banco: BancoDeTeste;
beforeAll(async () => {
  banco = await criarBancoDeTeste();
}, 60_000);
afterAll(async () => {
  await banco.fechar();
});

/** Rota privada real (matérias): precisa do banco para existir. */
const buildTestApp = (env: Record<string, string> = {}) => montarApp(env, banco.prisma);

describe('requireAuth', () => {
  it('API-06: rota privada sem sessão responde 401 no formato padrão', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get(ROTA_PRIVADA);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('API-06: cabeçalho vazio também não autentica', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get(ROTA_PRIVADA).set('x-test-user-id', '   ');
    expect(res.status).toBe(401);
  });

  it('API-07: com NODE_ENV=test, o x-test-user-id autentica como esse usuário', async () => {
    const { app } = buildTestApp();
    const res = await como(app, 'u1').get(ROTA_PRIVADA);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it.each(['development', 'production'])(
    'API-08: com NODE_ENV=%s o x-test-user-id é ignorado e responde 401',
    async (nodeEnv) => {
      const { app } = buildTestApp({
        NODE_ENV: nodeEnv,
        DATABASE_URL: 'postgresql://x',
        BETTER_AUTH_SECRET: 'x'.repeat(32),
        BETTER_AUTH_URL: 'https://api.exemplo.com',
        TRUST_PROXY: '2',
      });
      const res = await request(app).get(ROTA_PRIVADA).set('x-test-user-id', 'u1');
      expect(res.status).toBe(401);
    },
  );
});
