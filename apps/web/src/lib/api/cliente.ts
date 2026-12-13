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

/** Faz a requisição e devolve a resposta de sucesso; erro de rede ou da API vira ErroApi. */
async function chamarApi(caminho: string, { sinal, metodo = 'GET', corpo }: OpcoesDeRequisicao): Promise<Response> {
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
  return resposta;
}

export async function requisitarApi<E extends z.ZodType>(
  caminho: string,
  esquema: E,
  opcoes: OpcoesDeRequisicao = {},
): Promise<z.infer<E>> {
  const resposta = await chamarApi(caminho, opcoes);
  const dados: unknown = await resposta.json();
  return esquema.parse(dados) as z.infer<E>;
}

/** Baixa um arquivo da API (ex.: o WAV da voz natural), com os mesmos erros de `requisitarApi`. */
export async function baixarDaApi(caminho: string, opcoes: Pick<OpcoesDeRequisicao, 'sinal'> = {}): Promise<Blob> {
  const resposta = await chamarApi(caminho, opcoes);
  try {
    return await resposta.blob();
  } catch {
    throw new ErroApi(MENSAGEM_GENERICA);
  }
}
