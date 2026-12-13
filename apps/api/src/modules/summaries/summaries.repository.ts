import type { PrismaClient } from '../../lib/prisma.js';
import type { ResumoGerado, ResumoNaLista, ResumoSalvo } from './summaries.schemas.js';

/** O que o service precisa do banco. O repository real e o dos testes unitários cumprem este contrato. */
export interface SummariesStore {
  buscarMaterial(userId: string, id: string): Promise<{ id: string; titulo: string; textoCompleto: string } | null>;
  /** Textos dos trechos do material, em ordem. */
  listarTrechos(userId: string, materialId: string): Promise<string[]>;
  salvar(userId: string, materialId: string, resumo: ResumoGerado): Promise<ResumoSalvo>;
  listar(userId: string, materialId?: string): Promise<ResumoNaLista[]>;
  buscarPorId(userId: string, id: string): Promise<ResumoSalvo | null>;
}

const CAMPOS_COMPLETOS = {
  id: true,
  materialId: true,
  titulo: true,
  resumo: true,
  pontosChave: true,
  perguntasRevisao: true,
  criadoEm: true,
} as const;

/** Acesso ao banco. TODA consulta recebe o userId e filtra por ele (id e userId no mesmo where). */
export class SummariesRepository implements SummariesStore {
  constructor(private readonly prisma: PrismaClient) {}

  buscarMaterial(userId: string, id: string) {
    return this.prisma.material.findFirst({
      where: { id, userId },
      select: { id: true, titulo: true, textoCompleto: true },
    });
  }

  async listarTrechos(userId: string, materialId: string): Promise<string[]> {
    const trechos = await this.prisma.materialChunk.findMany({
      where: { materialId, userId },
      select: { texto: true },
      orderBy: { ordem: 'asc' },
    });
    return trechos.map((t) => t.texto);
  }

  salvar(userId: string, materialId: string, resumo: ResumoGerado): Promise<ResumoSalvo> {
    return this.prisma.summary.create({
      data: { userId, materialId, ...resumo },
      select: CAMPOS_COMPLETOS,
    });
  }

  /** Do mais recente para o mais antigo; o id desempata para a ordem ser estável. Não lê o conteúdo. */
  listar(userId: string, materialId?: string): Promise<ResumoNaLista[]> {
    return this.prisma.summary.findMany({
      where: { userId, ...(materialId ? { materialId } : {}) },
      select: { id: true, materialId: true, titulo: true, criadoEm: true },
      orderBy: [{ criadoEm: 'desc' }, { id: 'asc' }],
    });
  }

  buscarPorId(userId: string, id: string): Promise<ResumoSalvo | null> {
    return this.prisma.summary.findFirst({ where: { id, userId }, select: CAMPOS_COMPLETOS });
  }
}
