import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../lib/config.js';
import type { PrismaClient } from '../../lib/prisma.js';
import { LIMITE_DO_AUDIO_BYTES } from './materials.schemas.js';
import { FakeSttProvider, step, type FakeSttStep } from '../../providers/stt/index.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { buildTestApp, como, request } from '../../test/helpers.js';
import { UsageRepository } from '../usage/usage.repository.js';
import type { TipoDeUso } from '../usage/usage.schemas.js';
import { limitesDeUsoDaConfig, UsageService } from '../usage/usage.service.js';
import { TAMANHO_DO_TRECHO } from './trechos.js';

const BASE = '/api/v1/materials';

let banco: BancoDeTeste;

beforeAll(async () => {
  banco = await criarBancoDeTeste();
}, 60_000);

beforeEach(async () => {
  await banco.limpar();
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await banco.fechar();
});

/** Áudio mínimo: só os bytes de assinatura de um ogg, preenchidos até um tamanho qualquer. */
const ogg = (total = 64) => Buffer.concat([Buffer.from('OggS\x00\x02', 'latin1'), Buffer.alloc(total - 6, 0x20)]);

/** Usa o UsageService de verdade (banco em memória). `limites` sobrescreve só os tipos informados. */
function montar(passos: FakeSttStep[] = [], limites: Partial<Record<TipoDeUso, number>> = {}) {
  const stt = new FakeSttProvider(passos);
  const usage = new UsageService(new UsageRepository(banco.prisma), {
    ...limitesDeUsoDaConfig(loadConfig({ NODE_ENV: 'test' })),
    ...limites,
  });
  const { app } = buildTestApp({}, banco.prisma, { stt, usage });
  return { app, stt, usage };
}

/** O que foi gravado em AiUsage (soma por pessoa e tipo). */
const registros = async () =>
  (await banco.prisma.aiUsage.findMany({ orderBy: [{ userId: 'asc' }, { tipo: 'asc' }] })).map((r) => ({
    userId: r.userId,
    tipo: r.tipo,
    quantidade: r.quantidade,
  }));

const enviar = (app: ReturnType<typeof montar>['app'], userId: string) => como(app, userId).post(`${BASE}/audio`);

const contarMateriais = () => banco.prisma.material.count();
const contarTrechos = () => banco.prisma.materialChunk.count();
const nadaSalvo = async () => {
  expect(await contarMateriais()).toBe(0);
  expect(await contarTrechos()).toBe(0);
};

