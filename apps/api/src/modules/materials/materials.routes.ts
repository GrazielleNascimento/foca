import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '../../lib/prisma.js';
import { docs } from '../../lib/openapi.js';
import { criarLimiteDeUsoPesado } from '../../middlewares/rate-limit.js';
import { createUpload } from '../../middlewares/upload.js';
import type { SttProvider } from '../../providers/stt/types.js';
import type { UsageGate } from '../usage/usage.service.js';
import { MaterialsController } from './materials.controller.js';
import { MaterialsRepository } from './materials.repository.js';
import { criarMaterialAudioSchema, LIMITE_DO_AUDIO_BYTES } from './materials.schemas.js';
import { MaterialsService } from './materials.service.js';

docs.registrar({
  metodo: 'post',
  caminho: '/materials/audio',
  resumo:
    'Transcreve um áudio (multipart: campo "arquivo" mais título e matéria opcionais) e salva o texto como material. O áudio é descartado',
  tag: 'Materiais',
  privada: true,
  corpo: criarMaterialAudioSchema,
  respostas: {
    201: { descricao: 'Material criado a partir da transcrição.' },
    400: { descricao: 'Campos inválidos, arquivo ausente ou nenhuma fala detectada (NO_SPEECH_DETECTED).' },
    401: { descricao: 'Sem sessão.' },
    404: { descricao: 'Matéria não encontrada.' },
    413: { descricao: 'Arquivo maior que o limite (FILE_TOO_LARGE).' },
    415: { descricao: 'Formato não aceito (UNSUPPORTED_FILE_TYPE). Valem mp3, m4a, wav, webm e ogg.' },
    429: { descricao: 'Limite diário de transcrição atingido (DAILY_LIMIT_REACHED) ou excesso de requisições.' },
    503: { descricao: 'Transcrição indisponível (TRANSCRIPTION_UNAVAILABLE).' },
  },
});

export function createMaterialsRouter(
  requireAuth: RequestHandler,
  prisma: PrismaClient,
  { stt, usage }: { stt?: SttProvider; usage: UsageGate },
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
    // Gasta cota de IA e processa arquivo: limite de uso pesado por pessoa (ANI-07), depois do requireAuth e antes do upload.
    router.post('/materials/audio', criarLimiteDeUsoPesado(), upload, controller.criarDeAudio);
  }
  router.get('/materials', controller.listar);
  router.get('/materials/:id', controller.buscar);
  router.delete('/materials/:id', controller.apagar);
  return router;
}
