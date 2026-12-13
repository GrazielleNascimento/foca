import { NotFoundError } from '../../lib/errors.js';
import type { TtsProvider } from '../../providers/tts/types.js';
import type { AudioRepository } from './audio.repository.js';

export class AudioService {
  constructor(
    private readonly repository: AudioRepository,
    private readonly tts: TtsProvider,
  ) {}

  /**
   * Gera a voz natural de um AudioScript da pessoa (AV-02). O WAV só existe em memória.
   * TODO(HOM-04): contar os caracteres no UsageService e responder 429 acima de TTS_DAILY_CHARS (AV-04).
   */
  async gerarWav(userId: string, id: string): Promise<Buffer> {
    const audio = await this.repository.buscar(userId, id);
    if (!audio) throw new NotFoundError('Áudio não encontrado.');
    return this.tts.synthesize({ texto: audio.textoFinal, estilo: audio.estilo });
  }
}
