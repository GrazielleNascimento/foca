import { z } from 'zod';

export const LIMITE_DE_CARACTERES_DO_TEXTO = 20_000;

/** O texto é aparado antes de contar e de salvar. Campo desconhecido (como userId) é descartado. */
export const criarMaterialTextoSchema = z.object({
  titulo: z.string().trim().min(1, 'obrigatório').max(200),
  texto: z
    .string()
    .trim()
    .min(1, 'obrigatório')
    .max(LIMITE_DE_CARACTERES_DO_TEXTO, `deve ter no máximo ${LIMITE_DE_CARACTERES_DO_TEXTO} caracteres`),
  subjectId: z.uuid().nullable().optional(),
});

/** Áudio: até 25 MB (limite do Whisper na Groq). A transcrição, ao contrário do texto colado, não tem teto de caracteres. */
export const LIMITE_DO_AUDIO_BYTES = 25 * 1024 * 1024;

const vazioParaUndefined = (valor: unknown) => (typeof valor === 'string' && valor.trim() === '' ? undefined : valor);

/** Campos de texto do formulário de um arquivo (áudio ou PDF). Campo desconhecido (como userId) é descartado. */
const camposDoArquivoSchema = z.object({
  titulo: z.preprocess(vazioParaUndefined, z.string().trim().min(1).max(200).optional()),
  subjectId: z.preprocess(vazioParaUndefined, z.uuid().optional()),
});
export const criarMaterialAudioSchema = camposDoArquivoSchema;
export const criarMaterialPdfSchema = camposDoArquivoSchema;

export const idDoMaterialSchema = z.object({ id: z.uuid() });

export type CriarMaterialTextoInput = z.infer<typeof criarMaterialTextoSchema>;
export type CriarMaterialAudioInput = z.infer<typeof criarMaterialAudioSchema>;
export type CriarMaterialPdfInput = z.infer<typeof criarMaterialPdfSchema>;

/** Material como a lista devolve: sem o texto completo (datas viram ISO UTC no JSON). */
export interface MaterialResumo {
  id: string;
  tipo: 'texto' | 'pdf' | 'audio';
  titulo: string;
  subjectId: string | null;
  criadoEm: Date;
}

/** Devolvido na criação: o resumo mais o tamanho, sem repetir o texto. */
export interface MaterialCriado extends MaterialResumo {
  caracteres: number;
}

/** Devolvido na criação por áudio: acrescenta a duração, em segundos arredondados para cima. */
export interface MaterialDeAudioCriado extends MaterialCriado {
  duracaoSeg: number;
}

/** Devolvido na criação por PDF: acrescenta o número de páginas. */
export interface MaterialDePdfCriado extends MaterialCriado {
  paginas: number;
}

/** Devolvido na leitura por id. */
export interface MaterialDetalhe extends MaterialCriado {
  textoCompleto: string;
}

/** Trecho devolvido pela busca por texto completo. */
export interface TrechoEncontrado {
  materialId: string;
  titulo: string;
  texto: string;
}
