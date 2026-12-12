import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MENSAGEM_GENERICA } from '@/lib/api/cliente';
import { Button } from '@/lib/ui/button';
import { Input } from '@/lib/ui/input';
import { FUSO_DO_USUARIO, paraFusoDoUsuario, paraUtc } from '@/lib/datas/datas';
import { cn } from '@/lib/utils';
import { MicButton } from '@/features/voice/components/MicButton';
import { acrescentarDitado } from '@/features/voice/services/texto';
import type { DadosDeTarefa, Materia, Tarefa } from '../types/tarefa';
import { CHAVE_DAS_TAREFAS } from '../hooks/useTarefas';
import { criarTarefa, atualizarTarefa } from '../services/tarefas';

interface PropsFormularioDeTarefa {
  materias: Materia[];
  aberto: boolean;
  aoFechar: () => void;
  /** Na edição, a tarefa como veio da API (o prazo pode vir vazio). */
  tarefaInicial?: Omit<Tarefa, 'id' | 'status'>;
  tarefaId?: string;
}

interface Erros {
  titulo?: string;
  prazo?: string;
  dataPlanejada?: string;
  duracaoEstimadaMin?: string;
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

  const [titulo, setTitulo] = useState(tarefaInicial?.titulo ?? '');
  const [subjectId, setSubjectId] = useState(tarefaInicial?.subjectId ?? '');
  const prazoInicial = dividirDataLocal(tarefaInicial?.prazo);
  const planejadaInicial = dividirDataLocal(tarefaInicial?.dataPlanejada);
  const [prazoDia, setPrazoDia] = useState(prazoInicial.dia);
  const [prazoHora, setPrazoHora] = useState(prazoInicial.hora);
  const [dataPlanejadaDia, setDataPlanejadaDia] = useState(planejadaInicial.dia);
  const [dataPlanejadaHora, setDataPlanejadaHora] = useState(planejadaInicial.hora);
  const [duracaoEstimadaMin, setDuracaoEstimadaMin] = useState(tarefaInicial?.duracaoEstimadaMin?.toString() ?? '');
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

    const prazoIso = paraIsoLocal(prazoDia, prazoHora);
    if (!prazoDia || !prazoHora) {
      novoErros.prazo = 'Prazo é obrigatório';
    } else if (!prazoIso) {
      novoErros.prazo = MENSAGEM_PRAZO_INVALIDO;
    }

    const temPlanejada = dataPlanejadaDia !== '' || dataPlanejadaHora !== '';
    const dataPlanejadaIso = temPlanejada ? paraIsoLocal(dataPlanejadaDia, dataPlanejadaHora) : null;
    if (temPlanejada && !dataPlanejadaIso) {
      novoErros.dataPlanejada = MENSAGEM_PLANEJADA_INVALIDA;
    }

    if (duracaoEstimadaMin) {
      const minutos = parseInt(duracaoEstimadaMin, 10);
      if (isNaN(minutos) || minutos < 1 || minutos > 1440) {
        novoErros.duracaoEstimadaMin = 'Duração deve estar entre 1 e 1440 minutos';
      }
    }

    setErros(novoErros);

    if (Object.keys(novoErros).length > 0) {
      if (novoErros.titulo) {
        refTitulo.current?.focus();
      } else if (novoErros.prazo) {
        refPrazoDia.current?.focus();
      } else if (novoErros.dataPlanejada) {
        refPlanejadaDia.current?.focus();
      } else if (novoErros.duracaoEstimadaMin) {
        refDuracao.current?.focus();
      }
      return;
    }

    if (!prazoIso) return;

    const prazo = paraUtc(prazoIso, FUSO_DO_USUARIO);
    const dataPlanejada = dataPlanejadaIso ? paraUtc(dataPlanejadaIso, FUSO_DO_USUARIO) : null;

    const dados: DadosDeTarefa = {
      titulo,
      subjectId: subjectId || null,
      prazo,
      dataPlanejada,
      duracaoEstimadaMin: duracaoEstimadaMin ? parseInt(duracaoEstimadaMin, 10) : null,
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
            <div className="flex items-start gap-2">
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
              {/* Ditado no título (GRA-08, MAT-11); some se o navegador não suportar. */}
              <MicButton
                campo="Título"
                aoTranscrever={(fala) => {
                  setTitulo((atual) => acrescentarDitado(atual, fala));
                }}
              />
            </div>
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
                    {m.nome}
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
                aria-invalid={!!erros.prazo}
                aria-describedby={erros.prazo ? 'erro-prazo' : undefined}
                className={cn(erros.prazo && 'border-destructive')}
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
                aria-invalid={!!erros.prazo}
                aria-describedby={erros.prazo ? 'erro-prazo' : undefined}
                className={cn(erros.prazo && 'border-destructive')}
              />
            </div>
          </div>
          {erros.prazo && (
            <div id="erro-prazo" role="alert" className="text-destructive text-sm">
              {erros.prazo}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="dataPlanejada-dia" className="block text-sm font-medium mb-1">
                Data planejada dia
              </label>
              <Input
                ref={refPlanejadaDia}
                id="dataPlanejada-dia"
                name="dataPlanejada-dia"
                type="text"
                autoComplete="off"
                inputMode="numeric"
                aria-invalid={!!erros.dataPlanejada}
                aria-describedby={erros.dataPlanejada ? 'erro-dataPlanejada' : undefined}
                placeholder="24/12/2026…"
                value={dataPlanejadaDia}
                onChange={(e) => {
                  setDataPlanejadaDia(e.target.value);
                }}
              />
            </div>
            <div>
              <label htmlFor="dataPlanejada-hora" className="block text-sm font-medium mb-1">
                Data planejada hora
              </label>
              <Input
                id="dataPlanejada-hora"
                name="dataPlanejada-hora"
                type="text"
                autoComplete="off"
                inputMode="numeric"
                aria-invalid={!!erros.dataPlanejada}
                aria-describedby={erros.dataPlanejada ? 'erro-dataPlanejada' : undefined}
                placeholder="09:00…"
                value={dataPlanejadaHora}
                onChange={(e) => {
                  setDataPlanejadaHora(e.target.value);
                }}
              />
            </div>
          </div>

          {erros.dataPlanejada && (
            <div id="erro-dataPlanejada" role="alert" className="text-destructive text-sm">
              {erros.dataPlanejada}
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
              value={duracaoEstimadaMin}
              onChange={(e) => {
                setDuracaoEstimadaMin(e.target.value);
              }}
              aria-invalid={!!erros.duracaoEstimadaMin}
              aria-describedby={erros.duracaoEstimadaMin ? 'erro-duracaoEstimadaMin' : undefined}
              className={cn(erros.duracaoEstimadaMin && 'border-destructive')}
            />
            {erros.duracaoEstimadaMin && (
              <div id="erro-duracaoEstimadaMin" role="alert" className="text-destructive text-sm mt-1">
                {erros.duracaoEstimadaMin}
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
