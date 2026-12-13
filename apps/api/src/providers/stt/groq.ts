import { z } from 'zod';
import { TranscriptionUnavailableError } from '../../lib/errors.js';
import type { SttProvider, TranscribeParams, Transcription } from './types.js';

const URL_DA_GROQ = 'https://api.groq.com/openai/v1/audio/transcriptions';
/** Áudios longos demoram; passou disso, a requisição é cancelada e vira 503. */
export const TIMEOUT_DA_TRANSCRICAO_MS = 120_000;

const respostaSchema = z.object({ text: z.string(), duration: z.number().finite().nonnegative() });

export interface GroqSttOptions {
  apiKey: string;
  model: string;
  /** Só para testes (fetch simulado). Em produção vale o fetch nativo do Node. */
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Whisper na Groq, chamado por `fetch` (sem SDK). Toda falha vira TranscriptionUnavailableError com
 * mensagem genérica: a chave e o corpo da resposta da Groq nunca chegam ao cliente. A `cause` guarda só
 * o status HTTP ou o nome do erro de rede, nunca cabeçalhos nem o corpo.
 */
export class GroqSttProvider implements SttProvider {
  readonly name = 'groq';
  readonly model: string;
  private readonly apiKey: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor({
    apiKey,
    model,
    fetch: fetchImpl = globalThis.fetch,
    timeoutMs = TIMEOUT_DA_TRANSCRICAO_MS,
  }: GroqSttOptions) {
    this.apiKey = apiKey;
    this.model = model;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  async transcribe({ audio, mimeType, nomeArquivo, signal }: TranscribeParams): Promise<Transcription> {
    const form = new FormData();
    form.set('file', new Blob([new Uint8Array(audio)], { type: mimeType }), nomeArquivo);
    form.set('model', this.model);
    form.set('language', 'pt');
    form.set('response_format', 'verbose_json');

    const limite = AbortSignal.timeout(this.timeoutMs);
    let resposta: Response;
    try {
      resposta = await this.fetchImpl(URL_DA_GROQ, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}` },
        body: form,
        signal: signal ? AbortSignal.any([signal, limite]) : limite,
      });
    } catch (erro) {
      throw new TranscriptionUnavailableError(undefined, { cause: `falha de rede ou timeout: ${nomeDoErro(erro)}` });
    }

    if (!resposta.ok) {
      throw new TranscriptionUnavailableError(undefined, { cause: `a Groq respondeu HTTP ${resposta.status}` });
    }

    let corpo: unknown;
    try {
      corpo = await resposta.json();
    } catch {
      throw new TranscriptionUnavailableError(undefined, { cause: 'resposta da Groq não é JSON' });
    }
    const lida = respostaSchema.safeParse(corpo);
    if (!lida.success) {
      throw new TranscriptionUnavailableError(undefined, { cause: 'resposta da Groq fora do formato esperado' });
    }
    return { text: lida.data.text.trim(), durationSec: lida.data.duration };
  }
}

function nomeDoErro(erro: unknown): string {
  return erro instanceof Error ? erro.name : 'erro desconhecido';
}
