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
  ) {
    super(message);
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
