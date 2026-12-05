import { http, HttpResponse, type HttpHandler } from 'msw';
import type { Materia, Tarefa } from '@/features/tasks/types/tarefa';
import { idDaPessoaNaSessao } from './auth';

/**
 * TODO(GRA-03): mock das rotas de matérias e tarefas, no contrato de specs/GRA-04-tela-tarefas.md
 * (seção 6). Guarda os dados no localStorage, separados pela pessoa da sessão do mock.
 * Quando a API real entrar, basta tirar `handlersDeTarefas` de handlers.ts.
 */
const BASE = '*/api/v1';

export interface DadosDoMock {
  materias: Materia[];
  tarefas: Tarefa[];
}

function chaveDaPessoa(idPessoa: string): string {
  return `foca-mock-tarefas:${idPessoa}`;
}

export function lerDadosDoMock(idPessoa: string): DadosDoMock {
  const bruto = localStorage.getItem(chaveDaPessoa(idPessoa));
  if (!bruto) {
    return { materias: [], tarefas: [] };
  }
  try {
    return JSON.parse(bruto) as DadosDoMock;
  } catch {
    // Mock só de desenvolvimento: dado corrompido no localStorage vira "sem dados".
    return { materias: [], tarefas: [] };
  }
}

/** Grava matérias e tarefas de uma pessoa. Usado pelo próprio mock e pelos testes. */
export function salvarDadosDoMock(idPessoa: string, dados: DadosDoMock): void {
  localStorage.setItem(chaveDaPessoa(idPessoa), JSON.stringify(dados));
}

function erro(status: number, code: string, message: string) {
  return HttpResponse.json({ error: { code, message } }, { status });
}

const semSessao = () => erro(401, 'UNAUTHORIZED', 'Sua sessão expirou. Entre de novo.');

function porPrazo(a: Tarefa, b: Tarefa): number {
  return a.dueDate.localeCompare(b.dueDate);
}

export const handlersDeTarefas: HttpHandler[] = [
  http.get(`${BASE}/subjects`, () => {
    const idPessoa = idDaPessoaNaSessao();
    return idPessoa ? HttpResponse.json(lerDadosDoMock(idPessoa).materias) : semSessao();
  }),

  http.get(`${BASE}/tasks`, () => {
    const idPessoa = idDaPessoaNaSessao();
    return idPessoa ? HttpResponse.json([...lerDadosDoMock(idPessoa).tarefas].sort(porPrazo)) : semSessao();
  }),

  http.post(`${BASE}/tasks`, async ({ request }) => {
    const idPessoa = idDaPessoaNaSessao();
    if (!idPessoa) return semSessao();

    const corpo = (await request.json()) as unknown;
    if (typeof corpo !== 'object' || corpo === null) {
      return erro(400, 'VALIDATION_ERROR', 'Corpo inválido');
    }

    const { title, subjectId, dueDate, plannedDate, estimatedMinutes } = corpo as Record<string, unknown>;

    if (!title || typeof title !== 'string' || !title.trim()) {
      return erro(400, 'VALIDATION_ERROR', 'Título é obrigatório');
    }

    if (!dueDate || typeof dueDate !== 'string') {
      return erro(400, 'VALIDATION_ERROR', 'Prazo é obrigatório');
    }

    const dados = lerDadosDoMock(idPessoa);
    const id = `tarefa-${String(Date.now())}`;
    const novaTarefa: Tarefa = {
      id,
      title: title.trim(),
      subjectId: (typeof subjectId === 'string' && subjectId) ? subjectId : null,
      dueDate,
      plannedDate: (typeof plannedDate === 'string' && plannedDate) ? plannedDate : null,
      estimatedMinutes: (typeof estimatedMinutes === 'number') ? estimatedMinutes : null,
      status: 'pending',
    };

    dados.tarefas.push(novaTarefa);
    salvarDadosDoMock(idPessoa, dados);

    return HttpResponse.json(novaTarefa, { status: 201 });
  }),

  http.patch(`${BASE}/tasks/:id`, async ({ request, params }) => {
    const idPessoa = idDaPessoaNaSessao();
    if (!idPessoa) return semSessao();

    const { id } = params as { id: string };
    const corpo = (await request.json()) as unknown;

    const dados = lerDadosDoMock(idPessoa);
    const indice = dados.tarefas.findIndex((t) => t.id === id);

    if (indice === -1) {
      return erro(404, 'NOT_FOUND', 'Tarefa não encontrada');
    }

    const tarefa = dados.tarefas[indice];
    const parcial: Partial<Tarefa> = typeof corpo === 'object' && corpo !== null ? corpo : {};
    const atualizada = { ...tarefa, ...parcial } as Tarefa;

    dados.tarefas[indice] = atualizada;
    salvarDadosDoMock(idPessoa, dados);

    return HttpResponse.json(atualizada);
  }),
];
