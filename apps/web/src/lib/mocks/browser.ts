import { setupWorker } from 'msw/browser';
import { handlers } from './handlers';

const trabalhador = setupWorker(...handlers);

/**
 * Liga o mock quando VITE_USAR_MOCK=true (ver apps/web/.env.example).
 * Requisições sem handler seguem para a rede normalmente.
 */
export async function iniciarMockDaApi(): Promise<void> {
  if (import.meta.env.VITE_USAR_MOCK !== 'true') {
    return;
  }
  await trabalhador.start({ onUnhandledRequest: 'bypass' });
}
