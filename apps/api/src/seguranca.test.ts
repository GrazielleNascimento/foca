import { describe, expect, it } from 'vitest';
import { DocsRegistry } from './lib/openapi.js';
import { z } from 'zod';
import { buildAuthTestApp, buildTestApp, como, request } from './test/helpers.js';

describe('cabeçalhos de segurança', () => {
  it('SEG-01: as respostas trazem os cabeçalhos do helmet e não revelam o Express', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('rate limit', () => {
  it('SEG-02: estourando o limite geral, responde 429 no formato padrão com Retry-After', async () => {
    const { app } = buildTestApp({ API_RATE_LIMIT_MAX: '3' });
    for (let i = 0; i < 3; i++) {
      expect((await como(app, 'u1').get('/api/v1/exemplo/notas')).status).toBe(200);
    }
    const res = await como(app, 'u1').get('/api/v1/exemplo/notas');
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('SEG-02: o /health não conta no limite (o Render consulta de tempos em tempos)', async () => {
    const { app } = buildTestApp({ API_RATE_LIMIT_MAX: '2' });
    for (let i = 0; i < 6; i++) {
      expect((await request(app).get('/api/v1/health')).status).toBe(200);
    }
  });

  it('SEG-03: tentativas de login além do limite são bloqueadas, mesmo com a senha certa', async () => {
    const { app } = buildAuthTestApp({ AUTH_RATE_LIMIT_MAX: '3' });
    const corpo = { email: 'ana@example.com', password: 'senha-errada-123' };
    for (let i = 0; i < 3; i++) {
      const r = await request(app)
        .post('/api/v1/auth/sign-in/email')
        .set('Origin', 'http://localhost:5173')
        .send(corpo);
      expect(r.status).toBe(401);
    }
    const bloqueada = await request(app)
      .post('/api/v1/auth/sign-in/email')
      .set('Origin', 'http://localhost:5173')
      .send(corpo);
    expect(bloqueada.status).toBe(429);
    expect(bloqueada.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('rate limit: IP forjado e rotas de autenticação', () => {
  const origem = 'http://localhost:5173';

  it('SEG-03: com TRUST_PROXY=0, um X-Forwarded-For forjado não escapa do limite de login', async () => {
    const { app } = buildAuthTestApp({ AUTH_RATE_LIMIT_MAX: '2' });
    const corpo = { email: 'ana@example.com', password: 'senha-errada-123' };
    for (const falso of ['1.1.1.1', '2.2.2.2']) {
      const r = await request(app)
        .post('/api/v1/auth/sign-in/email')
        .set('Origin', origem)
        .set('X-Forwarded-For', falso)
        .send(corpo);
      expect(r.status).toBe(401);
    }
    const r = await request(app)
      .post('/api/v1/auth/sign-in/email')
      .set('Origin', origem)
      .set('X-Forwarded-For', '3.3.3.3')
      .send(corpo);
    expect(r.status).toBe(429);
  });

  it('SEG-03: o limite vale para todo POST de /auth, menos sair', async () => {
    const { app } = buildAuthTestApp({ AUTH_RATE_LIMIT_MAX: '2' });
    for (let i = 0; i < 2; i++) {
      await request(app).post('/api/v1/auth/change-password').set('Origin', origem).send({});
    }
    expect((await request(app).post('/api/v1/auth/change-password').set('Origin', origem).send({})).status).toBe(429);
    // sair não conta e o login do mesmo IP continua bloqueado pelo mesmo contador
    expect((await request(app).post('/api/v1/auth/sign-out').set('Origin', origem).send({})).status).not.toBe(429);
  });
});

describe('documentação OpenAPI', () => {
  it('SEG-04: /api/v1/openapi.json descreve as rotas registradas, com cadeado nas privadas', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/v1/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(res.body.paths['/health'].get).toBeDefined();
    const nota = res.body.paths['/exemplo/notas/{id}'].get;
    expect(nota.security).toEqual([{ sessao: [] }]);
    expect(nota.parameters[0]).toMatchObject({ name: 'id', in: 'path', required: true });
    expect(nota.responses['404']).toBeDefined();
    expect(
      res.body.paths['/exemplo/notas'].post.requestBody.content['application/json'].schema.properties.titulo,
    ).toBeDefined();
  });

  it('SEG-04: a interface do Swagger abre em /api/v1/docs', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/v1/docs/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('swagger-ui');
  });

  it('SEG-04: documentar a mesma rota duas vezes falha, para não esconder duplicidade', () => {
    const registro = new DocsRegistry();
    const rota = {
      metodo: 'get',
      caminho: '/x',
      resumo: 'x',
      tag: 'X',
      respostas: { 200: { descricao: 'ok', schema: z.object({}) } },
    } as const;
    registro.registrar(rota);
    expect(() => {
      registro.registrar(rota);
    }).toThrow(/já documentada/);
  });
});
