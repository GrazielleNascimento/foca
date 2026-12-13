import { describe, expect, it, vi } from 'vitest';
import { TranscriptionUnavailableError } from '../../lib/errors.js';
import { FakeSttProvider, createSttProvider, GroqSttProvider, step } from './index.js';

const CHAVE = 'gsk_chave-super-secreta';
const audio = Buffer.from('OggS-conteudo');
const params = { audio, mimeType: 'audio/ogg', nomeArquivo: 'audio.ogg' };

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

function groqCom(fetchSimulado: typeof fetch, extra: { timeoutMs?: number } = {}) {
  return new GroqSttProvider({ apiKey: CHAVE, model: 'whisper-teste', fetch: fetchSimulado, ...extra });
}

describe('GroqSttProvider', () => {
  it('MAU-07: envia o áudio com o modelo, idioma pt e verbose_json, com a chave só no cabeçalho', async () => {
    const fetchSimulado = vi.fn<typeof fetch>(async () => json({ text: ' Olá, turma. ', duration: 95.2 }));
    const resultado = await groqCom(fetchSimulado).transcribe(params);

    expect(resultado).toEqual({ text: 'Olá, turma.', durationSec: 95.2 });
    const [url, init] = fetchSimulado.mock.calls[0]!;
    expect(String(url)).toBe('https://api.groq.com/openai/v1/audio/transcriptions');
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${CHAVE}`);
    const form = init?.body as FormData;
    expect(form.get('model')).toBe('whisper-teste');
    expect(form.get('language')).toBe('pt');
    expect(form.get('response_format')).toBe('verbose_json');
    const arquivo = form.get('file') as File;
    expect(arquivo.name).toBe('audio.ogg');
    expect(arquivo.type).toBe('audio/ogg');
    expect(arquivo.size).toBe(audio.length);
  });

  it.each([401, 429, 500, 503])(
    'MAU-07: HTTP %i vira TranscriptionUnavailableError sem a chave nem a resposta',
    async (status) => {
      const fetchSimulado = vi.fn<typeof fetch>(async () => json({ error: { message: `segredo ${CHAVE}` } }, status));
      const erro = await groqCom(fetchSimulado)
        .transcribe(params)
        .catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(TranscriptionUnavailableError);
      const e = erro as TranscriptionUnavailableError;
      expect(e.status).toBe(503);
      expect(e.code).toBe('TRANSCRIPTION_UNAVAILABLE');
      expect(e.message).not.toContain(CHAVE);
      expect(e.message).not.toContain('segredo');
    },
  );

  it('MAU-07: falha de rede vira TranscriptionUnavailableError e a cause não leva o cabeçalho Authorization', async () => {
    const fetchSimulado = vi.fn<typeof fetch>(async () => {
      throw new TypeError('fetch failed');
    });
    const erro = (await groqCom(fetchSimulado)
      .transcribe(params)
      .catch((e: unknown) => e)) as TranscriptionUnavailableError;
    expect(erro).toBeInstanceOf(TranscriptionUnavailableError);
    expect(JSON.stringify({ m: erro.message, c: String(erro.cause) })).not.toContain(CHAVE);
  });

  it('MAU-07: timeout vira TranscriptionUnavailableError', async () => {
    const fetchSimulado = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
    const erro = await groqCom(fetchSimulado, { timeoutMs: 20 })
      .transcribe(params)
      .catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(TranscriptionUnavailableError);
  });

  it('MAU-07: o signal de quem chamou também cancela e vira TranscriptionUnavailableError', async () => {
    const fetchSimulado = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
    const controlador = new AbortController();
    const promessa = groqCom(fetchSimulado).transcribe({ ...params, signal: controlador.signal });
    controlador.abort(new Error('cliente saiu'));
    await expect(promessa).rejects.toBeInstanceOf(TranscriptionUnavailableError);
  });

  it.each([
    ['corpo que não é JSON', () => new Response('<html>oops</html>', { status: 200 })],
    ['JSON sem text', () => json({ duration: 3 })],
    ['JSON sem duration', () => json({ text: 'oi' })],
    ['duration negativa', () => json({ text: 'oi', duration: -1 })],
    ['duration que não é número', () => json({ text: 'oi', duration: 'longa' })],
  ])('MAU-07: resposta inválida (%s) vira TranscriptionUnavailableError', async (_nome, resposta) => {
    const fetchSimulado = vi.fn<typeof fetch>(async () => resposta());
    await expect(groqCom(fetchSimulado).transcribe(params)).rejects.toBeInstanceOf(TranscriptionUnavailableError);
  });

  it('MAU-07: texto vazio com duração válida NÃO é erro (a rota decide que é silêncio)', async () => {
    const fetchSimulado = vi.fn<typeof fetch>(async () => json({ text: '  ', duration: 4 }));
    expect(await groqCom(fetchSimulado).transcribe(params)).toEqual({ text: '', durationSec: 4 });
  });
});

describe('createSttProvider', () => {
  it('MAU-08: recusa groq sem GROQ_API_KEY', () => {
    expect(() => createSttProvider({ STT_PROVIDER: 'groq', STT_MODEL: 'm', GROQ_API_KEY: undefined })).toThrowError(
      /GROQ_API_KEY/,
    );
  });

  it('MAU-08: cria o provedor groq com a chave', () => {
    const provedor = createSttProvider({ STT_PROVIDER: 'groq', STT_MODEL: 'm', GROQ_API_KEY: CHAVE });
    expect(provedor.name).toBe('groq');
    expect(provedor.model).toBe('m');
  });

  it('MAU-08: cria o fake sem chave', () => {
    expect(createSttProvider({ STT_PROVIDER: 'fake', STT_MODEL: 'm', GROQ_API_KEY: undefined }).name).toBe('fake');
  });
});

describe('FakeSttProvider', () => {
  it('MAT-04: responde a fila em ordem e registra as chamadas', async () => {
    const fake = new FakeSttProvider([step.text('primeira', 10), step.text('segunda', 20.5)]);
    expect(await fake.transcribe(params)).toEqual({ text: 'primeira', durationSec: 10 });
    expect(await fake.transcribe(params)).toEqual({ text: 'segunda', durationSec: 20.5 });
    expect(fake.calls).toHaveLength(2);
    expect(fake.pending).toBe(0);
  });

  it('MAT-06: o passo de erro lança TranscriptionUnavailableError', async () => {
    const fake = new FakeSttProvider([step.error(new Error('cota'))]);
    await expect(fake.transcribe(params)).rejects.toBeInstanceOf(TranscriptionUnavailableError);
  });

  it('MAT-04: fila vazia lança Error comum (roteiro do teste incompleto)', async () => {
    const erro = await new FakeSttProvider().transcribe(params).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(Error);
    expect(erro).not.toBeInstanceOf(TranscriptionUnavailableError);
  });
});
