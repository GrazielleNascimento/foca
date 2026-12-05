import { randomUUID } from 'node:crypto';
import type { Nota } from './exemplo.schemas.js';

/**
 * Repository: único lugar que acessa os dados. No módulo real é aqui que entra o Prisma.
 * Regra de ouro: TODA consulta recebe o userId e filtra por ele.
 */
export class ExemploRepository {
  private readonly notas = new Map<string, Nota>();

  listar(userId: string): Nota[] {
    return [...this.notas.values()].filter((nota) => nota.userId === userId);
  }

  buscar(userId: string, id: string): Nota | undefined {
    const nota = this.notas.get(id);
    return nota && nota.userId === userId ? nota : undefined;
  }

  criar(userId: string, titulo: string): Nota {
    const nota: Nota = { id: randomUUID(), userId, titulo, criadaEm: new Date() };
    this.notas.set(nota.id, nota);
    return nota;
  }
}
