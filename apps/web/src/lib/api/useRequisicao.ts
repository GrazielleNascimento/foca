import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { ErroApi, MENSAGEM_GENERICA } from './cliente';

const TEMPO_LIMITE_MS = 90_000;
const MENSAGEM_TEMPO_ESGOTADO = 'O servidor demorou para responder. Tente de novo.';

export type EstadoRequisicao<T> =
  | { status: 'carregando' }
  | { status: 'sucesso'; dados: T }
  | { status: 'erro'; mensagem: string };

function mensagemDe(erro: unknown): string {
  return erro instanceof ErroApi ? erro.mensagem : MENSAGEM_GENERICA;
}

/** Roda a requisição e rejeita com a mensagem de tempo esgotado se passar de 90 segundos. */
function executarComLimite<T>(
  executar: (sinal: AbortSignal) => Promise<T>,
  sinalExterno: AbortSignal,
): Promise<T> {
  const controle = new AbortController();

  return new Promise<T>((resolver, rejeitar) => {
    const limite = setTimeout(() => {
      controle.abort();
      rejeitar(new ErroApi(MENSAGEM_TEMPO_ESGOTADO));
    }, TEMPO_LIMITE_MS);

    // Se a consulta for descartada ou refeita antes do fim, cancela o timer e a requisição.
    sinalExterno.addEventListener(
      'abort',
      () => {
        clearTimeout(limite);
        controle.abort();
      },
      { once: true },
    );

    executar(controle.signal).then(
      (dados) => {
        clearTimeout(limite);
        resolver(dados);
      },
      (erro: unknown) => {
        clearTimeout(limite);
        rejeitar(erro instanceof Error ? erro : new ErroApi(MENSAGEM_GENERICA));
      },
    );
  });
}

/**
 * `executar` deve ter identidade estável (função de módulo ou useCallback).
 * Os estados de tela ficam aqui; o cache e a repetição vêm do TanStack Query.
 * Passe `chave` quando outra parte da tela precisar atualizar o cache (ex.: depois de salvar).
 */
export function useRequisicao<T>(executar: (sinal: AbortSignal) => Promise<T>, chave?: readonly unknown[]) {
  const id = useId();

  const consulta = useQuery({
    queryKey: chave ?? ['requisicao', id],
    queryFn: ({ signal }) => executarComLimite(executar, signal),
    // Sem repetição automática: o erro precisa aparecer no tempo certo, e quem repete é a pessoa.
    retry: false,
  });

  const estado: EstadoRequisicao<T> = consulta.isSuccess
    ? { status: 'sucesso', dados: consulta.data }
    : consulta.isError && !consulta.isFetching
      ? { status: 'erro', mensagem: mensagemDe(consulta.error) }
      : { status: 'carregando' };

  function tentarNovamente() {
    void consulta.refetch();
  }

  return { estado, tentarNovamente };
}
