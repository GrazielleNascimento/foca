import { randomUUID } from 'node:crypto';
import { expect, test as base, type Page } from '@playwright/test';
import { DOMINIO_EMAIL, PREFIXO_EMAIL, URL_WEB } from './ambiente';

export interface Usuario {
  nome: string;
  email: string;
  senha: string;
}

/**
 * Dados de uma pessoa nova, com e-mail único no formato e2e-*@exemplo.test (é o que a limpeza apaga).
 * Só gera os dados: a conta passa a existir quando alguém se cadastra (pela tela ou por `loginAs`).
 */
export function novoUsuario(rotulo = 'pessoa'): Usuario {
  const id = randomUUID().slice(0, 8);
  return {
    nome: `E2E ${rotulo}`,
    email: `${PREFIXO_EMAIL}${rotulo}-${id}${DOMINIO_EMAIL}`,
    senha: 'senha-e2e-segura-1',
  };
}

// O Better Auth confere a origem de requisições com cookie; o navegador a envia sozinho, a API de teste não.
const cabecalhos = { Origin: URL_WEB };

/**
 * Deixa a página logada sem passar pela tela, chamando a API real (o cookie vai para o contexto do navegador).
 * - Sem `usuario`: cria uma conta nova (o cadastro já abre a sessão) e a devolve.
 * - Com `usuario` que já existe: faz o login dele.
 * Depois, `page.goto('/')` já abre a aplicação logada.
 */
export async function loginAs(page: Page, usuario?: Usuario): Promise<Usuario> {
  if (usuario) {
    const resposta = await page.request.post('/api/v1/auth/sign-in/email', {
      headers: cabecalhos,
      data: { email: usuario.email, password: usuario.senha },
    });
    expect(resposta.ok(), `login de ${usuario.email} deveria dar certo (status ${resposta.status()})`).toBe(true);
    return usuario;
  }

  const criado = novoUsuario();
  const resposta = await page.request.post('/api/v1/auth/sign-up/email', {
    headers: cabecalhos,
    data: { name: criado.nome, email: criado.email, password: criado.senha },
  });
  expect(resposta.ok(), `cadastro de ${criado.email} deveria dar certo (status ${resposta.status()})`).toBe(true);
  return criado;
}

interface Fixtures {
  /** Dados de uma pessoa nova que ainda não tem conta. */
  usuario: Usuario;
  /** Versão de `loginAs` já ligada à página do teste. */
  logar: (usuario?: Usuario) => Promise<Usuario>;
}

/** `test` com as fixtures do projeto. Todo e2e importa daqui, não direto do Playwright. */
export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern -- o Playwright exige o objeto de dependências, mesmo vazio
  usuario: async ({}, use) => {
    await use(novoUsuario());
  },
  logar: async ({ page }, use) => {
    await use((usuario) => loginAs(page, usuario));
  },
});

export { expect };
