import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * Cria o cliente Prisma (Prisma 7 exige um adaptador de driver; aqui, o do pg).
 * Só os repositories usam o cliente: controller e service nunca importam o Prisma.
 * Quem monta a aplicação (server.ts) cria uma instância e a entrega aos repositories.
 */
export function createPrismaClient(databaseUrl: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
}

export type { PrismaClient };
