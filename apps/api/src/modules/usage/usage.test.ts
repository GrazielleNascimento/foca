import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../lib/config.js';
import { DailyLimitError } from '../../lib/errors.js';
import { createLogger } from '../../lib/logger.js';
import { createErrorHandler } from '../../middlewares/error-handler.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import type { LimitesDeUso } from './usage.schemas.js';
import { UsageRepository } from './usage.repository.js';
import { limitesDeUsoDaConfig, UsageService, usageSemLimite } from './usage.service.js';

const LIMITES: LimitesDeUso = {
  resumo: 3,
  planejador: 2,
  conteudos: 2,
  segundos_transcricao: 100,
  caracteres_tts: 1000,
};

let banco: BancoDeTeste;
let agora: Date;
let usage: UsageService;

beforeAll(async () => {
  banco = await criarBancoDeTeste();
}, 60_000);

beforeEach(async () => {
  await banco.limpar();
  agora = new Date('2026-12-11T15:00:00Z'); // 12:00 em Brasília
  usage = new UsageService(new UsageRepository(banco.prisma), LIMITES, () => agora);
});

afterAll(async () => {
  await banco.fechar();
});

describe('UsageService: contagem e limite', () => {
  it('HOM-04: soma o consumo e informa usado, limite e restante', async () => {
    expect(await usage.consume('u1', 'resumo')).toEqual({ dia: '2026-12-11', usado: 1, limite: 3, restante: 2 });
    expect(await usage.consume('u1', 'resumo')).toEqual({ dia: '2026-12-11', usado: 2, limite: 3, restante: 1 });
  });

  it('HOM-04: aceita consumo em quantidade (segundos de áudio e caracteres de voz)', async () => {
    expect(await usage.consume('u1', 'segundos_transcricao', 60)).toMatchObject({ usado: 60, restante: 40 });
    expect(await usage.consume('u1', 'segundos_transcricao', 40)).toMatchObject({ usado: 100, restante: 0 });
  });

  it('HOM-04: no limite exato ainda passa; a próxima passa do limite e responde 429 sem consumir', async () => {
    await usage.consume('u1', 'planejador');
    await usage.consume('u1', 'planejador');

    await expect(usage.consume('u1', 'planejador')).rejects.toBeInstanceOf(DailyLimitError);
    // a tentativa recusada não pode ter aumentado a contagem
    expect(await new UsageRepository(banco.prisma).usoDoDia('u1', 'planejador', '2026-12-11')).toBe(2);
  });

  it('HOM-04: consumo maior que o limite restante é recusado inteiro, sem uso parcial', async () => {
    await usage.consume('u1', 'caracteres_tts', 900);
    await expect(usage.consume('u1', 'caracteres_tts', 200)).rejects.toBeInstanceOf(DailyLimitError);
    expect(await usage.consume('u1', 'caracteres_tts', 100)).toMatchObject({ usado: 1000, restante: 0 });
  });

  it('HOM-04: pedido maior que o limite inteiro é recusado já na primeira vez e não grava nada', async () => {
    await expect(usage.consume('u1', 'caracteres_tts', 1001)).rejects.toBeInstanceOf(DailyLimitError);
    expect(await banco.prisma.aiUsage.count()).toBe(0);
  });

  it('HOM-04: limite 0 desliga o recurso', async () => {
    const desligado = new UsageService(new UsageRepository(banco.prisma), { ...LIMITES, resumo: 0 }, () => agora);
    await expect(desligado.consume('u1', 'resumo')).rejects.toBeInstanceOf(DailyLimitError);
  });

  it('HOM-04: a contagem é por pessoa e por tipo', async () => {
    await usage.consume('u1', 'planejador');
    await usage.consume('u1', 'planejador');
    await expect(usage.consume('u1', 'planejador')).rejects.toBeInstanceOf(DailyLimitError);

    expect(await usage.consume('u2', 'planejador')).toMatchObject({ usado: 1 }); // outra pessoa
    expect(await usage.consume('u1', 'conteudos')).toMatchObject({ usado: 1 }); // outro tipo
  });

  it('HOM-04: quantidade inválida é erro de programação (RangeError), não 429', async () => {
    await expect(usage.consume('u1', 'resumo', 0)).rejects.toBeInstanceOf(RangeError);
    await expect(usage.consume('u1', 'resumo', -1)).rejects.toBeInstanceOf(RangeError);
    await expect(usage.consume('u1', 'resumo', 1.5)).rejects.toBeInstanceOf(RangeError);
  });
});

