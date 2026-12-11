import { DailyLimitError } from '../lib/errors.js';
import { proximoReinicioDoLimite, type TipoDeUso, type UsageService } from '../lib/usage.js';

/**
 * UsageService para testes: limites por tipo definidos no teste, contagem em memória por pessoa
 * e tipo, e o histórico em `registros` para o teste conferir o que foi gasto.
 */
export class FakeUsageService implements UsageService {
  readonly registros: { userId: string; tipo: TipoDeUso; quantidade: number }[] = [];

  constructor(private readonly limites: Partial<Record<TipoDeUso, number>> = {}) {}

  private usado(userId: string, tipo: TipoDeUso): number {
    return this.registros
      .filter((r) => r.userId === userId && r.tipo === tipo)
      .reduce((soma, r) => soma + r.quantidade, 0);
  }

  async verificar(userId: string, tipo: TipoDeUso): Promise<void> {
    const limite = this.limites[tipo];
    if (limite !== undefined && this.usado(userId, tipo) >= limite) {
      throw new DailyLimitError(proximoReinicioDoLimite());
    }
  }

  async registrar(userId: string, tipo: TipoDeUso, quantidade: number): Promise<void> {
    this.registros.push({ userId, tipo, quantidade });
  }
}
