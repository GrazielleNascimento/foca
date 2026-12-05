import { clienteDeAuth } from '../services/clienteDeAuth';

/**
 * `sessao` é `null` sem sessão. `falhou` é verdadeiro quando a checagem da sessão deu erro
 * (rede ou servidor): nesse caso não dá para dizer que a pessoa está deslogada.
 * Não use `clienteDeAuth` direto nas telas.
 */
export function useSessao() {
  const { data, isPending, error, refetch } = clienteDeAuth.useSession();
  return {
    sessao: data,
    carregando: isPending,
    falhou: error !== null && !data,
    tentarNovamente: () => {
      void refetch();
    },
  };
}
