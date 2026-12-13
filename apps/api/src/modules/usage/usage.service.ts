import { DailyLimitError } from '../../lib/errors.js';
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
   * `DailyLimitError` (429 DAILY_LIMIT_REACHED, com a hora em que reinicia) e não registra nada.
   * `quantidade` é na unidade do tipo: 1 execução, N segundos de áudio ou N caracteres de voz.
   */
  consume(userId: string, tipo: TipoDeUso, quantidade?: number): Promise<ResultadoDoConsumo>;
  /**
   * Estorna um `consume` cuja operação falhou. Passe o `dia` devolvido pelo `consume`, para o estorno cair no dia
   * certo se a operação atravessou a meia-noite (sem `dia`, vale o dia de agora). Nunca deixa o total negativo.
   */
  devolver(userId: string, tipo: TipoDeUso, quantidade?: number, dia?: string): Promise<void>;
  /** Lança `DailyLimitError` se o saldo do dia já acabou (uso >= limite). Não grava nada. Par de `registrar`. */
  verificar(userId: string, tipo: TipoDeUso): Promise<void>;
  /**
   * Soma o uso real DEPOIS de a operação acontecer, mesmo que passe do limite (nunca recusa). Quantidade 0 é
   * ignorada. Não usa `consume` de propósito: ele recusaria e não gravaria nada, e o último áudio do dia
   * gastaria o provedor sem ser contado.
   */
  registrar(userId: string, tipo: TipoDeUso, quantidade: number): Promise<void>;
}

/** Stub que sempre permite. Para testes e para quem ainda não ligou o serviço real. */
export const usageSemLimite: UsageGate = {
  async consume(_userId, _tipo, quantidade = 1) {
    return {
      dia: diaDoProduto(new Date()),
      usado: quantidade,
      limite: Number.POSITIVE_INFINITY,
      restante: Number.POSITIVE_INFINITY,
    };
  },
  async devolver() {},
  async verificar() {},
  async registrar() {},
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
    exigirInteiroPositivo(quantidade);

    const agora = this.agora();
    const dia = diaDoProduto(agora);
    const limite = this.limites[tipo];
    const usado = await this.repository.consumirAteOLimite(userId, tipo, dia, quantidade, limite);

    if (usado === null) throw this.limiteAtingido(tipo, agora);
    return { dia, usado, limite, restante: limite - usado };
  }

  async devolver(userId: string, tipo: TipoDeUso, quantidade = 1, dia?: string): Promise<void> {
    exigirInteiroPositivo(quantidade);
    await this.repository.subtrair(userId, tipo, dia ?? diaDoProduto(this.agora()), quantidade);
  }

  async verificar(userId: string, tipo: TipoDeUso): Promise<void> {
    const agora = this.agora();
    const usado = await this.repository.usoDoDia(userId, tipo, diaDoProduto(agora));
    if (usado >= this.limites[tipo]) throw this.limiteAtingido(tipo, agora);
  }

  async registrar(userId: string, tipo: TipoDeUso, quantidade: number): Promise<void> {
    if (!Number.isInteger(quantidade) || quantidade < 0) {
      throw new RangeError(`quantidade de uso precisa ser um inteiro maior ou igual a zero (recebido: ${quantidade})`);
    }
    if (quantidade === 0) return;
    await this.repository.somar(userId, tipo, diaDoProduto(this.agora()), quantidade);
  }

  private limiteAtingido(tipo: TipoDeUso, agora: Date): DailyLimitError {
    const reiniciaEm = proximoReinicio(agora);
    return new DailyLimitError(
      `Você atingiu o limite diário de ${ROTULOS[tipo]}. Ele reinicia em ${formatarInstanteDeBrasilia(reiniciaEm)} (horário de Brasília).`,
      reiniciaEm,
    );
  }
}

/** Erro de programação de quem chama (não é erro da pessoa): vira 500 e aparece no log. */
function exigirInteiroPositivo(quantidade: number): void {
  if (!Number.isInteger(quantidade) || quantidade < 1) {
    throw new RangeError(`quantidade de uso precisa ser um inteiro maior que zero (recebido: ${quantidade})`);
  }
}

/** Monta o serviço real com o limite vindo da configuração. */
export function createUsageService(prisma: PrismaClient, config: Config): UsageService {
  return new UsageService(new UsageRepository(prisma), limitesDeUsoDaConfig(config));
}
