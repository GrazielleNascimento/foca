import pg from 'pg';
import { PADRAO_SQL_EMAIL, urlDoBancoDeTeste } from './ambiente';

/**
 * Apaga as contas criadas pelos e2e (e-mail e2e-*@exemplo.test). As chaves estrangeiras têm exclusão em
 * cascata (DB-11), então sessões, contas e todos os dados dessas pessoas saem junto. Nada mais é tocado.
 * Devolve quantas contas foram apagadas.
 */
export async function apagarContasDeTeste(): Promise<number> {
  const cliente = new pg.Client({ connectionString: urlDoBancoDeTeste() });
  await cliente.connect();
  try {
    const resultado = await cliente.query('DELETE FROM "User" WHERE email LIKE $1', [PADRAO_SQL_EMAIL]);
    return resultado.rowCount ?? 0;
  } finally {
    await cliente.end();
  }
}
