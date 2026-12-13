import type { Page } from '@playwright/test';
import { expect, test } from '../support/fixtures';

async function criarTarefa(page: Page, titulo: string) {
  await page.getByRole('button', { name: /Nova tarefa|Criar primeira tarefa/ }).click();
  await page.getByLabel('Título *').fill(titulo);
  await page.getByLabel(/Prazo.*dia/i).fill('25/12/2026');
  await page.getByLabel(/Prazo.*hora/i).fill('14:30');
  await page.getByRole('button', { name: 'Salvar tarefa' }).click();
  await expect(page.getByRole('heading', { name: titulo })).toBeVisible();
}

test.describe('tarefas com a API real', () => {
  test.beforeEach(async ({ page, logar }) => {
    await logar();
    await page.goto('/');
    await expect(page.getByText('Você ainda não tem tarefas.')).toBeVisible();
  });

  test('TAR-03: criar uma tarefa salva na API e mostra na lista, com o prazo no fuso do usuário', async ({ page }) => {
    await criarTarefa(page, 'Estudar derivadas');
    await expect(page.getByText('25/12/2026 14:30')).toBeVisible();

    // Salvou de verdade: continua lá depois de recarregar, e a API guardou em UTC (14:30 em São Paulo = 17:30 UTC).
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Estudar derivadas' })).toBeVisible();
    const tarefas = (await (await page.request.get('/api/v1/tasks')).json()) as { titulo: string; prazo: string }[];
    expect(tarefas).toEqual([
      expect.objectContaining({ titulo: 'Estudar derivadas', prazo: '2026-12-25T17:30:00.000Z' }),
    ]);
  });

  test('TAR-05: título vazio mostra o erro no campo, leva o foco a ele e não cria a tarefa', async ({ page }) => {
    await page.getByRole('button', { name: 'Criar primeira tarefa' }).click();
    await page.getByRole('button', { name: 'Salvar tarefa' }).click();

    await expect(page.getByText('Título é obrigatório')).toBeVisible();
    await expect(page.getByLabel('Título *')).toBeFocused();
    expect(await (await page.request.get('/api/v1/tasks')).json()).toEqual([]);
  });

  test('TAR-06: mudar o status salva na API e atualiza a lista sem recarregar a página', async ({ page }) => {
    await criarTarefa(page, 'Ler capítulo 3');
    // Marca a página: se ela recarregar, a marca some.
    await page.evaluate(() => {
      (window as unknown as { semRecarregar: boolean }).semRecarregar = true;
    });

    const status = page.getByRole('listitem').getByRole('combobox');
    const salvou = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/api/v1/tasks/'));
    await status.selectOption('concluida');
    expect((await salvou).status()).toBe(200);

    await expect(status).toHaveValue('concluida');
    expect(await page.evaluate(() => (window as unknown as { semRecarregar?: boolean }).semRecarregar)).toBe(true);
    await page.reload();
    await expect(page.getByRole('listitem').getByRole('combobox')).toHaveValue('concluida');
  });
});
