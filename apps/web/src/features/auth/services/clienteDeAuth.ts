import { createAuthClient } from 'better-auth/react';

/**
 * Único ponto que cria o cliente do Better Auth. As telas usam `useSessao` e `acesso.ts`,
 * não este objeto. As rotas ficam em /api/v1/auth/* (docs/arquitetura.md).
 */
export const clienteDeAuth = createAuthClient({
  baseURL: window.location.origin,
  basePath: '/api/v1/auth',
  fetchOptions: {
    // Lê o `fetch` global a cada chamada, e não só quando o cliente é criado. Assim o mock (MSW)
    // e os testes que trocam o `fetch` continuam valendo.
    customFetchImpl: (entrada, inicio) => fetch(entrada, inicio),
  },
});
