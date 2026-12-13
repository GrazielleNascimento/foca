import { Router, type RequestHandler } from 'express';
import { docs } from '../../lib/openapi.js';
import type { PrismaClient } from '../../lib/prisma.js';
import { FocusController } from './focus.controller.js';
import { FocusRepository } from './focus.repository.js';
import {
  consultaDoResumoSchema,
  diaDeFocoSchema,
  encerrarSessaoSchema,
  idDaSessaoSchema,
  sessaoDeFocoSchema,
} from './focus.schemas.js';
import { FocusService } from './focus.service.js';

const TAG = 'Foco';
docs.registrar({
  metodo: 'post',
  caminho: '/focus-sessions',
  resumo: 'Inicia uma sessão de foco (início com a hora do servidor)',
  tag: TAG,
  privada: true,
  respostas: { 201: { descricao: 'Sessão aberta.', schema: sessaoDeFocoSchema } },
});
docs.registrar({
  metodo: 'get',
  caminho: '/focus-sessions/resumo',
  resumo: 'Minutos focados, distrações e sessões por dia (fuso de São Paulo), de 1 a 92 dias',
  tag: TAG,
  privada: true,
  consulta: consultaDoResumoSchema,
  respostas: { 200: { descricao: 'Um item por dia com sessão encerrada.', schema: diaDeFocoSchema.array() } },
});
docs.registrar({
  metodo: 'get',
  caminho: '/focus-sessions/:id',
  resumo: 'Lê uma sessão de foco da pessoa',
  tag: TAG,
  privada: true,
  parametros: idDaSessaoSchema,
  respostas: { 200: { descricao: 'Sessão.', schema: sessaoDeFocoSchema } },
});
docs.registrar({
  metodo: 'patch',
  caminho: '/focus-sessions/:id',
  resumo: 'Encerra a sessão com os segundos efetivos e as distrações',
  tag: TAG,
  privada: true,
  parametros: idDaSessaoSchema,
  corpo: encerrarSessaoSchema,
  respostas: { 200: { descricao: 'Sessão encerrada.', schema: sessaoDeFocoSchema } },
});

export function createFocusRouter(requireAuth: RequestHandler, prisma: PrismaClient): Router {
  const controller = new FocusController(new FocusService(new FocusRepository(prisma)));
  const router = Router();
  router.use('/focus-sessions', requireAuth);
  router.post('/focus-sessions', controller.iniciar);
  // Antes de /:id, para "resumo" não ser lido como id.
  router.get('/focus-sessions/resumo', controller.resumir);
  router.get('/focus-sessions/:id', controller.buscar);
  router.patch('/focus-sessions/:id', controller.encerrar);
  return router;
}
