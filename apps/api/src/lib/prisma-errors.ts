/**
 * Confere o código de um erro conhecido do Prisma (P2002 índice único violado, P2025 registro não
 * encontrado). Checado pelo código porque o instanceof do erro do Prisma não bateu com o adaptador do pg nos testes.
 */
export const temCodigoPrisma = (erro: unknown, codigo: 'P2002' | 'P2025'): boolean =>
  (erro as { code?: unknown } | null)?.code === codigo;
