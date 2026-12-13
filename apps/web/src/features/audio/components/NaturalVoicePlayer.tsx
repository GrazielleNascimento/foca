import { AudioLines, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ListenButton } from '@/features/voice/components/ListenButton';
import { Alert, AlertDescription } from '@/lib/ui/alert';
import { Button } from '@/lib/ui/button';
import { baixarVozNatural } from '../services/audio';

interface PropsNaturalVoicePlayer {
  /** Id do AudioScript (devolvido pela tool preparar_audio). */
  audioId: string;
  /** O mesmo texto, para o Ouvir do navegador quando a voz natural falhar (AV-03). */
  texto: string;
}

type Estado = { fase: 'inicio' } | { fase: 'gerando' } | { fase: 'pronto'; url: string } | { fase: 'erro' };

const AVISO_DE_FALHA = 'A voz natural não está disponível agora. Você pode ouvir com a voz do navegador.';

/**
 * Voz natural (AV-02): gera o WAV sob demanda, toca no player nativo e oferece Baixar.
 * O arquivo só existe na memória do navegador e é liberado ao sair da tela.
 */
export function NaturalVoicePlayer({ audioId, texto }: PropsNaturalVoicePlayer) {
  const [estado, setEstado] = useState<Estado>({ fase: 'inicio' });

  const url = estado.fase === 'pronto' ? estado.url : null;
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  async function gerar() {
    setEstado({ fase: 'gerando' });
    try {
      const wav = await baixarVozNatural(audioId);
      const arquivo = wav.type === 'audio/wav' ? wav : new Blob([wav], { type: 'audio/wav' });
      setEstado({ fase: 'pronto', url: URL.createObjectURL(arquivo) });
    } catch {
      // Sem cota, fora do ar, sem chave ou sem rede: para a pessoa, a saída é a mesma (AV-03).
      setEstado({ fase: 'erro' });
    }
  }

  if (estado.fase === 'pronto') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <audio controls autoPlay src={estado.url} aria-label="Voz natural" className="max-w-full" />
        <Button asChild variant="outline" size="sm">
          <a href={estado.url} download="foca-voz-natural.wav">
            <Download data-icon="inline-start" aria-hidden="true" />
            Baixar
          </a>
        </Button>
      </div>
    );
  }

  if (estado.fase === 'erro') {
    return (
      <Alert>
        <AlertDescription className="flex flex-col items-start gap-3">
          <span>{AVISO_DE_FALHA}</span>
          <div className="flex flex-wrap gap-2">
            <ListenButton texto={texto} />
            <Button type="button" variant="ghost" size="sm" onClick={() => void gerar()}>
              Tentar de novo
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    );
  }

  const gerando = estado.fase === 'gerando';
  return (
    <Button type="button" variant="outline" size="sm" disabled={gerando} onClick={() => void gerar()}>
      <AudioLines data-icon="inline-start" aria-hidden="true" />
      {gerando ? 'Gerando a voz natural…' : 'Voz natural'}
    </Button>
  );
}
