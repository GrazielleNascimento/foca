import { Router } from 'express';

/** Rota pública, usada pelo Render e por quem quer saber se a API acordou. Não toca no banco. */
export function createHealthRouter(): Router {
  const router = Router();
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  return router;
}
