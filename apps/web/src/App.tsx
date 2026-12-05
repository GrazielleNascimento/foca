import { TelaDeTarefas } from './features/tasks/components/TelaDeTarefas';
import { Casca } from './lib/layout/Casca';

export function App() {
  return <Casca telas={{ Tarefas: <TelaDeTarefas /> }} />;
}
