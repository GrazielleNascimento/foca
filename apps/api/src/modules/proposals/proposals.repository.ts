import type { Prisma } from '../../generated/prisma/client.js';
import type { PrismaClient } from '../../lib/prisma.js';
import type { ItemSalvo, Proposta } from './proposals.schemas.js';

type Banco = PrismaClient | Prisma.TransactionClient;

export interface TarefaParaProposta {
  id: string;
  titulo: string;
  status: 'pendente' | 'em_andamento' | 'concluida';
  dataPlanejada: Date | null;
}

export interface MateriaDaPessoa {
  id: string;
  nome: string;
}

const CAMPOS = { id: true, explicacao: true, itens: true, status: true, criadaEm: true, decididaEm: true } as const;

/** Acesso ao banco. TODA consulta recebe o userId e filtra por ele. */
export class ProposalsRepository {
  constructor(private readonly prisma: Banco) {}

  /** Roda `fn` numa transação, com um repository ligado a ela: ou tudo é gravado, ou nada. */
  emTransacao<T>(fn: (repo: ProposalsRepository) => Promise<T>): Promise<T> {
    // Dentro de uma transação já aberta não há `$transaction`; o service só chama isto no repository raiz.
    const raiz = this.prisma as PrismaClient;
    return raiz.$transaction((tx) => fn(new ProposalsRepository(tx)));
  }

  async criar(
    userId: string,
    runId: string,
    dados: { explicacao: string; itens: ItemSalvo[] },
  ): Promise<{ id: string }> {
    return this.prisma.planProposal.create({
      data: { userId, runId, explicacao: dados.explicacao, itens: dados.itens as unknown as Prisma.InputJsonValue },
      select: { id: true },
    });
  }

  async buscar(userId: string, id: string): Promise<Proposta | null> {
    const linha = await this.prisma.planProposal.findFirst({ where: { id, userId }, select: CAMPOS });
    return linha ? { ...linha, itens: linha.itens as unknown as ItemSalvo[] } : null;
  }

  /** A proposta que uma execução do Planejador criou (no máximo uma: propor_plano encerra a execução). */
  async buscarPorExecucao(userId: string, runId: string): Promise<Proposta | null> {
    const linha = await this.prisma.planProposal.findFirst({
      where: { runId, userId },
      select: CAMPOS,
      orderBy: { criadaEm: 'desc' },
    });
    return linha ? { ...linha, itens: linha.itens as unknown as ItemSalvo[] } : null;
  }

  /** Só as tarefas que são da pessoa: id de outra pessoa simplesmente não aparece. */
  tarefasDaPessoa(userId: string, ids: string[]): Promise<TarefaParaProposta[]> {
    return this.prisma.task.findMany({
      where: { userId, id: { in: ids } },
      select: { id: true, titulo: true, status: true, dataPlanejada: true },
    });
  }

  materiasDaPessoa(userId: string): Promise<MateriaDaPessoa[]> {
    return this.prisma.subject.findMany({ where: { userId }, select: { id: true, nome: true } });
  }

  /** Passa de pendente para o novo status. false se já tinha sido decidida (ou não é da pessoa). */
  async decidir(userId: string, id: string, status: 'aplicada' | 'rejeitada', agora: Date): Promise<boolean> {
    const { count } = await this.prisma.planProposal.updateMany({
      where: { id, userId, status: 'pendente' },
      data: { status, decididaEm: agora },
    });
    return count === 1;
  }

  criarTarefa(
    userId: string,
    dados: { titulo: string; subjectId: string | null; dataPlanejada: Date; duracaoEstimadaMin: number },
  ): Promise<unknown> {
    return this.prisma.task.create({ data: { userId, ...dados }, select: { id: true } });
  }

  /** false se a tarefa não é da pessoa, sumiu ou já está concluída. */
  async reagendarTarefa(userId: string, id: string, dataPlanejada: Date, duracaoEstimadaMin: number): Promise<boolean> {
    const { count } = await this.prisma.task.updateMany({
      where: { id, userId, status: { not: 'concluida' } },
      data: { dataPlanejada, duracaoEstimadaMin },
    });
    return count === 1;
  }
}
