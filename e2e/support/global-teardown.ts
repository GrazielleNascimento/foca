import { apagarContasDeTeste } from './limpeza';

/** Depois da suíte: não deixa conta de teste no banco. */
export default async function globalTeardown() {
  await apagarContasDeTeste();
}
