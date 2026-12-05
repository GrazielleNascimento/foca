import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../../App';

const ABAS = ['Tarefas', 'Foco', 'Materiais', 'Planejar', 'Conteúdos'];

describe('casca navegável', () => {
  it('FRO-01: mostra as cinco abas na ordem Tarefas, Foco, Materiais, Planejar e Conteúdos', () => {
    render(<App />);

    const navegacao = screen.getByRole('navigation', { name: 'Áreas do FOCA' });
    const botoes = within(navegacao).getAllByRole('button');

    expect(botoes.map((botao) => botao.textContent)).toEqual(ABAS);
  });

  it('FRO-02: ao selecionar uma aba, mostra o conteúdo dela e a marca como selecionada', async () => {
    const usuario = userEvent.setup();
    render(<App />);

    await usuario.click(screen.getByRole('button', { name: 'Foco' }));

    expect(screen.getByRole('button', { name: 'Foco' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Tarefas' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('heading', { name: 'Foco', level: 1 })).toBeInTheDocument();
  });

  it('FRO-08: a tecla Tab leva o foco por todas as abas, na ordem visual', async () => {
    const usuario = userEvent.setup();
    render(<App />);

    const navegacao = screen.getByRole('navigation', { name: 'Áreas do FOCA' });
    const focadosNaNavegacao: string[] = [];
    for (let i = 0; i < ABAS.length + 1; i++) {
      await usuario.tab();
      if (navegacao.contains(document.activeElement)) {
        focadosNaNavegacao.push(document.activeElement?.textContent ?? '');
      }
    }

    expect(focadosNaNavegacao).toEqual(ABAS);
  });

  it.each(['Materiais', 'Planejar', 'Conteúdos'])(
    'FRO-03: a aba %s mostra página vazia com o nome da aba e a indicação de que chega em breve',
    async (aba) => {
      const usuario = userEvent.setup();
      render(<App />);

      await usuario.click(screen.getByRole('button', { name: aba }));

      expect(screen.getByRole('heading', { name: aba, level: 1 })).toBeInTheDocument();
      expect(screen.getByText(/chega em breve/i)).toBeInTheDocument();
    },
  );
});
