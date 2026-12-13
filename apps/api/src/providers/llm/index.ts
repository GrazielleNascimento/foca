import type { Config } from '../../lib/config.js';
import { FakeLlmProvider } from './fake.js';
import { GeminiLlmProvider } from './gemini.js';
import type { LlmProvider } from './types.js';

export { LlmTimeoutError } from './erros.js';

/**
 * Escolhe o provedor de IA de texto por AI_PROVIDER e AI_MODEL.
 * O fake devolvido começa com a fila vazia: quem usa o fake fora de teste enfileira as respostas.
 */
export function createLlmProvider(
  config: Pick<Config, 'AI_PROVIDER' | 'AI_MODEL' | 'GEMINI_API_KEY'> & Partial<Pick<Config, 'AI_CALL_TIMEOUT_MS'>>,
): LlmProvider {
  switch (config.AI_PROVIDER) {
    case 'fake':
      return new FakeLlmProvider([], config.AI_MODEL);
    case 'gemini':
      if (!config.GEMINI_API_KEY) {
        throw new Error('GEMINI_API_KEY é obrigatória quando AI_PROVIDER=gemini.');
      }
      return new GeminiLlmProvider({
        apiKey: config.GEMINI_API_KEY,
        model: config.AI_MODEL,
        ...(config.AI_CALL_TIMEOUT_MS ? { callTimeoutMs: config.AI_CALL_TIMEOUT_MS } : {}),
      });
  }
}

export { FakeLlmProvider, step } from './fake.js';
export type { FakeCall, FakeStep } from './fake.js';
export { GeminiLlmProvider } from './gemini.js';
export type * from './types.js';
