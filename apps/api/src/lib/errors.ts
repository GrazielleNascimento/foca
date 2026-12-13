/**
 * Erros esperados da aplicação. O middleware de erros converte cada um em
 * { "error": { "code", "message" } } com o status certo. A message é mostrada ao cliente:
 * nunca coloque nela detalhes internos (SQL, caminho de arquivo, stack).
 */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Dados inválidos.') {
    super(400, 'VALIDATION_ERROR', message);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'É preciso entrar para continuar.') {
    super(401, 'UNAUTHORIZED', message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Você não tem permissão para isso.') {
    super(403, 'FORBIDDEN', message);
  }
}

/** Também é usado para recurso de outro usuário: responder 404 não revela que ele existe. */
export class NotFoundError extends AppError {
  constructor(message = 'Não encontrado.') {
    super(404, 'NOT_FOUND', message);
  }
}

/** Limite de requisições excedido (rate limit). */
export class TooManyRequestsError extends AppError {
  constructor(message = 'Muitas requisições. Aguarde um pouco e tente de novo.') {
    super(429, 'RATE_LIMITED', message);
  }
}

/**
 * Limite diário de uso atingido (resumos, execuções dos agentes, transcrição, voz natural). Responde 429 e a
 * message já informa quando o limite reinicia. `reiniciaEm` é o instante exato (UTC), para quem trata o erro no código.
 */
export class DailyLimitError extends AppError {
  constructor(
    message: string,
    readonly reiniciaEm: Date,
  ) {
    super(429, 'DAILY_LIMIT_REACHED', message);
  }
}

/**
 * Falha do provedor de IA de texto (cota, indisponibilidade, timeout, resposta fora do schema).
 * A message vai ao cliente e é sempre genérica; o erro original fica só em `cause`, para o log.
 */
export class AiUnavailableError extends AppError {
  constructor(message = 'A IA está indisponível no momento. Tente novamente em instantes.', options?: ErrorOptions) {
    super(503, 'AI_UNAVAILABLE', message, options);
  }
}
