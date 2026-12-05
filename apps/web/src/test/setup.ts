import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { criarListaDeMidia } from './matchMedia';

// O jsdom não implementa matchMedia. Por padrão, o sistema simulado usa o tema claro.
window.matchMedia = (consulta: string) => criarListaDeMidia(consulta, false);

afterEach(() => {
  cleanup();
});
