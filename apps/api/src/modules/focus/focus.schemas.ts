import { z } from 'zod';

export const idDaSessaoSchema = z.object({ id: z.uuid() });

/** Encerramento. Campo desconhecido (como userId ou encerradaEm) é descartado: as datas são do servidor. */
export const encerrarSessaoSchema = z.object({
  // O teto real de segundosEfetivos é o tempo decorrido (regra do service); este só protege o Int do banco.
  segundosEfetivos: z.number().int().min(0).max(2_147_483_647),
  distracoes: z.number().int().min(0).max(10_000),
});

export type EncerrarSessaoInput = z.infer<typeof encerrarSessaoSchema>;

export const MAXIMO_DE_DIAS_NO_RESUMO = 92;
const UM_DIA_MS = 86_400_000;

/** Período do resumo: datas AAAA-MM-DD (dias de São Paulo), de 1 a 92 dias contando os dois extremos. */
export const consultaDoResumoSchema = z.object({ de: z.iso.date(), ate: z.iso.date() });

export const periodoDoResumoSchema = consultaDoResumoSchema
  .refine(({ de, ate }) => de <= ate, { message: 'de depois de ate', path: ['de'] })
  .refine(({ de, ate }) => (Date.parse(ate) - Date.parse(de)) / UM_DIA_MS + 1 <= MAXIMO_DE_DIAS_NO_RESUMO, {
    message: `mais de ${MAXIMO_DE_DIAS_NO_RESUMO} dias`,
    path: ['ate'],
  });

export type PeriodoDoResumo = z.infer<typeof periodoDoResumoSchema>;

/** Um dia do resumo: o formato da tool consultar_foco (minutos focados e distrações por dia). */
export const diaDeFocoSchema = z.object({
  dia: z.iso.date(),
  minutosFocados: z.number().int(),
  distracoes: z.number().int(),
  sessoes: z.number().int(),
});

export type DiaDeFoco = z.infer<typeof diaDeFocoSchema>;

/** Sessão como a API devolve (datas viram ISO UTC no JSON). */
export const sessaoDeFocoSchema = z.object({
  id: z.string(),
  iniciadaEm: z.iso.datetime(),
  encerradaEm: z.iso.datetime().nullable(),
  segundosEfetivos: z.number().int(),
  distracoes: z.number().int(),
});

export interface SessaoDeFoco {
  id: string;
  iniciadaEm: Date;
  encerradaEm: Date | null;
  segundosEfetivos: number;
  distracoes: number;
}
