import express from 'express';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { pino } from 'pino';
import { createErrorHandler } from './error-handler.js';
import { arquivoEnviado, createUpload, detectarFormato, type FormatoDeArquivo } from './upload.js';

const ascii = (texto: string) => Buffer.from(texto, 'latin1');
const comResto = (inicio: Buffer, total = 64) =>
  Buffer.concat([inicio, Buffer.alloc(Math.max(0, total - inicio.length), 0x20)]);

/** Áudios mínimos: só os bytes iniciais que a detecção lê. */
const AMOSTRAS: Record<FormatoDeArquivo, Buffer> = {
  mp3: comResto(ascii('ID3\x04\x00')),
  m4a: comResto(Buffer.concat([Buffer.from([0, 0, 0, 0x20]), ascii('ftypM4A ')])),
  wav: comResto(Buffer.concat([ascii('RIFF'), Buffer.from([0x24, 0, 0, 0]), ascii('WAVEfmt ')])),
  webm: comResto(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f])),
  ogg: comResto(ascii('OggS\x00\x02')),
  pdf: comResto(ascii('%PDF-1.7\n')),
};

describe('detectarFormato', () => {
  it.each(Object.entries(AMOSTRAS))('MAU-03: reconhece %s pela assinatura', (formato, bytes) => {
    expect(detectarFormato(bytes)?.formato).toBe(formato);
  });

  it('MAU-03: reconhece mp3 sem ID3 pelo frame MPEG válido', () => {
    expect(detectarFormato(comResto(Buffer.from([0xff, 0xfb, 0x90, 0x00])))?.formato).toBe('mp3');
  });

  it.each([['mp42'], ['isom']])('MAU-03: reconhece m4a com a marca %s', (marca) => {
    const bytes = comResto(Buffer.concat([Buffer.from([0, 0, 0, 0x20]), ascii(`ftyp${marca}`)]));
    expect(detectarFormato(bytes)?.formato).toBe('m4a');
  });

  it('MAU-03: recusa mp4 de outra marca (ex.: heic)', () => {
    const bytes = comResto(Buffer.concat([Buffer.from([0, 0, 0, 0x20]), ascii('ftypheic')]));
    expect(detectarFormato(bytes)).toBeNull();
  });

  it('MAU-03: recusa texto, mesmo que o nome fosse .mp3', () => {
    expect(detectarFormato(ascii('olá, isto é só um texto'))).toBeNull();
  });

  it('MAU-03: recusa RIFF que não é WAVE (ex.: AVI)', () => {
    expect(
      detectarFormato(comResto(Buffer.concat([ascii('RIFF'), Buffer.from([0, 0, 0, 0]), ascii('AVI ')]))),
    ).toBeNull();
  });

  it('MAU-03: recusa frame sync com versão, camada, bitrate ou taxa reservados', () => {
    expect(detectarFormato(comResto(Buffer.from([0xff, 0xe9, 0x90, 0x00])))).toBeNull(); // versão reservada
    expect(detectarFormato(comResto(Buffer.from([0xff, 0xf1, 0x90, 0x00])))).toBeNull(); // camada 0 (AAC ADTS)
    expect(detectarFormato(comResto(Buffer.from([0xff, 0xfb, 0xf0, 0x00])))).toBeNull(); // bitrate inválido
    expect(detectarFormato(comResto(Buffer.from([0xff, 0xfb, 0x9c, 0x00])))).toBeNull(); // taxa inválida
  });

  it('MAU-03: arquivo vazio ou curto demais não é reconhecido', () => {
    expect(detectarFormato(Buffer.alloc(0))).toBeNull();
    expect(detectarFormato(ascii('Og'))).toBeNull();
  });
});

const LIMITE = 1024;

function montarApp(formatos: FormatoDeArquivo[] = ['mp3', 'ogg']) {
  const app = express();
  app.post('/up', createUpload({ campo: 'arquivo', limiteBytes: LIMITE, formatos }), (req, res) => {
    const arquivo = arquivoEnviado(req);
    res.json({
      formato: arquivo.formato,
      mimeType: arquivo.mimeType,
      nome: arquivo.nomeOriginal,
      tamanho: arquivo.buffer.length,
      corpo: req.body,
    });
  });
  app.use(createErrorHandler(pino({ level: 'silent' })));
  return app;
}

describe('createUpload', () => {
  it('MAT-04: aceita um áudio do formato permitido e entrega buffer, formato e campos de texto', async () => {
    const res = await request(montarApp())
      .post('/up')
      .field('titulo', 'Aula 1')
      .attach('arquivo', AMOSTRAS.ogg, { filename: 'gravação.ogg', contentType: 'application/octet-stream' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ formato: 'ogg', mimeType: 'audio/ogg', nome: 'gravação.ogg', tamanho: 64 });
    expect(res.body.corpo).toEqual({ titulo: 'Aula 1' });
  });

  it('MAU-03: texto renomeado para .mp3 responde 415 UNSUPPORTED_FILE_TYPE', async () => {
    const res = await request(montarApp())
      .post('/up')
      .attach('arquivo', Buffer.from('olá'), { filename: 'aula.mp3', contentType: 'audio/mpeg' });
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');
  });

  it('MAT-05: formato conhecido mas fora da lista da rota responde 415', async () => {
    const res = await request(montarApp(['mp3']))
      .post('/up')
      .attach('arquivo', AMOSTRAS.ogg, { filename: 'a.ogg' });
    expect(res.status).toBe(415);
  });

  it('MAT-05: arquivo acima do limite responde 413 FILE_TOO_LARGE', async () => {
    const res = await request(montarApp())
      .post('/up')
      .attach('arquivo', Buffer.concat([AMOSTRAS.ogg, Buffer.alloc(LIMITE)]), { filename: 'a.ogg' });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
  });

  it('MAT-05: arquivo exatamente no limite é aceito', async () => {
    const res = await request(montarApp())
      .post('/up')
      .attach('arquivo', Buffer.concat([AMOSTRAS.ogg, Buffer.alloc(LIMITE - AMOSTRAS.ogg.length)]), {
        filename: 'a.ogg',
      });
    expect(res.status).toBe(200);
    expect(res.body.tamanho).toBe(LIMITE);
  });

  it('MAU-02: sem o campo arquivo responde 400 VALIDATION_ERROR', async () => {
    const res = await request(montarApp()).post('/up').field('titulo', 'Sem arquivo');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('MAU-02: requisição que não é multipart responde 400 VALIDATION_ERROR', async () => {
    const res = await request(montarApp()).post('/up').send({ titulo: 'json' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('MAU-02: arquivo em campo com outro nome responde 400 VALIDATION_ERROR', async () => {
    const res = await request(montarApp()).post('/up').attach('outro', AMOSTRAS.ogg, { filename: 'a.ogg' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('MAU-02: multipart malformado (cabeçalho da parte inválido) responde 400, não 500', async () => {
    const corpo =
      '--X\r\nContent-Disposition: form-data; name="arquivo"; filename="a\tb\u0007.ogg"\r\n\r\nOggS\r\n--X--\r\n';
    const res = await request(montarApp())
      .post('/up')
      .set('Content-Type', 'multipart/form-data; boundary=X')
      .send(corpo);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('MAU-02: mais de um arquivo responde 400 VALIDATION_ERROR', async () => {
    const res = await request(montarApp())
      .post('/up')
      .attach('arquivo', AMOSTRAS.ogg, { filename: 'a.ogg' })
      .attach('arquivo', AMOSTRAS.ogg, { filename: 'b.ogg' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
