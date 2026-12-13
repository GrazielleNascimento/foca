import { Pause, Play, Square, Volume2 } from 'lucide-react';
import { Button } from '@/lib/ui/button';
import { useSpeech } from '../hooks/useSpeech';

interface PropsListenButton {
  /** Texto a ler. Pode ser longo: a leitura é feita em trechos. */
  texto: string;
  /** Completa o nome acessível ("Ouvir resumo"). */
  rotulo?: string;
}

const AVISO_DO_ESTADO = { parado: '', lendo: 'Lendo em voz alta', pausado: 'Leitura pausada' } as const;

/** Botão Ouvir com Pausar, Retomar e Parar (AV-01). Não aparece sem `speechSynthesis` (AV-10). */
export function ListenButton({ texto, rotulo }: PropsListenButton) {
  const { suportado, estado, ouvir, pausar, retomar, parar } = useSpeech();
  if (!suportado) return null;

  return (
    <div
      role="group"
      aria-label={rotulo ? `Leitura em voz alta: ${rotulo}` : 'Leitura em voz alta'}
      className="inline-flex items-center gap-1"
    >
      {estado === 'parado' ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={rotulo ? `Ouvir ${rotulo}` : undefined}
          onClick={() => {
            ouvir(texto);
          }}
        >
          <Volume2 data-icon="inline-start" aria-hidden="true" />
          Ouvir
        </Button>
      ) : (
        <>
          {estado === 'lendo' ? (
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Pausar leitura"
              title="Pausar leitura"
              onClick={pausar}
            >
              <Pause aria-hidden="true" />
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Retomar leitura"
              title="Retomar leitura"
              onClick={retomar}
            >
              <Play aria-hidden="true" />
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Parar leitura"
            title="Parar leitura"
            onClick={parar}
          >
            <Square aria-hidden="true" />
          </Button>
        </>
      )}
      {/* Sempre montada: leitor de tela só anuncia texto que muda numa região já presente. */}
      <span role="status" className="sr-only">
        {AVISO_DO_ESTADO[estado]}
      </span>
    </div>
  );
}
