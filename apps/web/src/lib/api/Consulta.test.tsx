import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Consulta } from './Consulta';

describe('estados de consulta', () => {
  it('FRO-07: enquanto a requisição estiver em andamento, mostra um indicador de carregamento', () => {
    render(
      <Consulta estado={{ status: 'carregando' }} tentarNovamente={() => undefined}>
        {() => <p>conteúdo</p>}
      </Consulta>,
    );

    expect(screen.getByRole('status')).toHaveTextContent(/carregando/i);
    expect(screen.queryByText('conteúdo')).not.toBeInTheDocument();
  });
});
