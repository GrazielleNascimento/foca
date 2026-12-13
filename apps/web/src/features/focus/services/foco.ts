import { z } from 'zod';
import { requisitarApi } from '@/lib/api/cliente';
import { diaNoFuso, FUSO_DO_USUARIO } from '@/lib/datas/datas';
import { diaDeFocoSchema, sessaoDeFocoSchema, type DiaDeFoco, type SessaoDeFoco } from '../types/foco';

export async function iniciarSessao(): Promise<SessaoDeFoco> {
  return requisitarApi('/focus-sessions', sessaoDeFocoSchema, { metodo: 'POST' });
}

export async function encerrarSessao(
  id: string,
  dados: { segundosEfetivos: number; distracoes: number },
): Promise<SessaoDeFoco> {
  return requisitarApi(`/focus-sessions/${encodeURIComponent(id)}`, sessaoDeFocoSchema, {
    metodo: 'PATCH',
    corpo: dados,
  });
}

/** O dia de hoje no fuso da pessoa; sem sessão encerrada no dia, tudo zero. */
export async function carregarResumoDeHoje(sinal: AbortSignal): Promise<DiaDeFoco> {
  const hoje = diaNoFuso(new Date(), FUSO_DO_USUARIO);
  const dias = await requisitarApi(`/focus-sessions/resumo?de=${hoje}&ate=${hoje}`, z.array(diaDeFocoSchema), {
    sinal,
  });
  return dias[0] ?? { dia: hoje, minutosFocados: 0, distracoes: 0, sessoes: 0 };
}
