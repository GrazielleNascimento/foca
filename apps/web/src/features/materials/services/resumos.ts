import { comLimiteDeTempo, requisitarApi } from '@/lib/api/cliente';
import { resumoSchema, type Resumo, type TamanhoDoResumo } from '../types/material';

/** Mesmo limite das consultas (TAR-07). Passou disso sem resposta, o resumo ainda pode ter sido salvo (RSF-13). */
export const LIMITE_DO_POST_MS = 90_000;

export function buscarResumo(id: string, sinal?: AbortSignal): Promise<Resumo> {
  return requisitarApi(`/summaries/${encodeURIComponent(id)}`, resumoSchema, sinal ? { sinal } : {});
}

/** `POST /summaries`: a mesma rota e o mesmo service da tool gerar_resumo (CON-14). Nunca é repetido sozinho. */
export function gerarResumo(materialId: string, tamanho: TamanhoDoResumo): Promise<Resumo> {
  return comLimiteDeTempo(
    (sinal) => requisitarApi('/summaries', resumoSchema, { metodo: 'POST', corpo: { materialId, tamanho }, sinal }),
    LIMITE_DO_POST_MS,
  );
}
