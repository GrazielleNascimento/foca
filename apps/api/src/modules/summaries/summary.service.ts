import { AiUnavailableError, NotFoundError, ValidationError } from '../../lib/errors.js';
import type { Logger } from '../../lib/logger.js';
import { descreverCausa } from '../../lib/log-seguro.js';
import { LlmTimeoutError } from '../../providers/llm/erros.js';
import type { UsageGate } from '../usage/usage.service.js';
import type { LlmProvider } from '../../providers/llm/index.js';
import type { SummariesStore } from './summaries.repository.js';
import {
  MARCADOR_DE_ABERTURA,
  MARCADOR_DE_FECHAMENTO,
  neutralizarMarcadores,
  PROMPT_DE_RESUMO,
} from './summaries.prompt.js';
import {
  ResumoSchema,
  type ResumoGerado,
  type ResumoNaLista,
  type ResumoSalvo,
  type Tamanho,
} from './summaries.schemas.js';
import { ZodError } from 'zod';

/** Entrada de `gerar`: a rota (CriarResumoInput) e a futura tool `gerar_resumo` cabem aqui. */
export interface GerarResumoInput {
  materialId: string;
  foco?: string | undefined;
  tamanho: Tamanho;
}

/** Opções de montagem do service. */
export interface SummaryServiceOpcoes {
  /** Para registrar a falha de um estorno e a causa de cada falha do modelo, sem trocar o erro original. */
  logger?: Logger | undefined;
  /** Valores que nunca podem ir ao log (ex.: GEMINI_API_KEY), em qualquer formato (TLM-07). */
  segredos?: readonly (string | undefined)[] | undefined;
}

export interface SummaryConfig {
  /** SUMMARY_MAX_INPUT_CHARS: nenhuma chamada recebe mais que isso de texto do material. */
  maxInputChars: number;
  /** SUMMARY_TIMEOUT_MS: orçamento de tempo do pedido inteiro, somando todas as chamadas ao modelo (TLM-04). */
  timeoutMs?: number;
}

/** Orçamento padrão de um pedido de resumo: 10 s abaixo dos 90 s em que o front desiste (RSF-13). */
export const ORCAMENTO_PADRAO_DO_PEDIDO_MS = 80_000;

/**
 * Orçamento de tempo do pedido combinado com o signal de quem chamou, num sinal só (TLM-04, TLM-05): o primeiro a
 * disparar vence, e o motivo (`LlmTimeoutError` ou o do chamador) vira a causa da falha. Usa setTimeout, e não
 * AbortSignal.timeout, para os testes controlarem o relógio.
 */
function criarOrcamento(chamador: AbortSignal | undefined, timeoutMs: number) {
  const controle = new AbortController();
  const limite = setTimeout(() => {
    controle.abort(new LlmTimeoutError(timeoutMs, 'pedido'));
  }, timeoutMs);
  const aoCancelar = () => {
    controle.abort(chamador?.reason);
  };
  if (chamador?.aborted) controle.abort(chamador.reason);
  else chamador?.addEventListener('abort', aoCancelar, { once: true });
  return {
    sinal: controle.signal,
    encerrar() {
      clearTimeout(limite);
      chamador?.removeEventListener('abort', aoCancelar);
    },
  };
}

/** Teto de partes de um material longo (decisão 4 da spec): limita o gasto de cota por pedido. */
export const MAX_DE_PARTES = 8;

const SEPARADOR_DE_TRECHOS = '\n\n';

const PEDIDO_DE_TAMANHO: Record<Tamanho, string> = {
  curto: 'resumo de até cerca de 800 caracteres',
  medio: 'resumo de até cerca de 2.500 caracteres',
};

const MENSAGEM_DE_FALHA = 'Não foi possível gerar o resumo agora. Tente de novo em instantes.';

/**
 * Gera e guarda resumos de materiais. É o único lugar que fala com o modelo sobre resumos: a rota
 * `POST /summaries` e, depois, a tool `gerar_resumo` (CON-14) chamam este mesmo service.
 */
export class SummaryService {
  constructor(
    private readonly store: SummariesStore,
    /** Sem provedor de IA (dev sem a chave do provedor): listar e ler funcionam, gerar responde 503 sem gastar cota. */
    private readonly llm: LlmProvider | undefined,
    private readonly usage: UsageGate,
    private readonly config: SummaryConfig,
    private readonly deps: SummaryServiceOpcoes = {},
  ) {}

