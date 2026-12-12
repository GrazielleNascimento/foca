import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarSessaoNoMock, handlersDeAuth } from '@/lib/mocks/auth';
import { handlersDeTarefas } from '@/lib/mocks/tarefas';
import { instalarFetchDoMock } from '@/test/fetchDoMock';
import { instalarDitado } from '@/test/voz';
import type { Materia } from '../types/tarefa';
import { FormularioDeTarefa } from './FormularioDeTarefa';

beforeEach(() => {
  instalarFetchDoMock([...handlersDeAuth, ...handlersDeTarefas]);
  criarSessaoNoMock('ana@exemplo.com');
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function renderizar(props: Partial<React.ComponentProps<typeof FormularioDeTarefa>> = {}) {
  const cliente = new QueryClient();
  const defaultProps: React.ComponentProps<typeof FormularioDeTarefa> = {
    materias: [],
    aberto: true,
    aoFechar: vi.fn(),
    ...props,
  };

  return render(
    <QueryClientProvider client={cliente}>
      <FormularioDeTarefa {...defaultProps} />
    </QueryClientProvider>,
  );
}

const MATEMATICA: Materia = { id: 'materia-1', nome: 'Matemática', cor: '#4F46E5' };

describe('FormularioDeTarefa', () => {
  it('TAR-05: valida título obrigatório', async () => {
    const usuario = userEvent.setup();
    renderizar({ materias: [MATEMATICA] });

    const prazoDia = screen.getByLabelText(/Prazo.*dia/i);
    const prazoHora = screen.getByLabelText(/Prazo.*hora/i);
    const salvarBtn = screen.getByRole('button', { name: 'Salvar tarefa' });

    await usuario.type(prazoDia, '25/12/2026');
    await usuario.type(prazoHora, '14:30');
    await usuario.click(salvarBtn);

    const tituloInput = screen.getByLabelText('Título *');
    expect(tituloInput).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('Título é obrigatório');
    expect(tituloInput).toHaveAttribute('aria-invalid', 'true');
  });

  it('TAR-05: valida prazo obrigatório', async () => {
    const usuario = userEvent.setup();
    renderizar({ materias: [MATEMATICA] });

    const tituloInput = screen.getByLabelText('Título *');
    const salvarBtn = screen.getByRole('button', { name: 'Salvar tarefa' });

    await usuario.type(tituloInput, 'Estudar');
    await usuario.click(salvarBtn);

    const prazoDia = screen.getByLabelText(/Prazo.*dia/i);
    expect(prazoDia).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('Prazo é obrigatório');
    expect(prazoDia).toHaveAttribute('aria-invalid', 'true');
  });

  it('TAR-05: prazo com data que não existe mostra erro no campo em vez de quebrar', async () => {
    const usuario = userEvent.setup();
    renderizar({ materias: [MATEMATICA] });

    await usuario.type(screen.getByLabelText('Título *'), 'Estudar');
    await usuario.type(screen.getByLabelText(/Prazo.*dia/i), '99/99/9999');
    await usuario.type(screen.getByLabelText(/Prazo.*hora/i), '14:30');
    await usuario.click(screen.getByRole('button', { name: 'Salvar tarefa' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Prazo inválido');
    expect(screen.getByLabelText(/Prazo.*dia/i)).toHaveFocus();
  });

  it('TAR-05: data planejada só com o dia mostra erro falando da data planejada, não do prazo', async () => {
    const usuario = userEvent.setup();
    renderizar({ materias: [MATEMATICA] });

    await usuario.type(screen.getByLabelText('Título *'), 'Estudar');
    await usuario.type(screen.getByLabelText(/Prazo.*dia/i), '02/01/2027');
    await usuario.type(screen.getByLabelText(/Prazo.*hora/i), '10:00');
    await usuario.type(screen.getByLabelText(/Data planejada dia/i), '01/01/2027');
    await usuario.click(screen.getByRole('button', { name: 'Salvar tarefa' }));

    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent('Data planejada inválida');
    expect(alerta).not.toHaveTextContent('Prazo');
    expect(screen.getByLabelText(/Data planejada dia/i)).toHaveFocus();
  });

  it('o formulário fecha com a tecla Esc', async () => {
    const usuario = userEvent.setup();
    const aoFechar = vi.fn();
    renderizar({ aoFechar });

    await usuario.keyboard('{Escape}');

    expect(aoFechar).toHaveBeenCalledTimes(1);
  });

  it('TAR-05: foca no primeiro campo inválido (título antes de prazo)', async () => {
    const usuario = userEvent.setup();
    renderizar({ materias: [MATEMATICA] });

    const salvarBtn = screen.getByRole('button', { name: 'Salvar tarefa' });
    await usuario.click(salvarBtn);

    const tituloInput = screen.getByLabelText('Título *');
    expect(tituloInput).toHaveFocus();
  });

  it('TAR-05: valida duração entre 1 e 1440 minutos', async () => {
    const usuario = userEvent.setup();
    renderizar({ materias: [MATEMATICA] });

    const tituloInput = screen.getByLabelText('Título *');
    const prazoDia = screen.getByLabelText(/Prazo.*dia/i);
    const prazoHora = screen.getByLabelText(/Prazo.*hora/i);
    const durationInput = screen.getByLabelText('Duração');
    const salvarBtn = screen.getByRole('button', { name: 'Salvar tarefa' });

    await usuario.type(tituloInput, 'Estudar');
    await usuario.type(prazoDia, '25/12/2026');
    await usuario.type(prazoHora, '14:30');
    await usuario.type(durationInput, '0');
    await usuario.click(salvarBtn);

    expect(screen.getByRole('alert')).toHaveTextContent('Duração deve estar entre 1 e 1440 minutos');
    expect(durationInput).toHaveAttribute('aria-invalid', 'true');
  });

  it('TTA-05: mantém os dados ao exibir erro', async () => {
    const usuario = userEvent.setup();
    renderizar({ materias: [MATEMATICA] });

    const tituloInput = screen.getByLabelText('Título *');
    const prazoDia = screen.getByLabelText(/Prazo.*dia/i);

    await usuario.type(tituloInput, 'Tarefa importante');
    await usuario.type(prazoDia, '25/12/2026');

    expect(tituloInput).toHaveValue('Tarefa importante');
    expect(prazoDia).toHaveValue('25/12/2026');
  });

  it('MAT-11: o ditado escreve no título, depois do que já foi digitado', async () => {
    const ditado = instalarDitado();
    const usuario = userEvent.setup();
    renderizar();
    const titulo = screen.getByLabelText('Título *');
    await usuario.type(titulo, 'Estudar');

    await usuario.click(screen.getByRole('button', { name: 'Ditar no campo Título' }));
    act(() => {
      ditado.reconhecimento.falar('derivadas parciais');
    });

    expect(titulo).toHaveValue('Estudar derivadas parciais');
  });

  it('AV-10: sem SpeechRecognition no navegador, o título não tem botão de ditado', () => {
    renderizar();

    expect(screen.queryByRole('button', { name: /Ditar/ })).not.toBeInTheDocument();
  });
});
