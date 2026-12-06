import type { Request, Response } from 'express';
import { currentUser } from '../../middlewares/require-auth.js';
import { criarMateriaSchema } from './subjects.schemas.js';
import type { SubjectsService } from './subjects.service.js';

/** Controller fino: valida com Zod, chama o service e responde. */
export class SubjectsController {
  constructor(private readonly service: SubjectsService) {}

  listar = async (req: Request, res: Response) => {
    res.json(await this.service.listar(currentUser(req).id));
  };

  criar = async (req: Request, res: Response) => {
    const input = criarMateriaSchema.parse(req.body);
    res.status(201).json(await this.service.criar(currentUser(req).id, input));
  };
}
