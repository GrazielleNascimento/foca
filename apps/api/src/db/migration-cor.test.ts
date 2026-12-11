import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarBancoDeTeste, sqlDasMigrations, type BancoDeTeste } from '../test/banco.js';

const MIGRATION_INICIAL = new URL('../../prisma/migrations/20261205120000_init/migration.sql', import.meta.url);

describe('migration da cor da matéria', () => {
  let db: PGlite;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(readFileSync(MIGRATION_INICIAL, 'utf8'));
    // Matéria que já existia antes da migration da cor.
    await db.exec(`insert into "Subject" ("id", "userId", "nome") values ('antiga', 'u1', 'Redes')`);
    const [, ...seguintes] = sqlDasMigrations();
    for (const sql of seguintes) await db.exec(sql);
  }, 60_000);

  afterAll(async () => {
    await db.close();
  });

  it('TAP-16: Subject.cor é texto não nulo com padrão #6366F1', async () => {
    const { rows } = await db.query<{ data_type: string; is_nullable: string; column_default: string }>(
      `select data_type, is_nullable, column_default from information_schema.columns
       where table_schema = 'public' and table_name = 'Subject' and column_name = 'cor'`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.data_type).toBe('text');
    expect(rows[0]?.is_nullable).toBe('NO');
    expect(rows[0]?.column_default).toContain('#6366F1');
  });

  it('TAP-16: matéria que já existia recebe a cor padrão', async () => {
    const { rows } = await db.query<{ cor: string }>(`select "cor" from "Subject" where "id" = 'antiga'`);
    expect(rows[0]?.cor).toBe('#6366F1');
  });

  it('TAP-16: a migration inicial continua intacta (só migrations novas alteram o esquema)', () => {
    expect(readFileSync(MIGRATION_INICIAL, 'utf8')).not.toContain('"cor"');
  });
});

describe('banco de teste (Prisma sobre PGlite)', () => {
  let banco: BancoDeTeste;

  beforeAll(async () => {
    banco = await criarBancoDeTeste();
  }, 60_000);

  afterAll(async () => {
    await banco.fechar();
  });

  it('TAP-16: o cliente Prisma grava e lê a cor da matéria no banco em memória', async () => {
    const criada = await banco.prisma.subject.create({ data: { userId: 'u1', nome: 'BD', cor: '#10B981' } });
    expect(criada.cor).toBe('#10B981');
    const padrao = await banco.prisma.subject.create({ data: { userId: 'u1', nome: 'Sem cor' } });
    expect(padrao.cor).toBe('#6366F1');
  });
});
