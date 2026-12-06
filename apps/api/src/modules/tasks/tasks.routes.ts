import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '../../lib/prisma.js';
import { TasksController } from './tasks.controller.js';
import { TasksRepository } from './tasks.repository.js';
import { TasksService } from './tasks.service.js';

export function createTasksRouter(requireAuth: RequestHandler, prisma: PrismaClient): Router {
  const controller = new TasksController(new TasksService(new TasksRepository(prisma)));
  const router = Router();
  router.use('/tasks', requireAuth);
  router.get('/tasks', controller.listar);
  router.post('/tasks', controller.criar);
  router.patch('/tasks/:id', controller.atualizar);
  return router;
}