describe('POST /materials/audio: sucesso', () => {
  it('MAT-04: transcreve, salva como material audio e responde 201 sem repetir a transcrição', async () => {
    const { app, stt } = montar([step.text('Hoje vamos falar de normalização.', 95.2)]);
    const res = await enviar(app, 'u1').field('titulo', 'Aula 3').attach('arquivo', ogg(), { filename: 'aula.ogg' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ tipo: 'audio', titulo: 'Aula 3', subjectId: null, duracaoSeg: 96 });
    expect(res.body.caracteres).toBe('Hoje vamos falar de normalização.'.length);
    expect(Object.keys(res.body).sort()).toEqual(
      ['caracteres', 'criadoEm', 'duracaoSeg', 'id', 'subjectId', 'tipo', 'titulo'].sort(),
    );
    expect(stt.calls).toHaveLength(1);
    expect(stt.calls[0]?.mimeType).toBe('audio/ogg');

    const salvo = await banco.prisma.material.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(salvo).toMatchObject({
      userId: 'u1',
      tipo: 'audio',
      textoCompleto: 'Hoje vamos falar de normalização.',
      duracaoSeg: 96,
      nomeArquivoOriginal: 'aula.ogg',
    });
  });

  it('MAT-04: a transcrição sai em GET /materials/:id', async () => {
    const { app } = montar([step.text('Texto falado.', 10)]);
    const criado = await enviar(app, 'u1').attach('arquivo', ogg(), { filename: 'aula.ogg' });
    const res = await como(app, 'u1').get(`${BASE}/${criado.body.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ tipo: 'audio', textoCompleto: 'Texto falado.' });
  });

  it('MAT-04: sem título usa o nome do arquivo sem extensão (aceita acentos)', async () => {
    const { app } = montar([step.text('Oi.', 1)]);
    const res = await enviar(app, 'u1').attach('arquivo', ogg(), { filename: 'Aula de Cálculo 1.final.ogg' });
    expect(res.status).toBe(201);
    expect(res.body.titulo).toBe('Aula de Cálculo 1.final');
  });

  it('MAT-04: sem título e com nome só de extensão usa "Áudio de DD/MM/AAAA"', async () => {
    const { app } = montar([step.text('Oi.', 1)]);
    const res = await enviar(app, 'u1').attach('arquivo', ogg(), { filename: '.ogg' });
    expect(res.status).toBe(201);
    expect(res.body.titulo).toMatch(/^Áudio de \d{2}\/\d{2}\/\d{4}$/);
  });

  it('MAT-04: nome do arquivo comprido é cortado em 200 caracteres no título e no nomeArquivoOriginal', async () => {
    const { app } = montar([step.text('Oi.', 1)]);
    const res = await enviar(app, 'u1').attach('arquivo', ogg(), { filename: `${'a'.repeat(300)}.ogg` });
    expect(res.status).toBe(201);
    expect(res.body.titulo).toHaveLength(200);
    const salvo = await banco.prisma.material.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(salvo.nomeArquivoOriginal).toHaveLength(200);
  });

  it('MAT-04: vincula a matéria da própria pessoa', async () => {
    const { app } = montar([step.text('Oi.', 1)]);
    const materia = await banco.prisma.subject.create({ data: { userId: 'u1', nome: 'Redes', cor: '#112233' } });
    const res = await enviar(app, 'u1').field('subjectId', materia.id).attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(res.status).toBe(201);
    expect(res.body.subjectId).toBe(materia.id);
  });

  it('MAT-12: divide a transcrição em trechos gravados com o material, sem teto de caracteres', async () => {
    const longo = 'Frase de exemplo sobre bancos de dados. '.repeat(1500).trim(); // ~60 mil caracteres
    const { app } = montar([step.text(longo, 3000)]);
    const res = await enviar(app, 'u1').attach('arquivo', ogg(), { filename: 'longa.ogg' });
    expect(res.status).toBe(201);
    expect(res.body.caracteres).toBe(longo.length);
    const trechos = await banco.prisma.materialChunk.findMany({
      where: { materialId: res.body.id },
      orderBy: { ordem: 'asc' },
    });
    expect(trechos.length).toBeGreaterThan(1);
    expect(trechos.every((t) => t.userId === 'u1' && t.texto.length <= TAMANHO_DO_TRECHO)).toBe(true);
    expect(trechos.map((t) => t.ordem)).toEqual(trechos.map((_, i) => i));
  });

  it('MAU-06: registra os segundos transcritos (arredondados para cima) no UsageService', async () => {
    const { app } = montar([step.text('Hoje vamos falar de normalização.', 95.2)]);
    await enviar(app, 'u1').attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(await registros()).toEqual([{ userId: 'u1', tipo: 'segundos_transcricao', quantidade: 96 }]);
  });
});

describe('POST /materials/audio: recusas sem salvar nada', () => {
  it('MAU-01: sem sessão responde 401 sem chamar o provedor nem gastar o limite', async () => {
    const { app, stt } = montar([step.text('x', 1)]);
    const res = await request(app).post(`${BASE}/audio`).attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(stt.calls).toHaveLength(0);
    expect(await registros()).toHaveLength(0);
    await nadaSalvo();
  });

  it('MAU-03: texto renomeado para .mp3 responde 415 UNSUPPORTED_FILE_TYPE sem chamar o provedor', async () => {
    const { app, stt } = montar([step.text('x', 1)]);
    const res = await enviar(app, 'u1').attach('arquivo', Buffer.from('olá'), {
      filename: 'aula.mp3',
      contentType: 'audio/mpeg',
    });
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');
    expect(stt.calls).toHaveLength(0);
    await nadaSalvo();
  });

  it('MAT-05: PDF não é aceito nesta rota (415)', async () => {
    const { app, stt } = montar([step.text('x', 1)]);
    const pdf = Buffer.from('%PDF-1.7\n conteúdo');
    const res = await enviar(app, 'u1').attach('arquivo', pdf, { filename: 'a.pdf' });
    expect(res.status).toBe(415);
    expect(stt.calls).toHaveLength(0);
  });

  it('MAT-05: arquivo de 25 MB + 1 byte responde 413 FILE_TOO_LARGE sem chamar o provedor', async () => {
    const { app, stt } = montar([step.text('x', 1)]);
    const res = await enviar(app, 'u1').attach('arquivo', ogg(LIMITE_DO_AUDIO_BYTES + 1), { filename: 'grande.ogg' });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
    expect(stt.calls).toHaveLength(0);
    await nadaSalvo();
  });

  it('MAT-04: arquivo de exatamente 25 MB ainda é aceito', async () => {
    const { app } = montar([step.text('Oi.', 1)]);
    const res = await enviar(app, 'u1').attach('arquivo', ogg(LIMITE_DO_AUDIO_BYTES), { filename: 'limite.ogg' });
    expect(res.status).toBe(201);
  });

  it.each([
    ['vazio', ''],
    ['só espaços e quebras de linha', ' \n\t '],
  ])(
    'MAT-05: transcrição %s responde 400 NO_SPEECH_DETECTED, registra os segundos e não salva',
    async (_nome, texto) => {
      const { app } = montar([step.text(texto, 7.5)]);
      const res = await enviar(app, 'u1').attach('arquivo', ogg(), { filename: 'silencio.ogg' });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('NO_SPEECH_DETECTED');
      // A Groq gastou a cota mesmo sem fala (decisão 3 da spec).
      expect(await registros()).toEqual([{ userId: 'u1', tipo: 'segundos_transcricao', quantidade: 8 }]);
      await nadaSalvo();
    },
  );

  it('MAT-06: provedor fora do ar responde 503 TRANSCRIPTION_UNAVAILABLE e não salva nem registra uso', async () => {
    const { app } = montar([step.error(new Error('Groq 429 gsk_segredo'))]);
    const res = await enviar(app, 'u1').attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('TRANSCRIPTION_UNAVAILABLE');
    expect(JSON.stringify(res.body)).not.toContain('gsk_segredo');
    expect(await registros()).toHaveLength(0);
    await nadaSalvo();
  });

  it('MAT-07: limite diário atingido responde 429 com o horário de reinício e não chama o provedor', async () => {
    const { app, stt, usage } = montar([step.text('x', 1)], { segundos_transcricao: 3600 });
    await usage.registrar('u1', 'segundos_transcricao', 3600);
    const res = await enviar(app, 'u1').attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('DAILY_LIMIT_REACHED');
    expect(res.body.error.message).toMatch(/reinicia em \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}/);
    expect(stt.calls).toHaveLength(0);
    // O 429 não consome nada: o total do dia continua o que já estava gravado.
    expect(await registros()).toEqual([{ userId: 'u1', tipo: 'segundos_transcricao', quantidade: 3600 }]);
    await nadaSalvo();
  });

  it('MAT-07: o limite é por pessoa (u2 ainda transcreve quando u1 estourou)', async () => {
    const { app, usage } = montar([step.text('Oi.', 2)], { segundos_transcricao: 10 });
    await usage.registrar('u1', 'segundos_transcricao', 10);
    const res = await enviar(app, 'u2').attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(res.status).toBe(201);
  });

  it('MAT-07: o último áudio do dia pode passar do limite; o seguinte é recusado (decisão 3)', async () => {
    const { app, usage } = montar([step.text('Áudio longo.', 600)], { segundos_transcricao: 3600 });
    await usage.registrar('u1', 'segundos_transcricao', 3500);
    const primeiro = await enviar(app, 'u1').attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(primeiro.status).toBe(201);
    const segundo = await enviar(app, 'u1').attach('arquivo', ogg(), { filename: 'b.ogg' });
    expect(segundo.status).toBe(429);
  });

  it('MAT-08: matéria de outra pessoa responde 404 sem transcrever e sem salvar', async () => {
    const { app, stt } = montar([step.text('x', 1)]);
    const materia = await banco.prisma.subject.create({ data: { userId: 'u1', nome: 'Redes', cor: '#112233' } });
    const res = await enviar(app, 'u2').field('subjectId', materia.id).attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(stt.calls).toHaveLength(0);
    expect(await registros()).toHaveLength(0);
    await nadaSalvo();
  });

  it('MAT-08: matéria inexistente também responde 404', async () => {
    const { app, stt } = montar([step.text('x', 1)]);
    const res = await enviar(app, 'u1')
      .field('subjectId', '0b0e0f6e-3b7c-4f0a-9d0a-111111111111')
      .attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(res.status).toBe(404);
    expect(stt.calls).toHaveLength(0);
  });

  it('MAU-02: sem o campo arquivo responde 400 VALIDATION_ERROR sem chamar o provedor', async () => {
    const { app, stt } = montar([step.text('x', 1)]);
    const res = await enviar(app, 'u1').field('titulo', 'Sem arquivo');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(stt.calls).toHaveLength(0);
  });

  it('MAU-02: título com mais de 200 caracteres responde 400 VALIDATION_ERROR sem chamar o provedor', async () => {
    const { app, stt } = montar([step.text('x', 1)]);
    const res = await enviar(app, 'u1')
      .field('titulo', 'a'.repeat(201))
      .attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'VALIDATION_ERROR', message: 'Dados inválidos: titulo.' } });
    expect(stt.calls).toHaveLength(0);
    expect(await registros()).toHaveLength(0);
    await nadaSalvo();
  });

  it('MAU-02: subjectId que não é UUID responde 400 VALIDATION_ERROR', async () => {
    const { app, stt } = montar([step.text('x', 1)]);
    const res = await enviar(app, 'u1').field('subjectId', 'abc').attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(res.status).toBe(400);
    expect(stt.calls).toHaveLength(0);
  });

  it('MAU-02: título de exatamente 200 caracteres é aceito', async () => {
    const { app } = montar([step.text('Oi.', 1)]);
    const res = await enviar(app, 'u1')
      .field('titulo', 'a'.repeat(200))
      .attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(res.status).toBe(201);
  });

  it('MAU-05: ignora userId enviado no formulário: o dono vem da sessão', async () => {
    const { app } = montar([step.text('Oi.', 1)]);
    const res = await enviar(app, 'u1').field('userId', 'u2').attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(res.status).toBe(201);
    const salvo = await banco.prisma.material.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(salvo.userId).toBe('u1');
    expect(await banco.prisma.materialChunk.count({ where: { userId: 'u2' } })).toBe(0);
    expect((await como(app, 'u2').get(BASE)).body).toEqual([]);
  });

  it('MAU-04: se a gravação dos trechos falhar, o material não fica salvo (tudo ou nada)', async () => {
    const { app } = montar([step.text('Texto da aula.', 5)]);
    const original = banco.prisma.$transaction.bind(banco.prisma) as PrismaClient['$transaction'];
    vi.spyOn(banco.prisma, '$transaction').mockImplementation(((fn: (tx: unknown) => Promise<unknown>) =>
      original((tx: unknown) =>
        fn(
          new Proxy(tx as object, {
            get: (alvo, prop, receptor) =>
              prop === 'materialChunk'
                ? {
                    createMany: async () => {
                      throw new Error('falha simulada nos trechos');
                    },
                  }
                : Reflect.get(alvo, prop, receptor),
          }),
        ),
      )) as never);

    const res = await enviar(app, 'u1').attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('falha simulada');
    await nadaSalvo();
  });
});

describe('POST /materials/audio: registro da rota', () => {
  it('MAT-04: sem provedor de transcrição configurado a rota não é registrada (404)', async () => {
    const { app } = buildTestApp({}, banco.prisma);
    const res = await como(app, 'u1').post(`${BASE}/audio`).attach('arquivo', ogg(), { filename: 'a.ogg' });
    expect(res.status).toBe(404);
  });
});
