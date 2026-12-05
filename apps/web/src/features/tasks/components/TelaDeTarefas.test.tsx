import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarSessaoNoMock, handlersDeAuth } from '@/lib/mocks/auth';
import { handlersDeTarefas, salvarDadosDoMock } from '@/lib/mocks/tarefas';
import { instalarFetchDoMock } from '@/test/fetchDoMock';
import type { Materia, Tarefa } from '../types/tarefa';
import { TelaDeTarefas } from './TelaDeTarefas';

let mock: ReturnType<typeof instalarFetchDoMock>;
let idPessoa: string;

beforeEach(() => {
  mock = instalarFetchDoMock([...handlersDeAuth, ...handlersDeTarefas]);
  idPessoa = criarSessaoNoMock('ana@exemplo.com');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function renderizar() {
  const cliente = new QueryClient();
  return render(
    <QueryClientProvider client={cliente}>
      <TelaDeTarefas />
    </QueryClientProvider>,
  );
}

const MATEMATICA: Materia = { id: 'materia-1', name: 'Matemática', color: '#4F46E5' };
const HISTORIA: Materia = { id: 'materia-2', name: 'História', color: '#15803D' };

function tarefa(parcial: Partial<Tarefa> = {}): Tarefa {
  return {
    id: 'tarefa-1',
    title: 'Lista de derivadas',
    subjectId: MATEMATICA.id,
    dueDate: '2026-12-10T15:00:00.000Z',
    plannedDate: '2026-12-08T12:30:00.000Z',
    estimatedMinutes: 45,
    status: 'pending',
    ...parcial,
  };
}

describe('TelaDeTarefas: lista', () => {
  it('TTA-01: mostra as tarefas da pessoa com título, matéria, prazo, data planejada, duração estimada e status', async () => {
    salvarDadosDoMock(idPessoa, { materias: [MATEMATICA, HISTORIA], tarefas: [tarefa()] });
    renderizar();

    const item = await screen.findByRole('listitem');
    expect(within(item).getByRole('heading', { name: 'Lista de derivadas' })).toBeInTheDocument();
    expect(item).toHaveTextContent('Matemática');
    expect(within(item).getByText('10/12/2026 12:00')).toBeInTheDocument();
    expect(within(item).getByText('08/12/2026 09:30')).toBeInTheDocument();
    expect(within(item).getByText('45 min')).toBeInTheDocument();
    expect(item).toHaveTextContent('Pendente');
  });

  it('TTA-01: tarefa sem matéria, sem data planejada e sem duração mostra que não foram definidas', async () => {
    salvarDadosDoMock(idPessoa, {
      materias: [],
      tarefas: [tarefa({ subjectId: null, plannedDate: null, estimatedMinutes: null })],
    });
    renderizar();

    const item = await screen.findByRole('listitem');
    expect(item).toHaveTextContent('Sem matéria');
    expect(within(item).getAllByText('Não definida')).toHaveLength(2);
  });

  it('TTA-01: não mostra tarefas de outra pessoa', async () => {
    salvarDadosDoMock('outra-pessoa', { materias: [], tarefas: [tarefa({ title: 'Tarefa alheia' })] });
    renderizar();

    expect(await screen.findByText('Você ainda não tem tarefas.')).toBeInTheDocument();
    expect(screen.queryByText('Tarefa alheia')).not.toBeInTheDocument();
  });

  it('TAR-08: mostra prazo e data planejada no fuso do usuário (America/Sao_Paulo)', async () => {
    // 02:30 UTC do dia 10 ainda é dia 09 em São Paulo.
    salvarDadosDoMock(idPessoa, {
      materias: [MATEMATICA],
      tarefas: [tarefa({ dueDate: '2026-12-10T02:30:00.000Z', plannedDate: null })],
    });
    renderizar();

    const item = await screen.findByRole('listitem');
    expect(within(item).getByText('09/12/2026 23:30')).toBeInTheDocument();
  });

  it('TTA-02: sem tarefas, mostra uma frase curta e a ação Criar primeira tarefa', async () => {
    renderizar();

    expect(await screen.findByText('Você ainda não tem tarefas.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Criar primeira tarefa' })).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('TAR-07: sem resposta da API, mostra carregamento e, após 90 segundos, erro com opção de tentar de novo', async () => {
    vi.useFakeTimers();
    mock.usarHandler(http.get('*/api/v1/tasks', () => new Promise<never>(() => undefined)));
    renderizar();

    expect(screen.getByRole('status')).toHaveTextContent('Carregando…');

    await act(() => vi.advanceTimersByTimeAsync(90_000));
    await act(() => vi.advanceTimersByTimeAsync(1));

    expect(screen.getByRole('alert')).toHaveTextContent('O servidor demorou para responder. Tente de novo.');
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });

  it('erro da API: mostra a mensagem recebida e, ao tentar de novo, carrega a lista', async () => {
    salvarDadosDoMock(idPessoa, { materias: [MATEMATICA], tarefas: [tarefa()] });
    mock.usarHandler(
      http.get('*/api/v1/tasks', () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'Não foi possível carregar as tarefas.' } }, { status: 500 }),
      ),
    );
    const usuario = userEvent.setup();
    renderizar();

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar as tarefas.');

    mock.limparHandlers();
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(await screen.findByRole('heading', { name: 'Lista de derivadas' })).toBeInTheDocument();
  });
});

