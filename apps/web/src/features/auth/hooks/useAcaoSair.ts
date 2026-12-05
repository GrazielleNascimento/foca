import { createContext, useContext } from 'react';

/** Quem protege a aplicação (PortaoDeSessao) oferece o "sair"; a casca mostra o botão se ele existir. */
export const ContextoAcaoSair = createContext<(() => void) | undefined>(undefined);

export function useAcaoSair() {
  return useContext(ContextoAcaoSair);
}
