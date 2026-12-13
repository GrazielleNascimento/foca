import { z } from 'zod';
import { requisitarApi } from '@/lib/api/cliente';
import { materialSchema, resumoNaListaSchema, type Material, type ResumoNaLista } from '../types/material';

export interface ListaDeMateriais {
  materiais: Material[];
  /** Todos os resumos da pessoa, do mais recente ao mais antigo (uma única chamada, RSF-07). */
  resumos: ResumoNaLista[];
}

export function listarResumos(sinal?: AbortSignal): Promise<ResumoNaLista[]> {
  return requisitarApi('/summaries', z.array(resumoNaListaSchema), sinal ? { sinal } : {});
}

/** Materiais e resumos juntos: cada item mostra se o material já tem resumo sem uma chamada por material. */
export async function carregarMateriais(sinal: AbortSignal): Promise<ListaDeMateriais> {
  const [materiais, resumos] = await Promise.all([
    requisitarApi('/materials', z.array(materialSchema), { sinal }),
    listarResumos(sinal),
  ]);
  return { materiais, resumos };
}
