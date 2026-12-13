import { vi } from 'vitest';

/**
 * Simuladores das APIs de voz do navegador (o jsdom não tem nenhuma).
 * Instale no teste e desfaça com `vi.unstubAllGlobals()` no `afterEach`.
 */

export class FalaFalsa {
  lang = '';
  voice: SpeechSynthesisVoice | null = null;
  onend: (() => void) | null = null;
  onerror: ((evento: { error: string }) => void) | null = null;
  constructor(readonly text: string) {}
}

/** `speechSynthesis` falso: guarda as falas na fila e deixa o teste terminar cada uma. */
export function instalarSinteseDeVoz(vozes: Partial<SpeechSynthesisVoice>[] = []) {
  let fila: FalaFalsa[] = [];
  const faladas: FalaFalsa[] = [];

  const sintese = {
    speak: vi.fn((fala: FalaFalsa) => {
      fila.push(fala);
      faladas.push(fala);
    }),
    cancel: vi.fn(() => {
      const canceladas = fila;
      fila = [];
      // Como o Chrome: a fala cortada avisa com erro "interrupted".
      for (const fala of canceladas) fala.onerror?.({ error: 'interrupted' });
    }),
    pause: vi.fn(),
    resume: vi.fn(),
    getVoices: () => vozes as SpeechSynthesisVoice[],
  };

  vi.stubGlobal('speechSynthesis', sintese);
  vi.stubGlobal('SpeechSynthesisUtterance', FalaFalsa);

  return {
    sintese,
    /** Todas as falas enviadas, na ordem. */
    faladas,
    /** Termina a próxima fala da fila, como o navegador faz ao acabar de ler. */
    terminarProxima() {
      const fala = fila.shift();
      fala?.onend?.();
    },
  };
}

interface Resultado {
  isFinal: boolean;
  0: { transcript: string };
  length: number;
}

/** `SpeechRecognition` falso: o teste dispara resultados, erros e o fim. */
export class ReconhecimentoFalso {
  static ultimo: ReconhecimentoFalso | null = null;
  lang = '';
  continuous = false;
  interimResults = true;
  onresult: ((evento: { resultIndex: number; results: Resultado[] }) => void) | null = null;
  onerror: ((evento: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn(() => {
    this.onend?.();
  });
  abort = vi.fn(() => {
    this.onend?.();
  });

  constructor() {
    ReconhecimentoFalso.ultimo = this;
  }

  /** Simula o navegador reconhecendo uma frase. */
  falar(texto: string, final = true) {
    const resultado: Resultado = { isFinal: final, 0: { transcript: texto }, length: 1 };
    this.onresult?.({ resultIndex: 0, results: [resultado] });
  }

  falhar(erro: string) {
    this.onerror?.({ error: erro });
    this.onend?.();
  }
}

/** Instala o ditado com o nome do Chrome e do Safari (`webkitSpeechRecognition`). */
export function instalarDitado() {
  ReconhecimentoFalso.ultimo = null;
  vi.stubGlobal('webkitSpeechRecognition', ReconhecimentoFalso);
  return {
    get reconhecimento() {
      if (!ReconhecimentoFalso.ultimo) throw new Error('O ditado ainda não começou.');
      return ReconhecimentoFalso.ultimo;
    },
  };
}
