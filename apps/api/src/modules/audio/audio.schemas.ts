import { z } from 'zod';
import type { EstiloDeVoz } from '../../providers/tts/types.js';

export const idDoAudioSchema = z.object({ id: z.uuid() });

/** O que a voz natural precisa de um AudioScript. */
export interface AudioParaNarrar {
  textoFinal: string;
  estilo: EstiloDeVoz;
}
