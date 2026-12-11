import { TranscriptionUnavailableError } from '../../lib/errors.js';
import type { SttProvider, TranscribeParams, Transcription } from './types.js';

/** Um passo do roteiro. Cada chamada ao provedor consome o próximo passo da fila. */
export type FakeSttStep =
  | { type: 'text'; text: string; durationSec: number }
  /** Falha do provedor (cota, rede). Sempre vira TranscriptionUnavailableError. */
  | { type: 'error'; error?: unknown };

/** Atalhos para montar a fila: `new FakeSttProvider([step.text('Olá', 95.2)])`. */
export const step = {
  text: (text: string, durationSec: number): FakeSttStep => ({ type: 'text', text, durationSec }),
  error: (error?: unknown): FakeSttStep => ({ type: 'error', error }),
};

/**
 * Provedor de transcrição para testes: responde o que o teste enfileirou, na ordem, sem rede e sem cota.
 * Fila vazia lança Error comum (o roteiro do teste está incompleto), não TranscriptionUnavailableError.
 */
export class FakeSttProvider implements SttProvider {
  readonly name = 'fake';
  readonly calls: TranscribeParams[] = [];
  private readonly fila: FakeSttStep[];

  constructor(
    steps: FakeSttStep[] = [],
    readonly model = 'fake',
  ) {
    this.fila = [...steps];
  }

  /** Acrescenta passos ao fim da fila. Devolve o próprio fake, para encadear. */
  enqueue(...steps: FakeSttStep[]): this {
    this.fila.push(...steps);
    return this;
  }

  /** Quantos passos ainda não foram consumidos. */
  get pending(): number {
    return this.fila.length;
  }

  async transcribe(params: TranscribeParams): Promise<Transcription> {
    this.calls.push(params);
    const passo = this.fila.shift();
    if (!passo) {
      throw new Error('FakeSttProvider: a fila de respostas acabou. Enfileire mais passos no teste.');
    }
    if (passo.type === 'error') {
      throw new TranscriptionUnavailableError(undefined, { cause: passo.error });
    }
    return { text: passo.text, durationSec: passo.durationSec };
  }
}
