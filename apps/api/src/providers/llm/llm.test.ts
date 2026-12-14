import express from 'express';
import type { GenerateContentParameters, GenerateContentResponse } from '@google/genai';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { loadConfig } from '../../lib/config.js';
import { AiUnavailableError } from '../../lib/errors.js';
import { createLogger } from '../../lib/logger.js';
import { createErrorHandler } from '../../middlewares/error-handler.js';
import { request } from '../../test/helpers.js';
import { createLlmProvider, FakeLlmProvider, GeminiLlmProvider, step, type LlmMessage } from './index.js';
import { paraConteudo, type GeminiClient } from './gemini.js';

const mensagens: LlmMessage[] = [
  { role: 'system', content: 'Você ajuda a estudar.' },
  { role: 'user', content: 'Monte meu plano.' },
];
const resumo = z.object({ titulo: z.string(), topicos: z.array(z.string()).min(1) });

describe('FakeLlmProvider', () => {
  it('AGE-11: devolve texto, tool calls e JSON na ordem da fila e conta os passos', async () => {
    const llm = new FakeLlmProvider([
      step.toolCalls({ name: 'listar_tarefas', args: { dia: 'hoje' } }, 'listar_materias'),
      step.text('Pronto.'),
    ]);

    const primeira = await llm.generate({ messages: mensagens });
    expect(primeira.text).toBe('');
    expect(primeira.toolCalls.map((c) => c.name)).toEqual(['listar_tarefas', 'listar_materias']);
    expect(primeira.toolCalls[0]?.args).toEqual({ dia: 'hoje' });
    expect(new Set(primeira.toolCalls.map((c) => c.id)).size).toBe(2);
    expect(primeira.assistantMessage).toEqual({ role: 'assistant', content: '', toolCalls: primeira.toolCalls });
    expect(llm.pending).toBe(1);

    const segunda = await llm.generate({ messages: mensagens });
    expect(segunda.text).toBe('Pronto.');
    expect(segunda.toolCalls).toEqual([]);
    expect(segunda.assistantMessage).toEqual({ role: 'assistant', content: 'Pronto.' });
    expect(segunda.usage.inputTokens).toBeGreaterThan(0);
    expect(llm.pending).toBe(0);
  });

  it('AGE-11: registra o que recebeu em cada chamada', async () => {
    const llm = new FakeLlmProvider([step.text('a'), step.json({ titulo: 't', topicos: ['x'] })]);
    const signal = new AbortController().signal;
    await llm.generate({ messages: mensagens, signal });
    await llm.generateStructured({ messages: mensagens, schema: resumo });

    expect(llm.calls.map((c) => c.kind)).toEqual(['generate', 'generateStructured']);
    expect(llm.calls[0]?.params.signal).toBe(signal);
    expect(llm.calls[0]?.params.messages).toBe(mensagens);
  });

  it('AGE-11: generateStructured valida o JSON enfileirado com o schema', async () => {
    const llm = new FakeLlmProvider([step.json({ titulo: 'Resumo', topicos: ['a', 'b'] })]);
    const { data } = await llm.generateStructured({ messages: mensagens, schema: resumo });
    expect(data).toEqual({ titulo: 'Resumo', topicos: ['a', 'b'] });
  });

  it('CON-12: JSON inválido, texto solto e JSON fora do schema viram AiUnavailableError', async () => {
    const llm = new FakeLlmProvider([step.invalidJson(), step.text('só texto'), step.json({ titulo: 'sem topicos' })]);
    for (let i = 0; i < 3; i++) {
      await expect(llm.generateStructured({ messages: mensagens, schema: resumo })).rejects.toBeInstanceOf(
        AiUnavailableError,
      );
    }
  });

  it('CON-12: em generate o JSON inválido chega como texto, sem erro', async () => {
    const llm = new FakeLlmProvider([step.invalidJson('{ quebrado')]);
    expect((await llm.generate({ messages: mensagens })).text).toBe('{ quebrado');
  });

  it('AGE-11: o passo error vira AiUnavailableError com a causa guardada', async () => {
    const causa = new Error('429 quota');
    const llm = new FakeLlmProvider([step.error(causa), step.error()]);
    const erro = await llm.generate({ messages: mensagens }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(AiUnavailableError);
    expect((erro as AiUnavailableError).cause).toBe(causa);
    await expect(llm.generateStructured({ messages: mensagens, schema: resumo })).rejects.toBeInstanceOf(
      AiUnavailableError,
    );
  });

  it('AGE-11: signal já cancelado vira AiUnavailableError e não consome a fila', async () => {
    const llm = new FakeLlmProvider([step.text('a')]);
    const controller = new AbortController();
    controller.abort();
    await expect(llm.generate({ messages: mensagens, signal: controller.signal })).rejects.toBeInstanceOf(
      AiUnavailableError,
    );
    expect(llm.pending).toBe(1);
  });

  it('AGE-11: fila vazia é erro do teste, não AiUnavailableError', async () => {
    const erro = await new FakeLlmProvider().generate({ messages: mensagens }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(Error);
    expect(erro).not.toBeInstanceOf(AiUnavailableError);
  });

  it('AGE-11: enqueue acrescenta passos ao fim da fila', async () => {
    const llm = new FakeLlmProvider([step.text('1')]).enqueue(step.text('2'), step.text('3'));
    expect(llm.pending).toBe(3);
    expect((await llm.generate({ messages: mensagens })).text).toBe('1');
  });
});

describe('createLlmProvider', () => {
  it('AGE-11: AI_PROVIDER=fake devolve o fake com o modelo configurado', () => {
    const llm = createLlmProvider(loadConfig({ NODE_ENV: 'test', AI_PROVIDER: 'fake', AI_MODEL: 'modelo-x' }));
    expect(llm).toBeInstanceOf(FakeLlmProvider);
    expect(llm.name).toBe('fake');
    expect(llm.model).toBe('modelo-x');
  });

  it('AGE-11: AI_PROVIDER=gemini devolve o Gemini com o modelo padrão', () => {
    const llm = createLlmProvider(loadConfig({ NODE_ENV: 'test', AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'chave' }));
    expect(llm).toBeInstanceOf(GeminiLlmProvider);
    expect(llm.name).toBe('gemini');
    expect(llm.model).toBe('gemini-3.5-flash-lite');
  });

  it('AGE-11: gemini sem GEMINI_API_KEY falha com mensagem clara, sem expor valores', () => {
    expect(() => createLlmProvider(loadConfig({ NODE_ENV: 'test', AI_PROVIDER: 'gemini' }))).toThrowError(
      /GEMINI_API_KEY/,
    );
    // O padrão é o Gemini: sem GEMINI_API_KEY, a mensagem cita a chave dele. Com a Groq, cita a da Groq.
    expect(() => createLlmProvider(loadConfig({ NODE_ENV: 'test' }))).toThrowError(/GEMINI_API_KEY/);
    expect(() => createLlmProvider(loadConfig({ NODE_ENV: 'test', AI_PROVIDER: 'groq' }))).toThrowError(/GROQ_API_KEY/);
  });

  it('AGE-11: a config recusa AI_PROVIDER desconhecido e o fake em produção', () => {
    expect(() => loadConfig({ AI_PROVIDER: 'openai' })).toThrowError(/AI_PROVIDER/);
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        AI_PROVIDER: 'fake',
        DATABASE_URL: 'postgresql://x',
        BETTER_AUTH_SECRET: 'x'.repeat(32),
        BETTER_AUTH_URL: 'https://api.exemplo.com',
      }),
    ).toThrowError(/AI_PROVIDER/);
  });
});

