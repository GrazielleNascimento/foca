import { NotFoundError } from '../../lib/errors.js';
import { inicioDoDia, inicioDoDiaSeguinte } from '../../lib/periodo.js';
import type { TasksRepository } from './tasks.repository.js';
import type {
  AtualizarTarefaInput,
  CriarTarefaInput,
  FiltroDeTarefas,
  ResultadoDaBusca,
  Tarefa,
} from './tasks.schemas.js';

/** Regras das tarefas. Não conhece Express nem Prisma. */
export class TasksService {
  constructor(private readonly repository: TasksRepository) {}

  listar(userId: string): Promise<Tarefa[]> {
    return this.repository.listar(userId);
  }

  /**
   * Busca com filtros para as tools do Planejador. `de` e `ate` são dias YYYY-MM-DD em Brasília (inclusivos);
   * aqui viram instantes UTC. Devolve no máximo `limite` tarefas e o total que casa com o filtro.
   */
  buscar(userId: string, filtro: FiltroDeTarefas, limite: number): Promise<ResultadoDaBusca> {
    return this.repository.buscar(
      userId,
      {
        inicio: filtro.de ? inicioDoDia(filtro.de) : undefined,
        fim: filtro.ate ? inicioDoDiaSeguinte(filtro.ate) : undefined,
        status: filtro.status,
        materia: filtro.materia,
      },
      limite,
    );
  }

  async criar(userId: string, input: CriarTarefaInput): Promise<Tarefa> {
    await this.garantirMateriaDoUsuario(userId, input.subjectId);
    return this.repository.criar(userId, input);
  }

  async atualizar(userId: string, id: string, input: AtualizarTarefaInput): Promise<Tarefa> {
    await this.garantirMateriaDoUsuario(userId, input.subjectId);
    const tarefa = await this.repository.atualizar(userId, id, input);
    // Tarefa de outro usuário também cai aqui: 404, para não revelar que ela existe.
    if (!tarefa) throw new NotFoundError('Tarefa não encontrada.');
    return tarefa;
  }

  /** Matéria de outro usuário ou inexistente: 404, para não revelar que existe e nunca vincular. */
  private async garantirMateriaDoUsuario(userId: string, subjectId: string | null | undefined): Promise<void> {
    if (subjectId && !(await this.repository.materiaDoUsuarioExiste(userId, subjectId))) {
      throw new NotFoundError('Matéria não encontrada.');
    }
  }
}
