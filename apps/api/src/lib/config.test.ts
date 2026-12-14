import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('config', () => {
  it('API-09: recusa variável inválida e lista só o nome, sem o valor', () => {
    expect(() => loadConfig({ PORT: 'segredo-abc' })).toThrowError(/PORT/);
    try {
      loadConfig({ PORT: 'segredo-abc' });
    } catch (erro) {
      expect((erro as Error).message).not.toContain('segredo-abc');
    }
  });

  it('API-09: usa padrões seguros em desenvolvimento', () => {
    const config = loadConfig({});
    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(3000);
    expect(config.WEB_ORIGIN).toBe('http://localhost:5173');
  });

  it('AGE-08: limites e preços dos agentes têm padrão e recusam valor inválido', () => {
    const config = loadConfig({});
    expect(config.PLANNER_MAX_ITERATIONS).toBe(6);
    expect(config.CONTENT_MAX_ITERATIONS).toBe(8);
    expect(config.AGENT_TIMEOUT_MS).toBe(45000);
    expect(config.AI_PRICE_INPUT_USD_PER_MTOK).toBe(0);
    expect(() => loadConfig({ PLANNER_MAX_ITERATIONS: '0' })).toThrowError(/PLANNER_MAX_ITERATIONS/);
    expect(() => loadConfig({ AI_PRICE_OUTPUT_USD_PER_MTOK: '-1' })).toThrowError(/AI_PRICE_OUTPUT_USD_PER_MTOK/);
  });

  it('API-09: recusa NODE_ENV fora de development, test e production', () => {
    expect(() => loadConfig({ NODE_ENV: 'staging' })).toThrowError(/NODE_ENV/);
  });

  it('API-10: em produção exige banco e autenticação', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrowError(
      /DATABASE_URL[\s\S]*BETTER_AUTH_SECRET|BETTER_AUTH_SECRET[\s\S]*DATABASE_URL/,
    );
  });

  it('API-10: em produção recusa BETTER_AUTH_SECRET com menos de 32 caracteres', () => {
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://x',
        BETTER_AUTH_SECRET: 'curto',
        BETTER_AUTH_URL: 'https://api.exemplo.com',
      }),
    ).toThrowError(/BETTER_AUTH_SECRET/);
  });

  it('API-10: em produção aceita a configuração completa', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://x',
      BETTER_AUTH_SECRET: 'x'.repeat(32),
      BETTER_AUTH_URL: 'https://api.exemplo.com',
      TRUST_PROXY: '2',
    });
    expect(config.NODE_ENV).toBe('production');
    expect(config.TRUST_PROXY).toBe(2);
  });

  it('SEG-02: em produção exige TRUST_PROXY explícito (0 vale; a falta é erro)', () => {
    const base = {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://x',
      BETTER_AUTH_SECRET: 'x'.repeat(32),
      BETTER_AUTH_URL: 'https://api.exemplo.com',
    };
    expect(() => loadConfig(base)).toThrowError(/TRUST_PROXY/);
    expect(loadConfig({ ...base, TRUST_PROXY: '0' }).TRUST_PROXY).toBe(0);
  });

  it('API-10: variável vazia (como no .env.example) conta como ausente', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', DATABASE_URL: '' })).toThrowError(/DATABASE_URL/);
  });

  it('RES-03: SUMMARY_MAX_INPUT_CHARS tem padrão de 30.000 e aceita valor próprio', () => {
    expect(loadConfig({}).SUMMARY_MAX_INPUT_CHARS).toBe(30_000);
    expect(loadConfig({ SUMMARY_MAX_INPUT_CHARS: '3000' }).SUMMARY_MAX_INPUT_CHARS).toBe(3000);
    expect(loadConfig({ SUMMARY_MAX_INPUT_CHARS: '' }).SUMMARY_MAX_INPUT_CHARS).toBe(30_000);
  });

  it('RES-03: SUMMARY_MAX_INPUT_CHARS recusa valor que não é inteiro positivo razoável', () => {
    expect(() => loadConfig({ SUMMARY_MAX_INPUT_CHARS: 'abc' })).toThrowError(/SUMMARY_MAX_INPUT_CHARS/);
    expect(() => loadConfig({ SUMMARY_MAX_INPUT_CHARS: '0' })).toThrowError(/SUMMARY_MAX_INPUT_CHARS/);
    expect(() => loadConfig({ SUMMARY_MAX_INPUT_CHARS: '100' })).toThrowError(/SUMMARY_MAX_INPUT_CHARS/);
  });
});

