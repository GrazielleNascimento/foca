import { expect, test } from '@playwright/test';
import { urlDoBancoDeTeste } from '../support/ambiente';

// Não abrem o navegador: testam só a função que protege o banco antes de qualquer servidor subir.

test.describe('trava do banco de teste', () => {
  test('E2E-03: sem E2E_DATABASE_URL recusa e explica como criar o banco', () => {
    expect(() => urlDoBancoDeTeste({})).toThrow(/Defina E2E_DATABASE_URL/);
  });

  test('E2E-03: banco local é aceito, mesmo com o nome padrão do Postgres', () => {
    const url = 'postgresql://postgres:postgres@localhost:5433/postgres';
    expect(urlDoBancoDeTeste({ E2E_DATABASE_URL: url })).toBe(url);
  });

  test('E2E-03: banco remoto só passa se o nome do banco indicar teste', () => {
    const remotoDeTeste = 'postgresql://u:p@ep-abc.neon.tech/estudos_e2e';
    expect(urlDoBancoDeTeste({ E2E_DATABASE_URL: remotoDeTeste })).toBe(remotoDeTeste);

    expect(() => urlDoBancoDeTeste({ E2E_DATABASE_URL: 'postgresql://u:p@ep-abc.neon.tech/neondb' })).toThrow(
      /banco remoto/,
    );
  });

  test('E2E-03: banco remoto igual ao DATABASE_URL de desenvolvimento é recusado', () => {
    const url = 'postgresql://u:p@ep-abc.neon.tech/estudos_test';
    expect(() => urlDoBancoDeTeste({ E2E_DATABASE_URL: url, DATABASE_URL: url })).toThrow(/igual à DATABASE_URL/);
  });

  test('E2E-03: a confirmação explícita libera um banco remoto sem nome de teste', () => {
    const url = 'postgresql://u:p@ep-abc.neon.tech/neondb';
    expect(urlDoBancoDeTeste({ E2E_DATABASE_URL: url, E2E_BANCO_REMOTO_CONFIRMADO: 'sim' })).toBe(url);
  });

  test('E2E-03: valor que não é URL é recusado sem imprimir o valor', () => {
    expect(() => urlDoBancoDeTeste({ E2E_DATABASE_URL: 'senha-vazada-aqui' })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('senha-vazada-aqui') }),
    );
  });
});
