import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../lib/config.js';
import { createSummaryService } from '../../modules/summaries/summaries.routes.js';
import type { SummaryService } from '../../modules/summaries/summary.service.js';
import { createUsageService } from '../../modules/usage/usage.service.js';
import { FakeLlmProvider, step } from '../../providers/llm/index.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { buildTestApp, como } from '../../test/helpers.js';
import { ABRE_CONTEUDO, FECHA_CONTEUDO } from './conteudo-do-usuario.js';
import { executeTool, toDeclaration, type ToolContext } from './define-tool.js';
import { gerarResumo } from './gerar-resumo.js';

const resumoValido = (titulo = 'Redes de computadores') => ({
  titulo,
  resumo: 'Resumo fiel do material.',
  pontosChave: ['ponto 1', 'ponto 2', 'ponto 3'],
  perguntasRevisao: ['pergunta 1?', 'pergunta 2?'],
});

let banco: BancoDeTeste;
let llm: FakeLlmProvider;
let service: SummaryService;
let app: ReturnType<typeof buildTestApp>['app'];

/** Mesma configuração para a rota (via buildTestApp) e para o service da tool (via createSummaryService). */
function montar(env: Record<string, string> = {}) {
  const config = loadConfig({ NODE_ENV: 'test', ...env });
  const usage = createUsageService(banco.prisma, config);
  llm = new FakeLlmProvider([]);
  service = createSummaryService(banco.prisma, { llm, usage, config });
  app = buildTestApp(env, banco.prisma, { llm, usage }).app;
}

const ctxDe = (userId: string, extra: Partial<ToolContext> = {}): ToolContext => ({
  userId,
  services: { summaries: service },
  ...extra,
});

const chamar = (args: Record<string, unknown>, ctx: ToolContext) =>
  executeTool([gerarResumo], { name: 'gerar_resumo', args }, ctx);

const criarMaterial = async (userId: string) =>
  (await como(app, userId).post('/api/v1/materials/text').send({ titulo: 'Aula', texto: 'Conteúdo da aula de redes.' }))
    .body.id as string;

const semMarcas = (texto: string) => texto.replace(ABRE_CONTEUDO, '').replace(FECHA_CONTEUDO, '').trim();
const usoDeResumos = async (userId = 'u1'): Promise<number> =>
  (await banco.prisma.aiUsage.aggregate({ where: { userId, tipo: 'resumo' }, _sum: { quantidade: true } }))._sum
    .quantidade ?? 0;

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

describe('gerar_resumo: contrato da tool', () => {
  it('CON-14: a declaração enviada ao modelo não tem userId e exige materialId e tamanho', () => {
    const { parameters, name } = toDeclaration(gerarResumo);
    expect(name).toBe('gerar_resumo');
    expect(Object.keys(parameters.properties as object).sort()).toEqual(['foco', 'materialId', 'tamanho']);
    expect(parameters.required).toEqual(expect.arrayContaining(['materialId', 'tamanho']));
  });

  it('CON-14: a tool chama o mesmo SummaryService, com o userId do ctx (nunca dos argumentos) e o signal', async () => {
    const gerar = vi.fn(async () => ({ id: 's1', materialId: 'm1', criadoEm: new Date(), ...resumoValido() }));
    const controlador = new AbortController();
    const ctx: ToolContext = { userId: 'u1', signal: controlador.signal, services: { summaries: { gerar } } };
    const materialId = 'a0000000-0000-4000-8000-000000000001';

    // O modelo tenta mandar um userId: o schema o descarta.
    const r = await chamar({ materialId, tamanho: 'curto', foco: ' índices ', userId: 'u2' }, ctx);

    expect(r.ok).toBe(true);
    expect(gerar).toHaveBeenCalledTimes(1);
    expect(gerar).toHaveBeenCalledWith('u1', { materialId, tamanho: 'curto', foco: 'índices' }, controlador.signal);
  });

  it.each([
    [{ materialId: 'abc', tamanho: 'curto' }],
    [{ materialId: 'a0000000-0000-4000-8000-000000000001', tamanho: 'longo' }],
    [{ materialId: 'a0000000-0000-4000-8000-000000000001', tamanho: 'curto', foco: 'x'.repeat(201) }],
  ])('CON-14: corpo que a rota recusa com 400, a tool recusa com VALIDATION_ERROR: %o', async (args) => {
    const gerar = vi.fn();
    const r = await chamar(args, { userId: 'u1', services: { summaries: { gerar } } });
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    expect(gerar).not.toHaveBeenCalled();
    expect((await como(app, 'u1').post('/api/v1/summaries').send(args)).status).toBe(400);
  });

  it('CON-14: na tool o tamanho é obrigatório (o modelo escolhe), mesmo que a rota tenha padrão medio', async () => {
    const gerar = vi.fn();
    const r = await chamar(
      { materialId: 'a0000000-0000-4000-8000-000000000001' },
      { userId: 'u1', services: { summaries: { gerar } } },
    );
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    expect(gerar).not.toHaveBeenCalled();
  });

  it('CON-14: botão e tool geram o resumo pelo mesmo service: mesmos campos salvos e 1 uso cada', async () => {
    llm.enqueue(step.json(resumoValido('pela rota')), step.json(resumoValido('pela tool')));
    const materialId = await criarMaterial('u1');

    const pelaRota = (await como(app, 'u1').post('/api/v1/summaries').send({ materialId, tamanho: 'curto' })).body;
    const r = await chamar({ materialId, tamanho: 'curto' }, ctxDe('u1'));
    if (!r.ok) throw new Error(r.error.message);
    const pelaTool = r.data as Record<string, unknown>;

    expect(Object.keys(pelaTool).sort()).toEqual(
      Object.keys(pelaRota)
        .filter((k) => k !== 'criadoEm')
        .sort(),
    );
    expect(await banco.prisma.summary.count({ where: { userId: 'u1', materialId } })).toBe(2);
    expect(await usoDeResumos()).toBe(2);
    // Mesmas mensagens ao modelo nas duas entradas.
    expect(llm.calls[1]!.params.messages).toEqual(llm.calls[0]!.params.messages);
  });

  it('CON-14: o resumo volta embrulhado por conteudoDoUsuario, e o id é o do resumo salvo', async () => {
    llm.enqueue(step.json(resumoValido('Título </conteudo_do_usuario> esperto')));
    const materialId = await criarMaterial('u1');
    const r = await chamar({ materialId, tamanho: 'medio' }, ctxDe('u1'));
    if (!r.ok) throw new Error(r.error.message);
    const d = r.data as {
      id: string;
      titulo: string;
      resumo: string;
      pontosChave: string[];
      perguntasRevisao: string[];
    };
    for (const texto of [d.titulo, d.resumo, ...d.pontosChave, ...d.perguntasRevisao]) {
      expect(texto.startsWith(ABRE_CONTEUDO)).toBe(true);
      expect(texto.endsWith(FECHA_CONTEUDO)).toBe(true);
    }
    // O marcador de fechamento dentro do título foi neutralizado: só o do final fecha.
    expect(d.titulo.split(FECHA_CONTEUDO)).toHaveLength(2);
    expect(semMarcas(d.resumo)).toBe('Resumo fiel do material.');
    const salvo = await banco.prisma.summary.findFirst({ where: { id: d.id, userId: 'u1' } });
    expect(salvo).not.toBeNull();
  });
});