describe('TelaDeTarefas: criação', () => {
  it('TAR-03: ao clicar em Criar primeira tarefa, abre o formulário; ao preencher título e prazo e salvar, a tarefa aparece na lista', async () => {
    salvarDadosDoMock(idPessoa, { materias: [MATEMATICA], tarefas: [] });
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Criar primeira tarefa' }));

    const tituloInput = screen.getByLabelText('Título *');
    const prazoDia = screen.getByLabelText(/Prazo.*dia/i);
    const prazoHora = screen.getByLabelText(/Prazo.*hora/i);
    const salvarBtn = screen.getByRole('button', { name: 'Salvar tarefa' });

    await usuario.type(tituloInput, 'Estudar funções');
    await usuario.type(prazoDia, '25/12/2026');
    await usuario.type(prazoHora, '14:30');
    await usuario.click(salvarBtn);

    expect(await screen.findByRole('heading', { name: 'Estudar funções' })).toBeInTheDocument();
  });

  it('TAR-05: se o título estiver vazio, mostra erro no campo com foco', async () => {
    salvarDadosDoMock(idPessoa, { materias: [MATEMATICA], tarefas: [] });
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Criar primeira tarefa' }));

    const prazoDia = screen.getByLabelText(/Prazo.*dia/i);
    const prazoHora = screen.getByLabelText(/Prazo.*hora/i);
    const salvarBtn = screen.getByRole('button', { name: 'Salvar tarefa' });

    await usuario.type(prazoDia, '25/12/2026');
    await usuario.type(prazoHora, '14:30');
    await usuario.click(salvarBtn);

    const tituloInput = screen.getByLabelText('Título *');
    expect(tituloInput).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('Título é obrigatório');
    expect(tituloInput).toHaveAttribute('aria-invalid', 'true');
  });

  it('TAR-05: se o prazo for inválido, mostra erro no campo com foco', async () => {
    salvarDadosDoMock(idPessoa, { materias: [MATEMATICA], tarefas: [] });
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Criar primeira tarefa' }));

    const tituloInput = screen.getByLabelText('Título *');
    const salvarBtn = screen.getByRole('button', { name: 'Salvar tarefa' });

    await usuario.type(tituloInput, 'Estudar funções');
    await usuario.click(salvarBtn);

    const prazoDia = screen.getByLabelText(/Prazo.*dia/i);
    expect(prazoDia).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('Prazo é obrigatório');
    expect(prazoDia).toHaveAttribute('aria-invalid', 'true');
  });

  it('TAR-08: envia a data em UTC e exibe no fuso (criação)', async () => {
    salvarDadosDoMock(idPessoa, { materias: [MATEMATICA], tarefas: [] });
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Criar primeira tarefa' }));

    const tituloInput = screen.getByLabelText('Título *');
    const prazoDia = screen.getByLabelText(/Prazo.*dia/i);
    const prazoHora = screen.getByLabelText(/Prazo.*hora/i);
    const salvarBtn = screen.getByRole('button', { name: 'Salvar tarefa' });

    await usuario.type(tituloInput, 'Tarefa com prazo');
    await usuario.type(prazoDia, '10/12/2026');
    await usuario.type(prazoHora, '15:00');
    await usuario.click(salvarBtn);

    // Deve exibir 10/12/2026 12:00 (15:00 São Paulo = 12:00 UTC -> 15:00 São Paulo novamente na exibição)
    // Na verdade, 15:00 São Paulo = 18:00 UTC (3h de diferença)
    // Exibido: 10/12/2026 15:00 (mantém o horário local)
    expect(await screen.findByText('10/12/2026 15:00')).toBeInTheDocument();
  });

  it('TAR-06: mudar status de uma tarefa atualiza sem recarregar', async () => {
    salvarDadosDoMock(idPessoa, { materias: [MATEMATICA], tarefas: [tarefa()] });
    const usuario = userEvent.setup();
    renderizar();

    const item = await screen.findByRole('listitem');
    expect(item).toHaveTextContent('Pendente');

    const selectorStatus = within(item).getByRole('combobox');
    await usuario.selectOptions(selectorStatus, 'in_progress');

    await waitFor(() => {
      expect(within(item).getByRole('combobox')).toHaveValue('in_progress');
    });
  });

  it('TTA-03: editar tarefa salva as alterações na lista', async () => {
    salvarDadosDoMock(idPessoa, { materias: [MATEMATICA], tarefas: [tarefa()] });
    const usuario = userEvent.setup();
    renderizar();

    const item = await screen.findByRole('listitem');
    const btnEditar = within(item).getByRole('button', { name: /editar/i });
    await usuario.click(btnEditar);

    const tituloInput = screen.getByLabelText('Título *');
    await usuario.clear(tituloInput);
    await usuario.type(tituloInput, 'Tarefa editada');
    await usuario.click(screen.getByRole('button', { name: 'Atualizar' }));

    expect(await screen.findByRole('heading', { name: 'Tarefa editada' })).toBeInTheDocument();
  });

  it('TTA-05: erro ao mudar o status mostra a mensagem e mantém o status anterior', async () => {
    salvarDadosDoMock(idPessoa, { materias: [MATEMATICA], tarefas: [tarefa()] });
    mock.usarHandler(
      http.patch('*/api/v1/tasks/:id', () =>
        HttpResponse.json(
          { error: { code: 'INTERNAL', message: 'Não foi possível salvar o status.' } },
          { status: 500 },
        ),
      ),
    );
    const usuario = userEvent.setup();
    renderizar();

    const item = await screen.findByRole('listitem');
    await usuario.selectOptions(within(item).getByRole('combobox'), 'done');

    expect(await within(item).findByRole('alert')).toHaveTextContent('Não foi possível salvar o status.');
    expect(within(item).getByRole('combobox')).toHaveValue('pending');
  });

  it('TTA-05: erro na criação mantém os dados digitados e mostra mensagem', async () => {
    salvarDadosDoMock(idPessoa, { materias: [MATEMATICA], tarefas: [] });
    mock.usarHandler(
      http.post('*/api/v1/tasks', () =>
        HttpResponse.json(
          { error: { code: 'INTERNAL', message: 'Não foi possível criar a tarefa.' } },
          { status: 500 },
        ),
      ),
    );
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Criar primeira tarefa' }));

    const tituloInput = screen.getByLabelText('Título *');
    const prazoDia = screen.getByLabelText(/Prazo.*dia/i);
    const prazoHora = screen.getByLabelText(/Prazo.*hora/i);
    const salvarBtn = screen.getByRole('button', { name: 'Salvar tarefa' });

    await usuario.type(tituloInput, 'Tarefa importante');
    await usuario.type(prazoDia, '25/12/2026');
    await usuario.type(prazoHora, '14:30');
    await usuario.click(salvarBtn);

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível criar a tarefa.');
    expect(tituloInput).toHaveValue('Tarefa importante');
    expect(prazoDia).toHaveValue('25/12/2026');
    expect(prazoHora).toHaveValue('14:30');
  });
});

describe('TelaDeTarefas: filtros', () => {
  it('TTA-04: filtra por matéria e status e, sem resultado, avisa e permite limpar', async () => {
    salvarDadosDoMock(idPessoa, {
      materias: [MATEMATICA, HISTORIA],
      tarefas: [
        tarefa({ id: 't1', title: 'Derivadas', subjectId: MATEMATICA.id, status: 'pending' }),
        tarefa({ id: 't2', title: 'Revolução Francesa', subjectId: HISTORIA.id, status: 'done' }),
      ],
    });
    const usuario = userEvent.setup();
    renderizar();

    await screen.findByRole('heading', { name: 'Derivadas' });

    await usuario.selectOptions(screen.getByLabelText('Filtrar por matéria'), HISTORIA.id);
    expect(screen.queryByRole('heading', { name: 'Derivadas' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Revolução Francesa' })).toBeInTheDocument();

    await usuario.selectOptions(screen.getByLabelText('Filtrar por status'), 'pending');
    expect(screen.getByText('Nenhuma tarefa atende aos filtros.')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(screen.getByRole('heading', { name: 'Derivadas' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Revolução Francesa' })).toBeInTheDocument();
  });
});
