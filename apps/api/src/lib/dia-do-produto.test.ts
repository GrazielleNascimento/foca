import { describe, expect, it } from 'vitest';
import { diaDoProduto, formatarInstanteDeBrasilia, proximoReinicio } from './dia-do-produto.js';

describe('dia do produto (America/Sao_Paulo)', () => {
  it('HOM-04: às 02:59 UTC ainda é o dia anterior em Brasília; às 03:00 UTC vira o dia', () => {
    expect(diaDoProduto(new Date('2026-12-12T02:59:59Z'))).toBe('2026-12-11');
    expect(diaDoProduto(new Date('2026-12-12T03:00:00Z'))).toBe('2026-12-12');
  });

  it('HOM-04: o reinício é a próxima meia-noite de Brasília (03:00 UTC)', () => {
    expect(proximoReinicio(new Date('2026-12-11T15:00:00Z')).toISOString()).toBe('2026-12-12T03:00:00.000Z');
    // 23:30 em Brasília ainda é dia 11: reinicia em 30 minutos.
    expect(proximoReinicio(new Date('2026-12-12T02:30:00Z')).toISOString()).toBe('2026-12-12T03:00:00.000Z');
  });

  it('HOM-04: o reinício atravessa a virada de mês e de ano', () => {
    expect(proximoReinicio(new Date('2026-12-31T15:00:00Z')).toISOString()).toBe('2027-01-01T03:00:00.000Z');
    expect(proximoReinicio(new Date('2026-02-28T15:00:00Z')).toISOString()).toBe('2026-03-01T03:00:00.000Z');
  });

  it('HOM-04: formata o instante no horário de Brasília', () => {
    expect(formatarInstanteDeBrasilia(new Date('2026-12-12T03:00:00Z'))).toBe('12/12/2026 às 00:00');
  });
});
