import { Prisma } from '../../generated/prisma/client.js';
import { temCodigoPrisma } from '../../lib/prisma-errors.js';
import type { PrismaClient } from '../../lib/prisma.js';
import type { MaterialResumo, TrechoEncontrado } from './materials.schemas.js';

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

  /**
   * Lista para as tools do agente: do mais recente para o mais antigo, com o nome da matéria e o tamanho em
   * caracteres, sem ler o texto completo. `total` conta tudo que casa com o filtro, além do limite.
   */
  async listarParaAgente(
    userId: string,
    filtro: { inicio?: Date; fim?: Date; tipo?: MaterialResumo['tipo']; materia?: string },
    limite: number,
  ): Promise<{ itens: Array<MaterialResumo & { materia: string | null; caracteres: number }>; total: number }> {
    const where: Prisma.MaterialWhereInput = {
      userId,
      ...(filtro.inicio || filtro.fim
        ? { criadoEm: { ...(filtro.inicio ? { gte: filtro.inicio } : {}), ...(filtro.fim ? { lt: filtro.fim } : {}) } }
        : {}),
      ...(filtro.tipo ? { tipo: filtro.tipo } : {}),
      ...(filtro.materia
        ? { subject: { is: { userId, nome: { equals: filtro.materia, mode: 'insensitive' as const } } } }
        : {}),
    };
    const linhas = await this.prisma.material.findMany({
      where,
      select: { ...CAMPOS_DO_RESUMO, subject: { select: { nome: true } } },
      orderBy: [{ criadoEm: 'desc' }, { id: 'asc' }],
      take: limite,
    });
    const total = await this.prisma.material.count({ where });
    const tamanhos = linhas.length
      ? await this.prisma.$queryRaw<Array<{ id: string; caracteres: number }>>`
          select "id", char_length("textoCompleto")::int as "caracteres"
          from "Material"
          where "userId" = ${userId} and "id" in (${Prisma.join(linhas.map((l) => l.id))})`
      : [];
    const caracteresPorId = new Map(tamanhos.map((t) => [t.id, t.caracteres]));
    return {
      itens: linhas.map(({ subject, ...material }) => ({
        ...material,
        materia: subject?.nome ?? null,
        caracteres: caracteresPorId.get(material.id) ?? 0,
      })),
      total,
    };
  }

  /** Uma fatia do texto (posição 1 = primeiro caractere), cortada no banco. null se o material não for do usuário. */
  async lerFatia(
    userId: string,
    id: string,
    inicio: number,
    tamanho: number,
  ): Promise<{ titulo: string; tipo: MaterialResumo['tipo']; total: number; texto: string } | null> {
    const linhas = await this.prisma.$queryRaw<
      Array<{ titulo: string; tipo: MaterialResumo['tipo']; total: number; texto: string }>
    >`
      select "titulo", "tipo"::text as "tipo", char_length("textoCompleto")::int as "total",
             substring("textoCompleto" from ${inicio}::int for ${tamanho}::int) as "texto"
      from "Material"
      where "id" = ${id} and "userId" = ${userId}`;
    return linhas[0] ?? null;
  }

  /** Só confere se o material é do usuário (sem ler o texto). */
  async existe(userId: string, id: string): Promise<boolean> {
    return (await this.prisma.material.count({ where: { id, userId } })) > 0;
  }

  /**
   * Busca por texto completo em português nos trechos do usuário. A consulta entra como parâmetro (template do
   * Prisma, nunca concatenada) e `websearch_to_tsquery` aceita qualquer texto sem lançar erro de sintaxe.
   */
  buscarTrechos(userId: string, consulta: string, materialId: string | undefined, limite: number) {
    const soDoMaterial = materialId ? Prisma.sql`and c."materialId" = ${materialId}` : Prisma.empty;
    return this.prisma.$queryRaw<TrechoEncontrado[]>`
      select c."materialId", m."titulo", c."texto"
      from "MaterialChunk" c
      join "Material" m on m."id" = c."materialId" and m."userId" = c."userId"
      where c."userId" = ${userId}
        and c."tsv" @@ websearch_to_tsquery('portuguese', ${consulta})
        ${soDoMaterial}
      order by ts_rank(c."tsv", websearch_to_tsquery('portuguese', ${consulta})) desc, c."materialId", c."ordem"
      limit ${limite}`;
  }
}
