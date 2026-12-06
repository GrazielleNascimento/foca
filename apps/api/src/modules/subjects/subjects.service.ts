import { ValidationError } from '../../lib/errors.js';
import type { CriarMateriaInput, Materia } from './subjects.schemas.js';
import type { SubjectsRepository } from './subjects.repository.js';

/** Regras das matérias. Não conhece Express nem Prisma. */
export class SubjectsService {
  constructor(private readonly repository: SubjectsRepository) {}

  listar(userId: string): Promise<Materia[]> {
    return this.repository.listar(userId);
  }

  async criar(userId: string, input: CriarMateriaInput): Promise<Materia> {
    const materia = await this.repository.criar(userId, input);
    if (!materia) throw new ValidationError('Você já tem uma matéria com esse nome.');
    return materia;
  }
}
