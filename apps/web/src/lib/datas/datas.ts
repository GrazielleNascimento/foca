/**
 * Conversão entre a data que a pessoa digita (no fuso dela) e o instante UTC que vai para a API.
 * Não depende do relógio do computador: o fuso é um argumento.
 */

/** Fuso de exibição padrão do FOCA (AGENTS.md: datas em UTC no banco, exibição em America/Sao_Paulo). */
export const FUSO_DO_USUARIO = 'America/Sao_Paulo';

type Partes = Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', number>;

function partesNoFuso(instante: Date, fuso: string): Partes {
  const formatador = new Intl.DateTimeFormat('en-US', {
    timeZone: fuso,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const valores: Partial<Partes> = {};
  for (const parte of formatador.formatToParts(instante)) {
    if (parte.type in { year: 1, month: 1, day: 1, hour: 1, minute: 1, second: 1 }) {
      valores[parte.type as keyof Partes] = Number(parte.value);
    }
  }
  return valores as Partes;
}

/** Diferença, em milissegundos, entre a hora local do fuso e UTC naquele instante. */
function deslocamentoMs(instante: Date, fuso: string): number {
  const p = partesNoFuso(instante, fuso);
  const comoUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return comoUtc - Math.floor(instante.getTime() / 1000) * 1000;
}

/** Recebe a data digitada como "AAAA-MM-DDTHH:mm" no fuso informado e devolve o instante em UTC. */
export function paraUtc(dataHoraLocal: string, fuso: string): string {
  const comoSeFosseUtc = new Date(`${dataHoraLocal}:00Z`);
  const instante = new Date(comoSeFosseUtc.getTime() - deslocamentoMs(comoSeFosseUtc, fuso));
  return instante.toISOString();
}

/** Devolve o dia "AAAA-MM-DD" daquele instante no fuso informado. */
export function diaNoFuso(instante: Date, fuso: string): string {
  const p = partesNoFuso(instante, fuso);
  const dois = (n: number) => String(n).padStart(2, '0');
  return `${String(p.year)}-${dois(p.month)}-${dois(p.day)}`;
}

/** Recebe um instante UTC e devolve "DD/MM/AAAA HH:mm" na hora do fuso informado. */
export function paraFusoDoUsuario(dataUtc: string, fuso: string): string {
  const p = partesNoFuso(new Date(dataUtc), fuso);
  const dois = (n: number) => String(n).padStart(2, '0');
  return `${dois(p.day)}/${dois(p.month)}/${String(p.year)} ${dois(p.hour)}:${dois(p.minute)}`;
}
