import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '../../lib/prisma.js';
import type { TipoDeUso } from './usage.schemas.js';

/** Acesso ao banco da contagem diária (tabela AiUsage). Toda operação recebe o userId. */
export class UsageRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Soma `quantidade` ao uso do dia SOMENTE se o total continuar dentro de `limite`. Devolve o total do dia
   * depois da soma, ou `null` se estouraria o limite (e nesse caso nada é gravado).
   *
   * É uma única instrução SQL (INSERT ... ON CONFLICT DO UPDATE ... WHERE), de propósito: ler, comparar e gravar
   * em passos separados deixaria duas requisições simultâneas passarem do limite. Aqui o Postgres trava a linha
   * do dia durante o UPDATE, então a checagem e a soma são atômicas, mesmo com várias requisições ao mesmo tempo.
   *
   * - Primeira vez no dia: o INSERT só acontece se `quantidade <= limite` (o WHERE do SELECT).
   * - Já existe linha (chave única userId + tipo + dia): o UPDATE só acontece se `atual + quantidade <= limite`.
   * - O id é gerado aqui porque o `@default(uuid())` do Prisma não existe no banco (só no cliente).
   * - Tudo parametrizado pelo template do Prisma; `dia` vai como texto YYYY-MM-DD para o `::date` não depender do
   *   fuso da sessão.
   */
  async consumirAteOLimite(
    userId: string,
    tipo: TipoDeUso,
    dia: string,
    quantidade: number,
    limite: number,
  ): Promise<number | null> {
    const linhas = await this.prisma.$queryRaw<{ quantidade: number }[]>`
      INSERT INTO "AiUsage" ("id", "userId", "tipo", "dia", "quantidade")
      SELECT ${randomUUID()}, ${userId}, ${tipo}::"UsoTipo", ${dia}::date, ${quantidade}::int
      WHERE ${quantidade}::int <= ${limite}::int
      ON CONFLICT ("userId", "tipo", "dia") DO UPDATE
        SET "quantidade" = "AiUsage"."quantidade" + EXCLUDED."quantidade"
        WHERE "AiUsage"."quantidade" + EXCLUDED."quantidade" <= ${limite}::int
      RETURNING "quantidade"
    `;
    return linhas[0]?.quantidade ?? null;
  }

  /** Quanto a pessoa já usou no dia (0 se ainda não usou). */
  async usoDoDia(userId: string, tipo: TipoDeUso, dia: string): Promise<number> {
    const linhas = await this.prisma.$queryRaw<{ quantidade: number }[]>`
      SELECT "quantidade" FROM "AiUsage"
      WHERE "userId" = ${userId} AND "tipo" = ${tipo}::"UsoTipo" AND "dia" = ${dia}::date
    `;
    return linhas[0]?.quantidade ?? 0;
  }

  /**
   * Soma `quantidade` ao uso do dia SEM olhar o limite (o consumo já aconteceu, então tem de ser contado, mesmo
   * que passe do limite). Uma instrução só (upsert), pelo mesmo motivo do `consumirAteOLimite`.
   */
  async somar(userId: string, tipo: TipoDeUso, dia: string, quantidade: number): Promise<void> {
    await this.prisma.$executeRaw`
      INSERT INTO "AiUsage" ("id", "userId", "tipo", "dia", "quantidade")
      VALUES (${randomUUID()}, ${userId}, ${tipo}::"UsoTipo", ${dia}::date, ${quantidade}::int)
      ON CONFLICT ("userId", "tipo", "dia") DO UPDATE
        SET "quantidade" = "AiUsage"."quantidade" + EXCLUDED."quantidade"
    `;
  }

  /** Tira `quantidade` do uso do dia, sem nunca deixar o total negativo. Sem linha no dia, não faz nada. */
  async subtrair(userId: string, tipo: TipoDeUso, dia: string, quantidade: number): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "AiUsage"
      SET "quantidade" = GREATEST("quantidade" - ${quantidade}::int, 0)
      WHERE "userId" = ${userId} AND "tipo" = ${tipo}::"UsoTipo" AND "dia" = ${dia}::date
    `;
  }
}
