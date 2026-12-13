import { Router, type RequestHandler } from 'express';
import type { Config } from '../../lib/config.js';
import { docs } from '../../lib/openapi.js';
import type { PrismaClient } from '../../lib/prisma.js';
import { ProposalsController } from './proposals.controller.js';
import { ProposalsRepository } from './proposals.repository.js';
import { idDaPropostaSchema } from './proposals.schemas.js';
import { ProposalsService } from './proposals.service.js';

const TAG = 'Propostas do Planejador';
const respostasDaDecisao = {
  200: { descricao: 'Proposta decidida.' },
  400: { descricao: 'Id inválido.' },
  401: { descricao: 'Sem sessão.' },
  404: { descricao: 'Proposta não encontrada.' },
  409: { descricao: 'A proposta já foi decidida, ou uma tarefa mudou desde que ela foi feita (CONFLICT).' },
};

docs.registrar({
  metodo: 'get',
  caminho: '/agent/proposals/{id}',
  resumo: 'Devolve uma proposta do Planejador (explicação, itens e status)',
  tag: TAG,
  privada: true,
  parametros: idDaPropostaSchema,
  respostas: {
    200: { descricao: 'Proposta.' },
    400: { descricao: 'Id inválido.' },
    401: { descricao: 'Sem sessão.' },
    404: { descricao: 'Proposta não encontrada.' },
  },
});
docs.registrar({
  metodo: 'post',
  caminho: '/agent/proposals/{id}/confirm',
  resumo: 'Confirma a proposta: cria e reagenda as tarefas, tudo ou nada',
  tag: TAG,
  privada: true,
  parametros: idDaPropostaSchema,
  respostas: respostasDaDecisao,
});
docs.registrar({
  metodo: 'post',
  caminho: '/agent/proposals/{id}/reject',
  resumo: 'Rejeita a proposta: nenhuma tarefa muda',
  tag: TAG,
  privada: true,
  parametros: idDaPropostaSchema,
  respostas: respostasDaDecisao,
});

/** Monta o ProposalsService. A rota e a tool `propor_plano` (HOM-07) usam o mesmo, com o mesmo limite de horas. */
export function createProposalsService(
  prisma: PrismaClient,
  config: Pick<Config, 'PLANNER_MAX_HOURS_PER_DAY'>,
): ProposalsService {
  return new ProposalsService(new ProposalsRepository(prisma), {
    maxMinutosPorDia: Math.round(config.PLANNER_MAX_HOURS_PER_DAY * 60),
  });
}

export function createProposalsRouter(
  requireAuth: RequestHandler,
  prisma: PrismaClient,
  config: Pick<Config, 'PLANNER_MAX_HOURS_PER_DAY'>,
): Router {
  const controller = new ProposalsController(createProposalsService(prisma, config));
  const router = Router();
  router.use('/agent/proposals', requireAuth);
  router.get('/agent/proposals/:id', controller.buscar);
  router.post('/agent/proposals/:id/confirm', controller.confirmar);
  router.post('/agent/proposals/:id/reject', controller.rejeitar);
  return router;
}
