import { Router } from 'express';
import { z } from 'zod';
import { docs } from '../../lib/openapi.js';

docs.registrar({
  metodo: 'get',
  caminho: '/health',
  resumo: 'Verifica se a API está no ar',
  tag: 'Sistema',
  respostas: { 200: { descricao: 'API no ar.', schema: z.object({ status: z.literal('ok') }) } },
});

/** Rota pública, usada pelo Render e por quem quer saber se a API acordou. Não toca no banco. */
export function createHealthRouter(): Router {
  const router = Router();
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  return router;
}
