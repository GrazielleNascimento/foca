import { z } from 'zod';

export const MENSAGEM_GENERICA = 'Não foi possível concluir a ação. Tente de novo.';

const PREFIXO_API = '/api/v1';

export class ErroApi extends Error {
  readonly mensagem: string;

  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ErroApi';
    this.mensagem = mensagem;
  }
}

const corpoDeErroSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

async function lerJson(resposta: Response): Promise<unknown> {
  try {
    const corpo: unknown = await resposta.json();
    return corpo;
  } catch {
    // Corpo que não é JSON cai na mensagem genérica, sem expor o conteúdo.
    return undefined;
  }
}

interface OpcoesDeRequisicao {
  sinal?: AbortSignal;
  metodo?: 'GET' | 'POST' | 'PATCH';
  /** Enviado como JSON. */
  corpo?: unknown;
}

export async function requisitarApi<E extends z.ZodType>(
  caminho: string,
  esquema: E,
  { sinal, metodo = 'GET', corpo }: OpcoesDeRequisicao = {},
): Promise<z.infer<E>> {
  let resposta: Response;
  try {
    resposta = await fetch(`${PREFIXO_API}${caminho}`, {
      method: metodo,
      credentials: 'include',
      signal: sinal,
      ...(corpo === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }),
    });
  } catch {
    throw new ErroApi(MENSAGEM_GENERICA);
  }

  if (!resposta.ok) {
    const erro = corpoDeErroSchema.safeParse(await lerJson(resposta));
    throw new ErroApi(erro.success ? erro.data.error.message : MENSAGEM_GENERICA);
  }

  const dados: unknown = await resposta.json();
  return esquema.parse(dados) as z.infer<E>;
}
