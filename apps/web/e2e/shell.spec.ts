import { expect, test } from '@playwright/test';
import { criarContaEEntrar } from './apoio';

test.describe('casca navegável no desktop', () => {
  test('FRO-08: a tecla Tab passa pelas cinco abas na ordem visual', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await criarContaEEntrar(page);

    const focados: string[] = [];
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      focados.push((await page.evaluate(() => document.activeElement?.textContent ?? '')).trim());
    }

    expect(focados).toEqual(['Tarefas', 'Foco', 'Materiais', 'Planejar', 'Conteúdos']);
  });
});

test.describe('casca navegável em viewport de 360 pixels', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('FRO-09: recolhe as abas em um botão de menu e não tem rolagem horizontal', async ({ page }) => {
    await criarContaEEntrar(page);

    const botaoMenu = page.getByRole('button', { name: 'Abrir menu' });
    await expect(botaoMenu).toBeVisible();
    await expect(page.getByRole('button', { name: 'Foco' })).toBeHidden();

    await botaoMenu.click();
    await expect(page.getByRole('button', { name: 'Foco' })).toBeVisible();

    const larguraRolagem = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(larguraRolagem).toBeLessThanOrEqual(360);
  });
});
