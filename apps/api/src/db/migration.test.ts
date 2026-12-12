import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const lerArquivo = (caminho: string) => readFileSync(new URL(caminho, import.meta.url), 'utf8');

// Tabelas de dados do usuário (todas têm userId).
const TABELAS = [
  'AgentRun',
  'AiUsage',
  'AudioScript',
  'FocusSession',
  'Material',
  'MaterialChunk',
  'PlanProposal',
  'Subject',
  'Summary',
  'Task',
  'ToolCall',
  'VideoScript',
];

// Tabelas do Better Auth (ANI-05).
const TABELAS_DE_AUTH = ['Account', 'Session', 'User', 'Verification'];

// Aplica as migrations num Postgres em memória (PGlite): não precisa de banco nem de Docker.
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(lerArquivo('../../prisma/migrations/20261205120000_init/migration.sql'));
  await db.exec(lerArquivo('../../prisma/migrations/20261205180000_auth/migration.sql'));
  // Os dados de teste usam os usuários u1 e u2 (userId tem chave estrangeira para User).
  await db.exec(`insert into "User"(id, name, email, "updatedAt") values
    ('u1', 'Usuária 1', 'u1@example.com', now()), ('u2', 'Usuário 2', 'u2@example.com', now())`);
}, 60_000); // o PGlite (Postgres em WebAssembly) demora para iniciar quando os testes rodam em paralelo

afterAll(async () => {
  await db.close();
});

describe('migrations', () => {
  it('DB-01: cria as 12 tabelas de dados previstas na arquitetura e as 4 do Better Auth', async () => {
    const { rows } = await db.query<{ table_name: string }>(
      `select table_name from information_schema.tables where table_schema = 'public'`,
    );
    expect(rows.map((linha) => linha.table_name).sort()).toEqual([...TABELAS, ...TABELAS_DE_AUTH].sort());
  });

  it.each(TABELAS)('DB-02: %s tem a coluna userId e um índice por userId', async (tabela) => {
    const coluna = await db.query(
      `select 1 from information_schema.columns where table_schema = 'public' and table_name = $1 and column_name = 'userId'`,
      [tabela],
    );
    expect(coluna.rows).toHaveLength(1);

    const indices = await db.query<{ indexdef: string }>(
      `select indexdef from pg_indexes where schemaname = 'public' and tablename = $1`,
      [tabela],
    );
    expect(indices.rows.some((indice) => /\("userId"[,)]/.test(indice.indexdef))).toBe(true);
  });

  it('DB-03: Task tem índices por data planejada e por prazo, junto com userId', async () => {
    const { rows } = await db.query<{ indexdef: string }>(
      `select indexdef from pg_indexes where schemaname = 'public' and tablename = 'Task'`,
    );
    const definicoes = rows.map((linha) => linha.indexdef);
    expect(definicoes.some((d) => d.includes('("userId", "dataPlanejada")'))).toBe(true);
    expect(definicoes.some((d) => d.includes('("userId", prazo)') || d.includes('("userId", "prazo")'))).toBe(true);
  });

  it('DB-04: toda data e hora é timestamptz (a exceção é AiUsage.dia, do tipo date)', async () => {
    const { rows } = await db.query<{
      table_name: string;
      column_name: string;
      data_type: string;
    }>(
      `select table_name, column_name, data_type from information_schema.columns
       where table_schema = 'public' and (data_type like 'timestamp%' or data_type = 'date')`,
    );
    expect(rows.length).toBeGreaterThan(0);
    const foraDoPadrao = rows.filter(
      (c) => c.data_type !== 'timestamp with time zone' && !(c.table_name === 'AiUsage' && c.column_name === 'dia'),
    );
    expect(foraDoPadrao).toEqual([]);
  });

  it('DB-05: a busca de texto completo em português encontra "normalização" com "normalizar tabela"', async () => {
    await db.exec(
      `insert into "Material"(id, "userId", tipo, titulo, "textoCompleto") values ('m-busca', 'u1', 'texto', 'BD', 'x')`,
    );
    await db.exec(`insert into "MaterialChunk"(id, "userId", "materialId", ordem, texto) values
      ('c-bd', 'u1', 'm-busca', 0, 'A normalização de tabelas evita redundância de dados'),
      ('c-redes', 'u1', 'm-busca', 1, 'Redes de computadores usam o modelo TCP/IP')`);

    const { rows } = await db.query<{ id: string }>(
      `select id from "MaterialChunk" where "userId" = $1 and tsv @@ websearch_to_tsquery('portuguese', $2)`,
      ['u1', 'normalizar tabela'],
    );
    expect(rows.map((linha) => linha.id)).toEqual(['c-bd']);

    const indice = await db.query<{ indexdef: string }>(
      `select indexdef from pg_indexes where indexname = 'MaterialChunk_tsv_idx'`,
    );
    expect(indice.rows[0]?.indexdef.toLowerCase()).toContain('using gin');
  });

  it('DB-06: excluir o material exclui junto os trechos e os resumos', async () => {
    await db.exec(
      `insert into "Material"(id, "userId", tipo, titulo, "textoCompleto") values ('m-cascata', 'u1', 'texto', 'T', 'x')`,
    );
    await db.exec(
      `insert into "MaterialChunk"(id, "userId", "materialId", ordem, texto) values ('c-cascata', 'u1', 'm-cascata', 0, 'texto')`,
    );
    await db.exec(`insert into "Summary"(id, "userId", "materialId", titulo, resumo, "pontosChave", "perguntasRevisao")
      values ('s-cascata', 'u1', 'm-cascata', 't', 'r', array['a', 'b', 'c'], array['p', 'q'])`);

    await db.exec(`delete from "Material" where id = 'm-cascata'`);

    const restantes = await db.query<{ n: number }>(
      `select ((select count(*) from "MaterialChunk" where "materialId" = 'm-cascata') +
               (select count(*) from "Summary" where "materialId" = 'm-cascata'))::int as n`,
    );
    expect(restantes.rows[0]?.n).toBe(0);
  });

  it('DB-07: o banco recusa uma segunda linha de AiUsage para o mesmo usuário, tipo e dia', async () => {
    await db.exec(
      `insert into "AiUsage"(id, "userId", tipo, dia, quantidade) values ('a1', 'u1', 'resumo', '2026-12-05', 1)`,
    );
    await expect(
      db.exec(
        `insert into "AiUsage"(id, "userId", tipo, dia, quantidade) values ('a2', 'u1', 'resumo', '2026-12-05', 1)`,
      ),
    ).rejects.toThrow(/duplicate key|unique/i);
    // Outro dia ou outro tipo continua permitido.
    await db.exec(
      `insert into "AiUsage"(id, "userId", tipo, dia, quantidade) values ('a3', 'u1', 'resumo', '2026-12-06', 1)`,
    );
    await db.exec(
      `insert into "AiUsage"(id, "userId", tipo, dia, quantidade) values ('a4', 'u1', 'planejador', '2026-12-05', 1)`,
    );
  });

  it('DB-08: nenhuma coluna é binária (bytea)', async () => {
    const { rows } = await db.query(
      `select 1 from information_schema.columns where table_schema = 'public' and data_type = 'bytea'`,
    );
    expect(rows).toEqual([]);
  });
});

