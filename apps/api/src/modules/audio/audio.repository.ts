import type { PrismaClient } from '../../lib/prisma.js';
import type { AudioParaNarrar } from './audio.schemas.js';

export class AudioRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /** Só o áudio da própria pessoa; de outra pessoa ou inexistente, null. */
  buscar(userId: string, id: string): Promise<AudioParaNarrar | null> {
    return this.prisma.audioScript.findFirst({ where: { id, userId }, select: { textoFinal: true, estilo: true } });
  }
}
