import { expect, test, type Page } from '@playwright/test';
import { criarContaEEntrar } from './apoio';

/** Grava materiais no mock da pessoa logada e recarrega; a sessão do mock continua no localStorage. */
async function semearMateriais(page: Page, titulos: string[]) {
  await page.evaluate((lista) => {
    const email = localStorage.getItem('foca-mock-sessao') ?? '';
    const contas = JSON.parse(localStorage.getItem('foca-mock-contas') ?? '{}') as Record<string, { id: string }>;
    const id = contas[email]?.id ?? '';
    const materiais = lista.map((titulo, i) => ({
      id: `material-e2e-${String(i)}`,
      tipo: 'texto',
      titulo,
      subjectId: null,
      criadoEm: `2026-12-1${String(i)}T15:00:00.000Z`,
    }));
    localStorage.setItem(`foca-mock-materiais:${id}`, JSON.stringify({ materiais, resumos: [] }));
  }, titulos);
  await page.reload();
}

async function abrirMateriais(page: Page) {
  await page.getByRole('button', { name: 'Materiais' }).click();
  await expect(page.getByRole('heading', { name: 'Materiais', level: 1 })).toBeVisible();
}

test.describe('botão Resumir', () => {
  test('RSF-05, RSF-06 e RSF-07: resumir, resumir de novo e ver o último resumo depois de recarregar', async ({
    page,
  }) => {
    await criarContaEEntrar(page);
    await abrirMateriais(page);

    await expect(page.getByRole('heading', { name: 'Normalização em bancos de dados' })).toBeVisible();
    await page.getByRole('radio', { name: 'Curto' }).first().check();
    await page.getByRole('button', { name: 'Resumir Normalização em bancos de dados' }).click();

    await expect(
      page.getByRole('heading', { name: 'Resumo: Normalização em bancos de dados', level: 3 }),
    ).toBeVisible();
    await expect(page.getByText('Pontos-chave')).toBeVisible();
    await expect(page.getByText('Perguntas de revisão')).toBeVisible();

    await page.getByRole('button', { name: 'Resumir de novo Normalização em bancos de dados' }).click();
    await expect(
      page.getByRole('heading', { name: 'Resumo: Normalização em bancos de dados', level: 3 }),
    ).toBeVisible();

    // Recarrega: o último resumo é oferecido, e o conteúdo só vem ao apertar "Ver resumo".
    await page.reload();
    await abrirMateriais(page);
    await expect(page.getByRole('heading', { name: 'Resumo: Normalização em bancos de dados', level: 3 })).toHaveCount(
      0,
    );
    await page.getByRole('button', { name: 'Ver resumo de Normalização em bancos de dados' }).click();
    await expect(
      page.getByRole('heading', { name: 'Resumo: Normalização em bancos de dados', level: 3 }),
    ).toBeVisible();
  });

  test('RSF-08: limite diário e excesso de requisições mostram a mensagem da API', async ({ page }) => {
    await criarContaEEntrar(page);
    await semearMateriais(page, ['Aula no limite diário', 'Aula com muitas requisições']);
    await abrirMateriais(page);

    await page.getByRole('button', { name: 'Resumir Aula no limite diário' }).click();
    await expect(page.getByRole('alert')).toContainText('Você atingiu o limite diário de resumos.');

    await page.getByRole('button', { name: 'Resumir Aula com muitas requisições' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Muitas requisições.' })).toBeVisible();
  });

  test('RSF-09: IA fora do ar mostra a mensagem da API e mantém o botão ativo', async ({ page }) => {
    await criarContaEEntrar(page);
    await semearMateriais(page, ['Aula com IA fora do ar']);
    await abrirMateriais(page);

    await page.getByRole('button', { name: 'Resumir Aula com IA fora do ar' }).click();
    await expect(page.getByRole('alert')).toContainText('A IA está indisponível no momento.');
    await expect(page.getByRole('button', { name: 'Resumir Aula com IA fora do ar' })).toBeEnabled();
  });

  test('RSF-03: sem materiais, mostra a frase curta e nenhum botão Resumir', async ({ page }) => {
    await criarContaEEntrar(page);
    await semearMateriais(page, []);
    await abrirMateriais(page);

    await expect(page.getByText('Você ainda não tem materiais.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Resumir/ })).toHaveCount(0);
  });
});
