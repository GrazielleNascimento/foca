import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { PortaoDeSessao } from './features/auth/components/PortaoDeSessao';
import './index.css';
import { iniciarMockDaApi } from './lib/mocks/browser';
import { iniciarSentry } from './lib/monitoramento/sentry';

iniciarSentry(import.meta.env.VITE_SENTRY_DSN as string | undefined, import.meta.env.MODE);

const clienteDeConsultas = new QueryClient();

async function iniciar() {
  try {
    await iniciarMockDaApi();
  } catch (erro) {
    // O mock é só para desenvolvimento. Se ele não subir, a aplicação segue e as requisições vão para a rede.
    console.error('Mock da API não iniciou. As requisições vão para a rede.', erro);
  }

  const raiz = document.getElementById('root');
  if (!raiz) {
    throw new Error('Elemento #root não encontrado no index.html');
  }

  createRoot(raiz).render(
    <StrictMode>
      <QueryClientProvider client={clienteDeConsultas}>
        <PortaoDeSessao>
          <App />
        </PortaoDeSessao>
      </QueryClientProvider>
    </StrictMode>,
  );
}

void iniciar();
