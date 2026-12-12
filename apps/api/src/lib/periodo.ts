/**
 * Períodos de dias civis em America/Sao_Paulo. O banco guarda instantes em UTC; "o dia 11" para a pessoa vai de
 * 03:00 UTC do dia 11 até 03:00 UTC do dia 12. Brasília não tem horário de verão desde 2019, então o
 * deslocamento é fixo (UTC-3).
 */
const DESLOCAMENTO_EM_HORAS = 3;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

function partesDoDia(dia: string): [number, number, number] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) {
    throw new RangeError(`dia inválido: "${dia}" (esperado YYYY-MM-DD)`);
  }
  const [ano, mes, diaDoMes] = dia.split('-').map(Number) as [number, number, number];
  return [ano, mes, diaDoMes];
}

/** Primeiro instante (UTC) do dia `YYYY-MM-DD` em Brasília. */
export function inicioDoDia(dia: string): Date {
  const [ano, mes, diaDoMes] = partesDoDia(dia);
  return new Date(Date.UTC(ano, mes - 1, diaDoMes, DESLOCAMENTO_EM_HORAS));
}

/** Primeiro instante do dia seguinte: use como limite EXCLUSIVO (`< fim`) para incluir o dia inteiro. */
export function inicioDoDiaSeguinte(dia: string): Date {
  const [ano, mes, diaDoMes] = partesDoDia(dia);
  return new Date(Date.UTC(ano, mes - 1, diaDoMes + 1, DESLOCAMENTO_EM_HORAS));
}

/** Quantos dias o período `de` até `ate` cobre, contando os dois extremos (mesmo dia = 1). */
export function diasNoPeriodo(de: string, ate: string): number {
  return Math.round((inicioDoDia(ate).getTime() - inicioDoDia(de).getTime()) / MS_POR_DIA) + 1;
}
