import type { Request, Response } from 'express';
import { currentUser } from '../../middlewares/require-auth.js';
import { criarNotaSchema, idSchema } from './exemplo.schemas.js';
import type { ExemploService } from './exemplo.service.js';

/** Controller fino: valida a entrada com Zod, chama o service e responde. Sem regra de negócio. */
export class ExemploController {
  constructor(private readonly service: ExemploService) {}

  listar = (req: Request, res: Response) => {
    res.json(this.service.listar(currentUser(req).id));
  };

  obter = (req: Request, res: Response) => {
    const { id } = idSchema.parse(req.params);
    res.json(this.service.obter(currentUser(req).id, id));
  };

  criar = (req: Request, res: Response) => {
    const input = criarNotaSchema.parse(req.body);
    res.status(201).json(this.service.criar(currentUser(req).id, input));
  };
}
