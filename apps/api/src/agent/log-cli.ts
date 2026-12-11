import { createPrismaClient } from '../lib/prisma.js';
import { AgentRunsRepository } from './runs/agent-runs.repository.js';
import { formatarExecucao } from './runs/formatar.js';

const AJUDA = `Uso: npm run agent:log -- <runId>

Imprime uma execução de agente passo a passo (iterações, tools, argumentos, resultados e erros).
É uma ferramenta local de operação: lê qualquer execução do banco de DATABASE_URL, sem filtro de usuário.
Os logs ficam guardados por 30 dias.`;

const [, , arg] = process.argv;
if (!arg || arg === '--help' || arg === '-h') {
  console.log(AJUDA);
  process.exit(arg ? 0 : 1);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL não está definida. Configure o .env (ou o .env.local do Neon) e tente de novo.');
  process.exit(1);
}

const prisma = createPrismaClient(url);
try {
  const run = await new AgentRunsRepository(prisma).buscarParaOperacao(arg);
  if (!run) {
    console.error(`Nenhuma execução com o id ${arg} (ela pode ter passado dos 30 dias de retenção).`);
    process.exitCode = 1;
  } else {
    console.log(formatarExecucao(run));
  }
} finally {
  await prisma.$disconnect();
}