describe('config: tempos limite da IA (TLM-03)', () => {
  it('TLM-03: AI_CALL_TIMEOUT_MS tem padrão de 60.000 e SUMMARY_TIMEOUT_MS de 80.000', () => {
    const config = loadConfig({});
    expect(config.AI_CALL_TIMEOUT_MS).toBe(60_000);
    expect(config.SUMMARY_TIMEOUT_MS).toBe(80_000);
  });

  it('TLM-03: aceita valor próprio a partir de 10.000 e vazio usa o padrão', () => {
    expect(loadConfig({ AI_CALL_TIMEOUT_MS: '10000' }).AI_CALL_TIMEOUT_MS).toBe(10_000);
    expect(loadConfig({ SUMMARY_TIMEOUT_MS: '45000' }).SUMMARY_TIMEOUT_MS).toBe(45_000);
    expect(loadConfig({ AI_CALL_TIMEOUT_MS: '', SUMMARY_TIMEOUT_MS: '' }).AI_CALL_TIMEOUT_MS).toBe(60_000);
  });

  it.each(['AI_CALL_TIMEOUT_MS', 'SUMMARY_TIMEOUT_MS'])('TLM-03: %s recusa prazo abaixo de 10.000 ms', (nome) => {
    expect(() => loadConfig({ [nome]: '9999' })).toThrowError(new RegExp(nome));
    expect(() => loadConfig({ [nome]: '5000' })).toThrowError(/no mínimo 10000/);
    expect(() => loadConfig({ [nome]: '0' })).toThrowError(new RegExp(nome));
    expect(() => loadConfig({ [nome]: '-1' })).toThrowError(new RegExp(nome));
  });

  it.each(['AI_CALL_TIMEOUT_MS', 'SUMMARY_TIMEOUT_MS'])('TLM-03: %s recusa valor que não é inteiro', (nome) => {
    expect(() => loadConfig({ [nome]: 'abc' })).toThrowError(new RegExp(nome));
    expect(() => loadConfig({ [nome]: '60000.5' })).toThrowError(new RegExp(nome));
  });
});

describe('config: transcrição (MAR-03)', () => {
  const producao = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://x',
    BETTER_AUTH_SECRET: 'x'.repeat(32),
    BETTER_AUTH_URL: 'https://api.exemplo.com',
  };

  it('MAU-08: usa groq e whisper-large-v3-turbo como padrão', () => {
    const config = loadConfig({});
    expect(config.STT_PROVIDER).toBe('groq');
    expect(config.STT_MODEL).toBe('whisper-large-v3-turbo');
    expect(config.GROQ_API_KEY).toBeUndefined();
  });

  it('MAU-08: recusa STT_PROVIDER=fake em produção', () => {
    expect(() => loadConfig({ ...producao, STT_PROVIDER: 'fake' })).toThrowError(/STT_PROVIDER/);
  });

  it('MAU-08: aceita STT_PROVIDER=fake fora de produção', () => {
    expect(loadConfig({ STT_PROVIDER: 'fake' }).STT_PROVIDER).toBe('fake');
  });

  it('MAU-08: recusa STT_PROVIDER desconhecido', () => {
    expect(() => loadConfig({ STT_PROVIDER: 'openai' })).toThrowError(/STT_PROVIDER/);
  });
});

describe('AI_MODEL por provedor', () => {
  it('AGE-11: sem AI_MODEL, o padrão é o modelo do provedor escolhido; com AI_MODEL, vale o informado', () => {
    expect(loadConfig({ NODE_ENV: 'test' })).toMatchObject({
      AI_PROVIDER: 'gemini',
      AI_MODEL: 'gemini-3.5-flash-lite',
    });
    expect(loadConfig({ NODE_ENV: 'test', AI_PROVIDER: 'gemini' }).AI_MODEL).toBe('gemini-3.5-flash-lite');
    expect(loadConfig({ NODE_ENV: 'test', AI_PROVIDER: 'groq' }).AI_MODEL).toBe('openai/gpt-oss-120b');
    expect(loadConfig({ NODE_ENV: 'test', AI_PROVIDER: 'groq', AI_MODEL: 'outro-modelo' }).AI_MODEL).toBe(
      'outro-modelo',
    );
    // Variável vazia (o CI entrega "" quando a variável do repositório não existe) vale como não definida.
    expect(loadConfig({ NODE_ENV: 'test', AI_PROVIDER: 'groq', AI_MODEL: '' }).AI_MODEL).toBe('openai/gpt-oss-120b');
  });
});
