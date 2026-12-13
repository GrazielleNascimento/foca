import { BookOpen } from 'lucide-react';
import { Consulta } from '@/lib/api/Consulta';
import { useMateriais } from '../hooks/useMateriais';
import type { ListaDeMateriais } from '../services/materiais';
import { ItemDeMaterial } from './ItemDeMaterial';

function ListaOuVazio({ materiais, resumos }: ListaDeMateriais) {
  if (materiais.length === 0) {
    // Sem ação de criar: upload, gravação e ditado ficam para outro card (RSF-03).
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed p-6">
        <BookOpen className="size-6 text-muted-foreground" aria-hidden="true" />
        <p>Você ainda não tem materiais.</p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {materiais.map((material) => (
        // A lista de resumos já vem do mais recente ao mais antigo: o primeiro de cada material é o último.
        <ItemDeMaterial
          key={material.id}
          material={material}
          resumos={resumos.filter((r) => r.materialId === material.id)}
        />
      ))}
    </ul>
  );
}

export function TelaDeMateriais() {
  const { estado, tentarNovamente } = useMateriais();

  return (
    <div className="mt-6 max-w-3xl">
      <Consulta estado={estado} tentarNovamente={tentarNovamente}>
        {(dados) => <ListaOuVazio {...dados} />}
      </Consulta>
    </div>
  );
}
