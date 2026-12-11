import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '../../lib/prisma.js';
import { MaterialsController } from './materials.controller.js';
import { MaterialsRepository } from './materials.repository.js';
import { MaterialsService } from './materials.service.js';

export function createMaterialsRouter(requireAuth: RequestHandler, prisma: PrismaClient): Router {
  const controller = new MaterialsController(new MaterialsService(new MaterialsRepository(prisma)));
  const router = Router();
  router.use('/materials', requireAuth);
  router.post('/materials/text', controller.criarDeTexto);
  router.get('/materials', controller.listar);
  router.get('/materials/:id', controller.buscar);
  router.delete('/materials/:id', controller.apagar);
  return router;
}
