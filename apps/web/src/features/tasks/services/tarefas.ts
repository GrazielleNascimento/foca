import { z } from 'zod';
import { requisitarApi } from '@/lib/api/cliente';
import {
  materiaSchema,
  tarefaSchema,
  type DadosDeTarefa,
  type Materia,
  type StatusDeTarefa,
  type Tarefa,
} from '../types/tarefa';

export interface ListaDeTarefas {
  tarefas: Tarefa[];
  materias: Materia[];
}

/** Tarefas e matérias juntas: a lista mostra o nome da matéria e os filtros listam as matérias. */
export async function carregarTarefas(sinal: AbortSignal): Promise<ListaDeTarefas> {
  const [tarefas, materias] = await Promise.all([
    requisitarApi('/tasks', z.array(tarefaSchema), { sinal }),
    requisitarApi('/subjects', z.array(materiaSchema), { sinal }),
  ]);
  return { tarefas, materias };
}

export async function criarTarefa(dados: DadosDeTarefa): Promise<Tarefa> {
  return requisitarApi('/tasks', tarefaSchema, { metodo: 'POST', corpo: dados });
}

export async function atualizarTarefa(
  id: string,
  parcial: Partial<DadosDeTarefa> & { status?: StatusDeTarefa },
): Promise<Tarefa> {
  return requisitarApi(`/tasks/${id}`, tarefaSchema, { metodo: 'PATCH', corpo: parcial });
}
