import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handlersDeAuth } from '@/lib/mocks/auth';
import { instalarFetchDoMock } from '@/test/fetchDoMock';

let mock: ReturnType<typeof instalarFetchDoMock>;

beforeEach(() => {
  mock = instalarFetchDoMock(handlersDeAuth);
});
afterEach(() => {
  // Ao desmontar, o cliente do Better Auth (nanostores) só tira o listener de `storage` do `window`
  // 1 segundo depois. Se o arquivo acabar antes, o jsdom já foi desmontado e o listener cai no
  // `window` sem `removeEventListener` (erro não tratado no CI). Desmonta com o relógio falso e
  // roda esse temporizador agora, com o `window` ainda de pé.
  vi.useFakeTimers();
  cleanup();
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/**
 * Cada teste carrega o portão com um cliente de autenticação novo. O cliente do Better Auth
 * guarda a sessão em memória, e reaproveitá-lo entre testes deixa uma checagem antiga
 * (ou uma resposta de erro) vazar para o teste seguinte.
 */
async function renderizar() {
  vi.resetModules();
  const { PortaoDeSessao } = await import('./PortaoDeSessao');
  const { Casca } = await import('@/lib/layout/Casca');
  return render(
    <PortaoDeSessao>
      <Casca />
    </PortaoDeSessao>,
  );
}

describe('PortaoDeSessao', () => {
  it('AUT-02: sem sessão, mostra o login e não mostra o conteúdo da aplicação', async () => {
    await renderizar();

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Áreas do FOCA' })).not.toBeInTheDocument();
  });

  it('TAR-01: cadastrar com e-mail e senha válidos cria a conta e abre o conteúdo', async () => {
    const usuario = userEvent.setup();
    await renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Criar conta' }));
    await usuario.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await usuario.type(screen.getByLabelText('Senha'), 'senha-segura-1');
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByRole('navigation', { name: 'Áreas do FOCA' })).toBeInTheDocument();
  });

  it('AUT-03: entrar com e-mail e senha corretos abre o conteúdo', async () => {
    const usuario = userEvent.setup();
    await renderizar();

    // Cria a conta, sai e entra de novo.
    await usuario.click(await screen.findByRole('button', { name: 'Criar conta' }));
    await usuario.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await usuario.type(screen.getByLabelText('Senha'), 'senha-segura-1');
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));
    await screen.findByRole('navigation', { name: 'Áreas do FOCA' });
    await usuario.click(screen.getByRole('button', { name: 'Sair' }));

    await usuario.type(await screen.findByLabelText('E-mail'), 'ana@exemplo.com');
    await usuario.type(screen.getByLabelText('Senha'), 'senha-segura-1');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('navigation', { name: 'Áreas do FOCA' })).toBeInTheDocument();
  });

  it('AUT-04: acionar Sair encerra a sessão e mostra o login', async () => {
    const usuario = userEvent.setup();
    await renderizar();
    await usuario.click(await screen.findByRole('button', { name: 'Criar conta' }));
    await usuario.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await usuario.type(screen.getByLabelText('Senha'), 'senha-segura-1');
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));
    await screen.findByRole('navigation', { name: 'Áreas do FOCA' });

    await usuario.click(screen.getByRole('button', { name: 'Sair' }));

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Áreas do FOCA' })).not.toBeInTheDocument();
  });

  it('AUT-05: login recusado mostra a mensagem em português e mantém o login', async () => {
    const usuario = userEvent.setup();
    await renderizar();

    await usuario.type(await screen.findByLabelText('E-mail'), 'ninguem@exemplo.com');
    await usuario.type(screen.getByLabelText('Senha'), 'senha-errada-1');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.');
    expect(screen.queryByRole('navigation', { name: 'Áreas do FOCA' })).not.toBeInTheDocument();
  });

  it('AUT-06: se a checagem da sessão falhar, avisa e deixa tentar de novo em vez de mostrar o login', async () => {
    mock.usarHandler(
      http.get('*/api/v1/auth/get-session', () =>
        HttpResponse.json({ code: 'X', message: 'falha interna' }, { status: 500 }),
      ),
    );
    const usuario = userEvent.setup();
    await renderizar();

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Não foi possível verificar sua sessão.');
    expect(alerta).not.toHaveTextContent('falha interna');
    expect(screen.queryByRole('heading', { name: 'Entrar' })).not.toBeInTheDocument();

    mock.limparHandlers();
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
  });

  it('AUT-07: se o logout falhar, avisa a pessoa e mantém a sessão', async () => {
    const usuario = userEvent.setup();
    await renderizar();
    await usuario.click(await screen.findByRole('button', { name: 'Criar conta' }));
    await usuario.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await usuario.type(screen.getByLabelText('Senha'), 'senha-segura-1');
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));
    await screen.findByRole('navigation', { name: 'Áreas do FOCA' });
    mock.usarHandler(
      http.post('*/api/v1/auth/sign-out', () =>
        HttpResponse.json({ code: 'X', message: 'falha interna' }, { status: 500 }),
      ),
    );

    await usuario.click(screen.getByRole('button', { name: 'Sair' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível sair. Tente de novo.');
    expect(screen.getByRole('navigation', { name: 'Áreas do FOCA' })).toBeInTheDocument();
  });
});