describe('UsageService: dia e reinício', () => {
  it('HOM-04: o limite zera na virada do dia de Brasília (03:00 UTC), e não à meia-noite UTC', async () => {
    agora = new Date('2026-12-12T02:30:00Z'); // 23:30 do dia 11 em Brasília
    await usage.consume('u1', 'planejador');
    await usage.consume('u1', 'planejador');

    agora = new Date('2026-12-12T02:59:59Z'); // ainda dia 11
    await expect(usage.consume('u1', 'planejador')).rejects.toBeInstanceOf(DailyLimitError);

    agora = new Date('2026-12-12T03:00:00Z'); // 00:00 do dia 12
    expect(await usage.consume('u1', 'planejador')).toMatchObject({ usado: 1 });
  });

  it('HOM-04: a mensagem do 429 informa quando o limite reinicia', async () => {
    await usage.consume('u1', 'resumo', 3);
    const erro = await usage.consume('u1', 'resumo').catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(DailyLimitError);
    const limite = erro as DailyLimitError;
    expect(limite.status).toBe(429);
    expect(limite.code).toBe('DAILY_LIMIT_REACHED');
    expect(limite.reiniciaEm.toISOString()).toBe('2026-12-12T03:00:00.000Z');
    expect(limite.message).toBe(
      'Você atingiu o limite diário de resumos. Ele reinicia em 12/12/2026 às 00:00 (horário de Brasília).',
    );
  });
});

// Concorrência NÃO é testada aqui de propósito: o Postgres em memória (PGlite) aceita uma conexão por vez, então
// requisições paralelas do pool do Prisma são derrubadas ("Server has closed the connection") e o teste não
// provaria nada sobre a query. A atomicidade vem do Postgres (INSERT ... ON CONFLICT DO UPDATE ... WHERE trava a
// linha do dia); para conferir na prática, rode 12 consume() em paralelo contra um Postgres real (branch dev do
// Neon) e espere exatamente `limite` sucessos.

