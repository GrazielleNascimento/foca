import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '../../lib/prisma.js';
import type { Providers } from '../../lib/providers.js';
import { createUpload } from '../../middlewares/upload.js';
import { MaterialsController } from './materials.controller.js';
import { MaterialsRepository } from './materials.repository.js';
import { LIMITE_DO_AUDIO_BYTES } from './materials.schemas.js';
import { MaterialsService } from './materials.service.js';

export function createMaterialsRouter(
  requireAuth: RequestHandler,
  prisma: PrismaClient,
  { stt, usage }: Pick<Providers, 'stt' | 'usage'>,
): Router {
  const audio = stt ? { stt, usage } : undefined;
  const controller = new MaterialsController(new MaterialsService(new MaterialsRepository(prisma), audio));
  const router = Router();
  router.use('/materials', requireAuth);
  router.post('/materials/text', controller.criarDeTexto);
  // MAR-03: sem provedor de transcrição (dev sem GROQ_API_KEY) a rota não é registrada. O requireAuth acima
  // roda antes do upload, então sem sessão o arquivo nem é lido.
  if (audio) {
    const upload = createUpload({
      campo: 'arquivo',
      limiteBytes: LIMITE_DO_AUDIO_BYTES,
      formatos: ['mp3', 'm4a', 'wav', 'webm', 'ogg'],
    });
    router.post('/materials/audio', upload, controller.criarDeAudio);
  }
  router.get('/materials', controller.listar);
  router.get('/materials/:id', controller.buscar);
  router.delete('/materials/:id', controller.apagar);
  return router;
}
