import { NotFoundError, ValidationError } from '../../lib/errors.js';
import type { ResumoSalvo } from '../summaries/summaries.schemas.js';
import type { AudioRepository } from './audio.repository.js';
import type { AudioPreparado, PrepararAudioInput } from './audio.schemas.js';

/** Tamanho máximo do texto de um áudio. Acima disso a voz natural não cabe na cota diária nem no tempo de resposta. */
export const MAX_CARACTERES_DO_AUDIO = 5000;

/** O que o service precisa dos resumos (o `SummariesRepository` cumpre; resumo de outra pessoa é `null`). */
export interface ResumosParaAudio {
  buscarPorId(userId: string, id: string): Promise<ResumoSalvo | null>;
}

/** O que o service precisa dos materiais (o `MaterialsService` cumpre `lerParte`). */
export interface MateriaisParaAudio {
  lerParte(
    userId: string,
    id: string,
    parte: number,
    tamanhoDaParte: number,
  ): Promise<{ texto: string; totalDePartes: number }>;
}

/** Texto narrável de um resumo: título, resumo e pontos-chave. As perguntas de revisão ficam de fora. */
function narrarResumo(resumo: ResumoSalvo): string {
  return [resumo.titulo + '.', resumo.resumo, 'Pontos principais:', ...resumo.pontosChave.map((p) => `${p}.`)].join(
    ' ',
  );
}

/**
 * Prepara o texto de um áudio (preparar_audio, CON-03). Só grava o `AudioScript`: o WAV é gerado depois, sob demanda,
 * por `GET /audio/:id/wav`, e a cota de voz natural é cobrada lá. Não conhece Express.
 */
export class AudioScriptsService {
  constructor(
    private readonly repository: AudioRepository,
    private readonly resumos: ResumosParaAudio,
    private readonly materiais: MateriaisParaAudio,
  ) {}

  async preparar(userId: string, input: PrepararAudioInput): Promise<AudioPreparado> {
    const origens = [input.resumoId, input.materialId, input.texto].filter((o) => o !== undefined);
    if (origens.length !== 1) {
      throw new ValidationError('Informe só uma origem: resumoId, materialId ou texto.');
    }

    let origemTipo: 'resumo' | 'material' | 'texto';
    let origemId: string | null = null;
    let texto: string;

    if (input.resumoId) {
      const resumo = await this.resumos.buscarPorId(userId, input.resumoId); // de outra pessoa: null
      if (!resumo) throw new NotFoundError('Resumo não encontrado.');
      origemTipo = 'resumo';
      origemId = resumo.id;
      texto = narrarResumo(resumo);
    } else if (input.materialId) {
      const lido = await this.materiais.lerParte(userId, input.materialId, 1, MAX_CARACTERES_DO_AUDIO); // NOT_FOUND se não for dela
      if (lido.totalDePartes > 1) {
        throw new ValidationError(
          `O material é longo demais para um áudio (máximo de ${MAX_CARACTERES_DO_AUDIO} caracteres). Gere um resumo e use o resumoId.`,
        );
      }
      origemTipo = 'material';
      origemId = input.materialId;
      texto = lido.texto;
    } else {
      origemTipo = 'texto';
      texto = input.texto ?? '';
    }

    texto = texto.trim();
    if (!texto) throw new ValidationError('Não há texto para narrar.');
    if (texto.length > MAX_CARACTERES_DO_AUDIO) {
      throw new ValidationError(
        `O texto do áudio tem ${texto.length} caracteres e o máximo é ${MAX_CARACTERES_DO_AUDIO}. Use um texto ou resumo menor.`,
      );
    }

    return this.repository.criar(userId, { origemTipo, origemId, textoFinal: texto, estilo: input.estilo ?? 'calmo' });
  }
}
