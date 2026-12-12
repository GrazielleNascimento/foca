/**
 * O que se mede por dia. Os valores são os do enum `UsoTipo` do schema.prisma (a unidade muda por tipo):
 * resumo, planejador e conteudos contam execuções; segundos_transcricao conta segundos de áudio;
 * caracteres_tts conta caracteres de voz natural.
 */
export const TIPOS_DE_USO = ['resumo', 'planejador', 'conteudos', 'segundos_transcricao', 'caracteres_tts'] as const;
export type TipoDeUso = (typeof TIPOS_DE_USO)[number];

/** Limite diário por tipo, na unidade do tipo. */
export type LimitesDeUso = Record<TipoDeUso, number>;

/** Resultado de um consumo aceito. */
export interface ResultadoDoConsumo {
  /** Dia do produto (AAAA-MM-DD, Brasília) em que o consumo foi gravado. Passe-o a `devolver` para o estorno cair no dia certo. */
  dia: string;
  /** Total usado nesse dia, já contando este consumo. */
  usado: number;
  limite: number;
  restante: number;
}
