import { Router, type RequestHandler } from 'express';
import { ExemploController } from './exemplo.controller.js';
import { ExemploRepository } from './exemplo.repository.js';
import { ExemploService } from './exemplo.service.js';

/**
 * MÓDULO DE EXEMPLO. Mostra o padrão routes, controller, service e repository para copiar.
 * Guarda tudo em memória e só é registrado fora de produção. Apague esta pasta quando o
 * primeiro módulo real (tasks) entrar e já servir de modelo.
 */
export function createExemploRouter(requireAuth: RequestHandler): Router {
  const controller = new ExemploController(new ExemploService(new ExemploRepository()));
  const router = Router();
  router.use('/exemplo', requireAuth);
  router.get('/exemplo/notas', controller.listar);
  router.post('/exemplo/notas', controller.criar);
  router.get('/exemplo/notas/:id', controller.obter);
  return router;
}
