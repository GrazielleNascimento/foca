import type { Prisma } from '../../generated/prisma/client.js';
import { temCodigoPrisma } from '../../lib/prisma-errors.js';
import type { PrismaClient } from '../../lib/prisma.js';
import type { AtualizarTarefaInput, CriarTarefaInput, ResultadoDaBusca, Tarefa } from './tasks.schemas.js';

const CAMPOS = {
  id: true,
  titulo: true,
  subjectId: true,
  prazo: true,
  dataPlanejada: true,
  duracaoEstimadaMin: true,
  status: true,
} as const;

/** Acesso ao banco. TODA consulta recebe o userId e filtra por ele. */
export class TasksRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /** Por prazo; prazo igual mantém a ordem de criação, para a lista ser estável. */
  listar(userId: string): Promise<Tarefa[]> {
    return this.prisma.task.findMany({
      where: { userId },
      select: CAMPOS,
      orderBy: [{ prazo: { sort: 'asc', nulls: 'last' } }, { criadaEm: 'asc' }],
    });
  }

  /**
   * Busca com filtros (HOM-05). O userId entra no where como em toda consulta. O período compara com a
   * data planejada OU o prazo; `inicio` é inclusivo e `fim` exclusivo (início do dia seguinte ao último dia).
   * A matéria é comparada pelo nome, sem diferenciar maiúsculas, e só entre as matérias do próprio usuário.
   */
  async buscar(
    userId: string,
    filtro: { inicio?: Date; fim?: Date; status?: Tarefa['status']; materia?: string },
    limite: number,
  ): Promise<ResultadoDaBusca> {
    const periodo = {
      ...(filtro.inicio ? { gte: filtro.inicio } : {}),
      ...(filtro.fim ? { lt: filtro.fim } : {}),
    };
    const where: Prisma.TaskWhereInput = {
      userId,
      ...(filtro.status ? { status: filtro.status } : {}),
      ...(filtro.materia
        ? { subject: { is: { userId, nome: { equals: filtro.materia, mode: 'insensitive' as const } } } }
        : {}),
      ...(filtro.inicio || filtro.fim ? { OR: [{ dataPlanejada: periodo }, { prazo: periodo }] } : {}),
    };

    // Na mesma transação: a lista e o total vêm de uma leitura consistente (uma tarefa criada no meio não
    // desencontra os dois) e usam uma conexão só.
    const [linhas, total] = await this.prisma.$transaction([
      this.prisma.task.findMany({
        where,
        select: { ...CAMPOS, subject: { select: { nome: true } } },
        orderBy: [{ prazo: { sort: 'asc', nulls: 'last' } }, { criadaEm: 'asc' }],
        take: limite,
      }),
      this.prisma.task.count({ where }),
    ]);
    return { tarefas: linhas.map(({ subject, ...tarefa }) => ({ ...tarefa, materia: subject?.nome ?? null })), total };
  }

  criar(userId: string, input: CriarTarefaInput): Promise<Tarefa> {
    return this.prisma.task.create({ data: { userId, ...input }, select: CAMPOS });
  }

  /** Uma consulta só, com id e userId no where: dono e alteração não têm janela entre si. null se não for do usuário. */
  async atualizar(userId: string, id: string, input: AtualizarTarefaInput): Promise<Tarefa | null> {
    try {
      return await this.prisma.task.update({ where: { id, userId }, data: input, select: CAMPOS });
    } catch (erro) {
      if (temCodigoPrisma(erro, 'P2025')) return null;
      throw erro;
    }
  }

  /** A matéria só vale se for do próprio usuário. */
  async materiaDoUsuarioExiste(userId: string, subjectId: string): Promise<boolean> {
    return (await this.prisma.subject.count({ where: { id: subjectId, userId } })) > 0;
  }
}
