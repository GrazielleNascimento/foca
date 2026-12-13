import { GoogleGenAI, type GenerateContentParameters, type GenerateContentResponse } from '@google/genai';
import { textoParaNarrar } from '../../agent/prompts/voz-natural.js';
import { AiUnavailableError } from '../../lib/errors.js';
import type { SynthesizeParams, TtsProvider } from './types.js';
import { paraWav, taxaDoMimeType } from './wav.js';

/** Só o que usamos do SDK, para os testes passarem um cliente falso sem rede. */
export interface GeminiTtsClient {
  models: { generateContent(params: GenerateContentParameters): Promise<GenerateContentResponse> };
}

export interface GeminiTtsOptions {
  /** Sem chave, o provedor existe (a API sobe) mas toda chamada responde indisponível. */
  apiKey: string | undefined;
  model: string;
  voice: string;
  /** Padrão: o cliente oficial. Existe para testes. */
  client?: GeminiTtsClient;
}

/** Tempo máximo de uma geração; passou disso, a voz natural é tratada como indisponível. */
const LIMITE_MS = 60_000;

/** TtsProvider do Gemini. É o único lugar do código que chama o Gemini para voz (AGENTS.md, seção Nunca). */
export class GeminiTtsProvider implements TtsProvider {
  readonly name = 'gemini';
  private readonly client: GeminiTtsClient | undefined;

  constructor(private readonly options: GeminiTtsOptions) {
    this.client = options.apiKey ? (options.client ?? new GoogleGenAI({ apiKey: options.apiKey })) : undefined;
  }

  async synthesize({ texto, estilo }: SynthesizeParams): Promise<Buffer> {
    if (!this.client) {
      throw new AiUnavailableError(undefined, { cause: new Error('GEMINI_API_KEY ausente para TTS_PROVIDER=gemini') });
    }

    let resposta: GenerateContentResponse;
    try {
      resposta = await this.client.models.generateContent({
        model: this.options.model,
        contents: [{ role: 'user', parts: [{ text: textoParaNarrar(texto, estilo) }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: this.options.voice } } },
          abortSignal: AbortSignal.timeout(LIMITE_MS),
        },
      });
    } catch (cause) {
      // Cota, rede, chave inválida, timeout: quem chama só precisa saber que a voz natural falhou.
      throw new AiUnavailableError(undefined, { cause });
    }

    const audio = resposta.candidates?.[0]?.content?.parts?.find((parte) => parte.inlineData?.data)?.inlineData;
    if (!audio?.data) {
      throw new AiUnavailableError(undefined, {
        cause: new Error(`Gemini TTS sem áudio (bloqueio: ${resposta.promptFeedback?.blockReason ?? 'nenhum'})`),
      });
    }
    return paraWav(Buffer.from(audio.data, 'base64'), taxaDoMimeType(audio.mimeType));
  }
}
