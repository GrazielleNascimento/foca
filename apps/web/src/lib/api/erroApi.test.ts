import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { comLimiteDeTempo, ErroApi, MENSAGEM_GENERICA, MENSAGEM_TEMPO_ESGOTADO, requisitarApi } from './cliente';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function respostaJson(corpo: unknown, status: number): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('ErroApi: status e código (MAR-06, RSF-08, RSF-13)', () => {
  it('RSF-08: erro no formato padrão guarda o status e o code, e a mensagem é a da API', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          respostaJson({ error: { code: 'DAILY_LIMIT_REACHED', message: 'Limite diário atingido.' } }, 429),
        ),
      ),
    );

    const erro = await requisitarApi('/summaries', z.unknown()).catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroApi);
    expect(erro).toMatchObject({ mensagem: 'Limite diário atingido.', status: 429, codigo: 'DAILY_LIMIT_REACHED' });
    expect((erro as ErroApi).semResposta).toBe(false);
  });

  it('RSF-10: corpo fora do formato padrão guarda o status e usa a mensagem genérica, sem código', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('erro interno do servidor', { status: 500 }))),
    );

    const erro = await requisitarApi('/summaries', z.unknown()).catch((e: unknown) => e);

    expect(erro).toMatchObject({ mensagem: MENSAGEM_GENERICA, status: 500, codigo: undefined });
  });

  it('RSF-13: falha de rede não tem status e conta como sem resposta', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );

    const erro = await requisitarApi('/summaries', z.unknown()).catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroApi);
    expect((erro as ErroApi).semResposta).toBe(true);
    expect((erro as ErroApi).status).toBeUndefined();
  });

  it('RSF-13: comLimiteDeTempo rejeita sem status quando passa do limite e cancela o sinal', async () => {
    vi.useFakeTimers();
    let sinalRecebido: AbortSignal | undefined;
    const pendente = comLimiteDeTempo((sinal) => {
      sinalRecebido = sinal;
      return new Promise<never>(() => undefined);
    }, 90_000);
    const resultado = pendente.catch((e: unknown) => e);

    await vi.advanceTimersByTimeAsync(90_000);

    const erro = await resultado;
    expect(erro).toMatchObject({ mensagem: MENSAGEM_TEMPO_ESGOTADO });
    expect((erro as ErroApi).semResposta).toBe(true);
    expect(sinalRecebido?.aborted).toBe(true);
  });

  it('RSF-13: comLimiteDeTempo devolve o resultado quando responde a tempo', async () => {
    await expect(comLimiteDeTempo(() => Promise.resolve('ok'), 90_000)).resolves.toBe('ok');
  });
});
