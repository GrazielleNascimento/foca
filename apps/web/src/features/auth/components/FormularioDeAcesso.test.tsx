import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FormularioDeAcesso } from './FormularioDeAcesso';

describe('FormularioDeAcesso', () => {
  it('AUT-01: no cadastro vazio, mostra a mensagem junto de cada campo e liga a mensagem ao campo', async () => {
    const aoEnviar = vi.fn();
    const usuario = userEvent.setup();
    render(<FormularioDeAcesso modo="cadastrar" aoEnviar={aoEnviar} />);

    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));

    const email = screen.getByLabelText('E-mail');
    const senha = screen.getByLabelText('Senha');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(senha).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription('Informe o e-mail.');
    expect(senha).toHaveAccessibleDescription('Informe a senha.');
    expect(email).toHaveFocus();
    expect(aoEnviar).not.toHaveBeenCalled();
  });

  it('AUT-01: rejeita e-mail mal formado e senha com menos de 8 caracteres', async () => {
    const aoEnviar = vi.fn();
    const usuario = userEvent.setup();
    render(<FormularioDeAcesso modo="cadastrar" aoEnviar={aoEnviar} />);

    await usuario.type(screen.getByLabelText('E-mail'), 'sem-arroba');
    await usuario.type(screen.getByLabelText('Senha'), '1234567');
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(screen.getByLabelText('E-mail')).toHaveAccessibleDescription('Informe um e-mail válido.');
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription('A senha precisa ter pelo menos 8 caracteres.');
    expect(aoEnviar).not.toHaveBeenCalled();
  });

  it('AUT-01: no login, a senha vazia mostra a mensagem no campo e não exige 8 caracteres', async () => {
    const aoEnviar = vi.fn();
    const usuario = userEvent.setup();
    render(<FormularioDeAcesso modo="entrar" aoEnviar={aoEnviar} />);

    await usuario.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription('Informe a senha.');
    expect(screen.getByLabelText('E-mail')).not.toHaveAttribute('aria-invalid', 'true');
    expect(aoEnviar).not.toHaveBeenCalled();
  });

  it('AUT-05: mostra a mensagem de erro devolvida por quem enviou, sem apagar os campos', async () => {
    const aoEnviar = vi.fn().mockResolvedValue('E-mail ou senha incorretos.');
    const usuario = userEvent.setup();
    render(<FormularioDeAcesso modo="entrar" aoEnviar={aoEnviar} />);

    await usuario.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await usuario.type(screen.getByLabelText('Senha'), 'qualquer');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.');
    expect(screen.getByLabelText('E-mail')).toHaveValue('ana@exemplo.com');
    expect(aoEnviar).toHaveBeenCalledWith({ email: 'ana@exemplo.com', senha: 'qualquer' });
  });
});
