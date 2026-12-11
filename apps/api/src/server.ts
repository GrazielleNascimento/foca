import { createApp } from './app.js';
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
const logger = createLogger(config);
iniciarSentry(config);
const prisma = config.DATABASE_URL ? createPrismaClient(config.DATABASE_URL) : undefined;
if (!prisma)
  logger.warn('DATABASE_URL não definida: as rotas de matérias e tarefas não foram registradas (respondem 404)');
const app = createApp({ config, logger, prisma });

const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT, env: config.NODE_ENV }, 'API no ar');
});

function encerrar(sinal: string) {
  logger.info({ sinal }, 'encerrando');
  server.close(() => {
    void (prisma?.$disconnect() ?? Promise.resolve()).finally(() => process.exit(0));
  });
}
process.on('SIGTERM', () => encerrar('SIGTERM'));
process.on('SIGINT', () => encerrar('SIGINT'));
