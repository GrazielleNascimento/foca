import { expect, test, type Page } from '@playwright/test';
import { criarContaEEntrar } from './apoio';

async function criarTarefa(page: Page, titulo: string) {
  await page.getByRole('button', { name: /Nova tarefa|Criar primeira tarefa/ }).click();
  await page.getByLabel('Título *').fill(titulo);
  await page.getByLabel(/Prazo.*dia/i).fill('25/12/2026');
  await page.getByLabel(/Prazo.*hora/i).fill('14:30');
  await page.getByRole('button', { name: 'Salvar tarefa' }).click();
  await expect(page.getByRole('heading', { name: titulo })).toBeVisible();
}

test.describe('tela de tarefas', () => {
  test('TTA-02 e TAR-03: lista vazia, criar tarefa e ver na lista com o prazo no fuso do usuário', async ({ page }) => {
    await criarContaEEntrar(page);
    await expect(page.getByText('Você ainda não tem tarefas.')).toBeVisible();

    await criarTarefa(page, 'Estudar derivadas');
    await expect(page.getByText('25/12/2026 14:30')).toBeVisible();
  });

  test('TAR-05: título vazio mostra erro no campo e leva o foco a ele', async ({ page }) => {
    await criarContaEEntrar(page);
    await page.getByRole('button', { name: 'Criar primeira tarefa' }).click();
    await page.getByRole('button', { name: 'Salvar tarefa' }).click();

    await expect(page.getByText('Título é obrigatório')).toBeVisible();
    await expect(page.getByLabel('Título *')).toBeFocused();
  });

  test('TAR-06: mudar o status atualiza a tarefa sem recarregar', async ({ page }) => {
    await criarContaEEntrar(page);
    await criarTarefa(page, 'Ler capítulo 3');

    const status = page.getByRole('listitem').getByRole('combobox');
    await status.selectOption('concluida');
    await expect(status).toHaveValue('concluida');
  });

  test('TTA-04: filtro sem resultado avisa e permite limpar os filtros', async ({ page }) => {
    await criarContaEEntrar(page);
    await criarTarefa(page, 'Resolver lista');

    await page.getByLabel('Filtrar por status').selectOption('concluida');
    await expect(page.getByText('Nenhuma tarefa atende aos filtros.')).toBeVisible();

    await page.getByRole('button', { name: 'Limpar filtros' }).click();
    await expect(page.getByRole('heading', { name: 'Resolver lista' })).toBeVisible();
  });
});
