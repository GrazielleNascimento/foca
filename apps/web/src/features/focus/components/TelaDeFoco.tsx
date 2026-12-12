import { Pause, Play, Square } from 'lucide-react';
import { Consulta } from '@/lib/api/Consulta';
import { Alert, AlertDescription, AlertTitle } from '@/lib/ui/alert';
import { Button } from '@/lib/ui/button';
import { useFocusTimer, type FaseDoTimer } from '../hooks/useFocusTimer';
import { useResumoDeHoje } from '../hooks/useResumoDeHoje';
import type { DiaDeFoco, SessaoDeFoco } from '../types/foco';

const dois = (n: number) => String(n).padStart(2, '0');

/** "MM:SS", ou "H:MM:SS" a partir de uma hora. */
function formatarCronometro(segundos: number): string {
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = segundos % 60;
  return h > 0 ? `${String(h)}:${dois(m)}:${dois(s)}` : `${dois(m)}:${dois(s)}`;
}

function contar(n: number, singular: string, plural: string): string {
  return `${String(n)} ${n === 1 ? singular : plural}`;
}

function textoDaSessaoSalva(sessao: SessaoDeFoco): string {
  const tempo =
    sessao.segundosEfetivos < 60
      ? contar(sessao.segundosEfetivos, 'segundo', 'segundos')
      : `${String(Math.floor(sessao.segundosEfetivos / 60))} min`;
  return `Sessão salva: ${tempo} de foco e ${contar(sessao.distracoes, 'distração', 'distrações')}.`;
}

const TEXTO_DA_FASE: Record<FaseDoTimer, string> = {
  parado: 'Pronto para começar',
  iniciando: 'Iniciando…',
  rodando: 'Focando',
  pausado: 'Pausado',
  encerrando: 'Salvando…',
};

function ResumoDeHoje({ dia }: { dia: DiaDeFoco }) {
  const itens = [
    { nome: 'Minutos focados', valor: dia.minutosFocados },
    { nome: 'Distrações', valor: dia.distracoes },
    { nome: 'Sessões', valor: dia.sessoes },
  ];
  return (
    <dl className="grid grid-cols-3 gap-3">
      {itens.map((item) => (
        <div key={item.nome} className="rounded-lg border bg-card p-3">
          <dt className="text-sm text-muted-foreground">{item.nome}</dt>
          <dd className="text-2xl font-semibold tabular-nums">{item.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

export function TelaDeFoco() {
  const timer = useFocusTimer();
  const resumo = useResumoDeHoje();
  const { fase } = timer;
  const ocupado = fase === 'iniciando' || fase === 'encerrando';

  return (
    <div className="mt-6 flex max-w-3xl flex-col gap-6">
      <section
        aria-labelledby="titulo-timer"
        className="flex flex-col items-center gap-4 rounded-lg border bg-card p-6"
      >
        <h2 id="titulo-timer" className="sr-only">
          Timer de foco
        </h2>
        <p className="text-sm text-muted-foreground">{TEXTO_DA_FASE[fase]}</p>
        <p
          role="timer"
          aria-label="Tempo de foco"
          className="font-mono text-6xl font-semibold tabular-nums max-[480px]:text-5xl"
        >
          {formatarCronometro(timer.segundos)}
        </p>
        <p className="text-sm">
          Distrações: <span className="font-semibold tabular-nums">{timer.distracoes}</span>
        </p>

        <div className="flex flex-wrap justify-center gap-2">
          {(fase === 'parado' || fase === 'iniciando') && (
            <Button type="button" size="lg" disabled={ocupado} onClick={() => void timer.iniciar()}>
              <Play data-icon="inline-start" aria-hidden="true" />
              Iniciar
            </Button>
          )}
          {fase === 'rodando' && (
            <Button type="button" size="lg" variant="secondary" onClick={timer.pausar}>
              <Pause data-icon="inline-start" aria-hidden="true" />
              Pausar
            </Button>
          )}
          {/* Depois de sair da aba, o Retomar fica no aviso. */}
          {fase === 'pausado' && !timer.saiuDaAba && (
            <Button type="button" size="lg" onClick={timer.retomar}>
              <Play data-icon="inline-start" aria-hidden="true" />
              Retomar
            </Button>
          )}
          {(fase === 'rodando' || fase === 'pausado' || fase === 'encerrando') && (
            <Button type="button" size="lg" variant="outline" disabled={ocupado} onClick={() => void timer.encerrar()}>
              <Square data-icon="inline-start" aria-hidden="true" />
              Encerrar
            </Button>
          )}
        </div>
      </section>

      {timer.saiuDaAba && (
        <Alert>
          <AlertTitle>Você saiu da aba</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <span>Pausamos o timer e contamos 1 distração. Quando quiser, retome a sessão.</span>
            <Button type="button" onClick={timer.retomar} autoFocus>
              <Play data-icon="inline-start" aria-hidden="true" />
              Retomar
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {timer.erro && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-col items-start gap-3">
            <span>{timer.erro}</span>
            {fase === 'pausado' && (
              <Button type="button" variant="outline" size="sm" onClick={timer.descartar}>
                Descartar sessão
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* Sempre montada: leitor de tela só anuncia texto que muda numa região já presente. */}
      <p role="status" className={timer.ultimaSessao ? 'text-sm' : 'sr-only'}>
        {timer.ultimaSessao ? textoDaSessaoSalva(timer.ultimaSessao) : ''}
      </p>

      <section aria-labelledby="titulo-hoje" className="flex flex-col gap-3">
        <h2 id="titulo-hoje" className="text-lg font-semibold">
          Hoje
        </h2>
        <Consulta estado={resumo.estado} tentarNovamente={resumo.tentarNovamente}>
          {(dia) => <ResumoDeHoje dia={dia} />}
        </Consulta>
      </section>
    </div>
  );
}
