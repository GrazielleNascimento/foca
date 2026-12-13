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

/** O recurso existe, mas o estado dele não permite a operação (ex.: proposta que já foi decidida). */
export class ConflictError extends AppError {
  constructor(message = 'O recurso mudou e não permite esta operação.') {
    super(409, 'CONFLICT', message);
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

/**
 * Falha do provedor de transcrição (cota, indisponibilidade, timeout, resposta inválida).
 * A message vai ao cliente e é sempre genérica; o erro original fica só em `cause`, para o log.
 */
export class TranscriptionUnavailableError extends AppError {
  constructor(
    message = 'A transcrição está indisponível no momento. Tente novamente em instantes.',
    options?: ErrorOptions,
  ) {
    super(503, 'TRANSCRIPTION_UNAVAILABLE', message, options);
  }
}

/** Áudio sem fala reconhecível (transcrição vazia). */
export class NoSpeechDetectedError extends AppError {
  constructor(message = 'Não encontramos fala neste áudio. Confira se a gravação tem som e tente de novo.') {
    super(400, 'NO_SPEECH_DETECTED', message);
  }
}

/** Upload acima do limite de tamanho. */
export class FileTooLargeError extends AppError {
  constructor(message = 'O arquivo é grande demais.') {
    super(413, 'FILE_TOO_LARGE', message);
  }
}

/** Upload de um formato que a rota não aceita (conferido pelos bytes iniciais). */
export class UnsupportedFileTypeError extends AppError {
  constructor(message = 'Formato de arquivo não aceito.') {
    super(415, 'UNSUPPORTED_FILE_TYPE', message);
  }
}

/** PDF que o leitor não consegue abrir (corrompido, protegido por senha). O erro original fica só em `cause`. */
export class InvalidPdfError extends AppError {
  constructor(
    message = 'Não foi possível ler este PDF. Confira se o arquivo não está corrompido nem protegido por senha.',
    options?: ErrorOptions,
  ) {
    super(400, 'INVALID_PDF', message, options);
  }
}

/** PDF sem texto selecionável (por exemplo, digitalizado como imagem). */
export class NoExtractableTextError extends AppError {
  constructor(
    message = 'Este PDF não tem texto selecionável (talvez seja uma digitalização). Envie um PDF com texto ou cole o texto.',
  ) {
    super(400, 'NO_EXTRACTABLE_TEXT', message);
  }
}
