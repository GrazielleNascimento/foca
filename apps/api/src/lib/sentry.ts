import * as Sentry from '@sentry/node';
import type { ErrorEvent } from '@sentry/node';
import type { Config } from './config.js';

/**
 * Remove tudo o que pode identificar a pessoa ou revelar o conteúdo dos estudos antes de enviar o
 * evento ao Sentry: cookies, cabeçalhos, corpo, consulta, usuário e IP. Sobra o tipo do erro, a
 * pilha e a rota. Exportada para o teste.
 */
export function limparEvento(evento: ErrorEvent): ErrorEvent {
  delete evento.user;
  if (evento.request) {
    const { method, url } = evento.request;
    evento.request = { method, url: url?.split('?')[0] };
  }
  delete evento.server_name;
  return evento;
}

/** Liga o Sentry só se SENTRY_DSN existir (plano gratuito; sem DSN o envio fica desligado). */
export function iniciarSentry(config: Pick<Config, 'SENTRY_DSN' | 'NODE_ENV'>): boolean {
  if (!config.SENTRY_DSN) return false;
  Sentry.init({
    dsn: config.SENTRY_DSN,
    environment: config.NODE_ENV,
    // O SDK 11 coleta quase tudo por padrão: desligamos cada categoria (privacidade, ANI-09).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    tracesSampleRate: 0,
    beforeSend: limparEvento,
  });
  return true;
}

/** Envia um erro inesperado (500). Sem Sentry iniciado, não faz nada. */
export function registrarErro(erro: unknown): void {
  Sentry.captureException(erro);
}
