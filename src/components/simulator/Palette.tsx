import { CATALOG_LIST, FAMILIES } from "@/lib/pneumatics/catalog";
import type { ComponentType } from "@/lib/pneumatics/types";
import { SymbolPreview } from "./SymbolPreview";

interface PaletteProps {
  onAdd: (type: ComponentType) => void;
  /** Com a simulação rodando não se insere componente. */
  editable: boolean;
}

/**
 * Menu de componentes em grade: cada item mostra o próprio símbolo e o nome
 * completo, o mesmo usado na Biblioteca. A descrição aparece como dica.
 */
export function Palette({ onAdd, editable }: PaletteProps) {
  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-border px-4 py-3">
        <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          Componentes
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {editable
            ? "Arraste para a bancada ou clique para inserir."
            : "Simulação em execução: pause para montar o circuito."}
        </p>
      </header>
      <div className="flex-1 space-y-5 overflow-y-auto p-3">
        {FAMILIES.map((family) => (
          <details
            key={family.id}
            open
            className="group rounded-sm border border-border bg-surface/40"
          >
            <summary className="cursor-pointer select-none px-3 py-2 font-mono text-[10px] uppercase tracking-widest text-primary marker:text-muted-foreground">
              {family.label}
            </summary>
            <ul className="grid grid-cols-2 gap-2 border-t border-border p-2">
              {CATALOG_LIST.filter((item) => item.family === family.id).map((item) => (
                <li key={item.type}>
                  <button
                    type="button"
                    draggable={editable}
                    disabled={!editable}
                    title={item.description}
                    onDragStart={(event) => event.dataTransfer.setData("text/component", item.type)}
                    onClick={() => onAdd(item.type)}
                    className="flex h-full w-full cursor-grab flex-col items-center gap-2 rounded-sm border border-border bg-surface px-1.5 py-2 text-center transition-colors hover:border-primary hover:bg-surface-strong disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border disabled:hover:bg-surface"
                  >
                    <span aria-hidden className="pointer-events-none flex h-12 items-center">
                      <SymbolPreview type={item.type} maxWidth={92} maxHeight={48} />
                    </span>
                    <span className="flex flex-1 items-center text-[11px] leading-tight text-foreground">
                      {item.name}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </div>
  );
}
