import type { Request, RequestHandler, Response } from 'express';
import multer, { MulterError } from 'multer';
import { FileTooLargeError, UnsupportedFileTypeError, ValidationError } from '../lib/errors.js';

/**
 * Upload de um arquivo `multipart/form-data`, só em memória, reutilizável (áudio na MAR-03, PDF na MAT-02).
 * O tipo é conferido pelos bytes iniciais do arquivo, nunca pela extensão nem pelo Content-Type que o
 * cliente declarou. Nada vai para o disco: o buffer vive só durante a requisição.
 */

export type FormatoDeArquivo = 'mp3' | 'm4a' | 'wav' | 'webm' | 'ogg' | 'pdf';

export interface FormatoDetectado {
  formato: FormatoDeArquivo;
  /** Tipo MIME pelo conteúdo (o que o provedor recebe), não o declarado pelo cliente. */
  mimeType: string;
}

const MIME: Record<FormatoDeArquivo, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  webm: 'audio/webm',
  ogg: 'audio/ogg',
  pdf: 'application/pdf',
};

const MARCAS_M4A = new Set(['M4A ', 'mp42', 'isom']);

const ehFrameMpeg = (b: Buffer): boolean => {
  if (b.length < 4 || b[0] !== 0xff || ((b[1] ?? 0) & 0xe0) !== 0xe0) return false;
  const versao = ((b[1] ?? 0) >> 3) & 0b11;
  const camada = ((b[1] ?? 0) >> 1) & 0b11;
  const bitrate = ((b[2] ?? 0) >> 4) & 0b1111;
  const taxa = ((b[2] ?? 0) >> 2) & 0b11;
  // Versão 01 e camada 00 são reservadas (a camada 00 é o AAC ADTS); bitrate 1111 e taxa 11 são inválidos.
  return versao !== 0b01 && camada !== 0b00 && bitrate !== 0b1111 && taxa !== 0b11;
};

/** Reconhece o formato pelos bytes iniciais. `null` se não for nenhum dos formatos conhecidos. */
export function detectarFormato(bytes: Buffer): FormatoDetectado | null {
  const achou = (formato: FormatoDeArquivo): FormatoDetectado => ({ formato, mimeType: MIME[formato] });
  const texto = (inicio: number, fim: number) => bytes.subarray(inicio, fim).toString('latin1');

  if (texto(0, 5) === '%PDF-') return achou('pdf');
  if (texto(0, 4) === 'OggS') return achou('ogg');
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return achou('webm');
  }
  if (texto(0, 4) === 'RIFF' && texto(8, 12) === 'WAVE') return achou('wav');
  if (texto(4, 8) === 'ftyp' && MARCAS_M4A.has(texto(8, 12))) return achou('m4a');
  if (texto(0, 3) === 'ID3' || ehFrameMpeg(bytes)) return achou('mp3');
  return null;
}

export interface ArquivoEnviado extends FormatoDetectado {
  buffer: Buffer;
  /** Nome que o cliente informou (só para exibir; pode ter qualquer coisa). */
  nomeOriginal: string;
}

export interface OpcoesDeUpload {
  /** Nome do campo do formulário que traz o arquivo. */
  campo: string;
  limiteBytes: number;
  formatos: readonly FormatoDeArquivo[];
}

const enviados = new WeakMap<Request, ArquivoEnviado>();

/** O arquivo já validado por `createUpload`. Só chame em rota que passou pelo middleware. */
export function arquivoEnviado(req: Request): ArquivoEnviado {
  const arquivo = enviados.get(req);
  if (!arquivo) throw new Error('arquivoEnviado: a rota não passou pelo middleware de upload.');
  return arquivo;
}

/**
 * Middleware que lê um único arquivo no campo `campo`, em memória, com o limite de tamanho (413) e a
 * conferência de tipo pela assinatura (415). Sem arquivo ou com campo errado: 400 VALIDATION_ERROR.
 * Os campos de texto do formulário ficam em `req.body`. Coloque DEPOIS do `requireAuth`.
 */
export function createUpload({ campo, limiteBytes, formatos }: OpcoesDeUpload): RequestHandler {
  // O @types/multer traz o @types/express v4, incompatível com os tipos do Express 5 do projeto: o cast é só de
  // tipo (o multer 2 funciona normalmente no Express 5) e fica restrito a esta linha.
  const leitor = multer({
    storage: multer.memoryStorage(),
    // O nome do arquivo chega em UTF-8 nos navegadores; sem isso "gravação.ogg" vira lixo.
    defParamCharset: 'utf8',
    limits: { fileSize: limiteBytes, files: 1, fields: 10, fieldSize: 10 * 1024, parts: 12 },
  }).single(campo) as unknown as (req: Request, res: Response, next: (erro?: unknown) => void) => void;

  return (req, res, next) => {
    leitor(req, res, (erro?: unknown) => {
      if (erro) {
        next(traduzir(erro, campo));
        return;
      }
      const recebido = req.file;
      if (!recebido) {
        next(new ValidationError(`Envie um arquivo no campo "${campo}".`));
        return;
      }
      const detectado = detectarFormato(recebido.buffer);
      if (!detectado || !formatos.includes(detectado.formato)) {
        next(new UnsupportedFileTypeError(`Formato não aceito. Envie um arquivo ${formatos.join(', ')}.`));
        return;
      }
      enviados.set(req, { ...detectado, buffer: recebido.buffer, nomeOriginal: recebido.originalname });
      next();
    });
  };
}

function traduzir(erro: unknown, campo: string): unknown {
  if (!(erro instanceof MulterError)) {
    // Corpo que não é multipart ou cortado no meio: o cliente mandou algo malformado.
    const mensagem = (erro as { message?: string } | null)?.message ?? '';
    if (/multipart|boundary|unexpected end|content-type|malformed/i.test(mensagem)) {
      return new ValidationError(`Envie o arquivo no campo "${campo}" como multipart/form-data.`);
    }
    return erro;
  }
  if (erro.code === 'LIMIT_FILE_SIZE') return new FileTooLargeError('O arquivo passa do tamanho máximo permitido.');
  return new ValidationError(`Envio inválido: use um único arquivo no campo "${campo}".`);
}
