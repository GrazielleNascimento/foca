import type { ReactNode } from 'react';
import { Alert, AlertDescription } from '@/lib/ui/alert';
import { Button } from '@/lib/ui/button';
import type { EstadoRequisicao } from './useRequisicao';

interface PropsConsulta<T> {
  estado: EstadoRequisicao<T>;
  tentarNovamente: () => void;
  children: (dados: T) => ReactNode;
}

export function Consulta<T>({ estado, tentarNovamente, children }: PropsConsulta<T>) {
  if (estado.status === 'carregando') {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Carregando…
      </p>
    );
  }

  if (estado.status === 'erro') {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription className="flex flex-col items-start gap-3">
          <span>{estado.mensagem}</span>
          <Button type="button" variant="outline" size="sm" onClick={tentarNovamente}>
            Tentar de novo
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return <>{children(estado.dados)}</>;
}
