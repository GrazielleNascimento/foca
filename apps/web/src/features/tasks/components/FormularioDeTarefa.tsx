import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MENSAGEM_GENERICA } from '@/lib/api/cliente';
import { Button } from '@/lib/ui/button';
import { Input } from '@/lib/ui/input';
import { FUSO_DO_USUARIO, paraFusoDoUsuario, paraUtc } from '@/lib/datas/datas';
import { cn } from '@/lib/utils';
import type { Materia, DadosDeTarefa } from '../types/tarefa';
import { CHAVE_DAS_TAREFAS } from '../hooks/useTarefas';
import { criarTarefa, atualizarTarefa } from '../services/tarefas';

interface PropsFormularioDeTarefa {
  materias: Materia[];
  aberto: boolean;
  aoFechar: () => void;
  tarefaInicial?: DadosDeTarefa;
  tarefaId?: string;
}

interface Erros {
  titulo?: string;
  dueDate?: string;
  plannedDate?: string;
  estimatedMinutes?: string;
}

const MENSAGEM_PRAZO_INVALIDO = 'Prazo inválido. Use o formato 25/12/2026 e 14:30.';
const MENSAGEM_PLANEJADA_INVALIDA = 'Data planejada inválida. Preencha o dia e a hora, por exemplo 25/12/2026 e 14:30.';

/** Converte "DD/MM/AAAA" e "HH:mm" em "AAAA-MM-DDTHH:mm"; devolve null se não for uma data real. */
function paraIsoLocal(dia: string, hora: string): string | null {
  const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dia.trim());
  const h = /^(\d{2}):(\d{2})$/.exec(hora.trim());
  if (!d || !h) return null;
  const [, dd, mm, aaaa] = d;
  const [, hh, min] = h;
  const conferencia = new Date(Date.UTC(Number(aaaa), Number(mm) - 1, Number(dd), Number(hh), Number(min)));
  const igual =
    conferencia.getUTCFullYear() === Number(aaaa) &&
    conferencia.getUTCMonth() === Number(mm) - 1 &&
    conferencia.getUTCDate() === Number(dd) &&
    conferencia.getUTCHours() === Number(hh) &&
    conferencia.getUTCMinutes() === Number(min);
  return igual ? `${String(aaaa)}-${String(mm)}-${String(dd)}T${String(hh)}:${String(min)}` : null;
}

function dividirDataLocal(utc: string | null | undefined): { dia: string; hora: string } {
  if (!utc) return { dia: '', hora: '' };
  const [dia = '', hora = ''] = paraFusoDoUsuario(utc, FUSO_DO_USUARIO).split(' ');
  return { dia, hora };
}

