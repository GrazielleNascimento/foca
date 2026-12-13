import type { GenerateContentParameters, GenerateContentResponse } from '@google/genai';
import { describe, expect, it, vi } from 'vitest';
import { AiUnavailableError } from '../../lib/errors.js';
import { loadConfig } from '../../lib/config.js';
import { createTtsProvider, FakeTtsProvider, GeminiTtsProvider, paraWav } from './index.js';

/** 4 amostras de PCM 16 bits (8 bytes), como o Gemini devolve em base64. */
const PCM = Buffer.from([1, 0, 2, 0, 3, 0, 4, 0]);

function respostaComAudio(pcm: Buffer, mimeType = 'audio/L16;codec=pcm;rate=24000'): GenerateContentResponse {
  return {
    candidates: [{ content: { parts: [{ inlineData: { mimeType, data: pcm.toString('base64') } }] } }],
  } as GenerateContentResponse;
}

function clienteFalso(resposta: () => Promise<GenerateContentResponse>) {
  const generateContent = vi.fn<(params: GenerateContentParameters) => Promise<GenerateContentResponse>>(() =>
    resposta(),
  );
  return { client: { models: { generateContent } }, generateContent };
}

describe('paraWav', () => {
  it('VNT-03: monta o cabeçalho WAV de 44 bytes para PCM 16 bits, mono, 24 kHz', () => {
    const wav = paraWav(PCM, 24_000);

    expect(wav.length).toBe(44 + PCM.length);
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.readUInt32LE(4)).toBe(36 + PCM.length);
    expect(wav.toString('ascii', 8, 16)).toBe('WAVEfmt ');
    expect(wav.readUInt16LE(20)).toBe(1); // PCM
    expect(wav.readUInt16LE(22)).toBe(1); // mono
    expect(wav.readUInt32LE(24)).toBe(24_000);
    expect(wav.readUInt32LE(28)).toBe(48_000); // bytes por segundo
    expect(wav.readUInt16LE(34)).toBe(16);
    expect(wav.toString('ascii', 36, 40)).toBe('data');
    expect(wav.readUInt32LE(40)).toBe(PCM.length);
    expect(wav.subarray(44)).toEqual(PCM);
  });
});

describe('GeminiTtsProvider', () => {
  it('VNT-03: pede áudio com a voz configurada, manda o estilo junto do texto e devolve o WAV', async () => {
    const { client, generateContent } = clienteFalso(() => Promise.resolve(respostaComAudio(PCM)));
    const tts = new GeminiTtsProvider({ apiKey: 'chave', model: 'modelo-tts', voice: 'Kore', client });

    const wav = await tts.synthesize({ texto: 'A derivada mede a variação.', estilo: 'animado' });

    const pedido = generateContent.mock.calls[0]?.[0];
    expect(pedido?.model).toBe('modelo-tts');
    expect(pedido?.config?.responseModalities).toEqual(['AUDIO']);
    // O SDK aceita a voz como texto ou como objeto; usamos o objeto.
    const fala = pedido?.config?.speechConfig;
    expect(typeof fala === 'object' ? fala.voiceConfig?.prebuiltVoiceConfig?.voiceName : fala).toBe('Kore');
    expect(JSON.stringify(pedido?.contents)).toContain('A derivada mede a variação.');
    expect(JSON.stringify(pedido?.contents)).toMatch(/anima/i);
    expect(pedido?.config?.abortSignal).toBeInstanceOf(AbortSignal);
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.subarray(44)).toEqual(PCM);
  });

  it('VNT-03: o estilo calmo vai como instrução de calma', async () => {
    const { client, generateContent } = clienteFalso(() => Promise.resolve(respostaComAudio(PCM)));
    const tts = new GeminiTtsProvider({ apiKey: 'chave', model: 'm', voice: 'Kore', client });

    await tts.synthesize({ texto: 'Texto', estilo: 'calmo' });

    expect(JSON.stringify(generateContent.mock.calls[0]?.[0].contents)).toMatch(/calma/i);
  });

  it('VNT-03: usa a taxa de amostragem que o Gemini informar', async () => {
    const { client } = clienteFalso(() => Promise.resolve(respostaComAudio(PCM, 'audio/L16;codec=pcm;rate=16000')));
    const tts = new GeminiTtsProvider({ apiKey: 'chave', model: 'm', voice: 'Kore', client });

    const wav = await tts.synthesize({ texto: 'Texto', estilo: 'calmo' });

    expect(wav.readUInt32LE(24)).toBe(16_000);
  });

  it.each([
    ['falha do Gemini (cota, rede)', () => Promise.reject(new Error('429 RESOURCE_EXHAUSTED'))],
    [
      'resposta sem áudio',
      () => Promise.resolve({ candidates: [{ content: { parts: [{ text: 'oi' }] } }] } as GenerateContentResponse),
    ],
    ['resposta sem candidato', () => Promise.resolve({} as GenerateContentResponse)],
  ])('VNT-04: %s vira AiUnavailableError', async (_caso, resposta) => {
    const { client } = clienteFalso(resposta);
    const tts = new GeminiTtsProvider({ apiKey: 'chave', model: 'm', voice: 'Kore', client });

    await expect(tts.synthesize({ texto: 'Texto', estilo: 'calmo' })).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it('VNT-04: sem chave, recusa sem chamar o Gemini', async () => {
    const { client, generateContent } = clienteFalso(() => Promise.resolve(respostaComAudio(PCM)));
    const tts = new GeminiTtsProvider({ apiKey: undefined, model: 'm', voice: 'Kore', client });

    await expect(tts.synthesize({ texto: 'Texto', estilo: 'calmo' })).rejects.toBeInstanceOf(AiUnavailableError);
    expect(generateContent).not.toHaveBeenCalled();
  });
});

describe('createTtsProvider', () => {
  it('VNT-03: TTS_PROVIDER escolhe o provedor; o gemini sobe mesmo sem chave', () => {
    expect(createTtsProvider(loadConfig({ NODE_ENV: 'test', TTS_PROVIDER: 'fake' }))).toBeInstanceOf(FakeTtsProvider);
    expect(createTtsProvider(loadConfig({ NODE_ENV: 'test', TTS_PROVIDER: 'gemini' }))).toBeInstanceOf(
      GeminiTtsProvider,
    );
  });

  it('VNT-03: TTS_PROVIDER=fake é recusado em produção', () => {
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        TTS_PROVIDER: 'fake',
        DATABASE_URL: 'postgres://x',
        BETTER_AUTH_SECRET: 'x'.repeat(32),
        BETTER_AUTH_URL: 'https://foca.exemplo',
        TRUST_PROXY: '2',
      }),
    ).toThrow(/TTS_PROVIDER/);
  });
});

describe('FakeTtsProvider', () => {
  it('VNT-03: devolve um WAV válido e guarda o pedido; pode simular falha', async () => {
    const tts = new FakeTtsProvider();
    const wav = await tts.synthesize({ texto: 'Olá', estilo: 'calmo' });
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(tts.chamadas).toEqual([{ texto: 'Olá', estilo: 'calmo' }]);

    tts.falhar = true;
    await expect(tts.synthesize({ texto: 'Olá', estilo: 'calmo' })).rejects.toBeInstanceOf(AiUnavailableError);
  });
});
