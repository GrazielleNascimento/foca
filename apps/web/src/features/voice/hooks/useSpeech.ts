import { useEffect, useRef, useState } from 'react';
import { dividirEmTrechos } from '../services/texto';

export type EstadoDaLeitura = 'parado' | 'lendo' | 'pausado';

function leituraSuportada(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

function vozEmPortugues(): SpeechSynthesisVoice | undefined {
  const vozes = window.speechSynthesis.getVoices();
  return vozes.find((v) => v.lang.replace('_', '-') === 'pt-BR') ?? vozes.find((v) => v.lang.startsWith('pt'));
}

/**
 * Leitura em voz alta pelo navegador (AV-01). O `speechSynthesis` é um só para a página:
 * começar uma leitura cancela a de outro botão, e o outro volta a "parado" pelo erro da fala cortada.
 */
export function useSpeech() {
  const [suportado] = useState(leituraSuportada);
  const [estado, setEstado] = useState<EstadoDaLeitura>('parado');
  /** Muda a cada leitura: eventos de uma leitura antiga não mexem no estado. */
  const leituraAtual = useRef(0);
  const lendoAqui = useRef(false);

  function terminar(leitura: number) {
    if (leituraAtual.current !== leitura) return;
    lendoAqui.current = false;
    setEstado('parado');
  }

  function ouvir(texto: string) {
    if (!suportado) return;
    const trechos = dividirEmTrechos(texto);
    if (trechos.length === 0) return;

    const sintese = window.speechSynthesis;
    sintese.cancel();
    const leitura = ++leituraAtual.current;
    const voz = vozEmPortugues();
    trechos.forEach((trecho, indice) => {
      const fala = new SpeechSynthesisUtterance(trecho);
      fala.lang = 'pt-BR';
      if (voz) fala.voice = voz;
      fala.onerror = () => {
        terminar(leitura);
      };
      if (indice === trechos.length - 1) {
        fala.onend = () => {
          terminar(leitura);
        };
      }
      sintese.speak(fala);
    });
    lendoAqui.current = true;
    setEstado('lendo');
  }

  function pausar() {
    if (estado !== 'lendo') return;
    window.speechSynthesis.pause();
    setEstado('pausado');
  }

  function retomar() {
    if (estado !== 'pausado') return;
    window.speechSynthesis.resume();
    setEstado('lendo');
  }

  function parar() {
    if (!lendoAqui.current) return;
    leituraAtual.current++;
    lendoAqui.current = false;
    window.speechSynthesis.cancel();
    setEstado('parado');
  }

  // Sair da tela com a leitura em andamento para a voz (VOZ-03).
  useEffect(
    () => () => {
      if (lendoAqui.current) window.speechSynthesis.cancel();
    },
    [],
  );

  return { suportado, estado, ouvir, pausar, retomar, parar };
}
