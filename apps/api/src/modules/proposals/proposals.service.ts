import { ConflictError, NotFoundError, ValidationError } from '../../lib/errors.js';
import { diaDoProduto } from '../../lib/dia-do-produto.js';
import { inicioDoDia } from '../../lib/periodo.js';
import type { ProposalsRepository } from './proposals.repository.js';
import {
  MAX_ITENS_DA_PROPOSTA,
  type ItemSalvo,
  type Proposta,
  type PropostaCriada,
  type PropostaInput,
  type ResultadoDaDecisao,
} from './proposals.schemas.js';

export interface ProposalsOptions {
  /** Teto de minutos de estudo por dia que a proposta pode somar (PLANNER_MAX_HOURS_PER_DAY * 60). */
  maxMinutosPorDia: number;
  now?: () => Date;
}

const semAcento = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * Regras das propostas do Planejador. `criar` só salva (a tool propor_plano nunca altera tarefas); quem aplica é o
 * `confirmar`, chamado pelo botão Confirmar, numa transação (AGE-04). As mensagens de ValidationError voltam ao
 * modelo como resultado da tool, então dizem o que corrigir.
 */
export class ProposalsService {
  private readonly agora: () => Date;

  constructor(
    private readonly repository: ProposalsRepository,
    private readonly options: ProposalsOptions,
  ) {
    this.agora = options.now ?? (() => new Date());
  }

  async criar(userId: string, runId: string, input: PropostaInput): Promise<PropostaCriada> {
    if (input.itens.length === 0 || input.itens.length > MAX_ITENS_DA_PROPOSTA) {
      throw new ValidationError(`Uma proposta precisa de 1 a ${MAX_ITENS_DA_PROPOSTA} itens.`);
    }
    const itens = await this.validarEMontar(userId, input);
    const { id } = await this.repository.criar(userId, runId, { explicacao: input.explicacao, itens });
    return { propostaId: id, status: 'pendente' };
  }

  async buscar(userId: string, id: string): Promise<Proposta> {
    const proposta = await this.repository.buscar(userId, id);
    if (!proposta) throw new NotFoundError('Proposta não encontrada.');
    return proposta;
  }

  /** Proposta criada por uma execução da própria pessoa; null se a execução não propôs nada. */
  daExecucao(userId: string, runId: string): Promise<Proposta | null> {
    return this.repository.buscarPorExecucao(userId, runId);
  }

  /** Aplica a proposta pendente: cria e reagenda as tarefas, tudo ou nada. */
  async confirmar(userId: string, id: string): Promise<ResultadoDaDecisao> {
    const proposta = await this.pendenteDaPessoa(userId, id);
    return this.repository.emTransacao(async (repo) => {
      // A troca de status vem primeiro: duas confirmações ao mesmo tempo, só uma passa.
      if (!(await repo.decidir(userId, id, 'aplicada', this.agora()))) throw jaDecidida();

      const materias = await repo.materiasDaPessoa(userId);
      let criadas = 0;
      let reagendadas = 0;
      for (const item of proposta.itens) {
        const dataPlanejada = inicioDoDia(item.dataPlanejada);
        if (item.acao === 'criar') {
          const materia = item.materia
            ? materias.find((m) => semAcento(m.nome) === semAcento(item.materia ?? ''))
            : undefined;
          await repo.criarTarefa(userId, {
            titulo: item.titulo ?? 'Estudar',
            subjectId: materia?.id ?? null,
            dataPlanejada,
            duracaoEstimadaMin: item.duracaoMin,
          });
          criadas += 1;
        } else if (
          item.tarefaId &&
          (await repo.reagendarTarefa(userId, item.tarefaId, dataPlanejada, item.duracaoMin))
        ) {
          reagendadas += 1;
        } else {
          // Desfaz a transação inteira: a proposta continua pendente e nenhuma tarefa mudou.
          throw new ConflictError(
            'Uma das tarefas mudou desde a proposta (foi concluída ou removida). Peça um novo plano.',
          );
        }
      }
      return { id, status: 'aplicada' as const, criadas, reagendadas };
    });
  }

