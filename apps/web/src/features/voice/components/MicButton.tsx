import { Mic, MicOff } from 'lucide-react';
import { Button } from '@/lib/ui/button';
import { useDictation } from '../hooks/useDictation';

interface PropsMicButton {
  /** Nome do campo que recebe o ditado, para o nome acessível ("Ditar no campo Título"). */
  campo: string;
  /** Recebe cada frase reconhecida. Para juntar ao texto do campo, use `acrescentarDitado`. */
  aoTranscrever: (fala: string) => void;
}

const AVISO_DE_PRIVACIDADE =
  'O ditado usa o serviço de voz do navegador (no Chrome, o do Google). O FOCA não guarda o áudio.';

/** Botão de ditado (MAT-11). Não aparece sem `SpeechRecognition` (AV-10). */
export function MicButton({ campo, aoTranscrever }: PropsMicButton) {
  const { suportado, ouvindo, erro, iniciar, parar } = useDictation({ aoTranscrever });
  if (!suportado) return null;

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        variant={ouvindo ? 'secondary' : 'outline'}
        size="icon"
        aria-label={`Ditar no campo ${campo}`}
        aria-pressed={ouvindo}
        title={ouvindo ? 'Parar ditado' : AVISO_DE_PRIVACIDADE}
        onClick={ouvindo ? parar : iniciar}
      >
        {ouvindo ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
      </Button>
      <span role="status" className="sr-only">
        {ouvindo ? 'Ouvindo. Fale e clique de novo para parar.' : ''}
      </span>
      {erro && (
        <span role="alert" className="text-sm text-destructive">
          {erro}
        </span>
      )}
    </span>
  );
}
