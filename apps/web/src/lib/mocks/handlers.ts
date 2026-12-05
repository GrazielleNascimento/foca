import type { HttpHandler } from 'msw';

/**
 * Respostas simuladas da API para rodar o front sem o back.
 * Cada tela que consome um endpoint acrescenta o handler dele aqui, com o mesmo formato
 * do contrato em specs/ (inclusive o erro padrão { error: { code, message } }).
 */
export const handlers: HttpHandler[] = [];
