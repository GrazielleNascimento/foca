/**
 * O "dia" do produto é o dia civil em America/Sao_Paulo, e não o dia em UTC: o limite diário de uso zera
 * à meia-noite de Brasília. (Em UTC ele reiniciaria às 21h para quem está no Brasil.)
 */
const FUSO = 'America/Sao_Paulo';

/** Brasília não tem horário de verão desde 2019, então o deslocamento é fixo: UTC-3. */
const DESLOCAMENTO_EM_HORAS = 3;

const formatadorDeData = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Dia civil de `agora` em Brasília, como texto `YYYY-MM-DD`. Texto (e não Date) de propósito: a coluna
 * `AiUsage.dia` é `DATE`, e um Date seria convertido pelo fuso da sessão do banco.
 */
export function diaDoProduto(agora: Date = new Date()): string {
  return formatadorDeData.format(agora); // en-CA formata como 2026-12-11
}

/** Primeiro instante (UTC) do dia seguinte em Brasília, isto é, quando os limites diários reiniciam. */
export function proximoReinicio(agora: Date = new Date()): Date {
  const [ano, mes, dia] = diaDoProduto(agora).split('-').map(Number);
  // Date.UTC resolve virada de mês e de ano (dia 32 vira dia 1 do mês seguinte).
  return new Date(Date.UTC(ano!, mes! - 1, dia! + 1, DESLOCAMENTO_EM_HORAS));
}

/** `12/12/2026 às 00:00` (horário de Brasília), para mensagens ao usuário. */
export function formatarInstanteDeBrasilia(instante: Date): string {
  const partes = new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(instante);
  const pega = (tipo: string) => partes.find((parte) => parte.type === tipo)?.value ?? '';
  // Alguns ambientes devolvem "24" para meia-noite com hour12 false; normaliza para 00.
  const hora = pega('hour') === '24' ? '00' : pega('hour');
  return `${pega('day')}/${pega('month')}/${pega('year')} às ${hora}:${pega('minute')}`;
}
