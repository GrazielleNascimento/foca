import { NotFoundError } from '../../lib/errors.js';
import type { ExemploRepository } from './exemplo.repository.js';
import type { CriarNotaInput, Nota } from './exemplo.schemas.js';

/** Service: regras de negócio. Não conhece Express (req/res) e não acessa o banco direto. */
export class ExemploService {
  constructor(private readonly repository: ExemploRepository) {}

  listar(userId: string): Nota[] {
    return this.repository.listar(userId);
  }

  obter(userId: string, id: string): Nota {
    const nota = this.repository.buscar(userId, id);
    // Nota de outro usuário também cai aqui: 404, para não revelar que ela existe.
    if (!nota) throw new NotFoundError('Nota não encontrada.');
    return nota;
  }

  criar(userId: string, input: CriarNotaInput): Nota {
    return this.repository.criar(userId, input.titulo);
  }
}
