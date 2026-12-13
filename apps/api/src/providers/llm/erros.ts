/**
 * Tempo limite estourado numa chamada ao modelo ou no orçamento de um pedido (TLM-01, TLM-04).
 * Só guarda o prazo: nenhum texto do material nem da resposta entra aqui, para o erro poder ir ao log.
 */
export class LlmTimeoutError extends Error {
  constructor(
    readonly limiteMs: number,
    readonly alvo: 'chamada' | 'pedido' = 'chamada',
  ) {
    super(`tempo limite de ${String(limiteMs)} ms (${alvo})`);
    this.name = 'TimeoutError';
  }
}
