import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { instalarFetchDoMock } from '@/test/fetchDoMock';
import { criarSessaoNoMock, handlersDeAuth } from './auth';
import { handlersDeTarefas, lerDadosDoMock, salvarDadosDoMock } from './tarefas';

let idPessoa: string;

beforeEach(() => {
  instalarFetchDoMock([...handlersDeAuth, ...handlersDeTarefas]);
  idPessoa = criarSessaoNoMock('ana@exemplo.com');
  salvarDadosDoMock(idPessoa, {
    materias: [],
    tarefas: [
      {
        id: 'tarefa-1',
        titulo: 'Lista',
        subjectId: null,
        prazo: '2026-12-10T18:00:00.000Z',
        dataPlanejada: null,
        duracaoEstimadaMin: 30,
        status: 'pendente',
      },
    ],
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function patch(corpo: unknown) {
  return fetch('/api/v1/tasks/tarefa-1', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
}

describe('mock do PATCH /tasks/:id', () => {
  it('TAP-15: grava só os campos do contrato; id, userId e chave desconhecida ficam de fora', async () => {
    const resposta = await patch({ status: 'concluida', id: 'outro', userId: 'u2', extra: 1 });

    expect(resposta.status).toBe(200);
    const [salva] = lerDadosDoMock(idPessoa).tarefas;
    expect(salva).toEqual({
      id: 'tarefa-1',
      titulo: 'Lista',
      subjectId: null,
      prazo: '2026-12-10T18:00:00.000Z',
      dataPlanejada: null,
      duracaoEstimadaMin: 30,
      status: 'concluida',
    });
  });

  it('TAP-15: corpo fora do contrato responde 400 VALIDATION_ERROR, como a API', async () => {
    const resposta = await patch({ status: 'done' });

    expect(resposta.status).toBe(400);
    expect(await resposta.json()).toEqual({ error: { code: 'VALIDATION_ERROR', message: 'Dados inválidos.' } });
    expect(lerDadosDoMock(idPessoa).tarefas[0]?.status).toBe('pendente');
  });
});

describe('mock: dados gravados antes do contrato em português', () => {
  it('TAP-17: dado antigo no localStorage vira "sem dados" em vez de quebrar a tela', async () => {
    localStorage.setItem(
      `foca-mock-tarefas:${idPessoa}`,
      JSON.stringify({
        materias: [{ id: 'm1', name: 'Matemática', color: '#4F46E5' }],
        tarefas: [{ id: 't1', title: 'Lista', dueDate: '2026-12-10T18:00:00.000Z', status: 'pending' }],
      }),
    );

    const resposta = await fetch('/api/v1/tasks');

    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toEqual([]);
  });
});