function respostaGemini(parcial: Partial<GenerateContentResponse>): GenerateContentResponse {
  return parcial as GenerateContentResponse;
}

function gemini(responder: (params: GenerateContentParameters) => Promise<GenerateContentResponse>) {
  const generateContent = vi.fn(responder);
  const client: GeminiClient = { models: { generateContent } };
  return { llm: new GeminiLlmProvider({ apiKey: 'chave', model: 'gemini-teste', client }), generateContent };
}

describe('GeminiLlmProvider', () => {
  it('AGE-11: manda tools como function declarations, system como systemInstruction e o signal', async () => {
    const { llm, generateContent } = gemini(async () =>
      respostaGemini({
        candidates: [
          {
            content: {
              role: 'model',
              parts: [
                { text: 'Vou consultar.' },
                { functionCall: { id: 'c1', name: 'listar_tarefas', args: { dia: 'hoje' } }, thoughtSignature: 'sig' },
                { functionCall: { name: 'listar_materias' } },
              ],
            },
          },
        ],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 4, thoughtsTokenCount: 6 },
      }),
    );
    const signal = new AbortController().signal;
    const parameters = { type: 'object', properties: { dia: { type: 'string' } } };

    const resposta = await llm.generate({
      messages: mensagens,
      tools: [{ name: 'listar_tarefas', description: 'Lista tarefas', parameters }],
      signal,
    });

    const enviado = generateContent.mock.calls[0]![0];
    expect(enviado.model).toBe('gemini-teste');
    expect(enviado.config?.systemInstruction).toBe('Você ajuda a estudar.');
    // O Gemini recebe um sinal próprio (junta o do chamador e o tempo limite da chamada); que ele segue o do chamador
    // enquanto a chamada está pendente é conferido em tempo-limite.test.ts (TLM-05).
    expect(enviado.config?.abortSignal).toBeInstanceOf(AbortSignal);
    expect(enviado.config?.abortSignal?.aborted).toBe(false);
    expect(enviado.config?.tools).toEqual([
      {
        functionDeclarations: [
          { name: 'listar_tarefas', description: 'Lista tarefas', parametersJsonSchema: parameters },
        ],
      },
    ]);
    expect(enviado.contents).toEqual([{ role: 'user', parts: [{ text: 'Monte meu plano.' }] }]);

    expect(resposta.text).toBe('Vou consultar.');
    expect(resposta.toolCalls).toHaveLength(2);
    expect(resposta.toolCalls[0]).toEqual({
      id: 'c1',
      name: 'listar_tarefas',
      args: { dia: 'hoje' },
      providerData: { thoughtSignature: 'sig' },
    });
    expect(resposta.toolCalls[1]).toMatchObject({ name: 'listar_materias', args: {} });
    expect(resposta.toolCalls[1]?.id).toBeTruthy();
    expect(resposta.usage).toEqual({ inputTokens: 10, outputTokens: 10 });
    expect(resposta.assistantMessage.toolCalls).toBe(resposta.toolCalls);
    expect(resposta.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('AGE-11: sem tools não manda declarações e ignora partes de raciocínio no texto', async () => {
    const { llm, generateContent } = gemini(async () =>
      respostaGemini({
        candidates: [{ content: { role: 'model', parts: [{ text: 'pensando', thought: true }, { text: 'Oi!' }] } }],
      }),
    );
    const resposta = await llm.generate({ messages: mensagens });
    expect(generateContent.mock.calls[0]![0].config?.tools).toBeUndefined();
    expect(resposta.text).toBe('Oi!');
    expect(resposta.toolCalls).toEqual([]);
    expect(resposta.usage).toEqual({ inputTokens: 0, outputTokens: 0 });
  });

  it('AGE-11: devolve ao Gemini a tool call, a assinatura e o resultado da tool no formato certo', () => {
    const { systemInstruction, contents } = paraConteudo([
      ...mensagens,
      {
        role: 'assistant',
        content: '',
        toolCalls: [
          { id: 'a', name: 'listar_tarefas', args: {}, providerData: { thoughtSignature: 'sig' } },
          { id: 'b', name: 'listar_materias', args: {} },
        ],
      },
      { role: 'tool', toolCallId: 'a', name: 'listar_tarefas', content: JSON.stringify({ ok: true, data: [1] }) },
      { role: 'tool', toolCallId: 'b', name: 'listar_materias', content: 'texto solto' },
    ]);

    expect(systemInstruction).toBe('Você ajuda a estudar.');
    expect(contents).toEqual([
      { role: 'user', parts: [{ text: 'Monte meu plano.' }] },
      {
        role: 'model',
        parts: [
          { functionCall: { id: 'a', name: 'listar_tarefas', args: {} }, thoughtSignature: 'sig' },
          { functionCall: { id: 'b', name: 'listar_materias', args: {} } },
        ],
      },
      {
        role: 'user',
        parts: [
          { functionResponse: { id: 'a', name: 'listar_tarefas', response: { ok: true, data: [1] } } },
          { functionResponse: { id: 'b', name: 'listar_materias', response: { result: 'texto solto' } } },
        ],
      },
    ]);
  });

  it('CON-12: generateStructured pede JSON com o schema e valida a resposta', async () => {
    const { llm, generateContent } = gemini(async () =>
      respostaGemini({
        text: JSON.stringify({ titulo: 'Resumo', topicos: ['a'] }),
        usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 5 },
      } as Partial<GenerateContentResponse>),
    );
    const { data, usage } = await llm.generateStructured({ messages: mensagens, schema: resumo });

    const config = generateContent.mock.calls[0]![0].config;
    expect(config?.responseMimeType).toBe('application/json');
    expect(config?.responseJsonSchema).toMatchObject({ type: 'object', required: ['titulo', 'topicos'] });
    expect(data).toEqual({ titulo: 'Resumo', topicos: ['a'] });
    expect(usage).toEqual({ inputTokens: 3, outputTokens: 5 });
  });

  it('CON-12: resposta estruturada fora do schema ou sem JSON vira AiUnavailableError', async () => {
    for (const text of ['isso não é json', JSON.stringify({ titulo: 'sem topicos' }), undefined]) {
      const { llm } = gemini(async () => respostaGemini({ text } as Partial<GenerateContentResponse>));
      await expect(llm.generateStructured({ messages: mensagens, schema: resumo })).rejects.toBeInstanceOf(
        AiUnavailableError,
      );
    }
  });

  it('AGE-11: falha do SDK (cota, rede, abort) vira AiUnavailableError sem vazar o detalhe na mensagem', async () => {
    const causa = new Error('429 RESOURCE_EXHAUSTED: chave AIza-segredo estourou a cota');
    const { llm } = gemini(async () => {
      throw causa;
    });
    for (const chamada of [
      () => llm.generate({ messages: mensagens }),
      () => llm.generateStructured({ messages: mensagens, schema: resumo }),
    ]) {
      const erro = (await chamada().catch((e: unknown) => e)) as AiUnavailableError;
      expect(erro).toBeInstanceOf(AiUnavailableError);
      expect(erro.cause).toBe(causa);
      expect(erro.message).not.toContain('AIza-segredo');
    }
  });

  it('AGE-11: resposta sem candidato (bloqueio) vira AiUnavailableError', async () => {
    const { llm } = gemini(async () => respostaGemini({ promptFeedback: { blockReason: 'SAFETY' } } as never));
    await expect(llm.generate({ messages: mensagens })).rejects.toBeInstanceOf(AiUnavailableError);
  });
});

describe('rota com falha da IA', () => {
  function appCom(llm: FakeLlmProvider) {
    const app = express();
    app.get('/planejar', async (_req, res) => {
      res.json(await llm.generate({ messages: mensagens }));
    });
    app.use(createErrorHandler(createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' })));
    return app;
  }

  it('AGE-11: provedor indisponível responde 503 AI_UNAVAILABLE, sem detalhes internos', async () => {
    const llm = new FakeLlmProvider([step.error(new Error('429 quota: projeto abc-123, chave AIza-segredo'))]);
    const res = await request(appCom(llm)).get('/planejar');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      error: { code: 'AI_UNAVAILABLE', message: 'A IA está indisponível no momento. Tente novamente em instantes.' },
    });
    expect(res.text).not.toContain('AIza-segredo');
    expect(res.text).not.toContain('abc-123');
  });

  it('AGE-11: a API continua respondendo depois da falha', async () => {
    const llm = new FakeLlmProvider([step.error(), step.text('voltou')]);
    const app = appCom(llm);
    expect((await request(app).get('/planejar')).status).toBe(503);
    const res = await request(app).get('/planejar');
    expect(res.status).toBe(200);
    expect(res.body.text).toBe('voltou');
  });
});
