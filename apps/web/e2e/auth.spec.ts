import { expect, test } from '@playwright/test';
import { criarContaEEntrar } from './apoio';

test('AUT-02: sem sessão a aplicação mostra o login e não mostra as abas', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tarefas', level: 1 })).toHaveCount(0);
});

test('TAR-01: cadastrar com e-mail e senha válidos cria a conta e abre a lista de tarefas', async ({ page }) => {
  await criarContaEEntrar(page);

  await expect(page.getByRole('heading', { name: 'Tarefas', level: 1 })).toBeVisible();
});

test('AUT-04: Sair volta para o login e a sessão não volta ao recarregar', async ({ page }) => {
  await criarContaEEntrar(page);

  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
});

test('AUT-01: formulário de cadastro vazio mostra a mensagem junto do campo', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.getByRole('button', { name: 'Criar conta' }).click();

  await expect(page.getByLabel('E-mail')).toHaveAccessibleDescription('Informe o e-mail.');
  await expect(page.getByLabel('E-mail')).toBeFocused();
});
