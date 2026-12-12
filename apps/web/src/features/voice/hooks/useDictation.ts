import { useEffect, useRef, useState } from 'react';
import type { ConstrutorDoReconhecimento, ReconhecimentoDeFala } from '../types/reconhecimento';

/** Chrome e Safari ainda usam o nome com prefixo. */
function construtorDoReconhecimento(): ConstrutorDoReconhecimento | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as Partial<
    Record<'SpeechRecognition' | 'webkitSpeechRecognition', ConstrutorDoReconhecimento>
  >;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const MENSAGENS_DE_ERRO: Record<string, string> = {
  'not-allowed': 'Permita o uso do microfone para ditar.',
  'service-not-allowed': 'Permita o uso do microfone para ditar.',
  'no-speech': 'Não ouvimos nada. Tente de novo.',
  network: 'O ditado precisa de internet. Confira a conexão e tente de novo.',
};
const MENSAGEM_GENERICA = 'Não foi possível usar o ditado. Tente de novo.';

interface OpcoesDoDitado {
  /** Recebe cada frase reconhecida (só as finais), já sem espaços nas pontas. */
  aoTranscrever: (fala: string) => void;
}

/** Ditado pelo navegador (MAT-11), em português, até a pessoa parar. */
export function useDictation({ aoTranscrever }: OpcoesDoDitado) {
  const [Construtor] = useState(construtorDoReconhecimento);
  const [ouvindo, setOuvindo] = useState(false);
  const [erro, setErro] = useState('');
  const reconhecimento = useRef<ReconhecimentoDeFala | null>(null);
  // Sempre a versão mais nova do callback, sem recriar o reconhecimento.
  const aoTranscreverAtual = useRef(aoTranscrever);
  useEffect(() => {
    aoTranscreverAtual.current = aoTranscrever;
  });

  function iniciar() {
    if (!Construtor || reconhecimento.current) return;
    const r = new Construtor();
    r.lang = 'pt-BR';
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (evento) => {
      for (let i = evento.resultIndex; i < evento.results.length; i++) {
        const resultado = evento.results[i];
        const fala = resultado?.isFinal ? resultado[0]?.transcript.trim() : '';
        if (fala) aoTranscreverAtual.current(fala);
      }
    };
    r.onerror = (evento) => {
      // "aborted" vem de parar ou sair da tela: não é falha.
      if (evento.error !== 'aborted') setErro(MENSAGENS_DE_ERRO[evento.error] ?? MENSAGEM_GENERICA);
    };
    r.onend = () => {
      reconhecimento.current = null;
      setOuvindo(false);
    };
    reconhecimento.current = r;
    setErro('');
    setOuvindo(true);
    r.start();
  }

  function parar() {
    reconhecimento.current?.stop();
  }

  // Sair da tela desliga o microfone.
  useEffect(
    () => () => {
      reconhecimento.current?.abort();
    },
    [],
  );

  return { suportado: Construtor !== undefined, ouvindo, erro, iniciar, parar };
}
