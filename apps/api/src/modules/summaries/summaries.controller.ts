import type { Request, Response } from 'express';
import { currentUser } from '../../middlewares/require-auth.js';
import { criarResumoSchema, idDoResumoSchema, listarResumosQuerySchema } from './summaries.schemas.js';
import type { SummaryService } from './summary.service.js';

/** Controller fino: valida com Zod, chama o service e responde. O userId vem só de currentUser(req). */
export class SummariesController {
  constructor(private readonly service: SummaryService) {}

  criar = async (req: Request, res: Response) => {
    const input = criarResumoSchema.parse(req.body);
    res.status(201).json(await this.service.gerar(currentUser(req).id, input));
  };

  listar = async (req: Request, res: Response) => {
    const { materialId } = listarResumosQuerySchema.parse(req.query);
    res.json(await this.service.listar(currentUser(req).id, materialId));
  };

  buscar = async (req: Request, res: Response) => {
    const { id } = idDoResumoSchema.parse(req.params);
    res.json(await this.service.buscar(currentUser(req).id, id));
  };
}
