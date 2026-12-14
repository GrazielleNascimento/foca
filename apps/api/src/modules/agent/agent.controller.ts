import type { Request, Response } from 'express';
import { currentUser } from '../../middlewares/require-auth.js';
import { criarExecucaoSchema, idDaExecucaoSchema } from './agent.schemas.js';
import type { AgentService } from './agent.service.js';

/** Controller fino: valida com Zod, chama o service e responde. O userId vem só de currentUser(req). */
export class AgentController {
  constructor(private readonly service: AgentService) {}

  executarPlanejador = async (req: Request, res: Response) => {
    const { mensagem } = criarExecucaoSchema.parse(req.body);
    res.json(await this.service.executarPlanejador(currentUser(req).id, mensagem, cancelarSeDesconectar(res)));
  };

  executarConteudos = async (req: Request, res: Response) => {
    const { mensagem } = criarExecucaoSchema.parse(req.body);
    res.json(await this.service.executarConteudos(currentUser(req).id, mensagem, cancelarSeDesconectar(res)));
  };

  buscarExecucao = async (req: Request, res: Response) => {
    const { id } = idDaExecucaoSchema.parse(req.params);
    res.json(await this.service.buscarExecucao(currentUser(req).id, id));
  };
}

/** Cliente que desconecta cancela a execução (o loop também tem o timeout total). */
function cancelarSeDesconectar(res: Response): AbortSignal {
  const cancelar = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) cancelar.abort();
  });
  return cancelar.signal;
}
