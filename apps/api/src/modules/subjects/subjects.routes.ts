import { Router, type RequestHandler } from 'express';
import { docs } from '../../lib/openapi.js';
import type { PrismaClient } from '../../lib/prisma.js';
import { SubjectsController } from './subjects.controller.js';
import { SubjectsRepository } from './subjects.repository.js';
import { SubjectsService } from './subjects.service.js';
import { criarMateriaSchema } from './subjects.schemas.js';
import { z } from 'zod';

// Padrão para os módulos: documente cada rota com os schemas Zod que ela já usa para validar.
const materiaSchema = z.object({ id: z.string(), nome: z.string(), cor: z.string() });
docs.registrar({
  metodo: 'get',
  caminho: '/subjects',
  resumo: 'Lista as matérias da pessoa',
  tag: 'Matérias',
  privada: true,
  respostas: { 200: { descricao: 'Matérias.', schema: materiaSchema.array() } },
});
docs.registrar({
  metodo: 'post',
  caminho: '/subjects',
  resumo: 'Cria uma matéria',
  tag: 'Matérias',
  privada: true,
  corpo: criarMateriaSchema,
  respostas: { 201: { descricao: 'Criada.', schema: materiaSchema } },
});

export function createSubjectsRouter(requireAuth: RequestHandler, prisma: PrismaClient): Router {
  const controller = new SubjectsController(new SubjectsService(new SubjectsRepository(prisma)));
  const router = Router();
  router.use('/subjects', requireAuth);
  router.get('/subjects', controller.listar);
  router.post('/subjects', controller.criar);
  return router;
}
