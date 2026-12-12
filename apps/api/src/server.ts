import { createApp } from './app.js';
import { createAuth, prismaParaAuth } from './lib/auth.js';
import { loadConfig } from './lib/config.js';
import { createLogger } from './lib/logger.js';
import { iniciarSentry } from './lib/sentry.js';
import { createPrismaClient } from './lib/prisma.js';

// Falha ao subir, com a lista de variáveis inválidas, se a configuração estiver errada.
function carregarConfig() {
  try {
    return loadConfig();
  } catch (erro) {
    console.error((erro as Error).message);
    process.exit(1);
  }
}

const config = carregarConfig();
if (config.NODE_ENV === 'test') {
  // Em modo de teste o requireAuth aceita o cabeçalho x-test-user-id: o servidor real nunca pode subir assim.
  console.error('NODE_ENV=test não é permitido ao subir o servidor.');
  process.exit(1);
}
const logger = createLogger(config);
iniciarSentry(config);
if (!config.DATABASE_URL) {
  console.error('Defina DATABASE_URL (veja .env.example e a seção de banco do AGENTS.md): o login precisa do banco.');
  process.exit(1);
}
const prisma = createPrismaClient(config.DATABASE_URL);
const auth = createAuth(config, prismaParaAuth(prisma));
const app = createApp({ config, logger, auth, prisma });

const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT, env: config.NODE_ENV }, 'API no ar');
});

function encerrar(sinal: string) {
  logger.info({ sinal }, 'encerrando');
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
}
process.on('SIGTERM', () => encerrar('SIGTERM'));
process.on('SIGINT', () => encerrar('SIGINT'));
