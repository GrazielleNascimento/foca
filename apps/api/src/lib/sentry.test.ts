import type { ErrorEvent } from '@sentry/node';
import { describe, expect, it } from 'vitest';
import { iniciarSentry, limparEvento } from './sentry.js';

describe('Sentry sem dados pessoais', () => {
  it('SEN-01: o evento sai sem usuário, cookies, cabeçalhos, corpo, consulta e IP', () => {
    const evento = {
      type: undefined,
      user: { id: 'u1', email: 'ana@example.com', ip_address: '1.2.3.4' },
      server_name: 'maquina',
      request: {
        method: 'POST',
        url: 'https://api.example/api/v1/materials?q=segredo',
        headers: { cookie: 'session=abc' },
        cookies: { session: 'abc' },
        data: { texto: 'conteúdo do estudo' },
        query_string: 'q=segredo',
      },
    } as unknown as ErrorEvent;

    const limpo = limparEvento(evento);
    expect(limpo.user).toBeUndefined();
    expect(limpo.server_name).toBeUndefined();
    expect(limpo.request).toEqual({ method: 'POST', url: 'https://api.example/api/v1/materials' });
    expect(JSON.stringify(limpo)).not.toMatch(/ana@example|session=|segredo|conteúdo do estudo|1\.2\.3\.4/);
  });

  it('SEN-02: sem SENTRY_DSN o envio fica desligado', () => {
    expect(iniciarSentry({ SENTRY_DSN: undefined, NODE_ENV: 'development' })).toBe(false);
  });
});
