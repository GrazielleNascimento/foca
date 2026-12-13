import type { Request, Response } from 'express';
import { currentUser } from '../../middlewares/require-auth.js';
import { idDaPropostaSchema } from './proposals.schemas.js';
import type { ProposalsService } from './proposals.service.js';

/** Controller fino: valida com Zod, chama o service e responde. O userId vem só de currentUser(req). */
export class ProposalsController {
  constructor(private readonly service: ProposalsService) {}

  buscar = async (req: Request, res: Response) => {
    const { id } = idDaPropostaSchema.parse(req.params);
    res.json(await this.service.buscar(currentUser(req).id, id));
  };

  confirmar = async (req: Request, res: Response) => {
    const { id } = idDaPropostaSchema.parse(req.params);
    res.json(await this.service.confirmar(currentUser(req).id, id));
  };

  rejeitar = async (req: Request, res: Response) => {
    const { id } = idDaPropostaSchema.parse(req.params);
    res.json(await this.service.rejeitar(currentUser(req).id, id));
  };
}
