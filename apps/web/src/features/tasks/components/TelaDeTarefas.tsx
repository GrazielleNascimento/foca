import { ListChecks, Plus } from 'lucide-react';
import { useState } from 'react';
import { Consulta } from '@/lib/api/Consulta';
import { Button } from '@/lib/ui/button';
import { useTarefas } from '../hooks/useTarefas';
import type { ListaDeTarefas } from '../services/tarefas';
import type { Tarefa } from '../types/tarefa';
import { FormularioDeTarefa } from './FormularioDeTarefa';
import { ItemDeTarefa } from './ItemDeTarefa';

interface PropsListaOuVazio extends ListaDeTarefas {
  aoAbrirFormulario: () => void;
  aoEditar: (tarefa: Tarefa) => void;
}

function ListaOuVazio({ tarefas, materias, aoAbrirFormulario, aoEditar }: PropsListaOuVazio) {
  if (tarefas.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed p-6">
        <ListChecks className="size-6 text-muted-foreground" aria-hidden="true" />
        <p>Você ainda não tem tarefas.</p>
        <Button type="button" onClick={aoAbrirFormulario}>
          Criar primeira tarefa
        </Button>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {tarefas.map((tarefa) => (
        <ItemDeTarefa
          key={tarefa.id}
          tarefa={tarefa}
          materia={materias.find((m) => m.id === tarefa.subjectId)}
          aoEditar={aoEditar}
        />
      ))}
    </ul>
  );
}

export function TelaDeTarefas() {
  const { estado, tentarNovamente } = useTarefas();
  const [formularioAberto, setFormularioAberto] = useState(false);
  const [tarefaEditando, setTarefaEditando] = useState<Tarefa | null>(null);
  const [filtroMateria, setFiltroMateria] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('');
  const dados = estado.status === 'sucesso' ? estado.dados : null;

  const tarefasFiltradas =
    dados?.tarefas.filter((t) => {
      if (filtroMateria && t.subjectId !== filtroMateria) return false;
      if (filtroStatus && t.status !== filtroStatus) return false;
      return true;
    }) ?? [];

  return (
    <div className="mt-6 max-w-3xl">
      {dados && dados.tarefas.length > 0 && (
        <>
          <div className="mb-4 flex justify-end gap-2">
            <select
              aria-label="Filtrar por matéria"
              value={filtroMateria}
              onChange={(e) => {
                setFiltroMateria(e.target.value);
              }}
              className="px-3 py-2 border rounded bg-background text-sm"
            >
              <option value="">Todas as matérias</option>
              {dados.materias.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrar por status"
              value={filtroStatus}
              onChange={(e) => {
                setFiltroStatus(e.target.value);
              }}
              className="px-3 py-2 border rounded bg-background text-sm"
            >
              <option value="">Todos os status</option>
              <option value="pendente">Pendente</option>
              <option value="em_andamento">Em andamento</option>
              <option value="concluida">Concluída</option>
            </select>
            {(filtroMateria || filtroStatus) && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setFiltroMateria('');
                  setFiltroStatus('');
                }}
              >
                Limpar filtros
              </Button>
            )}
            <Button
              onClick={() => {
                setFormularioAberto(true);
              }}
            >
              <Plus className="size-4 mr-2" aria-hidden="true" />
              Nova tarefa
            </Button>
          </div>
        </>
      )}

      <Consulta estado={estado} tentarNovamente={tentarNovamente}>
        {(dados) => {
          // Filtro sem resultado: só o aviso. O estado vazio é para quem ainda não tem nenhuma tarefa.
          const semResultado = Boolean(filtroMateria || filtroStatus) && tarefasFiltradas.length === 0;
          return (
            <>
              {/* Sempre montada: leitor de tela só anuncia texto que muda numa região já presente. */}
              <div
                role="status"
                className={semResultado ? 'mb-4 p-3 border border-dashed rounded bg-muted text-sm' : 'sr-only'}
              >
                {semResultado ? 'Nenhuma tarefa atende aos filtros.' : ''}
              </div>
              {!semResultado && (
                <ListaOuVazio
                  tarefas={tarefasFiltradas}
                  materias={dados.materias}
                  aoAbrirFormulario={() => {
                    setTarefaEditando(null);
                    setFormularioAberto(true);
                  }}
                  aoEditar={(tarefa) => {
                    setTarefaEditando(tarefa);
                    setFormularioAberto(true);
                  }}
                />
              )}
            </>
          );
        }}
      </Consulta>

      {dados && formularioAberto && (
        <FormularioDeTarefa
          key={tarefaEditando?.id ?? 'nova'}
          materias={dados.materias}
          aberto={formularioAberto}
          tarefaInicial={tarefaEditando ?? undefined}
          tarefaId={tarefaEditando?.id}
          aoFechar={() => {
            setFormularioAberto(false);
            setTarefaEditando(null);
          }}
        />
      )}
    </div>
  );
}
