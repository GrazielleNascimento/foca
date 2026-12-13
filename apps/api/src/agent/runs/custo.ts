import type { LlmUsage } from '../../providers/llm/types.js';

export interface PrecosDeReferencia {
  /** USD por milhão de tokens de entrada. */
  inputUsdPorMtok: number;
  /** USD por milhão de tokens de saída. */
  outputUsdPorMtok: number;
}

/**
 * Quanto a chamada custaria no plano pago de referência. No plano gratuito o custo real é zero;
 * o campo existe para mostrar o que custaria. Arredonda a 6 casas, como a coluna Decimal(12, 6).
 */
export function estimarCusto(usage: LlmUsage, precos: PrecosDeReferencia): number {
  const usd = (usage.inputTokens * precos.inputUsdPorMtok + usage.outputTokens * precos.outputUsdPorMtok) / 1_000_000;
  return Math.round(usd * 1_000_000) / 1_000_000;
}
