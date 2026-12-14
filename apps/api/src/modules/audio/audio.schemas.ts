import { z } from 'zod';
import type { EstiloDeVoz } from '../../providers/tts/types.js';

export const idDoAudioSchema = z.object({ id: z.uuid() });

/** O que a voz natural precisa de um AudioScript. */
export interface AudioParaNarrar {
  textoFinal: string;
  estilo: EstiloDeVoz;
}

/** Pedido de `preparar_audio`: exatamente uma origem (conferido no service) e o estilo da voz. */
export interface PrepararAudioInput {
  resumoId?: string | undefined;
  materialId?: string | undefined;
  texto?: string | undefined;
  estilo?: EstiloDeVoz | undefined;
}

/** O que a tool devolve: nunca o texto, só o id e o tamanho (o WAV sai de `GET /audio/:id/wav`). */
export interface AudioPreparado {
  id: string;
  caracteres: number;
  estilo: EstiloDeVoz;
}
