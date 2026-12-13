import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { instalarSinteseDeVoz } from '@/test/voz';
import { ListenButton } from './ListenButton';

afterEach(() => {
  // Desmonta antes de tirar a API simulada: ao sair da tela, o botão para a voz ou o microfone.
  cleanup();
  vi.unstubAllGlobals();
});

describe('ListenButton', () => {
  it('AV-10: não aparece quando o navegador não tem speechSynthesis', () => {
    const { container } = render(<ListenButton texto="Olá" />);

    expect(container).toBeEmptyDOMElement();
  });

  it('AV-01: Ouvir lê o texto em português e mostra Pausar e Parar', async () => {
    const voz = instalarSinteseDeVoz([
      { lang: 'en-US', name: 'Inglês' },
      { lang: 'pt-BR', name: 'Português' },
    ]);
    const usuario = userEvent.setup();
    render(<ListenButton texto="A derivada mede a variação." />);

    await usuario.click(screen.getByRole('button', { name: 'Ouvir' }));

    expect(voz.faladas).toHaveLength(1);
    expect(voz.faladas[0]?.text).toBe('A derivada mede a variação.');
    expect(voz.faladas[0]?.lang).toBe('pt-BR');
    expect(voz.faladas[0]?.voice?.name).toBe('Português');
    expect(screen.getByRole('button', { name: 'Pausar leitura' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Parar leitura' })).toBeInTheDocument();
  });

  it('AV-01: pausar, retomar e parar chamam o navegador e trocam os botões', async () => {
    const voz = instalarSinteseDeVoz();
    const usuario = userEvent.setup();
    render(<ListenButton texto="Texto" />);
    await usuario.click(screen.getByRole('button', { name: 'Ouvir' }));

    await usuario.click(screen.getByRole('button', { name: 'Pausar leitura' }));
    expect(voz.sintese.pause).toHaveBeenCalled();
    await usuario.click(screen.getByRole('button', { name: 'Retomar leitura' }));
    expect(voz.sintese.resume).toHaveBeenCalled();
    await usuario.click(screen.getByRole('button', { name: 'Parar leitura' }));

    expect(voz.sintese.cancel).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Ouvir' })).toBeInTheDocument();
  });

  it('AV-01: texto longo é lido em trechos curtos, quebrando nas frases', async () => {
    const voz = instalarSinteseDeVoz();
    const usuario = userEvent.setup();
    const frase = 'Esta é uma frase de estudo com umas sessenta letras mais ou menos. ';
    render(<ListenButton texto={frase.repeat(8)} />);

    await usuario.click(screen.getByRole('button', { name: 'Ouvir' }));

    expect(voz.faladas.length).toBeGreaterThan(1);
    for (const fala of voz.faladas) {
      expect(fala.text.length).toBeLessThanOrEqual(200);
      expect(fala.text.endsWith('.')).toBe(true);
    }
    expect(voz.faladas.map((f) => f.text).join(' ')).toBe(frase.repeat(8).trim());
  });

  it('VOZ-01: os botões têm nome acessível com o rótulo e o estado é anunciado', async () => {
    instalarSinteseDeVoz();
    const usuario = userEvent.setup();
    render(<ListenButton texto="Texto" rotulo="resumo" />);

    await usuario.click(screen.getByRole('button', { name: 'Ouvir resumo' }));

    expect(screen.getByRole('group', { name: 'Leitura em voz alta: resumo' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Lendo em voz alta');
    await usuario.click(screen.getByRole('button', { name: 'Pausar leitura' }));
    expect(screen.getByRole('status')).toHaveTextContent('Leitura pausada');
  });

  it('VOZ-03: quando o texto acaba, o botão volta a Ouvir', async () => {
    const voz = instalarSinteseDeVoz();
    const usuario = userEvent.setup();
    render(<ListenButton texto="Fim." />);
    await usuario.click(screen.getByRole('button', { name: 'Ouvir' }));

    act(() => {
      voz.terminarProxima();
    });

    expect(screen.getByRole('button', { name: 'Ouvir' })).toBeInTheDocument();
  });

  it('VOZ-03: começar outra leitura para a anterior, e o botão anterior volta a Ouvir', async () => {
    instalarSinteseDeVoz();
    const usuario = userEvent.setup();
    render(
      <>
        <ListenButton texto="Primeiro." rotulo="primeiro" />
        <ListenButton texto="Segundo." rotulo="segundo" />
      </>,
    );

    await usuario.click(screen.getByRole('button', { name: 'Ouvir primeiro' }));
    await usuario.click(screen.getByRole('button', { name: 'Ouvir segundo' }));

    expect(screen.getByRole('button', { name: 'Ouvir primeiro' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ouvir segundo' })).not.toBeInTheDocument();
  });

  it('VOZ-03: sair da tela durante a leitura para a voz', async () => {
    const voz = instalarSinteseDeVoz();
    const usuario = userEvent.setup();
    const { unmount } = render(<ListenButton texto="Texto" />);
    await usuario.click(screen.getByRole('button', { name: 'Ouvir' }));
    voz.sintese.cancel.mockClear();

    unmount();

    expect(voz.sintese.cancel).toHaveBeenCalled();
  });
});
