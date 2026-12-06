import { temCodigoPrisma } from '../../lib/prisma-errors.js';
import type { PrismaClient } from '../../lib/prisma.js';
import type { AtualizarTarefaInput, CriarTarefaInput, Tarefa } from './tasks.schemas.js';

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
