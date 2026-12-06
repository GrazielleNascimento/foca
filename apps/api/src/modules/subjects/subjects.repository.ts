import { temCodigoPrisma } from '../../lib/prisma-errors.js';
import type { PrismaClient } from '../../lib/prisma.js';
import type { CriarMateriaInput, Materia } from './subjects.schemas.js';

const CAMPOS = { id: true, nome: true, cor: true } as const;

/** Acesso ao banco. TODA consulta recebe o userId e filtra por ele. */
export class SubjectsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  listar(userId: string): Promise<Materia[]> {
    return this.prisma.subject.findMany({ where: { userId }, select: CAMPOS, orderBy: { nome: 'asc' } });
  }

  /** Devolve null quando o usuário já tem uma matéria com esse nome (índice único userId + nome). */
  async criar(userId: string, input: CriarMateriaInput): Promise<Materia | null> {
    try {
      return await this.prisma.subject.create({ data: { userId, ...input }, select: CAMPOS });
    } catch (erro) {
      if (temCodigoPrisma(erro, 'P2002')) return null;
      throw erro;
    }
  }
}