  /** Rejeitar não muda nenhuma tarefa. */
  async rejeitar(userId: string, id: string): Promise<ResultadoDaDecisao> {
    await this.pendenteDaPessoa(userId, id);
    if (!(await this.repository.decidir(userId, id, 'rejeitada', this.agora()))) throw jaDecidida();
    return { id, status: 'rejeitada' };
  }

  /** 404 se não existe ou é de outra pessoa; 409 se já foi decidida. */
  private async pendenteDaPessoa(userId: string, id: string): Promise<Proposta> {
    const proposta = await this.buscar(userId, id);
    if (proposta.status !== 'pendente') throw jaDecidida();
    return proposta;
  }

  /** Valida os itens contra os dados da pessoa e devolve o que fica salvo. */
  private async validarEMontar(userId: string, input: PropostaInput): Promise<ItemSalvo[]> {
    const hoje = diaDoProduto(this.agora());
    const ids = input.itens.flatMap((item) => (item.acao === 'reagendar' && item.tarefaId ? [item.tarefaId] : []));
    const tarefas = ids.length > 0 ? await this.repository.tarefasDaPessoa(userId, ids) : [];
    const materias = await this.repository.materiasDaPessoa(userId);

    const vistos = new Set<string>();
    const minutosPorDia = new Map<string, number>();
    const itens = input.itens.map((item, indice): ItemSalvo => {
      const nome = `Item ${indice + 1}`;
      if (item.dataPlanejada < hoje) {
        throw new ValidationError(`${nome}: a data ${item.dataPlanejada} já passou. Hoje é ${hoje}.`);
      }
      minutosPorDia.set(item.dataPlanejada, (minutosPorDia.get(item.dataPlanejada) ?? 0) + item.duracaoMin);

      if (item.acao === 'criar') {
        if (!item.titulo) throw new ValidationError(`${nome}: \`criar\` precisa de \`titulo\`.`);
        if (item.tarefaId)
          throw new ValidationError(
            `${nome}: \`criar\` não usa \`tarefaId\`. Para mudar uma tarefa, use \`reagendar\`.`,
          );
        const materia = item.materia
          ? materias.find((m) => semAcento(m.nome) === semAcento(item.materia ?? ''))
          : undefined;
        if (item.materia && !materia) {
          throw new ValidationError(
            `${nome}: a matéria "${item.materia}" não existe. Omita \`materia\` ou use uma que a pessoa já tem.`,
          );
        }
        return {
          acao: 'criar',
          titulo: item.titulo,
          ...(materia ? { materia: materia.nome } : {}),
          dataPlanejada: item.dataPlanejada,
          duracaoMin: item.duracaoMin,
        };
      }

      if (!item.tarefaId) throw new ValidationError(`${nome}: \`reagendar\` precisa de \`tarefaId\`.`);
      if (vistos.has(item.tarefaId))
        throw new ValidationError(`${nome}: a tarefa aparece mais de uma vez na proposta.`);
      vistos.add(item.tarefaId);
      // Tarefa de outra pessoa não aparece em `tarefas`: mesma resposta de uma que não existe (AGE-12).
      const tarefa = tarefas.find((t) => t.id === item.tarefaId);
      if (!tarefa) throw new NotFoundError('Tarefa não encontrada.');
      if (tarefa.status === 'concluida') {
        throw new ValidationError(`${nome}: a tarefa já está concluída e não pode ser reagendada.`);
      }
      return {
        acao: 'reagendar',
        tarefaId: tarefa.id,
        titulo: tarefa.titulo,
        dataPlanejada: item.dataPlanejada,
        duracaoMin: item.duracaoMin,
        dataAnterior: tarefa.dataPlanejada?.toISOString() ?? null,
      };
    });

    for (const [dia, minutos] of minutosPorDia) {
      if (minutos > this.options.maxMinutosPorDia) {
        throw new ValidationError(
          `O dia ${dia} soma ${minutos} min, acima do limite de ${this.options.maxMinutosPorDia} min por dia. Distribua em outros dias.`,
        );
      }
    }
    return itens;
  }
}

const jaDecidida = () => new ConflictError('Esta proposta já foi confirmada ou rejeitada.');
