import type { Page } from '@playwright/test';
import { expect, test } from '../support/fixtures';

/**
 * O Chromium headless não muda a visibilidade da aba quando outra aba vem para a frente,
 * então a saída da aba é simulada como o navegador faz: muda `visibilityState` e dispara `visibilitychange`.
 * Todo o resto (tela, API e banco) é real.
 */
async function mudarVisibilidade(page: Page, estado: 'hidden' | 'visible') {
  await page.evaluate((valor) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => valor });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => valor === 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, estado);
}

interface SessaoDeFoco {
  id: string;
  iniciadaEm: string;
  encerradaEm: string | null;
  segundosEfetivos: number;
  distracoes: number;
}

test.describe('timer de foco com a API real', () => {
  test.beforeEach(async ({ page, logar }) => {
    await logar();
    await page.goto('/');
    await page.getByRole('button', { name: 'Foco' }).click();
    await expect(page.getByText('Pronto para começar')).toBeVisible();
  });

  async function iniciar(page: Page): Promise<SessaoDeFoco> {
    const inicio = page.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url().endsWith('/api/v1/focus-sessions'),
    );
    await page.getByRole('button', { name: 'Iniciar' }).click();
    const resposta = await inicio;
    expect(resposta.status()).toBe(201);
    await expect(page.getByText('Focando')).toBeVisible();
    return (await resposta.json()) as SessaoDeFoco;
  }

  test('FOC-01: iniciar começa a contagem e registra o início na API', async ({ page }) => {
    const sessao = await iniciar(page);

    const registrada = (await (await page.request.get(`/api/v1/focus-sessions/${sessao.id}`)).json()) as SessaoDeFoco;
    expect(registrada.encerradaEm).toBeNull();
    expect(Math.abs(Date.parse(registrada.iniciadaEm) - Date.now())).toBeLessThan(60_000);

    const timer = page.getByRole('timer', { name: 'Tempo de foco' });
    await expect(timer).not.toHaveText('00:00', { timeout: 5_000 });
  });

  test('FOC-02: aba oculta pausa o timer e conta uma distração', async ({ page }) => {
    await iniciar(page);
    const timer = page.getByRole('timer', { name: 'Tempo de foco' });
    await expect(timer).toHaveText('00:01', { timeout: 5_000 });

    await mudarVisibilidade(page, 'hidden');
    const parado = await timer.textContent();
    // Fora da aba o tempo não anda.
    await page.waitForTimeout(2_500);
    await expect(timer).toHaveText(parado ?? '');
    await mudarVisibilidade(page, 'visible');

    await expect(page.getByText('Pausado')).toBeVisible();
    await expect(page.getByText(/Distrações:/)).toHaveText('Distrações: 1');
  });

  test('FOC-03: ao voltar à aba, mostra o aviso e permite retomar; a sessão salva o tempo efetivo e a distração', async ({
    page,
  }) => {
    const sessao = await iniciar(page);
    const timer = page.getByRole('timer', { name: 'Tempo de foco' });
    await expect(timer).toHaveText('00:02', { timeout: 5_000 });
    await mudarVisibilidade(page, 'hidden');
    await page.waitForTimeout(3_000);
    await mudarVisibilidade(page, 'visible');

    const aviso = page.getByRole('alert');
    await expect(aviso).toContainText('Você saiu da aba');
    await aviso.getByRole('button', { name: 'Retomar' }).click();
    await expect(aviso).toBeHidden();
    await expect(page.getByText('Focando')).toBeVisible();
    await expect(timer).toHaveText('00:04', { timeout: 5_000 });

    await page.getByRole('button', { name: 'Encerrar' }).click();
    await expect(page.getByText(/Sessão salva: \d+ segundos de foco e 1 distração\./)).toBeVisible();

    const salva = (await (await page.request.get(`/api/v1/focus-sessions/${sessao.id}`)).json()) as SessaoDeFoco;
    expect(salva.encerradaEm).not.toBeNull();
    expect(salva.distracoes).toBe(1);
    // Os 3 segundos fora da aba não contam: o efetivo fica abaixo do tempo decorrido.
    const decorrido = (Date.parse(salva.encerradaEm ?? '') - Date.parse(salva.iniciadaEm)) / 1000;
    expect(salva.segundosEfetivos).toBeGreaterThanOrEqual(4);
    expect(salva.segundosEfetivos).toBeLessThanOrEqual(decorrido - 2);
  });
});
