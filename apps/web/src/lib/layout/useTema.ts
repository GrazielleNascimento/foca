import { useLayoutEffect, useState } from 'react';

const CONSULTA_ESCURO = '(prefers-color-scheme: dark)';

/**
 * Começa no tema que o sistema operacional indica e alterna a classe `dark` no html.
 * useLayoutEffect aplica a classe antes da primeira pintura, sem piscar o tema errado.
 */
export function useTema() {
  const [escuro, setEscuro] = useState(() => window.matchMedia(CONSULTA_ESCURO).matches);

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', escuro);
  }, [escuro]);

  function alternar() {
    setEscuro((atual) => !atual);
  }

  return { escuro, alternar };
}
