import { AiUnavailableError } from './errors.js';

/**
 * Descreve a causa de uma falha da IA para o log SEM texto do material e SEM segredo (TLM-07, TLM-08).
 * A `message` de um erro não vai ao log por padrão: a de um SyntaxError traz um trecho da resposta do modelo
 * (que vem do material) e a de um erro de rede pode trazer a URL. Só entram classe, status, códigos e, para erro
 * da API do Gemini (cujo corpo é JSON do próprio Google), a mensagem do provedor já sem segredos.
 */
export type TipoDeFalha = 'timeout' | 'cancelado' | 'schema' | 'provedor' | 'rede' | 'desconhecido';

export interface CausaDescrita {
  tipo: TipoDeFalha;
  classe: string;
  status?: number;
  statusDoProvedor?: string;
  codigo?: string;
  /** Só `caminho:código` de cada problema do schema (sem os valores recebidos). */
  campos?: string[];
  mensagemDoProvedor?: string;
}

const PADROES_DE_SEGREDO = [
  /AIza[\w-]{20,}/g,
  /\b(?:api[_-]?key|key|token|secret)=[^\s&"']+/gi,
  /Bearer\s+[\w.~+/=-]+/gi,
];
const MENOR_SEGREDO = 6;
const MAX_MENSAGEM = 300;
const MAX_PROFUNDIDADE = 6;

/** Todas as formas em que o valor de um segredo pode aparecer num texto: cru, URL, JSON e base64. */
function variantesDe(segredo: string): string[] {
  const variantes = new Set([
    segredo,
    encodeURIComponent(segredo),
    JSON.stringify(segredo).slice(1, -1),
    Buffer.from(segredo).toString('base64'),
    Buffer.from(segredo).toString('base64url'),
  ]);
  return [...variantes].filter((v) => v.length >= MENOR_SEGREDO);
}

/**
 * Troca por `[removido]` o valor de cada segredo configurado (qualquer formato de chave, não só o padrão do
 * Google) e, além disso, os padrões conhecidos de chave, token e cabeçalho de autorização.
 */
export function redigir(texto: string, segredos: readonly (string | undefined)[] = []): string {
  let saida = texto;
  for (const segredo of segredos) {
    if (!segredo || segredo.length < MENOR_SEGREDO) continue;
    for (const variante of variantesDe(segredo)) saida = saida.split(variante).join('[removido]');
  }
  for (const padrao of PADROES_DE_SEGREDO) saida = saida.replace(padrao, '[removido]');
  return saida;
}

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

/** Erro "embrulhado" (AiUnavailableError dentro de AiUnavailableError, como na 2ª tentativa do resumo): vai à causa. */
function desembrulhar(causa: unknown): unknown {
  let atual = causa;
  for (let i = 0; i < MAX_PROFUNDIDADE; i++) {
    if (atual instanceof AiUnavailableError && atual.cause !== undefined) atual = atual.cause;
    else break;
  }
  return atual;
}

const CODIGO_DE_REDE = /^[A-Z][A-Z0-9_]{2,40}$/;

function codigoDeRede(causa: Record<string, unknown>): string | undefined {
  for (const candidato of [causa.code, ehObjeto(causa.cause) ? causa.cause.code : undefined]) {
    if (typeof candidato === 'string' && CODIGO_DE_REDE.test(candidato)) return candidato;
  }
  return undefined;
}

/** O corpo de erro da API do Gemini é `{"error":{"code":503,"message":"...","status":"UNAVAILABLE"}}`. */
function lerErroDoProvedor(mensagem: unknown): { mensagem?: string; status?: string } {
  if (typeof mensagem !== 'string') return {};
  try {
    const corpo: unknown = JSON.parse(mensagem);
    const erro = ehObjeto(corpo) && ehObjeto(corpo.error) ? corpo.error : undefined;
    if (!erro) return {};
    return {
      ...(typeof erro.message === 'string' ? { mensagem: erro.message } : {}),
      ...(typeof erro.status === 'string' ? { status: erro.status } : {}),
    };
  } catch {
    return {};
  }
}

export function descreverCausa(causa: unknown, segredos: readonly (string | undefined)[] = []): CausaDescrita {
  const alvo = desembrulhar(causa);
  const limpo = (texto: string) => redigir(texto, segredos);
  const classe = limpo(ehObjeto(alvo) ? alvo.constructor.name || 'Object' : typeof alvo);

  if (!ehObjeto(alvo)) return { tipo: 'desconhecido', classe };

  const nome = typeof alvo.name === 'string' ? alvo.name : '';
  if (nome === 'TimeoutError') return { tipo: 'timeout', classe };
  if (nome === 'AbortError') return { tipo: 'cancelado', classe };
  if (alvo instanceof SyntaxError) return { tipo: 'schema', classe };

  if (nome === 'ZodError' && Array.isArray(alvo.issues)) {
    const campos = alvo.issues
      .filter(ehObjeto)
      .map((i) => `${Array.isArray(i.path) ? i.path.join('.') : ''}:${typeof i.code === 'string' ? i.code : '?'}`);
    return { tipo: 'schema', classe, campos: [...new Set(campos)].slice(0, 10).map(limpo) };
  }

  if (typeof alvo.status === 'number') {
    const { mensagem, status } = lerErroDoProvedor(alvo.message);
    return {
      tipo: 'provedor',
      classe,
      status: alvo.status,
      ...(status ? { statusDoProvedor: limpo(status) } : {}),
      ...(mensagem ? { mensagemDoProvedor: limpo(mensagem).slice(0, MAX_MENSAGEM) } : {}),
    };
  }

  const codigo = codigoDeRede(alvo);
  if (codigo) return { tipo: 'rede', classe, codigo: limpo(codigo) };
  if (nome === 'TypeError' && alvo.message === 'fetch failed') return { tipo: 'rede', classe };

  return { tipo: 'desconhecido', classe };
}
