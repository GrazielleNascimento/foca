import { baixarDaApi } from '@/lib/api/cliente';

/** WAV da voz natural de um áudio preparado (GET /audio/:id/wav), gerado sob demanda. */
export function baixarVozNatural(audioId: string): Promise<Blob> {
  return baixarDaApi(`/audio/${encodeURIComponent(audioId)}/wav`);
}
