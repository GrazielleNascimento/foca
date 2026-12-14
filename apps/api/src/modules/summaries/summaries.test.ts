import { PrismaPg } from '@prisma/adapter-pg';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeLlmProvider, step } from '../../providers/llm/index.js';
import { PrismaClient } from '../../generated/prisma/client.js';
import { createApp } from '../../app.js';
import { loadConfig } from '../../lib/config.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { buildTestApp, como, request } from '../../test/helpers.js';

const BASE = '/api/v1/summaries';
const MATERIAIS = '/api/v1/materials/text';
const ID_QUALQUER = '0b0e0f6e-3b7c-4f0a-9d0a-111111111111';

let banco: BancoDeTeste;
let app: ReturnType<typeof buildTestApp>['app'];
let llm: FakeLlmProvider;

beforeAll(async () => {
  banco = await criarBancoDeTeste();
}, 60_000);

beforeEach(async () => {
  await banco.limpar();
  montar();
});

afterAll(async () => {
  await banco.fechar();
});

const resumoValido = (titulo = 'Redes de computadores') => ({
  titulo,
  resumo: 'Resumo fiel do material.',
  pontosChave: ['ponto 1', 'ponto 2', 'ponto 3'],
  perguntasRevisao: ['pergunta 1?', 'pergunta 2?'],
});

/**
 * Monta o app com um fake de LLM novo. O limite diário é o UsageService real (createApp o monta quando há banco),
 * configurado pelas variáveis de `env` (ex.: SUMMARY_DAILY_LIMIT).
 */
function montar(passos: Parameters<typeof step.json>[0][] = [], env: Record<string, string> = {}) {
  llm = new FakeLlmProvider(passos.map((p) => step.json(p)));
  app = buildTestApp(env, banco.prisma, { llm }).app;
}

/** Soma dos usos de resumo gravados em AiUsage para a pessoa (o que o UsageService real contou). */
const usoDeResumos = async (userId = 'u1'): Promise<number> =>
  (await banco.prisma.aiUsage.aggregate({ where: { userId, tipo: 'resumo' }, _sum: { quantidade: true } }))._sum
    .quantidade ?? 0;

const textoCom = (n: number) => 'lorem ipsum '.repeat(Math.ceil(n / 12)).slice(0, n);

const criarMaterial = async (userId: string, texto = 'Conteúdo da aula de redes.') =>
  (await como(app, userId).post(MATERIAIS).send({ titulo: 'Aula', texto })).body.id as string;

const resumir = (userId: string, corpo: Record<string, unknown>) => como(app, userId).post(BASE).send(corpo);

const contarResumos = () => banco.prisma.summary.count();

