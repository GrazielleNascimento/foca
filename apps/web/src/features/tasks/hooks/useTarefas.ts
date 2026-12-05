import { useRequisicao } from '@/lib/api/useRequisicao';
import { carregarTarefas } from '../services/tarefas';

/** Chave do cache da lista: quem cria, edita ou muda o status atualiza por ela, sem recarregar a página. */
export const CHAVE_DAS_TAREFAS = ['tarefas'] as const;

export function useTarefas() {
  return useRequisicao(carregarTarefas, CHAVE_DAS_TAREFAS);
}
