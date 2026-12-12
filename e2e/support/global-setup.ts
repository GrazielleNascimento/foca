import { apagarContasDeTeste } from './limpeza';

/** Antes da suíte: remove sobras de uma execução anterior que tenha sido interrompida. */
export default async function globalSetup() {
  await apagarContasDeTeste();
}
