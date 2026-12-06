import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '../../lib/prisma.js';
import { SubjectsController } from './subjects.controller.js';
import { SubjectsRepository } from './subjects.repository.js';
import { SubjectsService } from './subjects.service.js';

export function createSubjectsRouter(requireAuth: RequestHandler, prisma: PrismaClient): Router {
  const controller = new SubjectsController(new SubjectsService(new SubjectsRepository(prisma)));
  const router = Router();
  router.use('/subjects', requireAuth);
  router.get('/subjects', controller.listar);
  router.post('/subjects', controller.criar);
  return router;
}
