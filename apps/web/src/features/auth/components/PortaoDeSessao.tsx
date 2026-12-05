import { useCallback, useState, type ReactNode } from 'react';
import { Alert, AlertDescription } from '@/lib/ui/alert';
import { Button } from '@/lib/ui/button';
import { cadastrar, entrar, sair } from '../services/acesso';
import { ContextoAcaoSair } from '../hooks/useAcaoSair';
import { useSessao } from '../hooks/useSessao';
import { FormularioDeAcesso, type ModoDeAcesso } from './FormularioDeAcesso';

const MENSAGEM_DE_SAIDA = 'Não foi possível sair. Tente de novo.';

const TEXTOS: Record<ModoDeAcesso, { titulo: string; troca: string; outro: ModoDeAcesso }> = {
  entrar: { titulo: 'Entrar', troca: 'Criar conta', outro: 'cadastrar' },
  cadastrar: { titulo: 'Criar conta', troca: 'Já tenho conta', outro: 'entrar' },
};

/** Sem sessão mostra login ou cadastro; com sessão mostra o conteúdo (a casca do app). */
export function PortaoDeSessao({ children }: { children: ReactNode }) {
  const { sessao, carregando, falhou, tentarNovamente } = useSessao();
  const [erroDeSaida, setErroDeSaida] = useState<string>();
  const [modo, setModo] = useState<ModoDeAcesso>('entrar');
  const aoSair = useCallback(() => {
    setErroDeSaida(undefined);
    void sair().then((erro) => {
      if (erro) {
        setErroDeSaida(MENSAGEM_DE_SAIDA);
      } else {
        setModo('entrar');
      }
    });
  }, []);

  if (carregando) {
    return (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        Carregando…
      </p>
    );
  }

  if (sessao) {
    return (
      <ContextoAcaoSair.Provider value={aoSair}>
        {erroDeSaida && (
          <Alert variant="destructive" role="alert" className="m-3 w-auto">
            <AlertDescription>{erroDeSaida}</AlertDescription>
          </Alert>
        )}
        {children}
      </ContextoAcaoSair.Provider>
    );
  }

  if (falhou) {
    return (
      <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
        <Alert variant="destructive" role="alert">
          <AlertDescription>Não foi possível verificar sua sessão. Confira a conexão e tente de novo.</AlertDescription>
        </Alert>
        <Button type="button" variant="outline" onClick={tentarNovamente}>
          Tentar de novo
        </Button>
      </main>
    );
  }

  const textos = TEXTOS[modo];
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">{textos.titulo}</h1>
      <FormularioDeAcesso key={modo} modo={modo} aoEnviar={modo === 'entrar' ? entrar : cadastrar} />
      <button
        type="button"
        className="self-start rounded-sm text-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        onClick={() => {
          setModo(textos.outro);
        }}
      >
        {textos.troca}
      </button>
    </main>
  );
}
