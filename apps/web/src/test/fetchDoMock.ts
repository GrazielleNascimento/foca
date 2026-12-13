import { getResponse, type HttpHandler } from 'msw';
import { vi } from 'vitest';

/**
 * Troca o `fetch` global por um que responde com os handlers do mock, sem passar pela rede.
 * Como pede o AGENTS.md, teste unitário simula o `fetch` direto: a interceptação do `msw/node`
 * depende do `fetch` nativo de cada versão do Node e quebrou no CI (Node 26).
 * Chame no `beforeEach`; o `vi.unstubAllGlobals()` do `afterEach` desfaz.
 */
export function instalarFetchDoMock(handlersBase: HttpHandler[]) {
  let extras: HttpHandler[] = [];

  async function fetchFalso(entrada: RequestInfo | URL, inicio?: RequestInit): Promise<Response> {
    const bruta = entrada instanceof Request ? entrada.url : entrada.toString();
    // Caminho relativo (ex.: /api/v1/tasks) vale a partir da página, como no navegador.
    const url = new URL(bruta, window.location.href).toString();
    try {
      // O sinal de cancelamento fica de fora: o do jsdom pode não ser aceito pelo Request do Node.
      const requisicao = new Request(url, { method: inicio?.method, headers: inicio?.headers, body: inicio?.body });
      const resposta = await getResponse([...extras, ...handlersBase], requisicao);
      if (!resposta) {
        throw new Error(`Requisição sem handler no teste: ${requisicao.method} ${url}`);
      }
      return resposta;
    } catch (falha) {
      // A tela troca o erro por uma mensagem genérica; aqui a causa real aparece no log do CI.
      console.error('fetchDoMock falhou:', url, falha);
      throw falha;
    }
  }

  vi.stubGlobal('fetch', vi.fn(fetchFalso));

  return {
    /** Responde antes dos handlers base até `limparHandlers` (ex.: forçar um erro). */
    usarHandler(...handlers: HttpHandler[]) {
      extras = handlers;
    },
    limparHandlers() {
      extras = [];
    },
  };
}
