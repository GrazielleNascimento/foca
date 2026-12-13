import type { GenerateContentParameters, GenerateContentResponse } from '@google/genai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AiUnavailableError } from '../../lib/errors.js';
import { descreverCausa } from '../../lib/log-seguro.js';
import {
  createLlmProvider,
  FakeLlmProvider,
  GeminiLlmProvider,
  LlmTimeoutError,
  step,
  type LlmMessage,
} from './index.js';
import { opcoesHttpDoGemini, TEMPO_LIMITE_PADRAO_DA_CHAMADA_MS, type GeminiClient } from './gemini.js';

const mensagens: LlmMessage[] = [{ role: 'user', content: 'Resuma.' }];
const schema = z.object({ ok: z.boolean() });

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

/** Cliente que nunca responde, e que IGNORA o abortSignal: o corte tem de vir do provedor. */
function clienteQueNaoResponde() {
  const generateContent = vi.fn(() => new Promise<GenerateContentResponse>(() => undefined));
  const client: GeminiClient = { models: { generateContent } };
  return { client, generateContent };
}

const resposta = (text: string) =>
  ({ text, candidates: [{ content: { parts: [{ text }] } }] }) as unknown as GenerateContentResponse;

describe('GeminiLlmProvider: tempo limite por chamada (TLM-01, TLM-02)', () => {
  it('TLM-01: o tempo limite padrão de cada chamada é de 60 segundos e vem de AI_CALL_TIMEOUT_MS', () => {
    expect(TEMPO_LIMITE_PADRAO_DA_CHAMADA_MS).toBe(60_000);
    const padrao = new GeminiLlmProvider({ apiKey: 'chave', model: 'm' });
    expect(padrao.callTimeoutMs).toBe(60_000);
    const doConfig = createLlmProvider({
      AI_PROVIDER: 'gemini',
      AI_MODEL: 'm',
      GEMINI_API_KEY: 'chave',
      AI_CALL_TIMEOUT_MS: 25_000,
    });
    expect((doConfig as GeminiLlmProvider).callTimeoutMs).toBe(25_000);
  });

  it('TLM-01: chamada que não responde estoura no prazo, mesmo com cliente que ignora o signal, e a causa é timeout', async () => {
    const { client, generateContent } = clienteQueNaoResponde();
    const llm = new GeminiLlmProvider({ apiKey: 'chave', model: 'm', client, callTimeoutMs: 60_000 });

    const falha = llm.generateStructured({ messages: mensagens, schema }).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(generateContent).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);

    const erro = await falha;
    expect(erro).toBeInstanceOf(AiUnavailableError);
    expect((erro as AiUnavailableError).cause).toBeInstanceOf(LlmTimeoutError);
    expect(descreverCausa((erro as AiUnavailableError).cause).tipo).toBe('timeout');
  });

  it('TLM-02: nenhuma nova tentativa depois do tempo limite nem depois de erro 503: uma chamada só', async () => {
    const generateContent = vi.fn(() =>
      Promise.reject(Object.assign(new Error('{"error":{"code":503}}'), { status: 503 })),
    );
    const llm = new GeminiLlmProvider({ apiKey: 'chave', model: 'm', client: { models: { generateContent } } });

    await expect(llm.generateStructured({ messages: mensagens, schema })).rejects.toBeInstanceOf(AiUnavailableError);
    await vi.advanceTimersByTimeAsync(120_000);

    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it('TLM-02: as opções do cliente do SDK têm uma tentativa só (sem repetição automática) e prazo por tentativa', () => {
    const opcoes = opcoesHttpDoGemini(60_000);
    expect(opcoes.retryOptions).toEqual({ attempts: 1 });
    // O prazo do SDK fica logo acima do nosso, para o nosso estourar primeiro.
    expect(opcoes.timeout).toBeGreaterThan(60_000);
  });

  it('TLM-05: o signal de quem chamou cancela a chamada e a causa é o motivo dele, não timeout', async () => {
    const { client } = clienteQueNaoResponde();
    const llm = new GeminiLlmProvider({ apiKey: 'chave', model: 'm', client });
    const controle = new AbortController();
    const motivo = new Error('agente cancelou');

    const falha = llm
      .generateStructured({ messages: mensagens, schema, signal: controle.signal })
      .catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(1_000);
    controle.abort(motivo);

    const erro = await falha;
    expect(erro).toBeInstanceOf(AiUnavailableError);
    expect((erro as AiUnavailableError).cause).toBe(motivo);
  });

  it('TLM-05: o abortSignal enviado ao cliente aborta quando o signal de quem chamou aborta', async () => {
    let enviado: AbortSignal | undefined;
    const generateContent = vi.fn((params: GenerateContentParameters) => {
      enviado = params.config?.abortSignal;
      return new Promise<GenerateContentResponse>(() => undefined);
    });
    const llm = new GeminiLlmProvider({ apiKey: 'chave', model: 'm', client: { models: { generateContent } } });
    const controle = new AbortController();

    const falha = llm
      .generateStructured({ messages: mensagens, schema, signal: controle.signal })
      .catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(0);
    expect(enviado?.aborted).toBe(false);
    controle.abort();
    await falha;

    expect(enviado?.aborted).toBe(true);
  });

  it('TLM-05: signal já cancelado não chama o cliente de novo e falha na hora', async () => {
    const { client } = clienteQueNaoResponde();
    const llm = new GeminiLlmProvider({ apiKey: 'chave', model: 'm', client });
    const controle = new AbortController();
    controle.abort(new Error('cancelado antes'));

    const erro = await llm
      .generateStructured({ messages: mensagens, schema, signal: controle.signal })
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(AiUnavailableError);
  });

  it('TLM-01: chamada que responde a tempo devolve o resultado e não deixa timer pendente', async () => {
    const generateContent = vi.fn(() => Promise.resolve(resposta('{"ok":true}')));
    const llm = new GeminiLlmProvider({ apiKey: 'chave', model: 'm', client: { models: { generateContent } } });

    const r = await llm.generateStructured({ messages: mensagens, schema });

    expect(r.data).toEqual({ ok: true });
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('FakeLlmProvider: step.hang (apoio dos testes de tempo limite)', () => {
  it('TLM-05: hang só termina quando o signal aborta, e a causa é o motivo do abort', async () => {
    const fake = new FakeLlmProvider([step.hang()]);
    const controle = new AbortController();
    const motivo = new LlmTimeoutError(80_000, 'pedido');

    const falha = fake
      .generateStructured({ messages: mensagens, schema, signal: controle.signal })
      .catch((e: unknown) => e);
    controle.abort(motivo);

    const erro = await falha;
    expect(erro).toBeInstanceOf(AiUnavailableError);
    expect((erro as AiUnavailableError).cause).toBe(motivo);
  });
});
