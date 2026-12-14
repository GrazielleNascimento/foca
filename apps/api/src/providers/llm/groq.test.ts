import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AiUnavailableError } from '../../lib/errors.js';
import { createLlmProvider, GroqLlmProvider, type LlmMessage } from './index.js';
import { paraMensagens } from './groq.js';

const CHAVE = 'gsk_chave_secreta_de_teste';
const mensagens: LlmMessage[] = [
  { role: 'system', content: 'Você ajuda a estudar.' },
  { role: 'user', content: 'Monte meu plano.' },
];
const resumo = z.object({ titulo: z.string(), topicos: z.array(z.string()).min(1) });

const resposta = (
  message: Record<string, unknown>,
  usage: Record<string, number> = { prompt_tokens: 12, completion_tokens: 7 },
) => new Response(JSON.stringify({ choices: [{ message }], usage }), { status: 200 });

function provedor(fetchSimulado: typeof fetch, extras: { timeoutMs?: number } = {}) {
  return new GroqLlmProvider({ apiKey: CHAVE, model: 'llama-teste', fetch: fetchSimulado, ...extras });
}
const corpoEnviado = (fetchSimulado: ReturnType<typeof vi.fn>) =>
  JSON.parse((fetchSimulado.mock.calls[0]![1] as RequestInit).body as string) as Record<string, unknown>;

