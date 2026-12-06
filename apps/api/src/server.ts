import { createApp } from './app.js';
import { loadConfig } from './lib/config.js';
import { createLogger } from './lib/logger.js';
import { iniciarSentry } from './lib/sentry.js';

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
const app = createApp({ config, logger });

const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT, env: config.NODE_ENV }, 'API no ar');
});

function encerrar(sinal: string) {
  logger.info({ sinal }, 'encerrando');
  server.close(() => process.exit(0));
}
process.on('SIGTERM', () => encerrar('SIGTERM'));
process.on('SIGINT', () => encerrar('SIGINT'));