describe('UsageService: devolver, verificar e registrar', () => {
  const repo = () => new UsageRepository(banco.prisma);

  it('HOM-04: devolver estorna o consumo', async () => {
    const { dia } = await usage.consume('u1', 'resumo');
    await usage.devolver('u1', 'resumo', 1, dia);
    expect(await repo().usoDoDia('u1', 'resumo', dia)).toBe(0);
  });

  it('HOM-04: devolver nunca deixa o total negativo e não cria linha', async () => {
    await usage.devolver('u1', 'resumo');
    expect(await banco.prisma.aiUsage.count()).toBe(0);
    await usage.consume('u1', 'segundos_transcricao', 10);
    await usage.devolver('u1', 'segundos_transcricao', 50);
    expect(await repo().usoDoDia('u1', 'segundos_transcricao', '2026-12-11')).toBe(0);
  });

  it('HOM-04: devolver cai no dia do consumo mesmo depois da meia-noite', async () => {
    agora = new Date('2026-12-12T02:59:00Z'); // dia 11 em Brasília
    const { dia } = await usage.consume('u1', 'resumo');
    agora = new Date('2026-12-12T03:01:00Z'); // já é dia 12
    await usage.consume('u1', 'resumo');
    await usage.devolver('u1', 'resumo', 1, dia);
    expect(await repo().usoDoDia('u1', 'resumo', '2026-12-11')).toBe(0);
    expect(await repo().usoDoDia('u1', 'resumo', '2026-12-12')).toBe(1);
  });

  it('HOM-04: verificar passa com saldo e recusa quando o saldo do dia acabou, sem gravar', async () => {
    await usage.verificar('u1', 'segundos_transcricao');
    await usage.registrar('u1', 'segundos_transcricao', 100);
    await expect(usage.verificar('u1', 'segundos_transcricao')).rejects.toBeInstanceOf(DailyLimitError);
    expect(await repo().usoDoDia('u1', 'segundos_transcricao', '2026-12-11')).toBe(100);
  });

  it('HOM-04: verificar com limite 0 recusa', async () => {
    const desligado = new UsageService(new UsageRepository(banco.prisma), { ...LIMITES, resumo: 0 }, () => agora);
    await expect(desligado.verificar('u1', 'resumo')).rejects.toBeInstanceOf(DailyLimitError);
  });

  it('HOM-04: registrar soma o uso real mesmo passando do limite (o último áudio do dia é contado)', async () => {
    await usage.registrar('u1', 'segundos_transcricao', 90);
    await usage.registrar('u1', 'segundos_transcricao', 60); // 150 > 100: grava mesmo assim
    expect(await repo().usoDoDia('u1', 'segundos_transcricao', '2026-12-11')).toBe(150);
    await expect(usage.consume('u1', 'segundos_transcricao', 1)).rejects.toBeInstanceOf(DailyLimitError);
  });

  it('HOM-04: registrar ignora quantidade 0 e recusa quantidade inválida', async () => {
    await usage.registrar('u1', 'segundos_transcricao', 0);
    expect(await banco.prisma.aiUsage.count()).toBe(0);
    await expect(usage.registrar('u1', 'segundos_transcricao', -1)).rejects.toBeInstanceOf(RangeError);
    await expect(usage.registrar('u1', 'segundos_transcricao', 1.5)).rejects.toBeInstanceOf(RangeError);
  });
});

describe('UsageService: resposta HTTP e configuração', () => {
  it('HOM-04: o error handler responde 429 no formato padrão { error: { code, message } }', async () => {
    const app = express();
    app.get('/teste', (_req, _res, next) => {
      usage
        .consume('u1', 'resumo', 4)
        .then(() => next())
        .catch(next);
    });
    app.use(createErrorHandler(createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' })));

    const res = await request(app).get('/teste');

    expect(res.status).toBe(429);
    expect(res.body).toEqual({
      error: {
        code: 'DAILY_LIMIT_REACHED',
        message: expect.stringContaining('Ele reinicia em 12/12/2026 às 00:00 (horário de Brasília)'),
      },
    });
  });

  it('HOM-04: lê os limites das variáveis de ambiente e tem padrões iniciais', () => {
    expect(limitesDeUsoDaConfig(loadConfig({}))).toEqual({
      resumo: 10,
      planejador: 20,
      conteudos: 20,
      segundos_transcricao: 3600,
      caracteres_tts: 15000,
    });
    const config = loadConfig({ SUMMARY_DAILY_LIMIT: '5', TTS_DAILY_CHARS: '0' });
    expect(limitesDeUsoDaConfig(config)).toMatchObject({ resumo: 5, caracteres_tts: 0 });
  });

  it('HOM-04: recusa limite negativo ou não inteiro na configuração', () => {
    expect(() => loadConfig({ PLANNER_DAILY_LIMIT: '-1' })).toThrowError(/PLANNER_DAILY_LIMIT/);
    expect(() => loadConfig({ SUMMARY_DAILY_LIMIT: '2.5' })).toThrowError(/SUMMARY_DAILY_LIMIT/);
  });

  it('HOM-04: o stub usageSemLimite sempre permite', async () => {
    for (let i = 0; i < 100; i++) await usageSemLimite.consume('u1', 'resumo');
    expect(await usageSemLimite.consume('u1', 'resumo')).toMatchObject({ restante: Number.POSITIVE_INFINITY });
    await expect(usageSemLimite.verificar('u1', 'resumo')).resolves.toBeUndefined();
    await expect(usageSemLimite.registrar('u1', 'resumo', 5)).resolves.toBeUndefined();
    await expect(usageSemLimite.devolver('u1', 'resumo')).resolves.toBeUndefined();
  });
});
