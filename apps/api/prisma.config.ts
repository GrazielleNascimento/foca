import path from 'node:path';
import { defineConfig } from 'prisma/config';

// O Prisma 7 não lê o .env sozinho: carregamos os da raiz do repositório (os mesmos da API), se existirem.
// O .env.local (gerado pelo `neon init`) vem primeiro. Variáveis já definidas no ambiente (CI, Render)
// têm prioridade sobre os arquivos.
for (const arquivo of [
  path.resolve(process.cwd(), '../../.env.local'),
  path.resolve(process.cwd(), '../../.env'),
  path.resolve(process.cwd(), '.env'),
]) {
  try {
    process.loadEnvFile(arquivo);
  } catch {
    // arquivo ausente: segue com o ambiente
  }
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // O CLI (migrate, studio, seed) usa a conexão direta quando existe: o pooler do Neon (pgbouncer)
    // não serve para migrations. A API em runtime usa DATABASE_URL (com pool).
    // Vazio só permite `prisma generate` sem banco; migrate e studio falham com mensagem clara.
    url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? '',
  },
});
