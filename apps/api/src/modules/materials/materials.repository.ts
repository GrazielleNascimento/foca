import { temCodigoPrisma } from '../../lib/prisma-errors.js';
import type { PrismaClient } from '../../lib/prisma.js';
import type { MaterialResumo } from './materials.schemas.js';

/** Sem textoCompleto: usado na lista e na criação. */
const CAMPOS_DO_RESUMO = { id: true, tipo: true, titulo: true, subjectId: true, criadoEm: true } as const;

export interface NovoMaterial {
  /** Sem `tipo`, é texto colado (MAR-01). */
  tipo?: 'texto' | 'audio' | 'pdf';
  titulo: string;
  texto: string;
  subjectId: string | null;
  trechos: string[];
  duracaoSeg?: number;
  paginas?: number;
  nomeArquivoOriginal?: string;
}

/** Acesso ao banco. TODA consulta recebe o userId e filtra por ele. */
export class MaterialsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Material e trechos na mesma transação: ou grava tudo ou nada. A coluna `tsv` dos trechos é gerada pelo
   * banco (to_tsvector('portuguese', texto)); aqui ela nunca é preenchida.
   */
  criarComTrechos(userId: string, novo: NovoMaterial): Promise<MaterialResumo & { duracaoSeg: number | null }> {
    return this.prisma.$transaction(async (tx) => {
      const material = await tx.material.create({
        data: {
          userId,
          tipo: novo.tipo ?? 'texto',
          titulo: novo.titulo,
          subjectId: novo.subjectId,
          textoCompleto: novo.texto,
          duracaoSeg: novo.duracaoSeg,
          paginas: novo.paginas,
          nomeArquivoOriginal: novo.nomeArquivoOriginal,
        },
        select: { ...CAMPOS_DO_RESUMO, duracaoSeg: true },
      });
      await tx.materialChunk.createMany({
        data: novo.trechos.map((texto, ordem) => ({ userId, materialId: material.id, ordem, texto })),
      });
      return material;
    });
  }

  /** Do mais recente para o mais antigo; o id desempata para a ordem ser estável. Não lê o texto completo. */
  listar(userId: string): Promise<MaterialResumo[]> {
    return this.prisma.material.findMany({
      where: { userId },
      select: CAMPOS_DO_RESUMO,
      orderBy: [{ criadoEm: 'desc' }, { id: 'asc' }],
    });
  }

  /** id e userId no mesmo where: material de outro usuário é igual a inexistente (null). */
  buscarPorId(userId: string, id: string): Promise<(MaterialResumo & { textoCompleto: string }) | null> {
    return this.prisma.material.findFirst({
      where: { id, userId },
      select: { ...CAMPOS_DO_RESUMO, textoCompleto: true },
    });
  }

  /** id e userId no mesmo where, numa consulta só. Os trechos saem pelo onDelete: Cascade. false se não for do usuário. */
  async apagar(userId: string, id: string): Promise<boolean> {
    try {
      await this.prisma.material.delete({ where: { id, userId }, select: { id: true } });
      return true;
    } catch (erro) {
      if (temCodigoPrisma(erro, 'P2025')) return false;
      throw erro;
    }
  }

  /** A matéria só vale se for do próprio usuário. */
  async materiaDoUsuarioExiste(userId: string, subjectId: string): Promise<boolean> {
    return (await this.prisma.subject.count({ where: { id: subjectId, userId } })) > 0;
  }
}
