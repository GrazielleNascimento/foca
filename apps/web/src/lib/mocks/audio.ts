import { http, HttpResponse, type HttpHandler } from 'msw';
import { idDaPessoaNaSessao } from './auth';

/**
 * Mock de GET /audio/:id/wav (specs/GRA-09-voz-natural.md): devolve 0,5 s de silêncio em WAV
 * para qualquer id. Sai junto com `handlersDeAuth`, quando os e2e do front usarem a API real.
 */
function wavDeSilencio(segundos = 0.5, taxa = 24_000): ArrayBuffer {
  const bytesDeAudio = Math.round(segundos * taxa) * 2;
  const wav = new DataView(new ArrayBuffer(44 + bytesDeAudio));
  const escrever = (posicao: number, texto: string) => {
    for (let i = 0; i < texto.length; i++) wav.setUint8(posicao + i, texto.charCodeAt(i));
  };
  escrever(0, 'RIFF');
  wav.setUint32(4, 36 + bytesDeAudio, true);
  escrever(8, 'WAVEfmt ');
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true);
  wav.setUint16(22, 1, true);
  wav.setUint32(24, taxa, true);
  wav.setUint32(28, taxa * 2, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  escrever(36, 'data');
  wav.setUint32(40, bytesDeAudio, true);
  return wav.buffer;
}

export const handlersDeAudio: HttpHandler[] = [
  http.get('*/api/v1/audio/:id/wav', () => {
    if (!idDaPessoaNaSessao()) {
      return HttpResponse.json(
        { error: { code: 'UNAUTHORIZED', message: 'Sua sessão expirou. Entre de novo.' } },
        { status: 401 },
      );
    }
    return HttpResponse.arrayBuffer(wavDeSilencio(), {
      headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' },
    });
  }),
];