  /**
   * Ordem: material (404), tamanho do material (400), IA configurada (503), `consume` do limite (429), modelo, gravação.
   * O `consume` é atômico (duas chamadas simultâneas com limite 1: só uma passa) e conta 1 resumo por pedido,
   * mesmo com várias partes. Qualquer falha entre as chamadas ao modelo e o `salvar` (inclusive cancelamento
   * pelo `signal`) devolve o uso, no dia que o `consume` gravou. O único `salvar` vem depois da junção final:
   * nunca existe resumo pela metade. Se o estorno falhar, vai para o log e o erro original segue.
   */
  async gerar(userId: string, input: GerarResumoInput, signal?: AbortSignal): Promise<ResumoSalvo> {
    const material = await this.store.buscarMaterial(userId, input.materialId);
    if (!material) throw new NotFoundError('Material não encontrado.');

    const partes = await this.dividir(userId, material.id, material.textoCompleto);
    // Sem IA configurada não há o que consumir: 503 antes do `consume`.
    if (!this.llm) throw new AiUnavailableError();
    const consumo = await this.usage.consume(userId, 'resumo');
    const orcamento = criarOrcamento(signal, this.config.timeoutMs ?? ORCAMENTO_PADRAO_DO_PEDIDO_MS);
    const sinal = orcamento.sinal;

    try {
      const resumo =
        partes.length === 1
          ? await this.chamar(
              this.mensagens(`Tarefa: resumo completo.`, input.tamanho, input.foco, partes[0]!),
              sinal,
              'resumo completo',
            )
          : await this.resumirPorPartes(partes, input, sinal);
      // Cancelado ou sem tempo enquanto o modelo respondia: não salva (TLM-06).
      this.exigirAtivo(sinal);
      return await this.store.salvar(userId, material.id, resumo);
    } catch (erro) {
      await this.estornar(userId, consumo.dia);
      throw erro;
    } finally {
      orcamento.encerrar();
    }
  }

  /** O pedido foi cancelado (agente) ou estourou o orçamento: para sem chamar o modelo de novo. */
  private exigirAtivo(sinal: AbortSignal): void {
    if (sinal.aborted) throw new AiUnavailableError(MENSAGEM_DE_FALHA, { cause: sinal.reason });
  }

  private async estornar(userId: string, dia: string): Promise<void> {
    try {
      await this.usage.devolver(userId, 'resumo', 1, dia);
    } catch (falha) {
      this.deps.logger?.error({ err: falha, userId, dia }, 'não foi possível devolver o uso de resumo');
    }
  }

  listar(userId: string, materialId?: string): Promise<ResumoNaLista[]> {
    return this.store.listar(userId, materialId);
  }

  async buscar(userId: string, id: string): Promise<ResumoSalvo> {
    const resumo = await this.store.buscarPorId(userId, id);
    // Resumo de outra pessoa também cai aqui: 404, para não revelar que ele existe.
    if (!resumo) throw new NotFoundError('Resumo não encontrado.');
    return resumo;
  }

  /** Texto curto vai inteiro; o longo é agrupado a partir dos trechos gravados, em ordem. */
  private async dividir(userId: string, materialId: string, texto: string): Promise<string[]> {
    const max = this.config.maxInputChars;
    if (texto.length <= max) return [texto];
    const partes = agruparEmPartes(await this.store.listarTrechos(userId, materialId), max);
    if (partes.length > MAX_DE_PARTES) throw new ValidationError('Material longo demais para resumir de uma vez.');
    return partes.length > 0 ? partes : [texto.slice(0, max)];
  }

  /** Uma parte por vez (cota por minuto do plano gratuito), sempre em ordem; depois a junção final. */
  private async resumirPorPartes(
    partes: string[],
    input: Pick<GerarResumoInput, 'tamanho' | 'foco'>,
    sinal: AbortSignal,
  ): Promise<ResumoGerado> {
    const parciais: ResumoGerado[] = [];
    for (const [i, parte] of partes.entries()) {
      const tarefa = `Tarefa: parte ${i + 1} de ${partes.length} de um material longo.`;
      // Parciais curtos mantêm a junção dentro do limite.
      parciais.push(
        await this.chamar(
          this.mensagens(tarefa, 'curto', input.foco, parte),
          sinal,
          `parte ${String(i + 1)} de ${String(partes.length)}`,
        ),
      );
    }
    const tarefa = `Tarefa: junção dos ${parciais.length} resumos parciais, em ordem, de um material longo.`;
    const juncao = juntarParciais(parciais, this.config.maxInputChars);
    return this.chamar(this.mensagens(tarefa, input.tamanho, input.foco, juncao), sinal, 'junção');
  }

