import { useRequisicao } from '@/lib/api/useRequisicao';
import { carregarMateriais } from '../services/materiais';

/** Chave do cache: quem gera um resumo a invalida para a lista mostrar o resumo novo, sem recarregar a página. */
export const CHAVE_DOS_MATERIAIS = ['materiais'] as const;

export function useMateriais() {
  return useRequisicao(carregarMateriais, CHAVE_DOS_MATERIAIS);
}
