import { describe, expect, it } from 'vitest';
import { diaNoFuso, paraFusoDoUsuario, paraUtc } from './datas';

const SAO_PAULO = 'America/Sao_Paulo';
const LISBOA = 'Europe/Lisbon';

describe('datas', () => {
  it('TAR-08: salva a data informada no fuso do usuário como UTC', () => {
    // 04/12/2026 14:30 em São Paulo (UTC-3) é 17:30 em UTC.
    expect(paraUtc('2026-12-04T14:30', SAO_PAULO)).toBe('2026-12-04T17:30:00.000Z');
  });

  it('TAR-08: exibe a data UTC no fuso do usuário', () => {
    expect(paraFusoDoUsuario('2026-12-04T17:30:00.000Z', SAO_PAULO)).toBe('04/12/2026 14:30');
  });

  it('TAR-08: o mesmo instante aparece com a hora local de cada fuso', () => {
    // Lisboa está em UTC+0 em dezembro: 17:30 UTC aparece como 17:30.
    expect(paraFusoDoUsuario('2026-12-04T17:30:00.000Z', LISBOA)).toBe('04/12/2026 17:30');
  });

  it('TAR-08: a data salva e exibida no mesmo fuso volta ao valor original', () => {
    const original = '2026-07-15T09:45';
    const salva = paraUtc(original, LISBOA);

    expect(paraFusoDoUsuario(salva, LISBOA)).toBe('15/07/2026 09:45');
  });

  it('TFO-04: o dia de um instante segue o fuso, não o UTC', () => {
    // 02:30 UTC do dia 11 ainda é dia 10 em São Paulo, e já é dia 11 em Lisboa.
    const instante = new Date('2026-12-11T02:30:00.000Z');

    expect(diaNoFuso(instante, SAO_PAULO)).toBe('2026-12-10');
    expect(diaNoFuso(instante, LISBOA)).toBe('2026-12-11');
  });
});
