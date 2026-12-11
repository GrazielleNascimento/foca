import { describe, expect, it } from 'vitest';
import { DailyLimitError } from './errors.js';
import { proximoReinicioDoLimite, StubUsageService, type UsageService } from './usage.js';
import { FakeUsageService } from '../test/usage-fake.js';

describe('limite diário (base do UsageService)', () => {
  it('CON-11: DailyLimitError vira 429 DAILY_LIMIT_REACHED e diz quando o limite reinicia', () => {
    const erro = new DailyLimitError(new Date('2026-12-12T03:00:00.000Z'));
    expect(erro.status).toBe(429);
    expect(erro.code).toBe('DAILY_LIMIT_REACHED');
    expect(erro.message).toContain('12/12/2026');
    expect(erro.message).toContain('00:00');
  });

  it('CON-11: o reinício é a próxima meia-noite de America/Sao_Paulo', () => {
    // 11/12/2026 22:30 em Brasília (UTC-3) = 12/12 01:30 UTC; o reinício é 12/12 00:00 em Brasília = 03:00 UTC.
    expect(proximoReinicioDoLimite(new Date('2026-12-12T01:30:00.000Z')).toISOString()).toBe(
      '2026-12-12T03:00:00.000Z',
    );
  });

  it('CON-11: o stub nunca recusa e não guarda nada (o UsageService real chega depois)', async () => {
    const usage: UsageService = new StubUsageService();
    await expect(usage.verificar('u1', 'resumo')).resolves.toBeUndefined();
    await expect(usage.registrar('u1', 'resumo', 1)).resolves.toBeUndefined();
  });

  it('CON-11: o fake recusa com 429 quando o limite do tipo foi atingido e conta por pessoa', async () => {
    const usage = new FakeUsageService({ resumo: 1 });
    await usage.registrar('u1', 'resumo', 1);
    await expect(usage.verificar('u1', 'resumo')).rejects.toBeInstanceOf(DailyLimitError);
    await expect(usage.verificar('u2', 'resumo')).resolves.toBeUndefined();
    await expect(usage.verificar('u1', 'segundos_transcricao')).resolves.toBeUndefined();
    expect(usage.registros).toEqual([{ userId: 'u1', tipo: 'resumo', quantidade: 1 }]);
  });
});
