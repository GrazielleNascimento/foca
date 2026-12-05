import { useState } from 'react';

export const ABAS = ['Tarefas', 'Foco', 'Materiais', 'Planejar', 'Conteúdos'] as const;

export type Aba = (typeof ABAS)[number];

const ABAS_EM_BREVE: readonly Aba[] = ['Materiais', 'Planejar', 'Conteúdos'];

export function App() {
  const [abaAtual, setAbaAtual] = useState<Aba>('Tarefas');
  const [menuAberto, setMenuAberto] = useState(false);

  function selecionar(aba: Aba) {
    setAbaAtual(aba);
    setMenuAberto(false);
  }

  return (
    <div className="casca">
      <button
        type="button"
        className="botao-menu"
        aria-expanded={menuAberto}
        aria-controls="menu-areas"
        onClick={() => {
          setMenuAberto((aberto) => !aberto);
        }}
      >
        {menuAberto ? 'Fechar menu' : 'Abrir menu'}
      </button>
      <nav id="menu-areas" aria-label="Áreas do FOCA" className={menuAberto ? 'menu-aberto' : undefined}>
        {ABAS.map((aba) => (
          <button
            key={aba}
            type="button"
            aria-current={aba === abaAtual ? 'page' : undefined}
            onClick={() => {
              selecionar(aba);
            }}
          >
            {aba}
          </button>
        ))}
      </nav>
      <main>
        <h1>{abaAtual}</h1>
        {ABAS_EM_BREVE.includes(abaAtual) && <p>A funcionalidade chega em breve.</p>}
      </main>
    </div>
  );
}
