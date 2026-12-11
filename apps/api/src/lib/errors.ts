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

/**
 * Falha do provedor de IA de texto (cota, indisponibilidade, timeout, resposta fora do schema).
 * A message vai ao cliente e é sempre genérica; o erro original fica só em `cause`, para o log.
 */
export class AiUnavailableError extends AppError {
  constructor(message = 'A IA está indisponível no momento. Tente novamente em instantes.', options?: ErrorOptions) {
    super(503, 'AI_UNAVAILABLE', message, options);
  }
}

/** Limite diário de uso atingido (resumos, execuções de agente, segundos de áudio, caracteres de voz). */
export class DailyLimitError extends AppError {
  /** `reinicioEm` é o instante em que o limite volta a valer; a mensagem o mostra em horário de Brasília. */
  constructor(readonly reinicioEm: Date) {
    const quando = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(reinicioEm);
    super(
      429,
      'DAILY_LIMIT_REACHED',
      `Você atingiu o limite de hoje. Ele reinicia em ${quando.replace(',', ' às')} (Brasília).`,
    );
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
