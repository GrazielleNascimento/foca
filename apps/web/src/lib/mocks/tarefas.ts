import { http, HttpResponse, type HttpHandler } from 'msw';
import { z } from 'zod';
import { materiaSchema, tarefaSchema, type Materia, type Tarefa } from '@/features/tasks/types/tarefa';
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

const dadosDoMockSchema = z.object({ materias: z.array(materiaSchema), tarefas: z.array(tarefaSchema) });

function chaveDaPessoa(idPessoa: string): string {
  return `foca-mock-tarefas:${idPessoa}`;
}

export function lerDadosDoMock(idPessoa: string): DadosDoMock {
  const bruto = localStorage.getItem(chaveDaPessoa(idPessoa));
  if (!bruto) {
    return { materias: [], tarefas: [] };
  }
  try {
    return dadosDoMockSchema.parse(JSON.parse(bruto));
  } catch {
    // Mock só de desenvolvimento: dado corrompido ou gravado no formato antigo (antes do
    // contrato em português) vira "sem dados", em vez de deixar a tela presa no erro.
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
  // Como a API: prazo crescente e, sem prazo, no fim.
  if (a.prazo === null || b.prazo === null) return a.prazo === b.prazo ? 0 : a.prazo === null ? 1 : -1;
  return a.prazo.localeCompare(b.prazo);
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

    const { titulo, subjectId, prazo, dataPlanejada, duracaoEstimadaMin } = corpo as Record<string, unknown>;

    if (!titulo || typeof titulo !== 'string' || !titulo.trim()) {
      return erro(400, 'VALIDATION_ERROR', 'Título é obrigatório');
    }

    if (!prazo || typeof prazo !== 'string') {
      return erro(400, 'VALIDATION_ERROR', 'Prazo é obrigatório');
    }

    const dados = lerDadosDoMock(idPessoa);
    const id = `tarefa-${String(Date.now())}`;
    const novaTarefa: Tarefa = {
      id,
      titulo: titulo.trim(),
      subjectId: typeof subjectId === 'string' && subjectId ? subjectId : null,
      prazo,
      dataPlanejada: typeof dataPlanejada === 'string' && dataPlanejada ? dataPlanejada : null,
      duracaoEstimadaMin: typeof duracaoEstimadaMin === 'number' ? duracaoEstimadaMin : null,
      status: 'pendente',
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
    const tarefa = dados.tarefas[indice];

    if (!tarefa) {
      return erro(404, 'NOT_FOUND', 'Tarefa não encontrada');
    }

    // Só os campos do contrato entram (chave desconhecida, id e userId são descartados).
    // É um filtro de chaves e tipos: as regras finas (tamanho do título, faixa da duração)
    // ficam só na API.
    const parcial = tarefaSchema.omit({ id: true }).partial().safeParse(corpo);
    if (!parcial.success) {
      return erro(400, 'VALIDATION_ERROR', 'Dados inválidos.');
    }
    const atualizada: Tarefa = { ...tarefa, ...parcial.data };

    dados.tarefas[indice] = atualizada;
    salvarDadosDoMock(idPessoa, dados);

    return HttpResponse.json(atualizada);
  }),
];
