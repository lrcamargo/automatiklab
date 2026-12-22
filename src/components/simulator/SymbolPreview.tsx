import { CATALOG, initialVariant } from "@/lib/pneumatics/catalog";
import type { ComponentType, PlacedComponent } from "@/lib/pneumatics/types";
import { ComponentGlyph } from "./ComponentGlyph";

const NO_PRESSURE = new Set<string>();

interface SymbolPreviewProps {
  type: ComponentType;
  /** espaço disponível; o símbolo é reduzido para caber, nunca ampliado */
  maxWidth: number;
  maxHeight: number;
}

/** Símbolo de um item do menu ou da Biblioteca, como ele entra na bancada. */
export function SymbolPreview({ type, maxWidth, maxHeight }: SymbolPreviewProps) {
  const variant = initialVariant(type);
  const comp: PlacedComponent = { id: `preview-${type}`, x: 0, y: 0, label: "", ...variant };
  const { width, height } = CATALOG[comp.type];
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  return (
    <span className="block" style={{ width: width * scale, height: height * scale }}>
      <span
        className="block"
        style={{ width, transform: `scale(${scale})`, transformOrigin: "top left" }}
      >
        <ComponentGlyph
          comp={comp}
          stroke={0}
          actuated={false}
          signal={false}
          pressurizedPorts={NO_PRESSURE}
        />
      </span>
    </span>
  );
}
