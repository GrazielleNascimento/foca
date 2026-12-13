import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarSessaoNoMock, handlersDeAuth } from '@/lib/mocks/auth';
import { handlersDeFoco, lerSessoesDoMock } from '@/lib/mocks/foco';
import { instalarFetchDoMock } from '@/test/fetchDoMock';
import { useFocusTimer } from './useFocusTimer';

let mock: ReturnType<typeof instalarFetchDoMock>;
let idPessoa: string;
let visibilidade: DocumentVisibilityState = 'visible';

const INICIO = new Date('2026-12-12T13:00:00.000Z');

/** Simula a Page Visibility API: muda o estado e dispara o evento, como o navegador faz. */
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
  // Só o relógio é falso: o setInterval do hook só redesenha, e a conta usa Date.now().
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
  const embrulho = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={cliente}>{children}</QueryClientProvider>
  );
  return renderHook(() => useFocusTimer(), { wrapper: embrulho });
}

async function iniciar(resultado: ReturnType<typeof renderizar>['result']) {
  await act(async () => {
    await resultado.current.iniciar();
  });
}

describe('useFocusTimer', () => {
  it('FOC-01: iniciar registra o início na API e começa a contar', async () => {
    const { result, rerender } = renderizar();
    expect(result.current.fase).toBe('parado');

    await iniciar(result);

    expect(result.current.fase).toBe('rodando');
    const sessoes = lerSessoesDoMock(idPessoa);
    expect(sessoes).toHaveLength(1);
    expect(sessoes[0]?.encerradaEm).toBeNull();

    avancarSegundos(5);
    rerender();
    expect(result.current.segundos).toBe(5);
  });

  it('FOC-02: aba oculta pausa o timer e conta uma distração', async () => {
    const { result, rerender } = renderizar();
    await iniciar(result);
    avancarSegundos(10);

    mudarVisibilidade('hidden');
    expect(result.current.fase).toBe('pausado');
    expect(result.current.distracoes).toBe(1);
    expect(result.current.saiuDaAba).toBe(true);

    // O tempo fora da aba não conta.
    avancarSegundos(60);
    mudarVisibilidade('visible');
    rerender();
    expect(result.current.segundos).toBe(10);
  });

  it('FOC-02: cada saída da aba com o timer rodando conta uma distração; com o timer pausado, não conta', async () => {
    const { result } = renderizar();
    await iniciar(result);

    mudarVisibilidade('hidden');
    mudarVisibilidade('visible');
    act(() => {
      result.current.retomar();
    });
    mudarVisibilidade('hidden');
    mudarVisibilidade('visible');
    expect(result.current.distracoes).toBe(2);

    // Pausado (pela saída anterior): sair de novo não conta.
    mudarVisibilidade('hidden');
    mudarVisibilidade('visible');
    expect(result.current.distracoes).toBe(2);
  });

  it('FOC-03: retomar depois de sair da aba volta a contar e tira o aviso', async () => {
    const { result, rerender } = renderizar();
    await iniciar(result);
    avancarSegundos(3);
    mudarVisibilidade('hidden');
    mudarVisibilidade('visible');

    act(() => {
      result.current.retomar();
    });
    expect(result.current.fase).toBe('rodando');
    expect(result.current.saiuDaAba).toBe(false);

    avancarSegundos(4);
    rerender();
    expect(result.current.segundos).toBe(7);
  });

  it('TFO-01: pausar e retomar não conta o tempo pausado nem uma distração', async () => {
    const { result, rerender } = renderizar();
    await iniciar(result);
    avancarSegundos(20);

    act(() => {
      result.current.pausar();
    });
    avancarSegundos(300);
    act(() => {
      result.current.retomar();
    });
    avancarSegundos(5);
    rerender();

    expect(result.current.segundos).toBe(25);
    expect(result.current.distracoes).toBe(0);
    expect(result.current.saiuDaAba).toBe(false);
  });

  it('TFO-02: encerrar envia os segundos efetivos e as distrações e volta o timer a zero', async () => {
    const { result } = renderizar();
    await iniciar(result);
    avancarSegundos(90);
    mudarVisibilidade('hidden');
    avancarSegundos(30);
    mudarVisibilidade('visible');

    await act(async () => {
      await result.current.encerrar();
    });

    const [salva] = lerSessoesDoMock(idPessoa);
    expect(salva?.segundosEfetivos).toBe(90);
    expect(salva?.distracoes).toBe(1);
    expect(salva?.encerradaEm).not.toBeNull();
    expect(result.current.fase).toBe('parado');
    expect(result.current.segundos).toBe(0);
    expect(result.current.distracoes).toBe(0);
    expect(result.current.ultimaSessao).toMatchObject({ segundosEfetivos: 90, distracoes: 1 });
  });

  it('TFO-03: se a API recusar o início, mostra a mensagem e não começa a contar', async () => {
    mock.usarHandler(
      http.post('*/api/v1/focus-sessions', () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'Erro interno.' } }, { status: 500 }),
      ),
    );
    const { result } = renderizar();

    await iniciar(result);

    expect(result.current.fase).toBe('parado');
    expect(result.current.erro).toBe('Erro interno.');
  });

  it('TFO-03: se o encerramento falhar, mantém o tempo e as distrações e envia o mesmo valor ao tentar de novo', async () => {
    const { result, rerender } = renderizar();
    await iniciar(result);
    avancarSegundos(42);
    mudarVisibilidade('hidden');
    mudarVisibilidade('visible');

    mock.usarHandler(http.patch('*/api/v1/focus-sessions/:id', () => HttpResponse.error()));
    await act(async () => {
      await result.current.encerrar();
    });

    expect(result.current.erro).toBe('Não foi possível concluir a ação. Tente de novo.');
    expect(result.current.fase).toBe('pausado');
    avancarSegundos(100);
    rerender();
    expect(result.current.segundos).toBe(42);
    expect(result.current.distracoes).toBe(1);

    mock.limparHandlers();
    await act(async () => {
      await result.current.encerrar();
    });

    expect(result.current.erro).toBe('');
    expect(lerSessoesDoMock(idPessoa)[0]).toMatchObject({ segundosEfetivos: 42, distracoes: 1 });
  });

  it('TFO-03: descartar limpa a tela sem salvar', async () => {
    const { result } = renderizar();
    await iniciar(result);
    avancarSegundos(10);

    act(() => {
      result.current.descartar();
    });

    expect(result.current.fase).toBe('parado');
    expect(result.current.segundos).toBe(0);
    expect(lerSessoesDoMock(idPessoa)[0]?.encerradaEm).toBeNull();
  });
});
