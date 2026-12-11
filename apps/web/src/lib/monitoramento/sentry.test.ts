import type { ErrorEvent } from '@sentry/react';
import { describe, expect, it } from 'vitest';
import { iniciarSentry, limparEvento } from './sentry';

describe('Sentry sem dados pessoais', () => {
  it('SEN-03: o evento sai sem usuário, cookies, cabeçalhos e parâmetros da URL', () => {
    const evento = {
      user: { id: 'u1', email: 'ana@example.com' },
      request: {
        url: 'https://foca.example/materiais?busca=segredo#trecho',
        headers: { cookie: 'session=abc' },
        cookies: { session: 'abc' },
      },
    } as unknown as ErrorEvent;

    const limpo = limparEvento(evento);
    expect(limpo.user).toBeUndefined();
    expect(limpo.request).toEqual({ url: 'https://foca.example/materiais' });
    expect(JSON.stringify(limpo)).not.toMatch(/ana@example|session=|segredo/);
  });

  it('SEN-04: sem VITE_SENTRY_DSN o envio fica desligado', () => {
    expect(iniciarSentry(undefined, 'production')).toBe(false);
    expect(iniciarSentry('', 'production')).toBe(false);
  });
});
