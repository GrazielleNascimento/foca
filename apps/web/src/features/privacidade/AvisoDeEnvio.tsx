import { LinkDePrivacidade } from './LinkDePrivacidade';
import { TEXTO_DO_AVISO, TITULO_DO_AVISO, URL_PRIVACIDADE_GOOGLE, URL_PRIVACIDADE_GROQ } from './textos';

interface PropsAvisoDeEnvio {
  /** Chamado quando a pessoa confirma que leu. O primeiro envio só segue depois disso (MAT-09). */
  aoConfirmar: () => void;
}

/**
 * Aviso de privacidade antes do primeiro envio de material. A tela de materiais mostra este componente
 * enquanto a pessoa não confirmou e guarda a confirmação (ex.: localStorage) para não repetir.
 */
export function AvisoDeEnvio({ aoConfirmar }: PropsAvisoDeEnvio) {
  return (
    <section aria-labelledby="titulo-aviso-de-envio" className="rounded-lg border bg-card p-4">
      <h2 id="titulo-aviso-de-envio" className="text-lg font-semibold">
        {TITULO_DO_AVISO}
      </h2>
      <p className="mt-2 text-sm">{TEXTO_DO_AVISO}</p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <a
          className="underline underline-offset-4"
          href={URL_PRIVACIDADE_GROQ}
          target="_blank"
          rel="noopener noreferrer"
        >
          Política da Groq
        </a>
        <a
          className="underline underline-offset-4"
          href={URL_PRIVACIDADE_GOOGLE}
          target="_blank"
          rel="noopener noreferrer"
        >
          Termos do Google (voz natural)
        </a>
        <LinkDePrivacidade />
      </p>
      <button
        type="button"
        onClick={aoConfirmar}
        className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
      >
        Entendi, quero enviar
      </button>
    </section>
  );
}