export function FormularioDeTarefa({ materias, aberto, aoFechar, tarefaInicial, tarefaId }: PropsFormularioDeTarefa) {
  const cliente = useQueryClient();
  const refTitulo = useRef<HTMLInputElement>(null);
  const refPrazoDia = useRef<HTMLInputElement>(null);
  const refPlanejadaDia = useRef<HTMLInputElement>(null);
  const refDuracao = useRef<HTMLInputElement>(null);

  const [titulo, setTitulo] = useState(tarefaInicial?.title ?? '');
  const [subjectId, setSubjectId] = useState(tarefaInicial?.subjectId ?? '');
  const prazoInicial = dividirDataLocal(tarefaInicial?.dueDate);
  const planejadaInicial = dividirDataLocal(tarefaInicial?.plannedDate);
  const [prazoDia, setPrazoDia] = useState(prazoInicial.dia);
  const [prazoHora, setPrazoHora] = useState(prazoInicial.hora);
  const [plannedDateDia, setPlannedDateDia] = useState(planejadaInicial.dia);
  const [plannedDateHora, setPlannedDateHora] = useState(planejadaInicial.hora);
  const [estimatedMinutes, setEstimatedMinutes] = useState(tarefaInicial?.estimatedMinutes?.toString() ?? '');
  const [erros, setErros] = useState<Erros>({});
  const [erroGeral, setErroGeral] = useState('');

  const { mutate: salvar, isPending } = useMutation({
    mutationFn: async (dados: DadosDeTarefa) => {
      if (tarefaId) {
        return atualizarTarefa(tarefaId, dados);
      }
      return criarTarefa(dados);
    },
    onSuccess: async () => {
      await cliente.invalidateQueries({ queryKey: CHAVE_DAS_TAREFAS });
      aoFechar();
    },
    onError: (erro: Error) => {
      setErroGeral(erro.message || MENSAGEM_GENERICA);
    },
  });

  useEffect(() => {
    refTitulo.current?.focus();
  }, []);

  function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setErros({});
    setErroGeral('');

    const novoErros: Erros = {};

    if (!titulo.trim()) {
      novoErros.titulo = 'Título é obrigatório';
    }

    const dueDateIso = paraIsoLocal(prazoDia, prazoHora);
    if (!prazoDia || !prazoHora) {
      novoErros.dueDate = 'Prazo é obrigatório';
    } else if (!dueDateIso) {
      novoErros.dueDate = MENSAGEM_PRAZO_INVALIDO;
    }

    const temPlanejada = plannedDateDia !== '' || plannedDateHora !== '';
    const plannedDateIso = temPlanejada ? paraIsoLocal(plannedDateDia, plannedDateHora) : null;
    if (temPlanejada && !plannedDateIso) {
      novoErros.plannedDate = MENSAGEM_PLANEJADA_INVALIDA;
    }

    if (estimatedMinutes) {
      const minutos = parseInt(estimatedMinutes, 10);
      if (isNaN(minutos) || minutos < 1 || minutos > 1440) {
        novoErros.estimatedMinutes = 'Duração deve estar entre 1 e 1440 minutos';
      }
    }

    setErros(novoErros);

    if (Object.keys(novoErros).length > 0) {
      if (novoErros.titulo) {
        refTitulo.current?.focus();
      } else if (novoErros.dueDate) {
        refPrazoDia.current?.focus();
      } else if (novoErros.plannedDate) {
        refPlanejadaDia.current?.focus();
      } else if (novoErros.estimatedMinutes) {
        refDuracao.current?.focus();
      }
      return;
    }

    if (!dueDateIso) return;

    const dueDate = paraUtc(dueDateIso, FUSO_DO_USUARIO);
    const plannedDate = plannedDateIso ? paraUtc(plannedDateIso, FUSO_DO_USUARIO) : null;

    const dados: DadosDeTarefa = {
      title: titulo,
      subjectId: subjectId || null,
      dueDate,
      plannedDate,
      estimatedMinutes: estimatedMinutes ? parseInt(estimatedMinutes, 10) : null,
    };

    salvar(dados);
  }

  if (!aberto) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-formulario"
      className="fixed inset-0 z-50 flex items-end overscroll-contain bg-black/50"
      onKeyDown={(e) => {
        if (e.key === 'Escape') aoFechar();
      }}
    >
      <div className="max-h-full w-full overflow-y-auto border-t bg-background">
        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4 max-w-3xl mx-auto">
          <h2 id="titulo-formulario" className="text-lg font-semibold">
            {tarefaId ? 'Editar tarefa' : 'Nova tarefa'}
          </h2>

          {erroGeral && (
            <div role="alert" className="bg-destructive/10 text-destructive p-3 rounded border border-destructive/20">
              {erroGeral}
            </div>
          )}

          <div>
            <label htmlFor="titulo" className="block text-sm font-medium mb-1">
              Título *
            </label>
            <Input
              ref={refTitulo}
              id="titulo"
              name="titulo"
              type="text"
              autoComplete="off"
              value={titulo}
              onChange={(e) => {
                setTitulo(e.target.value);
              }}
              aria-invalid={!!erros.titulo}
              aria-describedby={erros.titulo ? 'erro-titulo' : undefined}
              className={cn(erros.titulo && 'border-destructive')}
            />
            {erros.titulo && (
              <div id="erro-titulo" role="alert" className="text-destructive text-sm mt-1">
                {erros.titulo}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="materia" className="block text-sm font-medium mb-1">
              Matéria
            </label>
            <div className="relative">
              <select
                id="materia"
                name="materia"
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                }}
                className="w-full px-3 py-2 border rounded bg-background appearance-none pr-10"
              >
                <option value="">Sem matéria</option>
                {materias.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none opacity-50"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="prazo-dia" className="block text-sm font-medium mb-1">
                Prazo dia *
              </label>
              <Input
                ref={refPrazoDia}
                id="prazo-dia"
                name="prazo-dia"
                type="text"
                autoComplete="off"
                inputMode="numeric"
                placeholder="25/12/2026…"
                value={prazoDia}
                onChange={(e) => {
                  setPrazoDia(e.target.value);
                }}
                aria-invalid={!!erros.dueDate}
                aria-describedby={erros.dueDate ? 'erro-dueDate' : undefined}
                className={cn(erros.dueDate && 'border-destructive')}
              />
            </div>
            <div>
              <label htmlFor="prazo-hora" className="block text-sm font-medium mb-1">
                Prazo hora *
              </label>
              <Input
                id="prazo-hora"
                name="prazo-hora"
                type="text"
                autoComplete="off"
                inputMode="numeric"
                placeholder="14:30…"
                value={prazoHora}
                onChange={(e) => {
                  setPrazoHora(e.target.value);
                }}
                aria-invalid={!!erros.dueDate}
                aria-describedby={erros.dueDate ? 'erro-dueDate' : undefined}
                className={cn(erros.dueDate && 'border-destructive')}
              />
            </div>
          </div>
          {erros.dueDate && (
            <div id="erro-dueDate" role="alert" className="text-destructive text-sm">
              {erros.dueDate}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="plannedDate-dia" className="block text-sm font-medium mb-1">
                Data planejada dia
              </label>
              <Input
                ref={refPlanejadaDia}
                id="plannedDate-dia"
                name="plannedDate-dia"
                type="text"
                autoComplete="off"
                inputMode="numeric"
                aria-invalid={!!erros.plannedDate}
                aria-describedby={erros.plannedDate ? 'erro-plannedDate' : undefined}
                placeholder="24/12/2026…"
                value={plannedDateDia}
                onChange={(e) => {
                  setPlannedDateDia(e.target.value);
                }}
              />
            </div>
            <div>
              <label htmlFor="plannedDate-hora" className="block text-sm font-medium mb-1">
                Data planejada hora
              </label>
              <Input
                id="plannedDate-hora"
                name="plannedDate-hora"
                type="text"
                autoComplete="off"
                inputMode="numeric"
                aria-invalid={!!erros.plannedDate}
                aria-describedby={erros.plannedDate ? 'erro-plannedDate' : undefined}
                placeholder="09:00…"
                value={plannedDateHora}
                onChange={(e) => {
                  setPlannedDateHora(e.target.value);
                }}
              />
            </div>
          </div>

          {erros.plannedDate && (
            <div id="erro-plannedDate" role="alert" className="text-destructive text-sm">
              {erros.plannedDate}
            </div>
          )}

          <div>
            <label htmlFor="duracao" className="block text-sm font-medium mb-1">
              Duração
            </label>
            <Input
              ref={refDuracao}
              id="duracao"
              name="duracao"
              type="number"
              inputMode="numeric"
              autoComplete="off"
              placeholder="45…"
              value={estimatedMinutes}
              onChange={(e) => {
                setEstimatedMinutes(e.target.value);
              }}
              aria-invalid={!!erros.estimatedMinutes}
              aria-describedby={erros.estimatedMinutes ? 'erro-estimatedMinutes' : undefined}
              className={cn(erros.estimatedMinutes && 'border-destructive')}
            />
            {erros.estimatedMinutes && (
              <div id="erro-estimatedMinutes" role="alert" className="text-destructive text-sm mt-1">
                {erros.estimatedMinutes}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                aoFechar();
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Salvando…' : tarefaId ? 'Atualizar' : 'Salvar tarefa'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
