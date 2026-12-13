import type { Config } from '../../lib/config.js';
import { FakeSttProvider } from './fake.js';
import { GroqSttProvider } from './groq.js';
import type { SttProvider } from './types.js';

/**
 * Escolhe o provedor de transcrição por STT_PROVIDER e STT_MODEL.
 * O fake devolvido começa com a fila vazia: quem usa o fake fora de teste enfileira as respostas.
 */
export function createSttProvider(config: Pick<Config, 'STT_PROVIDER' | 'STT_MODEL' | 'GROQ_API_KEY'>): SttProvider {
  switch (config.STT_PROVIDER) {
    case 'fake':
      return new FakeSttProvider([], config.STT_MODEL);
    case 'groq':
      if (!config.GROQ_API_KEY) {
        throw new Error('GROQ_API_KEY é obrigatória quando STT_PROVIDER=groq.');
      }
      return new GroqSttProvider({ apiKey: config.GROQ_API_KEY, model: config.STT_MODEL });
  }
}

export { FakeSttProvider, step } from './fake.js';
export type { FakeSttStep } from './fake.js';
export { GroqSttProvider, TIMEOUT_DA_TRANSCRICAO_MS } from './groq.js';
export type * from './types.js';