describe('resumos: autenticação, dono e validação', () => {
  it('RES-09: sem sessão, as três rotas respondem 401 UNAUTHORIZED', async () => {
    const respostas = await Promise.all([
      request(app).post(BASE).send({ materialId: ID_QUALQUER }),
      request(app).get(BASE),
      request(app).get(`${BASE}/${ID_QUALQUER}`),
    ]);
    for (const res of respostas) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
    expect(llm.calls).toHaveLength(0);
  });

  it('RES-11: userId enviado no corpo é ignorado; o dono vem da sessão', async () => {
    montar([resumoValido()]);
    const materialId = await criarMaterial('u1');
    const res = await resumir('u1', { materialId, userId: 'u-falso' });
    expect(res.status).toBe(201);
    expect(await banco.prisma.summary.count({ where: { userId: 'u-falso' } })).toBe(0);
    expect(await banco.prisma.summary.count({ where: { userId: 'u1' } })).toBe(1);
  });

  it.each([
    ['materialId que não é UUID', { materialId: 'abc' }],
    ['materialId ausente', {}],
    ['foco com mais de 200 caracteres', { materialId: ID_QUALQUER, foco: 'f'.repeat(201) }],
    ['tamanho fora de curto e medio', { materialId: ID_QUALQUER, tamanho: 'longo' }],
  ])('RES-08: %s é 400 VALIDATION_ERROR, sem chamar o modelo', async (_nome, corpo) => {
    montar([resumoValido()]);
    const res = await resumir('u1', corpo);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(llm.calls).toHaveLength(0);
    expect(await contarResumos()).toBe(0);
  });

  it('RES-08: :id que não é UUID é 400 VALIDATION_ERROR', async () => {
    const res = await como(app, 'u1').get(`${BASE}/nao-e-uuid`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('RES-08: ?materialId= que não é UUID é 400 VALIDATION_ERROR', async () => {
    const res = await como(app, 'u1').get(`${BASE}?materialId=abc`);
    expect(res.status).toBe(400);
  });

  it('MAT-08: resumir o material de outra pessoa é 404, sem chamar o modelo e sem criar nada', async () => {
    montar([resumoValido()]);
    const materialId = await criarMaterial('u1');
    const res = await resumir('u2', { materialId });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(llm.calls).toHaveLength(0);
    expect(await contarResumos()).toBe(0);
    expect(await usoDeResumos()).toBe(0);
  });

  it('MAT-08: ler o resumo de outra pessoa é 404', async () => {
    montar([resumoValido()]);
    const materialId = await criarMaterial('u1');
    const { id } = (await resumir('u1', { materialId })).body;
    const res = await como(app, 'u2').get(`${BASE}/${id}`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('MAT-08: filtrar a lista pelo material de outra pessoa devolve lista vazia, sem vazar nada', async () => {
    montar([resumoValido()]);
    const materialId = await criarMaterial('u1');
    await resumir('u1', { materialId });
    const res = await como(app, 'u2').get(`${BASE}?materialId=${materialId}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});

describe('resumos: gerar (RES-01, RES-10, CON-11, CON-12, RES-02)', () => {
  it('RES-01: resumo de um material seu: 201 com os campos do contrato, salvo e vinculado a pessoa e material', async () => {
    montar([resumoValido()]);
    const materialId = await criarMaterial('u1');
    const res = await resumir('u1', { materialId, foco: '  só índices  ', tamanho: 'curto' });

    expect(res.status).toBe(201);
    expect(Object.keys(res.body).sort()).toEqual(
      ['criadoEm', 'id', 'materialId', 'perguntasRevisao', 'pontosChave', 'resumo', 'titulo'].sort(),
    );
    expect(res.body).toMatchObject({ materialId, titulo: 'Redes de computadores', resumo: 'Resumo fiel do material.' });
    expect(res.body.pontosChave).toHaveLength(3);
    expect(Number.isNaN(Date.parse(res.body.criadoEm))).toBe(false);

    const salvo = await banco.prisma.summary.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(salvo.userId).toBe('u1');
    expect(salvo.materialId).toBe(materialId);
    expect(llm.calls[0]!.params.messages[1]!.content).toContain('Foco: só índices');
  });

  it('RES-10: o uso registrado é exatamente 1 resumo', async () => {
    montar([resumoValido()]);
    const materialId = await criarMaterial('u1');
    await resumir('u1', { materialId });
    expect(await usoDeResumos()).toBe(1);
  });

  it('CON-11: limite diário atingido é 429 DAILY_LIMIT_REACHED, sem chamar o modelo e sem salvar', async () => {
    montar([resumoValido(), resumoValido()], { SUMMARY_DAILY_LIMIT: '1' });
    const materialId = await criarMaterial('u1');
    expect((await resumir('u1', { materialId })).status).toBe(201);

    const res = await resumir('u1', { materialId });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('DAILY_LIMIT_REACHED');
    expect(llm.calls).toHaveLength(1);
    expect(await contarResumos()).toBe(1);
    expect(await usoDeResumos()).toBe(1);
  });

  it('CON-11: dois pedidos simultâneos com limite 1: um é 201 e o outro 429, e o modelo roda uma vez só', async () => {
    // Dois pedidos intercalados provam que o service não faz "ler e depois gravar" (os dois passariam); que o
    // UPDATE condicional trava a linha é garantia do Postgres (ver usage.test.ts).
    // O PGlite só atende uma conexão por vez: solta a do cliente comum e usa um só pool, de 1 conexão.
    await banco.prisma.$disconnect();
    const prismaDeUmaConexao = new PrismaClient({ adapter: new PrismaPg({ connectionString: banco.url, max: 1 }) });
    try {
      llm = new FakeLlmProvider([step.json(resumoValido()), step.json(resumoValido())]);
      app = buildTestApp({ SUMMARY_DAILY_LIMIT: '1' }, prismaDeUmaConexao, { llm }).app;
      const materialId = await criarMaterial('u1');
      const [a, b] = await Promise.all([resumir('u1', { materialId }), resumir('u1', { materialId })]);
      expect([a.status, b.status].sort()).toEqual([201, 429]);
      expect(llm.calls).toHaveLength(1);
      // Confere pelo mesmo cliente (o PGlite não aceita outra conexão enquanto este pool estiver aberto).
      expect(await prismaDeUmaConexao.summary.count()).toBe(1);
      const uso = await prismaDeUmaConexao.aiUsage.aggregate({ where: { tipo: 'resumo' }, _sum: { quantidade: true } });
      expect(uso._sum.quantidade).toBe(1);
    } finally {
      await prismaDeUmaConexao.$disconnect();
    }
  });

  it('CON-11: o limite é por pessoa: u1 no limite não impede u2', async () => {
    montar([resumoValido(), resumoValido()], { SUMMARY_DAILY_LIMIT: '1' });
    const m1 = await criarMaterial('u1');
    const m2 = await criarMaterial('u2');
    expect((await resumir('u1', { materialId: m1 })).status).toBe(201);
    expect((await resumir('u2', { materialId: m2 })).status).toBe(201);
  });

  it('CON-11: resumo que falha devolve o uso, e a pessoa ainda pode tentar de novo no limite 1', async () => {
    montar([], { SUMMARY_DAILY_LIMIT: '1' });
    llm.enqueue(step.error(new Error('quota')), step.json(resumoValido()));
    const materialId = await criarMaterial('u1');
    expect((await resumir('u1', { materialId })).status).toBe(503);
    expect(await usoDeResumos()).toBe(0);
    expect((await resumir('u1', { materialId })).status).toBe(201);
    expect(await usoDeResumos()).toBe(1);
  });

  it('CON-12: schema inválido e depois válido: 201 e o modelo é chamado 2 vezes', async () => {
    montar();
    llm.enqueue(step.json({ titulo: 'fora do schema' }), step.json(resumoValido()));
    const materialId = await criarMaterial('u1');
    const res = await resumir('u1', { materialId });
    expect(res.status).toBe(201);
    expect(llm.calls).toHaveLength(2);
  });

  it('CON-12: inválido duas vezes: 503, nada salvo e sobra 1 passo na fila (só 2 chamadas)', async () => {
    montar();
    llm.enqueue(step.invalidJson(), step.json({ titulo: 'fora do schema' }), step.json(resumoValido()));
    const materialId = await criarMaterial('u1');
    const res = await resumir('u1', { materialId });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_UNAVAILABLE');
    expect(res.body.error.message).toBe('Não foi possível gerar o resumo agora. Tente de novo em instantes.');
    expect(await contarResumos()).toBe(0);
    expect(llm.pending).toBe(1);
    expect(await usoDeResumos()).toBe(0);
  });

  it('RES-02: provedor fora do ar: 503 AI_UNAVAILABLE sem nova tentativa e sem salvar', async () => {
    montar();
    llm.enqueue(step.error(new Error('quota')), step.json(resumoValido()));
    const materialId = await criarMaterial('u1');
    const res = await resumir('u1', { materialId });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_UNAVAILABLE');
    expect(llm.pending).toBe(1);
    expect(await contarResumos()).toBe(0);
    expect(await usoDeResumos()).toBe(0);
  });
});

describe('resumos: sem provedor de IA (RES-16)', () => {
  /** App sem `llm`, como a API em desenvolvimento sem a chave do provedor de IA. */
  beforeEach(() => {
    app = buildTestApp({ SUMMARY_DAILY_LIMIT: '1' }, banco.prisma).app;
  });

  it('RES-16: GET /summaries e GET /summaries/:id estão registrados e funcionam (lista vazia e 404)', async () => {
    const lista = await como(app, 'u1').get(BASE);
    expect(lista.status).toBe(200);
    expect(lista.body).toEqual([]);
    expect((await como(app, 'u1').get(`${BASE}/${ID_QUALQUER}`)).status).toBe(404);
  });

  it('RES-16: GET /summaries lista e lê resumos que já existiam', async () => {
    const materialId = await criarMaterial('u1');
    const salvo = await banco.prisma.summary.create({
      data: { userId: 'u1', materialId, ...resumoValido('antigo') },
      select: { id: true },
    });
    expect((await como(app, 'u1').get(BASE)).body).toHaveLength(1);
    const lido = await como(app, 'u1').get(`${BASE}/${salvo.id}`);
    expect(lido.status).toBe(200);
    expect(lido.body.titulo).toBe('antigo');
  });

  it('RES-16: POST /summaries responde 503 AI_UNAVAILABLE sem consumir uso e sem salvar', async () => {
    const materialId = await criarMaterial('u1');
    const res = await resumir('u1', { materialId });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_UNAVAILABLE');
    expect(await contarResumos()).toBe(0);
    expect(await usoDeResumos()).toBe(0);
    // O limite era 1 e nada foi gasto: um app com IA ainda deixa a pessoa resumir.
    montar([resumoValido()], { SUMMARY_DAILY_LIMIT: '1' });
    expect((await resumir('u1', { materialId })).status).toBe(201);
  });

  it('RES-16: sem IA, material de outra pessoa continua 404 e corpo inválido continua 400', async () => {
    const materialId = await criarMaterial('u1');
    expect((await resumir('u2', { materialId })).status).toBe(404);
    expect((await resumir('u1', { materialId: 'abc' })).status).toBe(400);
  });
});

describe('resumos: tempo limite do pedido pela rota (TLM-04, TLM-06, TLM-08, TLM-09)', () => {
  const CHAVE_FALSA = 'sk_live_9f8e7d6c5b4a3210zzYYxx';
  const TRECHO_DO_MATERIAL = 'segredo-do-aluno-ana-123';

  /** App com orçamento de 150 ms (a config recusa menos de 10 s, então o teste passa o valor direto ao createApp). */
  function appComOrcamento(llmDoTeste: FakeLlmProvider, linhasDeLog: string[]) {
    const config = { ...loadConfig({ NODE_ENV: 'test', GEMINI_API_KEY: CHAVE_FALSA }), SUMMARY_TIMEOUT_MS: 150 };
    const logger = pino({ level: 'info' }, { write: (linha: string) => linhasDeLog.push(linha) });
    return createApp({ config, logger, prisma: banco.prisma, llm: llmDoTeste });
  }

  it('TLM-09: POST /summaries com modelo que não responde devolve 503 AI_UNAVAILABLE no prazo, sem salvar e sem gastar cota', async () => {
    const linhas: string[] = [];
    llm = new FakeLlmProvider([step.hang()]);
    app = appComOrcamento(llm, linhas);
    const materialId = await criarMaterial('u1');

    const inicio = Date.now();
    const res = await resumir('u1', { materialId });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_UNAVAILABLE');
    expect(Date.now() - inicio).toBeLessThan(3_000);
    expect(await contarResumos()).toBe(0);
    expect(await usoDeResumos()).toBe(0);
    // O modelo foi chamado uma vez só e o resto da API segue de pé.
    expect(llm.calls).toHaveLength(1);
    expect((await como(app, 'u1').get(BASE)).status).toBe(200);
  });

  it('TLM-06: depois do estouro do orçamento, a pessoa pode tentar de novo no limite 1 (o uso foi devolvido)', async () => {
    llm = new FakeLlmProvider([step.hang(), step.json(resumoValido())]);
    const config = { ...loadConfig({ NODE_ENV: 'test', SUMMARY_DAILY_LIMIT: '1' }), SUMMARY_TIMEOUT_MS: 150 };
    app = createApp({ config, logger: pino({ level: 'silent' }), prisma: banco.prisma, llm });
    const materialId = await criarMaterial('u1');

    expect((await resumir('u1', { materialId })).status).toBe(503);
    expect((await resumir('u1', { materialId })).status).toBe(201);
    expect(await usoDeResumos()).toBe(1);
  });

  it('TLM-08: o log do 503 traz a causa descrita (tipo e status), sem a chave configurada nem o texto do material', async () => {
    const linhas: string[] = [];
    const erroDoGemini = Object.assign(
      new Error(
        JSON.stringify({ error: { code: 503, message: `Alta demanda (${CHAVE_FALSA})`, status: 'UNAVAILABLE' } }),
      ),
      { name: 'ApiError', status: 503 },
    );
    llm = new FakeLlmProvider([step.error(erroDoGemini)]);
    app = appComOrcamento(llm, linhas);
    const materialId = (
      await como(app, 'u1')
        .post(MATERIAIS)
        .send({ titulo: 'Aula', texto: `Conteúdo com ${TRECHO_DO_MATERIAL}.` })
    ).body.id as string;

    const res = await resumir('u1', { materialId });

    expect(res.status).toBe(503);
    const todas = linhas.join('');
    const erroDeServidor = linhas
      .map((l) => JSON.parse(l) as Record<string, unknown>)
      .find((l) => l.msg === 'erro de servidor');
    expect(erroDeServidor).toMatchObject({
      code: 'AI_UNAVAILABLE',
      status: 503,
      causa: { tipo: 'provedor', status: 503 },
    });
    expect(todas).not.toContain(CHAVE_FALSA);
    expect(todas).not.toContain(TRECHO_DO_MATERIAL);
    // A resposta ao cliente também é genérica.
    expect(JSON.stringify(res.body)).not.toContain(CHAVE_FALSA);
  });
});

describe('resumos: material longo (RES-10, RES-12)', () => {
  const LONGO = { SUMMARY_MAX_INPUT_CHARS: '3000' };

  it('RES-10: material longo gera 201 e conta exatamente 1 uso de resumo', async () => {
    montar(
      Array.from({ length: 12 }, () => resumoValido()),
      LONGO,
    );
    const materialId = await criarMaterial('u1', textoCom(7000));
    const res = await resumir('u1', { materialId });
    expect(res.status).toBe(201);
    expect(llm.calls.length).toBeGreaterThan(2);
    expect(await usoDeResumos()).toBe(1);
    expect(await contarResumos()).toBe(1);
  });

  it('RES-12: uma parte falha no meio: 503, nenhum resumo salvo e nenhum uso registrado', async () => {
    montar();
    llm.enqueue(step.json(resumoValido()), step.error(), step.json(resumoValido()));
    app = buildTestApp(LONGO, banco.prisma, { llm }).app;
    const materialId = await criarMaterial('u1', textoCom(7000));
    const res = await resumir('u1', { materialId });
    expect(res.status).toBe(503);
    expect(await contarResumos()).toBe(0);
    expect(await usoDeResumos()).toBe(0);
  });
});

describe('resumos: listar e ler (RES-06, RES-07)', () => {
  it('RES-06: lista só os resumos da pessoa, do mais recente ao mais antigo, sem o conteúdo, com filtro por material', async () => {
    montar([resumoValido('primeiro'), resumoValido('segundo'), resumoValido('terceiro'), resumoValido('de outra')]);
    const m1 = await criarMaterial('u1');
    const m2 = await criarMaterial('u1');
    const m3 = await criarMaterial('u2');
    await resumir('u1', { materialId: m1 });
    await resumir('u1', { materialId: m2 });
    await resumir('u1', { materialId: m1 });
    await resumir('u2', { materialId: m3 });

    const lista = await como(app, 'u1').get(BASE);
    expect(lista.status).toBe(200);
    expect(lista.body.map((r: { titulo: string }) => r.titulo)).toEqual(['terceiro', 'segundo', 'primeiro']);
    expect(Object.keys(lista.body[0]).sort()).toEqual(['criadoEm', 'id', 'materialId', 'titulo']);

    const filtrada = await como(app, 'u1').get(`${BASE}?materialId=${m1}`);
    expect(filtrada.body.map((r: { titulo: string }) => r.titulo)).toEqual(['terceiro', 'primeiro']);
  });

  it('RES-07: devolve o resumo completo de um resumo seu', async () => {
    montar([resumoValido()]);
    const materialId = await criarMaterial('u1');
    const criado = (await resumir('u1', { materialId })).body;
    const res = await como(app, 'u1').get(`${BASE}/${criado.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(criado);
  });
});
