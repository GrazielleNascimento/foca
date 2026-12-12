import type { Express } from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { buildAuthTestApp, request } from '../../test/helpers.js';

const ORIGEM = 'http://localhost:5173';
const AUTH = '/api/v1/auth';
const TAREFAS = '/api/v1/tasks';
const SENHA = 'senha-segura-123';

/** Cadastra uma conta e devolve o cookie de sessão pronto para o cabeçalho Cookie. */
async function cadastrar(app: Express, email: string) {
  const res = await request(app)
    .post(`${AUTH}/sign-up/email`)
    .set('Origin', ORIGEM)
    .send({ name: 'Pessoa Teste', email, password: SENHA });
  const cookie = (res.headers['set-cookie'] as unknown as string[] | undefined)?.map((c) => c.split(';')[0]).join('; ');
  return { res, cookie: cookie ?? '' };
}

let banco: BancoDeTeste;

// As rotas privadas (tarefas) usam o Prisma de verdade sobre um Postgres em memória.
beforeAll(async () => {
  banco = await criarBancoDeTeste();
}, 60_000);

beforeEach(async () => {
  await banco.limpar();
});

afterAll(async () => {
  await banco.fechar();
});

describe('autenticação com sessão real (Better Auth)', () => {
  it('SES-01: cadastro por e-mail e senha cria a conta e abre a sessão em um cookie httpOnly', async () => {
    const { app } = buildAuthTestApp();
    const { res } = await cadastrar(app, 'ana@example.com');
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('ana@example.com');
    expect(JSON.stringify(res.body)).not.toContain(SENHA);
    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => /session_token/.test(c) && /HttpOnly/i.test(c) && /SameSite=Lax/i.test(c))).toBe(true);
  });

  it('TAR-02: rota privada sem sessão responde 401 no formato padrão', async () => {
    const { app } = buildAuthTestApp({}, banco.prisma);
    const res = await request(app).get(TAREFAS);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('SES-02: com o cookie da sessão, a rota privada responde e os dados ficam separados por pessoa', async () => {
    const { app } = buildAuthTestApp({}, banco.prisma);
    const ana = await cadastrar(app, 'ana@example.com');
    const beto = await cadastrar(app, 'beto@example.com');

    const criada = await request(app)
      .post(TAREFAS)
      .set('Cookie', ana.cookie)
      .send({ titulo: 'da Ana', prazo: '2026-12-20T12:00:00Z' });
    expect(criada.status).toBe(201);

    const daAna = await request(app).get(TAREFAS).set('Cookie', ana.cookie);
    expect(daAna.status).toBe(200);
    expect(daAna.body).toHaveLength(1);

    const doBeto = await request(app).get(TAREFAS).set('Cookie', beto.cookie);
    expect(doBeto.status).toBe(200);
    expect(doBeto.body).toEqual([]);

    const cruzada = await request(app)
      .patch(`${TAREFAS}/${criada.body.id}`)
      .set('Cookie', beto.cookie)
      .send({ titulo: 'invadida', prazo: '2026-12-20T12:00:00Z', status: 'concluida' });
    expect(cruzada.status).toBe(404);
  });

  it('SES-03: login com a senha certa abre sessão; com a senha errada é recusado sem pistas', async () => {
    const { app } = buildAuthTestApp();
    await cadastrar(app, 'ana@example.com');

    const certa = await request(app)
      .post(`${AUTH}/sign-in/email`)
      .set('Origin', ORIGEM)
      .send({ email: 'ana@example.com', password: SENHA });
    expect(certa.status).toBe(200);

    const errada = await request(app)
      .post(`${AUTH}/sign-in/email`)
      .set('Origin', ORIGEM)
      .send({ email: 'ana@example.com', password: 'outra-senha-123' });
    expect(errada.status).toBe(401);
    const inexistente = await request(app)
      .post(`${AUTH}/sign-in/email`)
      .set('Origin', ORIGEM)
      .send({ email: 'ninguem@example.com', password: SENHA });
    expect(inexistente.status).toBe(401);
    expect(inexistente.body.code).toBe(errada.body.code);
  });

  it('SES-04: cadastro recusa e-mail repetido e senha curta', async () => {
    const { app } = buildAuthTestApp();
    await cadastrar(app, 'ana@example.com');
    const repetido = await cadastrar(app, 'ana@example.com');
    expect(repetido.res.status).toBe(422);

    const curta = await request(app)
      .post(`${AUTH}/sign-up/email`)
      .set('Origin', ORIGEM)
      .send({ name: 'X', email: 'x@example.com', password: '1234567' });
    expect(curta.status).toBe(400);
  });

  it('SES-05: sair encerra a sessão: o mesmo cookie deixa de valer', async () => {
    const { app } = buildAuthTestApp({}, banco.prisma);
    const { cookie } = await cadastrar(app, 'ana@example.com');
    expect((await request(app).get(TAREFAS).set('Cookie', cookie)).status).toBe(200);

    const saida = await request(app).post(`${AUTH}/sign-out`).set('Origin', ORIGEM).set('Cookie', cookie).send({});
    expect(saida.status).toBe(200);
    expect((await request(app).get(TAREFAS).set('Cookie', cookie)).status).toBe(401);
  });

  it('SES-06: o CORS só libera a origem do front (WEB_ORIGIN), com cookies', async () => {
    const { app } = buildAuthTestApp();
    const permitida = await request(app)
      .options(`${AUTH}/sign-in/email`)
      .set('Origin', ORIGEM)
      .set('Access-Control-Request-Method', 'POST');
    expect(permitida.headers['access-control-allow-origin']).toBe(ORIGEM);
    expect(permitida.headers['access-control-allow-credentials']).toBe('true');

    // O cabeçalho é sempre o do front: uma página de outra origem nunca é liberada e o navegador bloqueia a leitura.
    const outra = await request(app)
      .options(`${AUTH}/sign-in/email`)
      .set('Origin', 'https://site-malicioso.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(outra.headers['access-control-allow-origin']).toBe(ORIGEM);
  });

  it('SES-07: em produção o cookie de sessão é Secure', async () => {
    const { app } = buildAuthTestApp({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://x',
      BETTER_AUTH_SECRET: 'x'.repeat(32),
      BETTER_AUTH_URL: 'https://foca.example',
      WEB_ORIGIN: 'https://foca.example',
      TRUST_PROXY: '1',
    });
    const res = await request(app)
      .post(`${AUTH}/sign-up/email`)
      .set('Origin', 'https://foca.example')
      .send({ name: 'Ana', email: 'ana@example.com', password: SENHA });
    expect(res.status).toBe(200);
    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.every((c) => /Secure/i.test(c))).toBe(true);
  });
});
