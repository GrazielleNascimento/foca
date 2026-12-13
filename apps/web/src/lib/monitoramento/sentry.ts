import * as Sentry from '@sentry/react';
import type { ErrorEvent } from '@sentry/react';

/**
 * Tira do evento tudo o que identifica a pessoa ou mostra o que ela estuda (usuário, cookies,
 * cabeçalhos, corpo, parâmetros da URL). Sobra o erro, a pilha e o caminho da tela.
 */
export function limparEvento(evento: ErrorEvent): ErrorEvent {
  delete evento.user;
  if (evento.request) {
    const { url } = evento.request;
    evento.request = { url: url?.split(/[?#]/)[0] };
  }
  return evento;
}

/** Liga o Sentry só se VITE_SENTRY_DSN existir. O DSN do front é público por natureza (vai no bundle). */
export function iniciarSentry(dsn: string | undefined, ambiente: string): boolean {
  if (!dsn) return false;
  Sentry.init({
    dsn,
    environment: ambiente,
    tracesSampleRate: 0,
    // Sem replay de sessão e sem captura de dados da interface (privacidade, ANI-09).
    integrations: (padrao) => padrao.filter((i) => i.name !== 'Breadcrumbs'),
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend: limparEvento,
  });
  return true;
}
