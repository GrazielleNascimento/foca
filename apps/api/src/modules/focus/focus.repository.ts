import type { PrismaClient } from '../../lib/prisma.js';
import type { EncerrarSessaoInput, SessaoDeFoco } from './focus.schemas.js';

const CAMPOS = { id: true, iniciadaEm: true, encerradaEm: true, segundosEfetivos: true, distracoes: true } as const;

/** Acesso ao banco. TODA consulta recebe o userId e filtra por ele. */
export class FocusRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Encerra com 0 segundos a sessão aberta que a pessoa deixou para trás e abre outra, numa transação:
   * a pessoa nunca tem duas sessões contando tempo ao mesmo tempo (sessões sobrepostas inflariam o foco).
   */
  iniciar(userId: string, agora: Date): Promise<SessaoDeFoco> {
    return this.prisma.$transaction(async (tx) => {
      await tx.focusSession.updateMany({ where: { userId, encerradaEm: null }, data: { encerradaEm: agora } });
      return tx.focusSession.create({ data: { userId, iniciadaEm: agora }, select: CAMPOS });
    });
  }

  /** Sessões encerradas da pessoa iniciadas em [inicio, fim), em ordem de início. */
  listarEncerradas(
    userId: string,
    inicio: Date,
    fim: Date,
  ): Promise<Pick<SessaoDeFoco, 'iniciadaEm' | 'segundosEfetivos' | 'distracoes'>[]> {
    return this.prisma.focusSession.findMany({
      where: { userId, encerradaEm: { not: null }, iniciadaEm: { gte: inicio, lt: fim } },
      select: { iniciadaEm: true, segundosEfetivos: true, distracoes: true },
      orderBy: { iniciadaEm: 'asc' },
    });
  }

  buscar(userId: string, id: string): Promise<SessaoDeFoco | null> {
    return this.prisma.focusSession.findFirst({ where: { id, userId }, select: CAMPOS });
  }

  /**
   * Lê a sessão da pessoa, deixa o service validar e grava os três campos numa única transação (FOC-04).
   * Devolve null se a sessão não for da pessoa. Se `validar` lançar, nada é gravado.
   * O updateMany é um único UPDATE com `encerradaEm IS NULL` no WHERE: de dois encerramentos simultâneos,
   * só um grava; o outro recebe `jaEncerrada`.
   */
  encerrar(
    userId: string,
    id: string,
    encerradaEm: Date,
    input: EncerrarSessaoInput,
    validar: (sessao: SessaoDeFoco) => void,
    jaEncerrada: () => Error,
  ): Promise<SessaoDeFoco | null> {
    return this.prisma.$transaction(async (tx) => {
      const sessao = await tx.focusSession.findFirst({ where: { id, userId }, select: CAMPOS });
      if (!sessao) return null;
      validar(sessao);
      const { count } = await tx.focusSession.updateMany({
        where: { id, userId, encerradaEm: null },
        data: { ...input, encerradaEm },
      });
      // Outro encerramento passou na frente entre a leitura e a gravação.
      if (count === 0) throw jaEncerrada();
      return { ...sessao, ...input, encerradaEm };
    });
  }
}
