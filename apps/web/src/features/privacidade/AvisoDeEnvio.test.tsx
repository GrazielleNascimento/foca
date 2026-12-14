import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AvisoDeEnvio } from './AvisoDeEnvio';
import { LinkDePrivacidade } from './LinkDePrivacidade';
import { URL_DA_POLITICA, URL_PRIVACIDADE_GOOGLE, URL_PRIVACIDADE_GROQ } from './textos';

describe('privacidade no front', () => {
  it('PRI-02: o aviso de envio cita a IA do Google e o uso dos dados no plano gratuito, a Groq no áudio e que os arquivos não são guardados', () => {
    render(<AvisoDeEnvio aoConfirmar={() => undefined} />);

    expect(screen.getByRole('heading', { name: 'Antes de enviar seu material' })).toBeInTheDocument();
    const texto = screen.getByRole('region', { name: 'Antes de enviar seu material' }).textContent;
    expect(texto).toMatch(/IA do Google \(Gemini\)/);
    expect(texto).toMatch(/Google pode usar os dados enviados, incluindo o texto dos seus materiais/);
    expect(texto).toMatch(/áudios passam pela Groq/);
    expect(texto).toMatch(/não são guardados/);
    expect(screen.getByRole('link', { name: /Google/ })).toHaveAttribute('href', URL_PRIVACIDADE_GOOGLE);
    expect(screen.getByRole('link', { name: /Groq/ })).toHaveAttribute('href', URL_PRIVACIDADE_GROQ);
  });

  it('PRI-02: o envio só segue depois de a pessoa confirmar', async () => {
    const aoConfirmar = vi.fn();
    render(<AvisoDeEnvio aoConfirmar={aoConfirmar} />);
    expect(aoConfirmar).not.toHaveBeenCalled();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Entendi, quero enviar' }));
    expect(aoConfirmar).toHaveBeenCalledTimes(1);
  });

  it('PRI-01: o link da política abre em outra aba, sem passar a origem', () => {
    render(<LinkDePrivacidade />);
    const link = screen.getByRole('link', { name: 'Política de privacidade' });
    expect(link).toHaveAttribute('href', URL_DA_POLITICA);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });
});
