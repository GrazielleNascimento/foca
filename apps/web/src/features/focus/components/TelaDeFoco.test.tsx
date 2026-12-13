import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarSessaoNoMock, handlersDeAuth } from '@/lib/mocks/auth';
import { handlersDeFoco, lerSessoesDoMock, salvarSessoesDoMock } from '@/lib/mocks/foco';
import { instalarFetchDoMock } from '@/test/fetchDoMock';
import { TelaDeFoco } from './TelaDeFoco';

let mock: ReturnType<typeof instalarFetchDoMock>;
let idPessoa: string;
let visibilidade: DocumentVisibilityState = 'visible';

// 10:00 em São Paulo.
const INICIO = new Date('2026-12-12T13:00:00.000Z');

function mudarVisibilidade(estado: DocumentVisibilityState) {
  visibilidade = estado;
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

function avancarSegundos(segundos: number) {
  vi.setSystemTime(new Date(Date.now() + segundos * 1000));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(INICIO);
  visibilidade = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibilidade });
  mock = instalarFetchDoMock([...handlersDeAuth, ...handlersDeFoco]);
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
      <TelaDeFoco />
    </QueryClientProvider>,
  );
}

function resumo() {
  return within(screen.getByRole('region', { name: 'Hoje' }));
}

describe('TelaDeFoco', () => {
  it('FOC-01: iniciar começa a contagem na tela e registra a sessão', async () => {
    const usuario = userEvent.setup();
    renderizar();
    expect(screen.getByRole('timer', { name: 'Tempo de foco' })).toHaveTextContent('00:00');

    await usuario.click(screen.getByRole('button', { name: 'Iniciar' }));

    expect(await screen.findByText('Focando')).toBeInTheDocument();
    expect(lerSessoesDoMock(idPessoa)).toHaveLength(1);
    avancarSegundos(65);
    // O intervalo de tela (real) redesenha com o relógio novo.
    expect(await screen.findByText('01:05')).toBeInTheDocument();
  });

  it('FOC-02 e FOC-03: sair da aba pausa, conta a distração e, ao voltar, mostra o aviso com Retomar', async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(screen.getByRole('button', { name: 'Iniciar' }));
    await screen.findByText('Focando');

    mudarVisibilidade('hidden');
    mudarVisibilidade('visible');

    const aviso = screen.getByRole('alert');
    expect(aviso).toHaveTextContent('Você saiu da aba');
    expect(screen.getByText('Pausado')).toBeInTheDocument();
    expect(screen.getByText('Distrações:')).toHaveTextContent('Distrações: 1');

    await usuario.click(within(aviso).getByRole('button', { name: 'Retomar' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('Focando')).toBeInTheDocument();
  });

  it('TFO-02 e TFO-04: encerrar mostra a confirmação, zera o timer e atualiza o resumo de hoje', async () => {
    const usuario = userEvent.setup();
    renderizar();
    expect(await resumo().findByText('Sessões')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Iniciar' }));
    await screen.findByText('Focando');
    avancarSegundos(25 * 60);
    mudarVisibilidade('hidden');
    mudarVisibilidade('visible');
    await usuario.click(screen.getByRole('button', { name: 'Encerrar' }));

    expect(await screen.findByText('Sessão salva: 25 min de foco e 1 distração.')).toBeInTheDocument();
    expect(screen.getByRole('timer', { name: 'Tempo de foco' })).toHaveTextContent('00:00');
    expect(screen.getByRole('button', { name: 'Iniciar' })).toBeEnabled();
    const minutos = await resumo().findByText('25');
    expect(minutos.previousElementSibling).toHaveTextContent('Minutos focados');
  });

  it('TFO-03: se o encerramento falhar, mostra a mensagem, mantém o tempo e permite descartar', async () => {
    const usuario = userEvent.setup();
    renderizar();
    await usuario.click(screen.getByRole('button', { name: 'Iniciar' }));
    await screen.findByText('Focando');
    avancarSegundos(30);

    mock.usarHandler(
      http.patch('*/api/v1/focus-sessions/:id', () =>
        HttpResponse.json(
          { error: { code: 'VALIDATION_ERROR', message: 'Esta sessão de foco já foi encerrada.' } },
          { status: 400 },
        ),
      ),
    );
    await usuario.click(screen.getByRole('button', { name: 'Encerrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Esta sessão de foco já foi encerrada.');
    expect(screen.getByRole('timer', { name: 'Tempo de foco' })).toHaveTextContent('00:30');
    expect(screen.getByRole('button', { name: 'Encerrar' })).toBeEnabled();

    await usuario.click(screen.getByRole('button', { name: 'Descartar sessão' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('timer', { name: 'Tempo de foco' })).toHaveTextContent('00:00');
  });

  it('TFO-03: se a API não iniciar a sessão, mostra a mensagem sem detalhes técnicos', async () => {
    mock.usarHandler(http.post('*/api/v1/focus-sessions', () => HttpResponse.error()));
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(screen.getByRole('button', { name: 'Iniciar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível concluir a ação. Tente de novo.');
    expect(screen.getByText('Pronto para começar')).toBeInTheDocument();
  });

  it('TFO-04: mostra os minutos, as distrações e as sessões do dia em São Paulo', async () => {
    salvarSessoesDoMock(idPessoa, [
      // 09:00 em São Paulo, hoje.
      {
        id: 's1',
        iniciadaEm: '2026-12-12T12:00:00.000Z',
        encerradaEm: '2026-12-12T12:40:00.000Z',
        segundosEfetivos: 40 * 60,
        distracoes: 3,
      },
      // 23:30 de ontem em São Paulo (02:30 UTC de hoje): não conta.
      {
        id: 's2',
        iniciadaEm: '2026-12-12T02:30:00.000Z',
        encerradaEm: '2026-12-12T03:00:00.000Z',
        segundosEfetivos: 1800,
        distracoes: 9,
      },
    ]);
    renderizar();

    const minutos = await resumo().findByText('40');
    expect(minutos.previousElementSibling).toHaveTextContent('Minutos focados');
    expect(resumo().getByText('3').previousElementSibling).toHaveTextContent('Distrações');
    expect(resumo().getByText('1').previousElementSibling).toHaveTextContent('Sessões');
  });
});
