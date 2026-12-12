import type { Request, Response } from 'express';
import { currentUser } from '../../middlewares/require-auth.js';
import { encerrarSessaoSchema, idDaSessaoSchema, periodoDoResumoSchema } from './focus.schemas.js';
import type { FocusService } from './focus.service.js';

/** Controller fino: valida com Zod, chama o service e responde. */
export class FocusController {
  constructor(private readonly service: FocusService) {}

  iniciar = async (req: Request, res: Response) => {
    res.status(201).json(await this.service.iniciar(currentUser(req).id));
  };

  resumir = async (req: Request, res: Response) => {
    const periodo = periodoDoResumoSchema.parse(req.query);
    res.json(await this.service.resumirPorDia(currentUser(req).id, periodo));
  };

  buscar = async (req: Request, res: Response) => {
    const { id } = idDaSessaoSchema.parse(req.params);
    res.json(await this.service.buscar(currentUser(req).id, id));
  };

  encerrar = async (req: Request, res: Response) => {
    const { id } = idDaSessaoSchema.parse(req.params);
    const input = encerrarSessaoSchema.parse(req.body);
    res.json(await this.service.encerrar(currentUser(req).id, id, input));
  };
}
