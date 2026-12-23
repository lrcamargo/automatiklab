import { componentSize, componentTransform } from "@/lib/pneumatics/catalog";
import { cylinderSensors, sensorReached } from "@/lib/pneumatics/circuit";
import { pilotTubes, tubeRoute } from "@/lib/pneumatics/routing";
import {
  rightSide,
  type Circuit,
  type RuntimeState,
  type SolveResult,
} from "@/lib/pneumatics/types";
import { ComponentGlyph } from "./ComponentGlyph";

interface TechnicalDiagramProps {
  circuit: Circuit;
  runtime: RuntimeState;
  solved: SolveResult;
}

const bounds = (circuit: Circuit) => {
  if (!circuit.components.length) {
    return { width: 960, height: 560, offsetX: 0, offsetY: 0 };
  }
  const margin = 48;
  const minX = Math.min(...circuit.components.map((comp) => comp.x));
  const minY = Math.min(...circuit.components.map((comp) => comp.y));
  const maxX = Math.max(...circuit.components.map((comp) => comp.x + componentSize(comp).width));
  const maxY = Math.max(...circuit.components.map((comp) => comp.y + componentSize(comp).height));
  return {
    width: Math.max(1, maxX - minX + margin * 2),
    height: Math.max(1, maxY - minY + margin * 2),
    offsetX: margin - minX,
    offsetY: margin - minY,
  };
};

export function TechnicalDiagram({ circuit, runtime, solved }: TechnicalDiagramProps) {
  const size = bounds(circuit);
  const pilots = pilotTubes(circuit);
  const printScale = Math.min(1, 1000 / size.width, 590 / size.height);

  return (
    <section className="technical-sheet" aria-label="Saída técnica do diagrama pneumático">
      <header className="technical-sheet__header">
        <div>
          <p>AutoMatikLab · Diagrama pneumático</p>
          <h1>Esquema técnico do circuito</h1>
        </div>
        <dl>
          <div>
            <dt>Norma visual</dt>
            <dd>ISO 1219</dd>
          </div>
          <div>
            <dt>Estado</dt>
            <dd>
              {solved.conflicts.size > 0
                ? "Conflito pressão/escape"
                : solved.pressurized.size > 0
                  ? "Pressurizado"
                  : "Sem pressão"}
            </dd>
          </div>
        </dl>
      </header>

      <div
        className="technical-sheet__viewport"
        style={{ width: size.width * printScale, height: size.height * printScale }}
      >
        <div
          className="technical-sheet__diagram"
          style={{
            width: size.width,
            height: size.height,
            transform: `scale(${printScale})`,
            transformOrigin: "top left",
          }}
        >
          <svg className="absolute inset-0 size-full" viewBox={`0 0 ${size.width} ${size.height}`}>
            <defs>
              <marker
                id="technical-flow-arrow"
                markerWidth="7"
                markerHeight="7"
                refX="6"
                refY="3.5"
                orient="auto"
              >
                <path d="M0 0 L7 3.5 L0 7 Z" className="fill-air" />
              </marker>
            </defs>
            {circuit.tubes.map((tube) => {
              const route = tubeRoute(circuit, tube);
              if (!route) return null;
              const charged =
                solved.pressurized.has(`${tube.from.componentId}:${tube.from.portId}`) ||
                solved.pressurized.has(`${tube.to.componentId}:${tube.to.portId}`);
              const conflicted =
                solved.conflicts.has(`${tube.from.componentId}:${tube.from.portId}`) ||
                solved.conflicts.has(`${tube.to.componentId}:${tube.to.portId}`);
              return (
                <path
                  key={tube.id}
                  d={route.path}
                  transform={`translate(${size.offsetX} ${size.offsetY})`}
                  className={
                    conflicted
                      ? "fill-none stroke-destructive"
                      : charged
                        ? "fill-none stroke-air"
                        : "fill-none stroke-steel"
                  }
                  strokeWidth={charged || conflicted ? 2.5 : 1.7}
                  strokeDasharray={pilots.has(tube.id) ? "6 4" : undefined}
                  markerEnd={charged && !conflicted ? "url(#technical-flow-arrow)" : undefined}
                />
              );
            })}
          </svg>

          {circuit.components.map((comp) => {
            const sensorOn =
              comp.type === "sensor" &&
              sensorReached(comp, runtime.strokes[comp.targetId ?? ""] ?? 0);
            return (
              <div
                key={comp.id}
                className="absolute"
                style={{ left: comp.x + size.offsetX, top: comp.y + size.offsetY }}
              >
                <div style={{ transform: componentTransform(comp), transformOrigin: "top left" }}>
                  <div
                    className={`${comp.mirroredX ? "component-mirror-x" : ""} ${comp.mirroredY ? "component-mirror-y" : ""}`}
                    style={{
                      transform: `scale(${comp.mirroredX ? -1 : 1}, ${comp.mirroredY ? -1 : 1})`,
                      transformOrigin: "center",
                    }}
                  >
                    <ComponentGlyph
                      comp={comp}
                      stroke={runtime.strokes[comp.id] ?? 0}
                      sensors={cylinderSensors(circuit, comp.id)}
                      actuated={!!solved.actuated[comp.id]}
                      actuatedRight={!!solved.actuated[rightSide(comp.id)]}
                      signal={comp.type === "sensor" ? sensorOn : !!runtime.signals[comp.id]}
                      pressurizedPorts={solved.pressurized}
                      count={runtime.counts?.[comp.id] ?? 0}
                      technical
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
