/**
 * O `lib.dom` do TypeScript não declara o `SpeechRecognition` (só os tipos dos resultados).
 * Aqui fica só o que o ditado usa, nos nomes da Web Speech API.
 */
export interface EventoDeResultado {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0?: { transcript: string } }>;
}

export interface ReconhecimentoDeFala {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((evento: EventoDeResultado) => void) | null;
  onerror: ((evento: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type ConstrutorDoReconhecimento = new () => ReconhecimentoDeFala;
