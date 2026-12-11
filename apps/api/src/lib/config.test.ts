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
    });
    expect(config.NODE_ENV).toBe('production');
  });

  it('API-10: variável vazia (como no .env.example) conta como ausente', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', DATABASE_URL: '' })).toThrowError(/DATABASE_URL/);
  });
});