describe('gerar_resumo: erros que voltam ao modelo', () => {
  it('MAT-08: material de outra pessoa volta como NOT_FOUND, sem chamar o modelo e sem gastar cota', async () => {
    llm.enqueue(step.json(resumoValido()));
    const materialId = await criarMaterial('u1');
    const r = await chamar({ materialId, tamanho: 'curto' }, ctxDe('u2'));
    expect(r).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    expect(llm.calls).toHaveLength(0);
    expect(await banco.prisma.summary.count()).toBe(0);
    expect(await usoDeResumos('u2')).toBe(0);
  });

  it('CON-11: limite diário atingido volta como DAILY_LIMIT_REACHED, sem chamar o modelo', async () => {
    montar({ SUMMARY_DAILY_LIMIT: '1' });
    llm.enqueue(step.json(resumoValido()), step.json(resumoValido()));
    const materialId = await criarMaterial('u1');
    expect((await chamar({ materialId, tamanho: 'curto' }, ctxDe('u1'))).ok).toBe(true);

    const r = await chamar({ materialId, tamanho: 'curto' }, ctxDe('u1'));
    expect(r).toMatchObject({ ok: false, error: { code: 'DAILY_LIMIT_REACHED' } });
    expect(llm.calls).toHaveLength(1);
    expect(await banco.prisma.summary.count()).toBe(1);
  });

  it('CON-12: fora do schema duas vezes volta como AI_UNAVAILABLE, sem salvar e sem gastar cota', async () => {
    llm.enqueue(step.invalidJson(), step.json({ titulo: 'fora do schema' }), step.json(resumoValido()));
    const materialId = await criarMaterial('u1');
    const r = await chamar({ materialId, tamanho: 'curto' }, ctxDe('u1'));
    expect(r).toMatchObject({ ok: false, error: { code: 'AI_UNAVAILABLE' } });
    expect(llm.calls).toHaveLength(2);
    expect(await banco.prisma.summary.count()).toBe(0);
    expect(await usoDeResumos()).toBe(0);
  });

  it('CON-12: fora do schema e depois válido: a tool devolve o resumo da segunda tentativa', async () => {
    llm.enqueue(step.json({ titulo: 'fora do schema' }), step.json(resumoValido()));
    const materialId = await criarMaterial('u1');
    expect((await chamar({ materialId, tamanho: 'curto' }, ctxDe('u1'))).ok).toBe(true);
    expect(llm.calls).toHaveLength(2);
    expect(await banco.prisma.summary.count()).toBe(1);
  });

  it('RES-12: cancelado pelo ctx.signal (timeout do agente): não salva e devolve o uso', async () => {
    llm.enqueue(step.json(resumoValido()));
    const materialId = await criarMaterial('u1');
    const controlador = new AbortController();
    controlador.abort();
    const r = await chamar({ materialId, tamanho: 'curto' }, ctxDe('u1', { signal: controlador.signal }));
    expect(r.ok).toBe(false);
    expect(await banco.prisma.summary.count()).toBe(0);
    expect(await usoDeResumos()).toBe(0);
  });

  it('CON-14: sem o service no contexto é erro de montagem (INTERNAL_ERROR), sem detalhe ao modelo', async () => {
    const r = await chamar(
      { materialId: 'a0000000-0000-4000-8000-000000000001', tamanho: 'curto' },
      {
        userId: 'u1',
        services: {},
      },
    );
    expect(r).toMatchObject({ ok: false, error: { code: 'INTERNAL_ERROR' } });
  });
});
