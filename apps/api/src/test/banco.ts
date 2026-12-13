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

/** Usuários que os testes de rota usam (`como(app, 'u1')`). Todo `userId` tem chave estrangeira para `User` (ANI-05). */
const USUARIOS_DE_TESTE = ['u1', 'u2', 'u3'];

async function criarUsuariosDeTeste(db: PGlite): Promise<void> {
  for (const id of USUARIOS_DE_TESTE) {
    await db.query(
      `insert into "User" ("id", "name", "email", "updatedAt") values ($1, $2, $3, now()) on conflict do nothing`,
      [id, `Usuário ${id}`, `${id}@exemplo.test`],
    );
  }
}

export interface BancoDeTeste {
  /** Cliente Prisma ligado ao Postgres em memória, com as migrations aplicadas. */
  prisma: PrismaClient;
  /** URL de conexão do banco em memória, para o teste criar outro cliente (ex.: com o pool limitado a 1 conexão). */
  url: string;
  /** Apaga todos os dados das tabelas, mantendo o esquema, e recria os usuários de teste (isolamento entre testes). */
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
  await criarUsuariosDeTeste(db);

  const servidor = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1' });
  await servidor.start();
  const url = `postgresql://postgres:postgres@${servidor.getServerConn()}/postgres`;
  const prisma = createPrismaClient(url);

  return {
    prisma,
    url,
    async limpar() {
      const { rows } = await db.query<{ tablename: string }>(
        `select tablename from pg_tables where schemaname = 'public' and tablename <> '_prisma_migrations'`,
      );
      const tabelas = rows.map((linha) => `"${linha.tablename}"`).join(', ');
      await db.exec(`truncate table ${tabelas} cascade`);
      await criarUsuariosDeTeste(db);
    },
    async fechar() {
      await prisma.$disconnect();
      await servidor.stop();
      await db.close();
    },
  };
}
