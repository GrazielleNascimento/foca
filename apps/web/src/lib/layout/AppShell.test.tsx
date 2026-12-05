import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarSessaoNoMock, handlersDeAuth } from '@/lib/mocks/auth';
import { handlersDeTarefas } from '@/lib/mocks/tarefas';
import { instalarFetchDoMock } from '@/test/fetchDoMock';
import { App } from '../../App';
import { criarListaDeMidia } from '../../test/matchMedia';

// A aba Tarefas abre com a lista (GRA-04), que consulta a API: o App precisa do provedor e do mock.
beforeEach(() => {
  instalarFetchDoMock([...handlersDeAuth, ...handlersDeTarefas]);
  criarSessaoNoMock('ana@exemplo.com');
});

function renderizarApp() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  );
}

const ABAS = ['Tarefas', 'Foco', 'Materiais', 'Planejar', 'Conteúdos'];

describe('casca navegável', () => {
  it('FRO-01: mostra as cinco abas na ordem Tarefas, Foco, Materiais, Planejar e Conteúdos', () => {
    renderizarApp();

    const navegacao = screen.getByRole('navigation', { name: 'Áreas do FOCA' });
    const botoes = within(navegacao).getAllByRole('button');

    expect(botoes.map((botao) => botao.textContent)).toEqual(ABAS);
  });

  it('FRO-02: ao selecionar uma aba, mostra o conteúdo dela e a marca como selecionada', async () => {
    const usuario = userEvent.setup();
    renderizarApp();

    await usuario.click(screen.getByRole('button', { name: 'Foco' }));

    expect(screen.getByRole('button', { name: 'Foco' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Tarefas' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('heading', { name: 'Foco', level: 1 })).toBeInTheDocument();
  });

  it('FRO-08: a tecla Tab leva o foco por todas as abas, na ordem visual', async () => {
    const usuario = userEvent.setup();
    renderizarApp();

    const navegacao = screen.getByRole('navigation', { name: 'Áreas do FOCA' });
    const focadosNaNavegacao: string[] = [];
    for (let i = 0; i < ABAS.length + 1; i++) {
      await usuario.tab();
      if (navegacao.contains(document.activeElement)) {
        focadosNaNavegacao.push(document.activeElement?.textContent ?? '');
      }
    }

    expect(focadosNaNavegacao).toEqual(ABAS);
  });

  it.each(['Materiais', 'Planejar', 'Conteúdos'])(
    'FRO-03: a aba %s mostra página vazia com o nome da aba e a indicação de que chega em breve',
    async (aba) => {
      const usuario = userEvent.setup();
      renderizarApp();

      await usuario.click(screen.getByRole('button', { name: aba }));

      expect(screen.getByRole('heading', { name: aba, level: 1 })).toBeInTheDocument();
      expect(screen.getByText(/chega em breve/i)).toBeInTheDocument();
    },
  );

  it('FRO-10: ao selecionar o botão de tema, alterna entre claro e escuro e informa o estado no botão', async () => {
    const usuario = userEvent.setup();
    renderizarApp();

    const botao = screen.getByRole('button', { name: 'Tema escuro' });
    expect(botao).toHaveAttribute('aria-pressed', 'false');

    await usuario.click(botao);
    expect(botao).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement).toHaveClass('dark');

    await usuario.click(botao);
    expect(botao).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement).not.toHaveClass('dark');
  });

  it('FRO-11: ao abrir, usa o tema escuro quando o sistema operacional indicar escuro', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((consulta) => criarListaDeMidia(consulta, true));
    renderizarApp();

    expect(screen.getByRole('button', { name: 'Tema escuro' })).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement).toHaveClass('dark');
  });
});

afterEach(() => {
  document.documentElement.classList.remove('dark');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});
