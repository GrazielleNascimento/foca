import { Prisma } from '../../generated/prisma/client.js';
import type { Agente, RunStatus } from '../../generated/prisma/enums.js';
import type { PrismaClient } from '../../lib/prisma.js';

export interface IniciarExecucao {
  userId: string;
  agente: Agente;
  mensagem: string;
  modelo: string;
  versaoPrompt: string;
}

export interface UsoDaVolta {
  tokensEntrada: number;
  tokensSaida: number;
  latenciaMs: number;
  custoEstimadoUsd: number;
}

export interface FinalizarExecucao {
  status: RunStatus;
  resposta: string | null;
  finalizadoEm?: Date;
}

const COM_TOOL_CALLS = {
  toolCalls: { orderBy: [{ iteracao: 'asc' }, { criadoEm: 'asc' }] },
} satisfies Prisma.AgentRunInclude;

export type ExecucaoCompleta = Prisma.AgentRunGetPayload<{ include: typeof COM_TOOL_CALLS }>;

/** Acesso ao banco das execuções dos agentes. Toda consulta de uma execução leva o userId. */
export class AgentRunsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  iniciar(dados: IniciarExecucao) {
    return this.prisma.agentRun.create({ data: dados });
  }

  /** Soma o uso de uma volta do modelo e conta a iteração (uma chamada ao provedor, uma iteração). */
  async somarUso(userId: string, runId: string, uso: UsoDaVolta): Promise<void> {
    await this.prisma.agentRun.update({
      where: { id: runId, userId },
      data: {
        iteracoes: { increment: 1 },
        tokensEntrada: { increment: uso.tokensEntrada },
        tokensSaida: { increment: uso.tokensSaida },
        latenciaMs: { increment: Math.round(uso.latenciaMs) },
        custoEstimadoUsd: { increment: new Prisma.Decimal(uso.custoEstimadoUsd) },
      },
    });
  }

  finalizar(userId: string, runId: string, fim: FinalizarExecucao) {
    return this.prisma.agentRun.update({
      where: { id: runId, userId },
      data: { status: fim.status, resposta: fim.resposta, finalizadoEm: fim.finalizadoEm ?? new Date() },
    });
  }

  /** Execução do usuário com os tool calls em ordem. null se não existir ou for de outra pessoa. */
  buscar(userId: string, runId: string): Promise<ExecucaoCompleta | null> {
    return this.prisma.agentRun.findFirst({ where: { id: runId, userId }, include: COM_TOOL_CALLS });
  }

  /** Para o agent:log (ferramenta local de operação): sem filtro de usuário. */
  buscarParaOperacao(runId: string): Promise<ExecucaoCompleta | null> {
    return this.prisma.agentRun.findUnique({ where: { id: runId }, include: COM_TOOL_CALLS });
  }

  /** Retenção: apaga execuções criadas antes do corte. ToolCall e PlanProposal caem por cascata. */
  async apagarAntigas(dias: number, agora: Date = new Date()): Promise<number> {
    const corte = new Date(agora.getTime() - dias * 24 * 60 * 60 * 1000);
    const { count } = await this.prisma.agentRun.deleteMany({ where: { criadoEm: { lt: corte } } });
    return count;
  }
}
