import { AiUnavailableError } from '../../lib/errors.js';
import type { SynthesizeParams, TtsProvider } from './types.js';
import { paraWav } from './wav.js';

/** TTS para testes e e2e: devolve 0,1 s de silêncio em WAV, sem rede e sem cota. */
export class FakeTtsProvider implements TtsProvider {
  readonly name = 'fake';
  /** Pedidos recebidos, na ordem. */
  readonly chamadas: SynthesizeParams[] = [];
  /** true para simular o provedor fora do ar ou sem cota. */
  falhar = false;

  synthesize(params: SynthesizeParams): Promise<Buffer> {
    this.chamadas.push({ ...params });
    if (this.falhar) return Promise.reject(new AiUnavailableError());
    return Promise.resolve(paraWav(Buffer.alloc(4_800)));
  }
}
