import { createPrismaClient } from '../lib/prisma.js';
import { AgentRunsRepository } from './runs/agent-runs.repository.js';

/** Retenção dos logs dos agentes (política de privacidade): 30 dias. */
const DIAS_DE_RETENCAO = 30;

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL não está definida.');
  process.exit(1);
}

const prisma = createPrismaClient(url);
try {
  const apagadas = await new AgentRunsRepository(prisma).apagarAntigas(DIAS_DE_RETENCAO);
  console.log(`${apagadas} execução(ões) com mais de ${DIAS_DE_RETENCAO} dias apagada(s), com seus tool calls.`);
} finally {
  await prisma.$disconnect();
}
