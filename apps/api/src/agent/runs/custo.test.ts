import { describe, expect, it } from 'vitest';
import { estimarCusto } from './custo.js';

describe('estimarCusto', () => {
  it('AGE-09: multiplica tokens pelo preço de referência por milhão', () => {
    const custo = estimarCusto(
      { inputTokens: 2000, outputTokens: 500 },
      { inputUsdPorMtok: 0.3, outputUsdPorMtok: 2.5 },
    );
    expect(custo).toBeCloseTo(0.00185, 6);
  });

  it('AGE-09: sem preço configurado o custo é zero', () => {
    expect(estimarCusto({ inputTokens: 999, outputTokens: 999 }, { inputUsdPorMtok: 0, outputUsdPorMtok: 0 })).toBe(0);
  });
});
