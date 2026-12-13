import { describe, expect, it } from 'vitest';
import { diasNoPeriodo, inicioDoDia, inicioDoDiaSeguinte } from './periodo.js';

describe('períodos em America/Sao_Paulo', () => {
  it('HOM-05: o dia começa às 03:00 UTC e termina (exclusivo) às 03:00 UTC do dia seguinte', () => {
    expect(inicioDoDia('2026-12-11').toISOString()).toBe('2026-12-11T03:00:00.000Z');
    expect(inicioDoDiaSeguinte('2026-12-11').toISOString()).toBe('2026-12-12T03:00:00.000Z');
  });

  it('HOM-05: o dia seguinte atravessa a virada de mês e de ano', () => {
    expect(inicioDoDiaSeguinte('2026-12-31').toISOString()).toBe('2027-01-01T03:00:00.000Z');
    expect(inicioDoDiaSeguinte('2026-02-28').toISOString()).toBe('2026-03-01T03:00:00.000Z');
  });

  it('HOM-05: conta os dias do período incluindo os dois extremos', () => {
    expect(diasNoPeriodo('2026-12-11', '2026-12-11')).toBe(1);
    expect(diasNoPeriodo('2026-12-07', '2026-12-13')).toBe(7);
    expect(diasNoPeriodo('2026-12-30', '2027-01-02')).toBe(4);
  });

  it('HOM-05: dia fora do formato é erro de programação', () => {
    expect(() => inicioDoDia('amanhã')).toThrow();
  });
});
