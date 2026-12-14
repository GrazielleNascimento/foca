import type { EstiloDeVoz } from '../../providers/tts/types.js';
import type { PrismaClient } from '../../lib/prisma.js';
import type { AudioParaNarrar, AudioPreparado } from './audio.schemas.js';

export class AudioRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /** Só o áudio da própria pessoa; de outra pessoa ou inexistente, null. */
  buscar(userId: string, id: string): Promise<AudioParaNarrar | null> {
    return this.prisma.audioScript.findFirst({ where: { id, userId }, select: { textoFinal: true, estilo: true } });
  }

  /** Grava o texto final de um áudio da pessoa. O `userId` vem do chamador (sessão), nunca do modelo. */
  criar(
    userId: string,
    dados: {
      origemTipo: 'resumo' | 'material' | 'texto';
      origemId: string | null;
      textoFinal: string;
      estilo: EstiloDeVoz;
    },
  ): Promise<AudioPreparado> {
    return this.prisma.audioScript.create({
      data: { userId, ...dados, caracteres: dados.textoFinal.length },
      select: { id: true, caracteres: true, estilo: true },
    });
  }
}
