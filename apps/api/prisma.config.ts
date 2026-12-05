import path from 'node:path';
import { defineConfig } from 'prisma/config';

// O Prisma 7 não lê o .env sozinho: carregamos o da raiz do repositório (o mesmo da API), se existir.
// Variáveis já definidas no ambiente (CI, Render) têm prioridade.
for (const arquivo of [path.resolve(process.cwd(), '../../.env'), path.resolve(process.cwd(), '.env')]) {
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
    // Vazio só permite `prisma generate` sem banco; migrate e studio falham com mensagem clara.
    url: process.env.DATABASE_URL ?? '',
  },
});
