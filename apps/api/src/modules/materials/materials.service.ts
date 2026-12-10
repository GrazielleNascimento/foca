import { NotFoundError } from '../../lib/errors.js';
import type { MaterialsRepository } from './materials.repository.js';
import type { CriarMaterialTextoInput, MaterialCriado, MaterialDetalhe, MaterialResumo } from './materials.schemas.js';
import { dividirEmTrechos } from './trechos.js';

/** Regras dos materiais. Não conhece Express nem Prisma. */
export class MaterialsService {
  constructor(private readonly repository: MaterialsRepository) {}

  async criarDeTexto(userId: string, input: CriarMaterialTextoInput): Promise<MaterialCriado> {
    const subjectId = input.subjectId ?? null;
    // Matéria de outro usuário ou inexistente: 404 antes de gravar qualquer coisa.
    if (subjectId && !(await this.repository.materiaDoUsuarioExiste(userId, subjectId))) {
      throw new NotFoundError('Matéria não encontrada.');
    }
    const material = await this.repository.criarComTrechos(userId, {
      titulo: input.titulo,
      texto: input.texto,
      subjectId,
      trechos: dividirEmTrechos(input.texto),
    });
    return { ...material, caracteres: input.texto.length };
  }

  listar(userId: string): Promise<MaterialResumo[]> {
    return this.repository.listar(userId);
  }

  async buscar(userId: string, id: string): Promise<MaterialDetalhe> {
    const material = await this.repository.buscarPorId(userId, id);
    // Material de outro usuário também cai aqui: 404, para não revelar que ele existe.
    if (!material) throw new NotFoundError('Material não encontrado.');
    return { ...material, caracteres: material.textoCompleto.length };
  }

  async apagar(userId: string, id: string): Promise<void> {
    if (!(await this.repository.apagar(userId, id))) throw new NotFoundError('Material não encontrado.');
  }
}