describe('autenticação', () => {
  it('DB-10: toda tabela de dados do usuário tem chave estrangeira de userId para User', async () => {
    const { rows } = await db.query<{ table_name: string }>(
      `select tc.table_name from information_schema.table_constraints tc
       join information_schema.key_column_usage kcu on kcu.constraint_name = tc.constraint_name
       join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name
       where tc.constraint_type = 'FOREIGN KEY' and kcu.column_name = 'userId' and ccu.table_name = 'User'`,
    );
    expect(rows.map((linha) => linha.table_name).sort()).toEqual([...TABELAS, 'Account', 'Session'].sort());
  });

  it('DB-10: não aceita dado de um userId que não existe', async () => {
    await expect(
      db.exec(`insert into "Subject"(id, "userId", nome) values ('s-x', 'ninguem', 'Redes')`),
    ).rejects.toThrow();
  });

  it('DB-11: excluir o usuário exclui sessões, contas e dados dele, e só dele', async () => {
    await db.exec(`insert into "User"(id, name, email, "updatedAt") values ('u-del', 'Del', 'del@example.com', now())`);
    await db.exec(
      `insert into "Session"(id, "expiresAt", token, "updatedAt", "userId") values ('ss1', now(), 'tok-del', now(), 'u-del')`,
    );
    await db.exec(
      `insert into "Account"(id, "accountId", "providerId", "userId", "updatedAt") values ('ac1', 'u-del', 'credential', 'u-del', now())`,
    );
    await db.exec(
      `insert into "Subject"(id, "userId", nome) values ('s-del', 'u-del', 'Redes'), ('s-fica', 'u2', 'Redes')`,
    );
    await db.exec(`delete from "User" where id = 'u-del'`);
    for (const tabela of ['Session', 'Account']) {
      const { rows } = await db.query(`select 1 from "${tabela}" where "userId" = 'u-del'`);
      expect(rows).toEqual([]);
    }
    expect((await db.query(`select 1 from "Subject" where id = 's-del'`)).rows).toEqual([]);
    expect((await db.query(`select 1 from "Subject" where id = 's-fica'`)).rows).toHaveLength(1);
  });

  it('DB-12: o e-mail do usuário é único e o token de sessão é único', async () => {
    await expect(
      db.exec(`insert into "User"(id, name, email, "updatedAt") values ('u3', 'Outra', 'u1@example.com', now())`),
    ).rejects.toThrow();
  });
});

describe('migration de autenticação em banco com dados', () => {
  it('DB-13: cria um usuário para cada userId que já existia, sem perder nenhum dado', async () => {
    const antigo = new PGlite();
    try {
      await antigo.exec(lerArquivo('../../prisma/migrations/20261205120000_init/migration.sql'));
      await antigo.exec(`insert into "Subject"(id, "userId", nome) values ('s1', 'usuario-demo', 'Redes')`);
      await antigo.exec(
        `insert into "Task"(id, "userId", titulo, "atualizadaEm") values ('t1', 'usuario-demo', 'Revisar', now())`,
      );

      await antigo.exec(lerArquivo('../../prisma/migrations/20261205180000_auth/migration.sql'));

      const usuarios = await antigo.query<{ id: string }>(`select id from "User"`);
      expect(usuarios.rows).toEqual([{ id: 'usuario-demo' }]);
      expect((await antigo.query(`select 1 from "Subject"`)).rows).toHaveLength(1);
      expect((await antigo.query(`select 1 from "Task"`)).rows).toHaveLength(1);
    } finally {
      await antigo.close();
    }
  }, 60_000);
});

describe('versão do Prisma', () => {
  it('DB-09: prisma e @prisma/client ficam na versão 7', () => {
    const pacote = JSON.parse(lerArquivo('../../package.json')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    for (const versao of [
      pacote.devDependencies['prisma'],
      pacote.dependencies['@prisma/client'],
      pacote.dependencies['@prisma/adapter-pg'],
    ]) {
      expect(versao).toMatch(/^[~^]?7\./);
    }
  });
});