  private mensagens(tarefa: string, tamanho: Tamanho, foco: string | undefined, conteudo: string) {
    const parametros = [tarefa, `Tamanho: ${PEDIDO_DE_TAMANHO[tamanho]}.`];
    if (foco) parametros.push(`Foco: ${neutralizarMarcadores(foco).replace(/\s*[\r\n]+\s*/g, ' ')}`);
    return [
      { role: 'system' as const, content: PROMPT_DE_RESUMO.texto },
      {
        role: 'user' as const,
        content: `${parametros.join('\n')}\n\n${MARCADOR_DE_ABERTURA}\n${neutralizarMarcadores(conteudo)}\n${MARCADOR_DE_FECHAMENTO}`,
      },
    ];
  }

  /**
   * Uma chamada ao modelo. Resposta fora do schema (a causa é SyntaxError ou ZodError) ganha exatamente
   * mais uma tentativa; erro do provedor (cota, rede, timeout) não é repetido e sai como veio (503).
   */
  private async chamar(
    messages: ReturnType<SummaryService['mensagens']>,
    sinal: AbortSignal,
    etapa: string,
  ): Promise<ResumoGerado> {
    const llm = this.llm;
    if (!llm) throw new AiUnavailableError();
    for (let tentativa = 1; ; tentativa++) {
      // Sem tempo ou cancelado: não começa outra chamada (nem outra parte, nem a repetição por schema).
      this.exigirAtivo(sinal);
      const inicio = performance.now();
      try {
        return (await llm.generateStructured({ messages, schema: ResumoSchema, signal: sinal })).data;
      } catch (erro) {
        this.registrarFalha(erro, {
          etapa,
          tentativa,
          duracaoMs: Math.round(performance.now() - inicio),
          modelo: llm.model,
        });
        if (!(erro instanceof AiUnavailableError) || !respostaForaDoSchema(erro)) throw erro;
        if (tentativa === 2) throw new AiUnavailableError(MENSAGEM_DE_FALHA, { cause: erro });
      }
    }
  }

  /**
   * Log da causa de cada falha do modelo (TLM-07): tipo, classe, status e códigos, sem o texto do material, sem a
   * mensagem crua do erro e sem o valor dos segredos configurados.
   */
  private registrarFalha(
    erro: unknown,
    contexto: { etapa: string; tentativa: number; duracaoMs: number; modelo: string },
  ): void {
    const causa = descreverCausa(erro instanceof AiUnavailableError ? erro.cause : erro, this.deps.segredos ?? []);
    this.deps.logger?.warn(
      { evento: 'resumo_chamada_falhou', ...causa, ...contexto },
      'chamada ao modelo para resumo falhou',
    );
  }
}

function respostaForaDoSchema(erro: AiUnavailableError): boolean {
  return erro.cause instanceof SyntaxError || erro.cause instanceof ZodError;
}

/**
 * Junta trechos vizinhos em partes de no máximo `max` caracteres (separadores incluídos).
 * Um trecho maior que `max` é fatiado.
 */
export function agruparEmPartes(trechos: string[], max: number): string[] {
  const partes: string[] = [];
  let atual = '';
  const fechar = () => {
    if (atual) partes.push(atual);
    atual = '';
  };
  for (const trecho of trechos) {
    for (let i = 0; i < trecho.length; i += max) {
      const pedaco = trecho.slice(i, i + max);
      const unido = atual ? `${atual}${SEPARADOR_DE_TRECHOS}${pedaco}` : pedaco;
      if (unido.length <= max) {
        atual = unido;
      } else {
        fechar();
        atual = pedaco;
      }
    }
  }
  fechar();
  return partes;
}

/**
 * Texto da junção: os parciais em ordem. Se passar de `max` (cada parcial pode ter até 4.000 caracteres),
 * cada um perde os pontos-chave e tem o resumo cortado para caber na sua fatia do limite.
 */
function juntarParciais(parciais: ResumoGerado[], max: number): string {
  const completo = parciais.map((p, i) => formatarParcial(i, p, p.resumo.length, true)).join(SEPARADOR_DE_TRECHOS);
  if (completo.length <= max) return completo;

  const sobra =
    max -
    parciais.length *
      (formatarParcial(parciais.length, { ...parciais[0]!, resumo: '' }, 0, false).length +
        SEPARADOR_DE_TRECHOS.length);
  const fatia = Math.max(0, Math.floor(sobra / parciais.length));
  return parciais
    .map((p, i) => formatarParcial(i, p, fatia, false))
    .join(SEPARADOR_DE_TRECHOS)
    .slice(0, max);
}

function formatarParcial(i: number, p: ResumoGerado, maxResumo: number, comPontos: boolean): string {
  const linhas = [`Parte ${i + 1}: ${p.titulo}`, p.resumo.slice(0, maxResumo)];
  if (comPontos) linhas.push(...p.pontosChave.map((ponto) => `- ${ponto}`));
  return linhas.join('\n');
}
