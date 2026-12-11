/**
 * Contrato do limite diário por pessoa (docs/agentes/visao-geral.md, "Configuração").
 * Os tipos são os do enum `UsoTipo` do schema.prisma. A implementação real (contagem em `AiUsage`,
 * limites vindos da config) é de outro card; até lá o servidor usa o StubUsageService, que não limita nada.
 *
 * Uso nas rotas: `verificar` ANTES de gastar a cota (lança DailyLimitError, 429) e `registrar`
 * DEPOIS que o trabalho deu certo, com a quantidade real (1 resumo, N segundos, N caracteres).
 */
export type TipoDeUso = 'resumo' | 'planejador' | 'conteudos' | 'segundos_transcricao' | 'caracteres_tts';

export interface UsageService {
  /** Lança DailyLimitError (429) se a pessoa já atingiu o limite do dia para este tipo. */
  verificar(userId: string, tipo: TipoDeUso): Promise<void>;
  /** Soma `quantidade` ao consumo do dia da pessoa. */
  registrar(userId: string, tipo: TipoDeUso, quantidade: number): Promise<void>;
}

/** Stub até existir o UsageService real: nunca recusa e não guarda nada. */
export class StubUsageService implements UsageService {
  async verificar(): Promise<void> {}
  async registrar(): Promise<void> {}
}

const FUSO = 'America/Sao_Paulo';

/** Próxima meia-noite em America/Sao_Paulo depois de `agora`. O limite diário zera nesse instante. */
export function proximoReinicioDoLimite(agora: Date = new Date()): Date {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(agora)
      .map((p) => [p.type, p.value]),
  );
  // O Brasil não tem horário de verão desde 2019: Brasília é UTC-3 o ano todo.
  const meiaNoiteHoje = Date.parse(`${partes.year}-${partes.month}-${partes.day}T00:00:00-03:00`);
  return new Date(meiaNoiteHoje + 24 * 60 * 60 * 1000);
}
