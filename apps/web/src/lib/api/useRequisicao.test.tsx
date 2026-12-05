import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Consulta } from './Consulta';
import { useRequisicao } from './useRequisicao';

afterEach(() => {
  vi.useRealTimers();
});

describe('useRequisicao', () => {
  it('TAR-07: sem resposta da API, mostra carregamento e, após 90 segundos, erro com opção de tentar de novo', async () => {
    vi.useFakeTimers();
    const executar = vi.fn(() => new Promise<never>(() => undefined));

    function Tela() {
      const { estado, tentarNovamente } = useRequisicao(executar);
      return (
        <Consulta estado={estado} tentarNovamente={tentarNovamente}>
          {() => <p>conteúdo</p>}
        </Consulta>
      );
    }

    const cliente = new QueryClient();
    render(
      <QueryClientProvider client={cliente}>
        <Tela />
      </QueryClientProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent(/carregando/i);

    await act(() => vi.advanceTimersByTimeAsync(90_000));
    // O TanStack Query entrega a mudança de estado num setTimeout(0) logo após o erro.
    await act(() => vi.advanceTimersByTimeAsync(1));

    expect(screen.getByRole('alert')).toHaveTextContent(/demorou para responder/i);
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();

    vi.useRealTimers();
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(screen.getByRole('status')).toHaveTextContent(/carregando/i);
    expect(executar).toHaveBeenCalledTimes(2);
  });
});
