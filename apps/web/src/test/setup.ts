import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { criarListaDeMidia } from './matchMedia';

// Node 25 ou mais novo define um `localStorage` global que vale `undefined` sem a opção --localstorage-file,
// e ele esconde o do jsdom. Nesse caso (ou se faltar o storage), usa um storage em memória.
function criarStorageEmMemoria(): Storage {
  const itens = new Map<string, string>();
  return {
    get length() {
      return itens.size;
    },
    clear: () => {
      itens.clear();
    },
    getItem: (chave) => itens.get(chave) ?? null,
    key: (indice) => [...itens.keys()][indice] ?? null,
    removeItem: (chave) => {
      itens.delete(chave);
    },
    setItem: (chave, valor) => {
      itens.set(chave, valor);
    },
  };
}

// O tipo diz que `localStorage` sempre existe, mas no Node 25 ou mais novo ele pode ser `undefined`.
const storageGlobal = (globalThis as { localStorage?: Storage }).localStorage;
if (typeof storageGlobal?.clear !== 'function') {
  Object.defineProperty(globalThis, 'localStorage', {
    value: criarStorageEmMemoria(),
    configurable: true,
    writable: true,
  });
}

// O jsdom não implementa matchMedia. Por padrão, o sistema simulado usa o tema claro.
window.matchMedia = (consulta: string) => criarListaDeMidia(consulta, false);

afterEach(() => {
  cleanup();
});
