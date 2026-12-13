import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { instalarDitado } from '@/test/voz';
import { acrescentarDitado } from '../services/texto';
import { MicButton } from './MicButton';

afterEach(() => {
  // Desmonta antes de tirar a API simulada: ao sair da tela, o botão para a voz ou o microfone.
  cleanup();
  vi.unstubAllGlobals();
});

describe('MicButton', () => {
  it('AV-10 e MAT-11: não aparece quando o navegador não tem SpeechRecognition', () => {
    const { container } = render(<MicButton campo="Título" aoTranscrever={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('MAT-11: ditar começa a ouvir em português e entrega só as frases finais', async () => {
    const ditado = instalarDitado();
    const aoTranscrever = vi.fn();
    const usuario = userEvent.setup();
    render(<MicButton campo="Título" aoTranscrever={aoTranscrever} />);

    await usuario.click(screen.getByRole('button', { name: 'Ditar no campo Título' }));

    const reconhecimento = ditado.reconhecimento;
    expect(reconhecimento.start).toHaveBeenCalled();
    expect(reconhecimento.lang).toBe('pt-BR');
    expect(reconhecimento.continuous).toBe(true);
    expect(reconhecimento.interimResults).toBe(false);

    act(() => {
      reconhecimento.falar('estudar derivadas', false);
      reconhecimento.falar(' estudar derivadas ');
    });
    expect(aoTranscrever).toHaveBeenCalledTimes(1);
    expect(aoTranscrever).toHaveBeenCalledWith('estudar derivadas');
  });

  it('VOZ-01: o botão tem nome acessível, informa se está ouvindo e para ao clicar de novo', async () => {
    const ditado = instalarDitado();
    const usuario = userEvent.setup();
    render(<MicButton campo="Título" aoTranscrever={vi.fn()} />);
    const botao = screen.getByRole('button', { name: 'Ditar no campo Título' });
    expect(botao).toHaveAttribute('aria-pressed', 'false');

    await usuario.click(botao);
    expect(botao).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Ouvindo');

    await usuario.click(botao);
    expect(ditado.reconhecimento.stop).toHaveBeenCalled();
    expect(botao).toHaveAttribute('aria-pressed', 'false');
  });

  it.each([
    ['not-allowed', 'Permita o uso do microfone para ditar.'],
    ['no-speech', 'Não ouvimos nada. Tente de novo.'],
    ['network', 'O ditado precisa de internet. Confira a conexão e tente de novo.'],
    ['audio-capture', 'Não foi possível usar o ditado. Tente de novo.'],
  ])('VOZ-02: erro %s mostra a mensagem em português e volta o botão ao início', async (erro, mensagem) => {
    const ditado = instalarDitado();
    const usuario = userEvent.setup();
    render(<MicButton campo="Título" aoTranscrever={vi.fn()} />);
    await usuario.click(screen.getByRole('button', { name: 'Ditar no campo Título' }));

    act(() => {
      ditado.reconhecimento.falhar(erro);
    });

    expect(screen.getByRole('alert')).toHaveTextContent(mensagem);
    expect(screen.getByRole('button', { name: 'Ditar no campo Título' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('VOZ-02: parar o ditado (aborted) não mostra erro', async () => {
    const ditado = instalarDitado();
    const usuario = userEvent.setup();
    render(<MicButton campo="Título" aoTranscrever={vi.fn()} />);
    await usuario.click(screen.getByRole('button', { name: 'Ditar no campo Título' }));

    act(() => {
      ditado.reconhecimento.falhar('aborted');
    });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('MAT-11: sair da tela durante o ditado desliga o microfone', async () => {
    const ditado = instalarDitado();
    const usuario = userEvent.setup();
    const { unmount } = render(<MicButton campo="Título" aoTranscrever={vi.fn()} />);
    await usuario.click(screen.getByRole('button', { name: 'Ditar no campo Título' }));

    unmount();

    expect(ditado.reconhecimento.abort).toHaveBeenCalled();
  });
});

describe('acrescentarDitado', () => {
  it.each([
    ['', 'olá', 'olá'],
    ['Estudar', 'derivadas', 'Estudar derivadas'],
    ['Estudar ', 'derivadas', 'Estudar derivadas'],
    ['Estudar', '', 'Estudar'],
  ])('MAT-11: junta "%s" e "%s" com um espaço só', (atual, fala, esperado) => {
    expect(acrescentarDitado(atual, fala)).toBe(esperado);
  });
});
