import { DailyLimitExceededError } from '../../lib/errors.js';
import type { Config } from '../../lib/config.js';
import { diaDoProduto, formatarInstanteDeBrasilia, proximoReinicio } from '../../lib/dia-do-produto.js';
import type { PrismaClient } from '../../lib/prisma.js';
import type { LimitesDeUso, ResultadoDoConsumo, TipoDeUso } from './usage.schemas.js';
import { UsageRepository } from './usage.repository.js';

/**
 * Contrato que resumos, Planejador, Agente de Conteúdos, transcrição e voz natural usam para respeitar o limite
 * diário. Quem só precisa consumir depende desta interface (e não da classe), então nos testes pode receber
 * `usageSemLimite` ou um fake.
 */
export interface UsageGate {
  /**
   * Registra o consumo ANTES de chamar o provedor de IA. Se passar do limite diário, lança
   * `DailyLimitExceededError` (429 DAILY_LIMIT_EXCEEDED, com a hora em que reinicia) e não registra nada.
   * `quantidade` é na unidade do tipo: 1 execução, N segundos de áudio ou N caracteres de voz.
   */
  consume(userId: string, tipo: TipoDeUso, quantidade?: number): Promise<ResultadoDoConsumo>;
}

/** Stub que sempre permite. Para testes e para quem ainda não ligou o serviço real. */
export const usageSemLimite: UsageGate = {
  async consume(_userId, _tipo, quantidade = 1) {
    return { usado: quantidade, limite: Number.POSITIVE_INFINITY, restante: Number.POSITIVE_INFINITY };
  },
};

/** Como cada tipo aparece na mensagem de limite atingido. */
const ROTULOS: Record<TipoDeUso, string> = {
  resumo: 'resumos',
  planejador: 'conversas com o Planejador',
  conteudos: 'conversas com o Agente de Conteúdos',
  segundos_transcricao: 'transcrição de áudio',
  caracteres_tts: 'áudio com voz natural',
};

/** Lê os limites diários da configuração validada (variáveis `*_DAILY_*`). */
export function limitesDeUsoDaConfig(config: Config): LimitesDeUso {
  return {
    resumo: config.SUMMARY_DAILY_LIMIT,
    planejador: config.PLANNER_DAILY_LIMIT,
    conteudos: config.CONTENT_DAILY_LIMIT,
    segundos_transcricao: config.TRANSCRIPTION_DAILY_SECONDS,
    caracteres_tts: config.TTS_DAILY_CHARS,
  };
}

export class UsageService implements UsageGate {
  /** `agora` é injetável para os testes simularem a virada do dia sem esperar. */
  constructor(
    private readonly repository: UsageRepository,
    private readonly limites: LimitesDeUso,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  async consume(userId: string, tipo: TipoDeUso, quantidade = 1): Promise<ResultadoDoConsumo> {
    // Erro de programação de quem chama (não é erro da pessoa): vira 500 e aparece no log.
    if (!Number.isInteger(quantidade) || quantidade < 1) {
      throw new RangeError(`quantidade de uso precisa ser um inteiro maior que zero (recebido: ${quantidade})`);
    }

    const agora = this.agora();
    const limite = this.limites[tipo];
    const usado = await this.repository.consumirAteOLimite(userId, tipo, diaDoProduto(agora), quantidade, limite);

    if (usado === null) {
      const reiniciaEm = proximoReinicio(agora);
      throw new DailyLimitExceededError(
        `Você atingiu o limite diário de ${ROTULOS[tipo]}. Ele reinicia em ${formatarInstanteDeBrasilia(reiniciaEm)} (horário de Brasília).`,
        reiniciaEm,
      );
    }
    return { usado, limite, restante: limite - usado };
  }
}

/** Monta o serviço real com o limite vindo da configuração. */
export function createUsageService(prisma: PrismaClient, config: Config): UsageService {
  return new UsageService(new UsageRepository(prisma), limitesDeUsoDaConfig(config));
}
