import { Prisma } from '../../generated/prisma/client.js';
import type { PrismaClient } from '../../lib/prisma.js';
import type { ToolResult } from '../tools/index.js';

export interface RegistrarToolCall {
  userId: string;
  runId: string;
  iteracao: number;
  tool: string;
  argumentos: Record<string, unknown>;
  resultado: ToolResult;
  duracaoMs: number;
}

export class ToolCallsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /** Grava `resultado` quando a tool deu certo e `erro` quando falhou, nunca os dois. */
  registrar(dados: RegistrarToolCall) {
    const { resultado } = dados;
    return this.prisma.toolCall.create({
      data: {
        userId: dados.userId,
        runId: dados.runId,
        iteracao: dados.iteracao,
        tool: dados.tool,
        argumentos: dados.argumentos as Prisma.InputJsonObject,
        resultado: resultado.ok ? ((resultado.data ?? Prisma.JsonNull) as Prisma.InputJsonValue) : undefined,
        erro: resultado.ok ? undefined : (resultado.error as Prisma.InputJsonObject),
        duracaoMs: Math.round(dados.duracaoMs),
      },
    });
  }
}
