/**
 * Contrato do provedor de transcrição de áudio (MAR-03). Rotas e serviços dependem só deste arquivo;
 * nada fora de apps/api/src/providers fala com a Groq.
 *
 * Qualquer falha do provedor (rede, chave inválida, cota, timeout, resposta inválida) vira
 * TranscriptionUnavailableError (lib/errors.ts), que o error handler converte em 503
 * TRANSCRIPTION_UNAVAILABLE (MAT-06, MAU-07).
 */

export interface TranscribeParams {
  /** Áudio em memória. O provedor não guarda nem repassa para outro lugar. */
  audio: Buffer;
  /** Tipo MIME decidido pela assinatura dos bytes (ex.: `audio/ogg`), não pelo que o cliente declarou. */
  mimeType: string;
  /** Nome só para o provedor reconhecer o formato (ex.: `audio.ogg`). */
  nomeArquivo: string;
  signal?: AbortSignal;
}

export interface Transcription {
  /** Texto reconhecido, como o provedor devolveu (pode vir vazio se não houver fala). */
  text: string;
  /** Duração do áudio em segundos, com fração. Quem consome arredonda para cima. */
  durationSec: number;
}

export interface SttProvider {
  /** Nome do provedor (`groq`, `fake`). */
  readonly name: string;
  /** Modelo usado (STT_MODEL). */
  readonly model: string;
  transcribe(params: TranscribeParams): Promise<Transcription>;
}
