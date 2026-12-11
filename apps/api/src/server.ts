import { createApp } from './app.js';
import { loadConfig } from './lib/config.js';
import { createLogger } from './lib/logger.js';
import { createPrismaClient } from './lib/prisma.js';
import { StubUsageService } from './lib/usage.js';
import { createLlmProvider } from './providers/llm/index.js';
import { createSttProvider } from './providers/stt/index.js';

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
const prisma = config.DATABASE_URL ? createPrismaClient(config.DATABASE_URL) : undefined;
if (!prisma)
  logger.warn('DATABASE_URL não definida: as rotas de matérias e tarefas não foram registradas (respondem 404)');
// Sem GEMINI_API_KEY em desenvolvimento a API sobe, mas as rotas que dependem da IA de texto não são registradas.
function criarLlm() {
  try {
    return createLlmProvider(config);
  } catch (erro) {
    logger.warn(
      { motivo: (erro as Error).message },
      'IA de texto indisponível: as rotas que dependem dela não foram registradas',
    );
    return undefined;
  }
}
// Idem para a transcrição: sem GROQ_API_KEY em desenvolvimento, a rota de áudio não é registrada.
function criarStt() {
  try {
    return createSttProvider(config);
  } catch (erro) {
    logger.warn({ motivo: (erro as Error).message }, 'Transcrição indisponível: a rota de áudio não foi registrada');
    return undefined;
  }
}
const providers = { usage: new StubUsageService(), llm: criarLlm(), stt: criarStt() };
const app = createApp({ config, logger, prisma, providers });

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
