import type { Request, Response } from 'express';
import { currentUser } from '../../middlewares/require-auth.js';
import { idDoAudioSchema } from './audio.schemas.js';
import type { AudioService } from './audio.service.js';

/** Controller fino: valida com Zod, chama o service e responde. */
export class AudioController {
  constructor(private readonly service: AudioService) {}

  wav = async (req: Request, res: Response) => {
    const { id } = idDoAudioSchema.parse(req.params);
    const wav = await this.service.gerarWav(currentUser(req).id, id);
    // Gerado sob demanda e nunca guardado (decisão 30): nem o navegador nem proxies guardam cópia.
    res.set({ 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' }).send(wav);
  };
}
