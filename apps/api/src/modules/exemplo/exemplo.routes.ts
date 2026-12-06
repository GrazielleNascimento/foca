import { Router, type RequestHandler } from 'express';
import { docs } from '../../lib/openapi.js';
import { ExemploController } from './exemplo.controller.js';
import { ExemploRepository } from './exemplo.repository.js';
import { ExemploService } from './exemplo.service.js';
import { criarNotaSchema, idSchema, notaSchema } from './exemplo.schemas.js';

// Padrão para os módulos: documente cada rota com os schemas Zod que ela já usa para validar.
// O módulo de exemplo não existe em produção, então a documentação dele também não.
if (process.env.NODE_ENV !== 'production') {
  docs.registrar({
    metodo: 'get',
    caminho: '/exemplo/notas',
    resumo: 'Lista as notas da pessoa',
    tag: 'Exemplo',
    privada: true,
    respostas: { 200: { descricao: 'Notas.', schema: notaSchema.array() } },
  });
  docs.registrar({
    metodo: 'post',
    caminho: '/exemplo/notas',
    resumo: 'Cria uma nota',
    tag: 'Exemplo',
    privada: true,
    corpo: criarNotaSchema,
    respostas: { 201: { descricao: 'Criada.', schema: notaSchema } },
  });
  docs.registrar({
    metodo: 'get',
    caminho: '/exemplo/notas/:id',
    resumo: 'Lê uma nota (404 se for de outra pessoa)',
    tag: 'Exemplo',
    privada: true,
    parametros: idSchema,
    respostas: { 200: { descricao: 'Nota.', schema: notaSchema } },
  });

  /**
   * MÓDULO DE EXEMPLO. Mostra o padrão routes, controller, service e repository para copiar.
   * Guarda tudo em memória e só é registrado fora de produção. Apague esta pasta quando o
   * primeiro módulo real (tasks) entrar e já servir de modelo.
   */
}

export function createExemploRouter(requireAuth: RequestHandler): Router {
  const controller = new ExemploController(new ExemploService(new ExemploRepository()));
  const router = Router();
  router.use('/exemplo', requireAuth);
  router.get('/exemplo/notas', controller.listar);
  router.post('/exemplo/notas', controller.criar);
  router.get('/exemplo/notas/:id', controller.obter);
  return router;
}
