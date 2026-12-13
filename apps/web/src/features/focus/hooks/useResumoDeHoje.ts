import { useRequisicao } from '@/lib/api/useRequisicao';
import { carregarResumoDeHoje } from '../services/foco';

/** Chave do cache do resumo: encerrar uma sessão atualiza por ela (TFO-04). */
export const CHAVE_DO_RESUMO_DE_FOCO = ['foco', 'resumo'] as const;

export function useResumoDeHoje() {
  return useRequisicao(carregarResumoDeHoje, CHAVE_DO_RESUMO_DE_FOCO);
}