describe('GroqLlmProvider', () => {
  it('AGE-11: envia modelo, mensagens e a chave no cabeçalho, e devolve texto, uso e latência', async () => {
    const f = vi.fn(async () => resposta({ role: 'assistant', content: 'Olá!' }));

    const r = await provedor(f).generate({ messages: mensagens });

    expect(r).toMatchObject({
      text: 'Olá!',
      toolCalls: [],
      usage: { inputTokens: 12, outputTokens: 7 },
      assistantMessage: { role: 'assistant', content: 'Olá!' },
    });
    expect(r.latencyMs).toBeGreaterThanOrEqual(0);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${CHAVE}`);
    expect(corpoEnviado(f)).toMatchObject({ model: 'llama-teste', messages: mensagens });
    expect(corpoEnviado(f).tools).toBeUndefined();
  });

  it('AGE-02: declara as tools e devolve as tool calls com argumentos já em objeto', async () => {
    const f = vi.fn(async () =>
      resposta({
        role: 'assistant',
        content: null,
        tool_calls: [
          { id: 'call_1', type: 'function', function: { name: 'listar_tarefas', arguments: '{"de":"2026-12-14"}' } },
          { type: 'function', function: { name: 'consultar_foco', arguments: '{"de":"a"' } },
        ],
      }),
    );

    const r = await provedor(f).generate({
      messages: mensagens,
      tools: [{ name: 'listar_tarefas', description: 'Lista.', parameters: { type: 'object', properties: {} } }],
    });

    expect(corpoEnviado(f)).toMatchObject({
      tool_choice: 'auto',
      tools: [{ type: 'function', function: { name: 'listar_tarefas', description: 'Lista.' } }],
    });
    expect(r.text).toBe('');
    expect(r.toolCalls).toEqual([
      { id: 'call_1', name: 'listar_tarefas', args: { de: '2026-12-14' } },
      { id: 'groq-call-2', name: 'consultar_foco', args: {} }, // JSON quebrado: vai vazio e a tool valida
    ]);
    expect(r.assistantMessage).toEqual({ role: 'assistant', content: '', toolCalls: r.toolCalls });
  });

  it('AGE-02: reenvia o histórico com tool calls e resultados no formato da API de chat', () => {
    const historico: LlmMessage[] = [
      ...mensagens,
      { role: 'assistant', content: '', toolCalls: [{ id: 'c1', name: 'listar_tarefas', args: { de: 'x' } }] },
      { role: 'tool', toolCallId: 'c1', name: 'listar_tarefas', content: '{"ok":true}' },
    ];

    expect(paraMensagens(historico).slice(2)).toEqual([
      {
        role: 'assistant',
        content: null,
        tool_calls: [{ id: 'c1', type: 'function', function: { name: 'listar_tarefas', arguments: '{"de":"x"}' } }],
      },
      { role: 'tool', tool_call_id: 'c1', content: '{"ok":true}' },
    ]);
  });

  it('CON-12: generateStructured pede JSON mode com o schema e valida a resposta', async () => {
    const f = vi.fn(async () => resposta({ role: 'assistant', content: '{"titulo":"Redes","topicos":["OSI"]}' }));

    const r = await provedor(f).generateStructured({ messages: mensagens, schema: resumo });

    expect(r.data).toEqual({ titulo: 'Redes', topicos: ['OSI'] });
    const corpo = corpoEnviado(f) as { response_format: unknown; messages: { role: string; content: string }[] };
    expect(corpo.response_format).toEqual({ type: 'json_object' });
    expect(corpo.messages.at(-1)?.content).toContain('"topicos"'); // o schema foi para o prompt
  });

  it('CON-12: JSON inválido ou fora do schema vira AiUnavailableError', async () => {
    for (const content of ['isto não é json', '{"titulo":"sem topicos"}']) {
      const f = vi.fn(async () => resposta({ role: 'assistant', content }));
      await expect(provedor(f).generateStructured({ messages: mensagens, schema: resumo })).rejects.toBeInstanceOf(
        AiUnavailableError,
      );
    }
  });

  it('AGE-11: cota (429), chave inválida (401) e erro do servidor viram AiUnavailableError sem vazar a chave nem o corpo', async () => {
    for (const status of [429, 401, 500]) {
      const f = vi.fn(
        async () => new Response(`corpo secreto da groq ${CHAVE}`, { status, headers: { 'retry-after': '3600' } }),
      );
      const erro = await provedor(f)
        .generate({ messages: mensagens })
        .catch((e: unknown) => e);

      expect(erro).toBeInstanceOf(AiUnavailableError);
      const e = erro as AiUnavailableError;
      expect(e.status).toBe(503);
      expect(e.message).not.toContain(CHAVE);
      expect(String(e.cause)).toContain(`HTTP ${status}`);
      expect(String(e.cause)).not.toContain(CHAVE);
      expect(String(e.cause)).not.toContain('corpo secreto');
    }
  });

  it('AGE-11: falha de rede, resposta que não é JSON e formato inesperado viram AiUnavailableError', async () => {
    const casos: (typeof fetch)[] = [
      vi.fn(async () => Promise.reject(new TypeError('fetch failed'))),
      vi.fn(async () => new Response('<html>', { status: 200 })),
      vi.fn(async () => new Response(JSON.stringify({ choices: [] }), { status: 200 })),
    ];
    for (const f of casos) {
      await expect(provedor(f).generate({ messages: mensagens })).rejects.toBeInstanceOf(AiUnavailableError);
    }
  });

  it('AGE-08: o signal de cancelamento e o timeout interrompem a chamada e viram AiUnavailableError', async () => {
    const esperaAteCancelar: typeof fetch = (_url, init) =>
      new Promise((_resolve, rejeitar) => {
        init?.signal?.addEventListener('abort', () => rejeitar(new DOMException('abortado', 'AbortError')));
      });
    const cancelar = new AbortController();
    const pendente = provedor(esperaAteCancelar).generate({ messages: mensagens, signal: cancelar.signal });
    cancelar.abort();
    await expect(pendente).rejects.toBeInstanceOf(AiUnavailableError);

    await expect(
      provedor(esperaAteCancelar, { timeoutMs: 20 }).generate({ messages: mensagens }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
  });
});

describe('GroqLlmProvider: limite de uso (429)', () => {
  const limitada = (retryAfter?: string) =>
    new Response('limite', {
      status: 429,
      ...(retryAfter === undefined ? {} : { headers: { 'retry-after': retryAfter } }),
    });

  it('AGE-11: depois de um 429 com Retry-After curto, espera e repete a chamada até dar certo', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(limitada('0'))
      .mockResolvedValueOnce(limitada('0'))
      .mockResolvedValueOnce(resposta({ role: 'assistant', content: 'Agora foi.' }));

    const r = await provedor(f as unknown as typeof fetch).generate({ messages: mensagens });

    expect(r.text).toBe('Agora foi.');
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('AGE-11: se o 429 persiste, desiste depois das tentativas e vira AiUnavailableError com o status', async () => {
    const f = vi.fn(async () => limitada('0'));

    const erro = await provedor(f)
      .generate({ messages: mensagens })
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(AiUnavailableError);
    expect(String((erro as AiUnavailableError).cause)).toContain('HTTP 429');
    expect(f).toHaveBeenCalledTimes(4); // a primeira e 3 repetições
  });

  it('AGE-11: Retry-After acima da espera máxima (ex.: limite do dia) falha na hora, sem esperar', async () => {
    const f = vi.fn(async () => limitada('3600'));

    await expect(provedor(f).generate({ messages: mensagens })).rejects.toBeInstanceOf(AiUnavailableError);

    expect(f).toHaveBeenCalledTimes(1);
  });

  it('AGE-08: cancelar a execução durante a espera interrompe as repetições', async () => {
    const f = vi.fn(async (_url: unknown, init?: RequestInit) => {
      if (init?.signal?.aborted) throw new DOMException('abortado', 'AbortError');
      return limitada('20');
    });
    const cancelar = new AbortController();

    const pendente = provedor(f as unknown as typeof fetch).generate({ messages: mensagens, signal: cancelar.signal });
    setTimeout(() => cancelar.abort(), 30);

    await expect(pendente).rejects.toBeInstanceOf(AiUnavailableError);
    expect(f.mock.calls.length).toBeLessThanOrEqual(2);
  });
});

describe('createLlmProvider com AI_PROVIDER=groq', () => {
  it('AGE-11: cria o provedor da Groq com o modelo configurado e exige GROQ_API_KEY', () => {
    const llm = createLlmProvider({
      AI_PROVIDER: 'groq',
      AI_MODEL: 'llama-x',
      GEMINI_API_KEY: undefined,
      GROQ_API_KEY: 'k',
    });
    expect(llm).toBeInstanceOf(GroqLlmProvider);
    expect(llm).toMatchObject({ name: 'groq', model: 'llama-x' });

    expect(() =>
      createLlmProvider({
        AI_PROVIDER: 'groq',
        AI_MODEL: 'llama-x',
        GEMINI_API_KEY: undefined,
        GROQ_API_KEY: undefined,
      }),
    ).toThrow('GROQ_API_KEY');
  });
});
