/**
 * Contrato do provedor de voz natural (ADR 0001, decisão 30). O módulo de áudio depende só deste
 * arquivo; nada fora de apps/api/src/providers importa o SDK do Gemini.
 *
 * Qualquer falha (cota, rede, timeout, resposta sem áudio, chave ausente) vira AiUnavailableError,
 * que o error handler converte em 503 AI_UNAVAILABLE.
 */

/** Mesmos valores do enum EstiloAudio do schema. */
export type EstiloDeVoz = 'calmo' | 'animado';

export interface SynthesizeParams {
  texto: string;
  estilo: EstiloDeVoz;
}

export interface TtsProvider {
  /** 'gemini' ou 'fake' (valor de TTS_PROVIDER). */
  readonly name: string;
  /** Devolve o arquivo WAV pronto (cabeçalho e PCM), só em memória. */
  synthesize(params: SynthesizeParams): Promise<Buffer>;
}
