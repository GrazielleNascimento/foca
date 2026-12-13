import { Edit2 } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { MENSAGEM_GENERICA } from '@/lib/api/cliente';
import { FUSO_DO_USUARIO, paraFusoDoUsuario } from '@/lib/datas/datas';
import { Button } from '@/lib/ui/button';
import { cn } from '@/lib/utils';
import { NOMES_DOS_STATUS, type Materia, type StatusDeTarefa, type Tarefa } from '../types/tarefa';
import { CHAVE_DAS_TAREFAS } from '../hooks/useTarefas';
import { atualizarTarefa } from '../services/tarefas';

const NAO_DEFINIDA = 'Não definida';
const NAO_DEFINIDO = 'Não definido';

interface PropsItemDeTarefa {
  tarefa: Tarefa;
  materia: Materia | undefined;
  aoEditar?: (tarefa: Tarefa) => void;
}

export function ItemDeTarefa({ tarefa, materia, aoEditar }: PropsItemDeTarefa) {
  const cliente = useQueryClient();
  const concluida = tarefa.status === 'concluida';

  const [erroDoStatus, setErroDoStatus] = useState('');

  const { mutate: mudarStatus } = useMutation({
    mutationFn: (novoStatus: StatusDeTarefa) => atualizarTarefa(tarefa.id, { status: novoStatus }),
    onMutate: () => {
      setErroDoStatus('');
    },
    onSuccess: async () => {
      await cliente.invalidateQueries({ queryKey: CHAVE_DAS_TAREFAS });
    },
    onError: (erro: Error) => {
      setErroDoStatus(erro.message || MENSAGEM_GENERICA);
    },
  });

  return (
    <li
      className="rounded-lg border border-l-4 bg-card p-4"
      // A cor da matéria só aparece na faixa; o nome vem sempre em texto (design.md, seção 4).
      style={{ borderLeftColor: materia?.cor ?? 'var(--border)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2
          className={cn(
            'min-w-0 text-base font-semibold break-words',
            concluida && 'text-muted-foreground line-through',
          )}
        >
          {tarefa.titulo}
        </h2>
        <div className="flex gap-2">
          <select
            aria-label={`Status de ${tarefa.titulo}`}
            value={tarefa.status}
            onChange={(e) => {
              mudarStatus(e.target.value as StatusDeTarefa);
            }}
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium bg-card',
              concluida
                ? 'border-success text-success'
                : tarefa.status === 'em_andamento'
                  ? 'border-ring text-foreground'
                  : 'text-muted-foreground',
            )}
          >
            <option value="pendente">{NOMES_DOS_STATUS.pendente}</option>
            <option value="em_andamento">{NOMES_DOS_STATUS.em_andamento}</option>
            <option value="concluida">{NOMES_DOS_STATUS.concluida}</option>
          </select>
          {aoEditar && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                aoEditar(tarefa);
              }}
              aria-label={`Editar ${tarefa.titulo}`}
            >
              <Edit2 className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>

      {erroDoStatus && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {erroDoStatus}
        </p>
      )}

      <p className="mt-1 text-sm text-muted-foreground">{materia?.nome ?? 'Sem matéria'}</p>

      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm tabular-nums sm:grid-cols-[auto_1fr_auto_1fr_auto_1fr]">
        <dt className="text-muted-foreground">Prazo</dt>
        <dd>{tarefa.prazo ? paraFusoDoUsuario(tarefa.prazo, FUSO_DO_USUARIO) : NAO_DEFINIDO}</dd>
        <dt className="text-muted-foreground">Planejada</dt>
        <dd>{tarefa.dataPlanejada ? paraFusoDoUsuario(tarefa.dataPlanejada, FUSO_DO_USUARIO) : NAO_DEFINIDA}</dd>
        <dt className="text-muted-foreground">Duração</dt>
        <dd>{tarefa.duracaoEstimadaMin === null ? NAO_DEFINIDA : `${String(tarefa.duracaoEstimadaMin)} min`}</dd>
      </dl>
    </li>
  );
}
