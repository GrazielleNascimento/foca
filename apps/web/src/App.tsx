import { TelaDeMateriais } from './features/materials/components/TelaDeMateriais';
import { TelaDeFoco } from './features/focus/components/TelaDeFoco';
import { TelaDeTarefas } from './features/tasks/components/TelaDeTarefas';
import { Casca } from './lib/layout/Casca';

export function App() {
  return <Casca telas={{ Tarefas: <TelaDeTarefas />, Foco: <TelaDeFoco />, Materiais: <TelaDeMateriais /> }} />;
}
