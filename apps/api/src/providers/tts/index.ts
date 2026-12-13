import type { Config } from '../../lib/config.js';
import { FakeTtsProvider } from './fake.js';
import { GeminiTtsProvider } from './gemini.js';
import type { TtsProvider } from './types.js';

/**
 * Escolhe o provedor de voz natural por TTS_PROVIDER, TTS_MODEL e TTS_VOICE.
 * Sem GEMINI_API_KEY o gemini é criado do mesmo jeito: a API sobe e a rota de áudio responde 503.
 */
export function createTtsProvider(
  config: Pick<Config, 'TTS_PROVIDER' | 'TTS_MODEL' | 'TTS_VOICE' | 'GEMINI_API_KEY'>,
): TtsProvider {
  switch (config.TTS_PROVIDER) {
    case 'fake':
      return new FakeTtsProvider();
    case 'gemini':
      return new GeminiTtsProvider({ apiKey: config.GEMINI_API_KEY, model: config.TTS_MODEL, voice: config.TTS_VOICE });
  }
}

export { FakeTtsProvider } from './fake.js';
export { GeminiTtsProvider } from './gemini.js';
export type * from './types.js';
export { paraWav } from './wav.js';
