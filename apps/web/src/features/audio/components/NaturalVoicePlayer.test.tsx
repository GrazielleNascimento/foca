import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handlersDeAudio } from '@/lib/mocks/audio';
import { criarSessaoNoMock, handlersDeAuth } from '@/lib/mocks/auth';
import { instalarFetchDoMock } from '@/test/fetchDoMock';
import { instalarSinteseDeVoz } from '@/test/voz';
import { NaturalVoicePlayer } from './NaturalVoicePlayer';

let mock: ReturnType<typeof instalarFetchDoMock>;
const criarUrl = vi.fn<(arquivo: Blob) => string>(() => 'blob:foca/audio-1');
const liberarUrl = vi.fn<(url: string) => void>();

beforeEach(() => {
  mock = instalarFetchDoMock([...handlersDeAuth, ...handlersDeAudio]);
  criarSessaoNoMock('ana@exemplo.com');
  // O jsdom não tem URL.createObjectURL.
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: criarUrl, revokeObjectURL: liberarUrl }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  criarUrl.mockClear();
  liberarUrl.mockClear();
  localStorage.clear();
});

const ID = '11111111-1111-4111-8111-111111111111';

describe('NaturalVoicePlayer', () => {
  it('AV-02: Voz natural busca o WAV na API, mostra o player e o link para baixar', async () => {
    const usuario = userEvent.setup();
    render(<NaturalVoicePlayer audioId={ID} texto="A derivada mede a variação." />);

    await usuario.click(screen.getByRole('button', { name: 'Voz natural' }));

    const player = await screen.findByLabelText('Voz natural');
    expect(player.tagName).toBe('AUDIO');
    expect(player).toHaveAttribute('src', 'blob:foca/audio-1');
    const baixar = screen.getByRole('link', { name: 'Baixar' });
    expect(baixar).toHaveAttribute('href', 'blob:foca/audio-1');
    expect(baixar).toHaveAttribute('download', 'foca-voz-natural.wav');
    const arquivo = criarUrl.mock.calls[0]?.[0];
    expect(arquivo?.type).toBe('audio/wav');
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe(`/api/v1/audio/${ID}/wav`);
  });

  it('AV-02: ao sair da tela, libera o áudio da memória (nada fica guardado)', async () => {
    const usuario = userEvent.setup();
    const { unmount } = render(<NaturalVoicePlayer audioId={ID} texto="Texto" />);
    await usuario.click(screen.getByRole('button', { name: 'Voz natural' }));
    await screen.findByRole('link', { name: 'Baixar' });

    unmount();

    expect(liberarUrl).toHaveBeenCalledWith('blob:foca/audio-1');
  });

  it('AV-03: se a voz natural falhar, avisa e oferece o Ouvir do navegador', async () => {
    instalarSinteseDeVoz();
    mock.usarHandler(
      http.get('*/api/v1/audio/:id/wav', () =>
        HttpResponse.json(
          {
            error: {
              code: 'AI_UNAVAILABLE',
              message: 'A IA está indisponível no momento. Tente novamente em instantes.',
            },
          },
          { status: 503 },
        ),
      ),
    );
    const usuario = userEvent.setup();
    render(<NaturalVoicePlayer audioId={ID} texto="A derivada mede a variação." />);

    await usuario.click(screen.getByRole('button', { name: 'Voz natural' }));

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('A voz natural não está disponível agora. Você pode ouvir com a voz do navegador.');
    expect(screen.getByRole('button', { name: 'Ouvir' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Baixar' })).not.toBeInTheDocument();
  });

  it('AV-03: tentar de novo depois da falha busca o áudio outra vez', async () => {
    mock.usarHandler(http.get('*/api/v1/audio/:id/wav', () => HttpResponse.error()));
    const usuario = userEvent.setup();
    render(<NaturalVoicePlayer audioId={ID} texto="Texto" />);
    await usuario.click(screen.getByRole('button', { name: 'Voz natural' }));
    await screen.findByRole('alert');

    mock.limparHandlers();
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(await screen.findByRole('link', { name: 'Baixar' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('AV-02: enquanto gera, avisa e desliga o botão', async () => {
    let liberar: () => void = () => undefined;
    mock.usarHandler(
      http.get('*/api/v1/audio/:id/wav', async () => {
        await new Promise<void>((resolver) => {
          liberar = resolver;
        });
        return HttpResponse.error();
      }),
    );
    const usuario = userEvent.setup();
    render(<NaturalVoicePlayer audioId={ID} texto="Texto" />);

    await usuario.click(screen.getByRole('button', { name: 'Voz natural' }));

    expect(screen.getByRole('button', { name: 'Gerando a voz natural…' })).toBeDisabled();
    liberar();
    await screen.findByRole('alert');
  });
});
