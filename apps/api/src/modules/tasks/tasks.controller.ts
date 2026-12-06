import type { Request, Response } from 'express';
import { currentUser } from '../../middlewares/require-auth.js';
import { atualizarTarefaSchema, criarTarefaSchema, idDaTarefaSchema } from './tasks.schemas.js';
import type { TasksService } from './tasks.service.js';

/** Controller fino: valida com Zod, chama o service e responde. */
export class TasksController {
  constructor(private readonly service: TasksService) {}

  listar = async (req: Request, res: Response) => {
    res.json(await this.service.listar(currentUser(req).id));
  };

  criar = async (req: Request, res: Response) => {
    const input = criarTarefaSchema.parse(req.body);
    res.status(201).json(await this.service.criar(currentUser(req).id, input));
  };

  atualizar = async (req: Request, res: Response) => {
    const { id } = idDaTarefaSchema.parse(req.params);
    const input = atualizarTarefaSchema.parse(req.body);
    res.json(await this.service.atualizar(currentUser(req).id, id, input));
  };
}
