import { z } from 'zod';
import { ValidationError } from '../../lib/errors.js';
import { MAX_CARACTERES_DO_AUDIO } from '../../modules/audio/audio-scripts.service.js';
import { defineTool } from './define-tool.js';
import { obterServico, type AudiosParaTools } from './servicos.js';

/**
 * Agente de Conteúdos, criação. Salva o texto de um áudio novo a partir de um resumo, de um material ou de um texto
 * livre. Não gera o WAV nem gasta cota de voz: a pessoa aperta Ouvir depois. O userId vem do ctx.
 */
export const prepararAudio = defineTool({
  name: 'preparar_audio',
  description:
    'Prepara um áudio para a pessoa ouvir (cria o texto narrado e devolve o id; o áudio em si é gerado quando ela ' +
    'aperta Ouvir). Informe exatamente UMA origem: `resumoId` (de um resumo criado por gerar_resumo), `materialId` ' +
    `(só materiais curtos) ou \`texto\` livre. O texto final precisa ter até ${MAX_CARACTERES_DO_AUDIO} caracteres: ` +
    'para material longo, gere o resumo antes. `estilo` é calmo (padrão) ou animado. Cria um registro novo e não ' +
    'altera nem apaga nada. Devolve só o id e o tamanho.',
  parameters: z.object({
    resumoId: z.uuid().optional().describe('Id de um resumo da pessoa, vindo de gerar_resumo.'),
    materialId: z.uuid().optional().describe('Id de um material curto da pessoa, vindo de listar_materiais.'),
    texto: z.string().trim().min(1).max(MAX_CARACTERES_DO_AUDIO).optional().describe('Texto livre a narrar.'),
    estilo: z.enum(['calmo', 'animado']).optional().describe('Estilo da voz. Padrão: calmo.'),
  }),
  async execute(args, ctx) {
    const { estilo, ...origem } = args;
    if (Object.values(origem).filter((o) => o !== undefined).length !== 1) {
      throw new ValidationError('Informe só uma origem: resumoId, materialId ou texto.');
    }
    const audios = obterServico<AudiosParaTools>(ctx, 'audios');
    const audio = await audios.preparar(ctx.userId, { ...origem, estilo });
    return { id: audio.id, caracteres: audio.caracteres, estilo: audio.estilo };
  },
});
