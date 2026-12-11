import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { createPrismaClient, type PrismaClient } from '../lib/prisma.js';

const PASTA_MIGRATIONS = new URL('../../prisma/migrations/', import.meta.url);

/** SQL de todas as migrations, na ordem em que o Prisma as aplica (o nome da pasta começa pela data). */
export function sqlDasMigrations(): string[] {
  return readdirSync(PASTA_MIGRATIONS, { withFileTypes: true })
    .filter((entrada) => entrada.isDirectory())
    .map((entrada) => entrada.name)
    .sort()
    .map((nome) => readFileSync(new URL(`${nome}/migration.sql`, PASTA_MIGRATIONS), 'utf8'));
}

export interface BancoDeTeste {
  /** Cliente Prisma ligado ao Postgres em memória, com as migrations aplicadas. */
  prisma: PrismaClient;
  /** Apaga todos os dados das tabelas, mantendo o esquema (isolamento entre testes). */
  limpar(): Promise<void>;
  fechar(): Promise<void>;
}

/**
 * Sobe um Postgres em memória (PGlite) exposto por um servidor de socket local, aplica as migrations
 * e entrega um PrismaClient de verdade. Os testes de repository e de rota passam por Prisma e SQL reais,
 * sem Docker e sem banco externo.
 */
export async function criarBancoDeTeste(): Promise<BancoDeTeste> {
  const db = new PGlite();
  for (const sql of sqlDasMigrations()) await db.exec(sql);

  const servidor = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1' });
  await servidor.start();
  const prisma = createPrismaClient(`postgresql://postgres:postgres@${servidor.getServerConn()}/postgres`);

  return {
    prisma,
    async limpar() {
      const { rows } = await db.query<{ tablename: string }>(
        `select tablename from pg_tables where schemaname = 'public' and tablename <> '_prisma_migrations'`,
      );
      const tabelas = rows.map((linha) => `"${linha.tablename}"`).join(', ');
      await db.exec(`truncate table ${tabelas} cascade`);
    },
    async fechar() {
      await prisma.$disconnect();
      await servidor.stop();
      await db.close();
    },
  };
}
