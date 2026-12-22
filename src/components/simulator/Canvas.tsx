import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import {
  CATALOG,
  componentSize,
  componentTransform,
  isDirectionalValve,
  portsForComponent,
} from "@/lib/pneumatics/catalog";
import { portName, type ConnectionPoint } from "@/lib/pneumatics/circuit";
import { alignToPorts, pilotTubes, tubeRoute, type Point } from "@/lib/pneumatics/routing";
import {
  rightSide,
  type Circuit,
  type PlacedComponent,
  type RuntimeState,
  type SolveResult,
} from "@/lib/pneumatics/types";
import { ComponentGlyph } from "./ComponentGlyph";
import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface CanvasProps {
  circuit: Circuit;
  runtime: RuntimeState;
  solved: SolveResult;
  selectedId: string | null;
  selectedTubeId: string | null;
  pending: ConnectionPoint | null;
  onSelect: (id: string | null) => void;
  onSelectTube: (id: string | null) => void;
  onMove: (id: string, x: number, y: number) => void;
  onPortClick: (componentId: string, portId: string) => void;
  /** Liga (ou começa) uma mangueira em um ponto de outra. */
  onConnectTube: (tubeId: string, point: Point) => void;
  onActivate: (comp: PlacedComponent) => void;
  /** Início do toque durante a simulação: segura o botão momentâneo. */
  onPress: (comp: PlacedComponent) => void;
  onDeleteComponent: (id: string) => void;
  onDeleteTube: (id: string) => void;
  onMoveTube: (id: string, midY: number, midX: number) => void;
  blockedId: string | null;
  invalidPorts: Set<string>;
  onDropComponent: (type: string, x: number, y: number) => void;
  /** Com a simulação rodando a bancada fica somente para operação. */
  editable: boolean;
  /** Incrementado ao carregar um circuito que deve ser enquadrado na tela. */
  focusToken: number;
}

const GRID = 24;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.1;
const WORLD_ORIGIN_X = 720;
const WORLD_ORIGIN_Y = 360;
const snap = (value: number) => Math.round(value / GRID) * GRID;
const PORT_ROLE = {
  supply: "alimentação/pressão",
  work: "trabalho/saída",
  exhaust: "exaustão",
  control: "pilotagem pneumática",
} as const;

export function Canvas(props: CanvasProps) {
  const {
    circuit,
    runtime,
    solved,
    selectedId,
    selectedTubeId,
    pending,
    onSelect,
    onSelectTube,
    onMove,
    onPortClick,
    onConnectTube,
    onActivate,
    onPress,
    onDeleteComponent,
    onDeleteTube,
    onMoveTube,
    blockedId,
    invalidPorts,
    onDropComponent,
    editable,
    focusToken,
  } = props;
  const areaRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    id: string;
    dx: number;
    dy: number;
    /** posição do componente quando o arraste começou */
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const panRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const tubeDragRef = useRef<{
    id: string;
    offsetX: number;
    offsetY: number;
    start: Point;
    moved: boolean;
  } | null>(null);
  const [panning, setPanning] = useState(false);
  /** portas alinhadas durante o arraste: coluna `x` e altura `y` das guias */
  const [guides, setGuides] = useState<{ x?: number | undefined; y?: number | undefined }>({});
  /** onde a mangueira selecionada foi clicada; é dali que sai uma derivação */
  const [tubePoint, setTubePoint] = useState<Point | null>(null);
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);

  /**
   * A margem antes da origem cresce junto com o componente mais à esquerda (ou
   * mais acima), para que coordenadas negativas continuem alcançáveis. Sem
   * isso a bancada parecia ter uma parede no lado esquerdo.
   */
  const origin = useMemo(() => {
    const minX = Math.min(
      0,
      ...circuit.components.map((comp) => comp.x),
      ...circuit.tubes.map((tube) => tube.midX ?? 0),
    );
    const minY = Math.min(
      0,
      ...circuit.components.map((comp) => comp.y),
      ...circuit.tubes.map((tube) => tube.midY ?? 0),
    );
    return {
      x: Math.max(WORLD_ORIGIN_X, -minX + 480),
      y: Math.max(WORLD_ORIGIN_Y, -minY + 240),
    };
  }, [circuit.components, circuit.tubes]);

  const worldSize = useMemo(
    () => ({
      width: Math.max(
        2400,
        ...circuit.components.map((comp) => origin.x + comp.x + componentSize(comp).width + 720),
      ),
      height: Math.max(
        1400,
        ...circuit.components.map((comp) => origin.y + comp.y + componentSize(comp).height + 420),
      ),
    }),
    [circuit.components, origin],
  );

  const prevOrigin = useRef(origin);

  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area || area.dataset["panReady"]) return;
    area.scrollLeft = origin.x * zoom;
    area.scrollTop = origin.y * zoom;
    area.dataset["panReady"] = "true";
    prevOrigin.current = origin;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Ao crescer a margem, compensa o scroll para a bancada não "pular". */
  useLayoutEffect(() => {
    const area = areaRef.current;
    const previous = prevOrigin.current;
    if (area && (previous.x !== origin.x || previous.y !== origin.y)) {
      area.scrollLeft += (origin.x - previous.x) * zoom;
      area.scrollTop += (origin.y - previous.y) * zoom;
    }
    prevOrigin.current = origin;
  }, [origin, zoom]);

  /** Enquadra o conjunto apenas quando um exemplo/projeto é carregado. */
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area || circuit.components.length === 0 || focusToken === 0) return;
    const left = Math.min(...circuit.components.map((comp) => comp.x));
    const top = Math.min(...circuit.components.map((comp) => comp.y));
    const right = Math.max(...circuit.components.map((comp) => comp.x + componentSize(comp).width));
    const bottom = Math.max(
      ...circuit.components.map((comp) => comp.y + componentSize(comp).height),
    );
    // reduz só o necessário para o circuito inteiro caber; nunca amplia
    const margin = 48;
    const fit = Math.min(
      1,
      area.clientWidth / (right - left + margin),
      area.clientHeight / (bottom - top + margin),
    );
    const next = Math.max(MIN_ZOOM, Math.floor(fit * 20) / 20);
    const center = () => {
      area.scrollLeft = (origin.x + (left + right) / 2) * next - area.clientWidth / 2;
      area.scrollTop = (origin.y + (top + bottom) / 2) * next - area.clientHeight / 2;
    };
    center();
    if (next !== zoomRef.current) {
      zoomRef.current = next;
      setZoom(next);
      requestAnimationFrame(center);
    }
    // A centralização deve responder somente ao token, não a cada arraste posterior.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusToken]);

  const startDrag = (event: PointerEvent, comp: PlacedComponent) => {
    if (event.button !== 0 || !editable) return;
    const rect = surfaceRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      id: comp.id,
      dx: (event.clientX - rect.left) / zoom - comp.x,
      dy: (event.clientY - rect.top) / zoom - comp.y,
      x: comp.x,
      y: comp.y,
      moved: false,
    };
    onSelect(comp.id);
    onSelectTube(null);
    (event.target as Element).setPointerCapture?.(event.pointerId);
  };

  const handleMove = (event: PointerEvent) => {
    const area = areaRef.current;
    const pan = panRef.current;
    if (area && pan) {
      area.scrollLeft = pan.left - (event.clientX - pan.x);
      area.scrollTop = pan.top - (event.clientY - pan.y);
      return;
    }
    const tubeDrag = tubeDragRef.current;
    const point = worldPoint(event);
    if (tubeDrag && point) {
      const { start } = tubeDrag;
      if (!tubeDrag.moved && Math.hypot(point.x - start.x, point.y - start.y) < 3) return;
      tubeDrag.moved = true;
      onMoveTube(tubeDrag.id, snap(point.y - tubeDrag.offsetY), snap(point.x - tubeDrag.offsetX));
      return;
    }
    const drag = dragRef.current;
    const rect = surfaceRef.current?.getBoundingClientRect();
    if (!drag || !rect) return;
    const free = {
      x: (event.clientX - rect.left) / zoom - drag.dx,
      y: (event.clientY - rect.top) / zoom - drag.dy,
    };
    // tremor do ponteiro durante um clique não é arraste
    if (!drag.moved && Math.hypot(free.x - drag.x, free.y - drag.y) < 3) return;
    drag.moved = true;
    // Perto da linha de outra porta, a porta tem prioridade; senão, vale a grade.
    const aligned = alignToPorts(circuit, drag.id, free);
    setGuides({ x: aligned.guideX, y: aligned.guideY });
    onMove(drag.id, aligned.x ?? snap(free.x), aligned.y ?? snap(free.y));
  };

  const movedRef = useRef(false);

  const endDrag = () => {
    if (panRef.current) {
      panRef.current = null;
      setPanning(false);
    }
    movedRef.current = !!dragRef.current?.moved || !!tubeDragRef.current?.moved;
    dragRef.current = null;
    tubeDragRef.current = null;
    setGuides({});
  };

  /** clique curto (sem arrastar) aciona o componente na bancada */
  const handleGlyphClick = (comp: PlacedComponent) => {
    if (movedRef.current || dragRef.current?.moved) return;
    onActivate(comp);
  };

  /**
   * React registra wheel como passivo em alguns navegadores; nesse caso o
   * preventDefault sintético chega tarde e Ctrl+roda amplia a página inteira.
   * O listener nativo não passivo reserva Ctrl+roda exclusivamente à bancada.
   */
  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const onZoomWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      event.stopPropagation();
      const current = zoomRef.current;
      const next = Math.min(
        MAX_ZOOM,
        Math.max(
          MIN_ZOOM,
          Number((current + (event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP)).toFixed(2)),
        ),
      );
      if (next === current) return;
      const rect = area.getBoundingClientRect();
      const pointerX = event.clientX - rect.left;
      const pointerY = event.clientY - rect.top;
      const ratio = next / current;
      const left = (area.scrollLeft + pointerX) * ratio - pointerX;
      const top = (area.scrollTop + pointerY) * ratio - pointerY;
      zoomRef.current = next;
      setZoom(next);
      requestAnimationFrame(() => {
        area.scrollLeft = left;
        area.scrollTop = top;
      });
    };
    area.addEventListener("wheel", onZoomWheel, { passive: false });
    return () => area.removeEventListener("wheel", onZoomWheel);
  }, []);

  /** Delete/Backspace remove o que estiver selecionado, exceto ao digitar num campo. */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      if (!editable) return;
      const target = event.target as HTMLElement | null;
      if (
        target?.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "")
      ) {
        return;
      }
      if (selectedTubeId) {
        event.preventDefault();
        onDeleteTube(selectedTubeId);
      } else if (selectedId) {
        event.preventDefault();
        onDeleteComponent(selectedId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedId, selectedTubeId, onDeleteComponent, onDeleteTube, editable]);

  const pilots = useMemo(() => pilotTubes(circuit), [circuit]);

  /** posição do ponteiro em coordenadas da bancada */
  const worldPoint = (event: { clientX: number; clientY: number }): Point | null => {
    const surface = surfaceRef.current?.getBoundingClientRect();
    if (!surface) return null;
    return {
      x: (event.clientX - surface.left) / zoom - origin.x,
      y: (event.clientY - surface.top) / zoom - origin.y,
    };
  };

  return (
    <div
      ref={areaRef}
      onPointerDown={(event) => {
        if (event.button !== 1 || !areaRef.current) return;
        event.preventDefault();
        panRef.current = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          left: areaRef.current.scrollLeft,
          top: areaRef.current.scrollTop,
        };
        setPanning(true);
        areaRef.current.setPointerCapture(event.pointerId);
      }}
      onMouseDown={(event) => {
        // impede o autoscroll nativo do botão do meio, que sequestra o arrasto
        if (event.button === 1) event.preventDefault();
      }}
      onWheel={(event) => {
        const area = areaRef.current;
        if (!area || event.ctrlKey) return;
        // roda pura mantém a rolagem horizontal já existente
        if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
        area.scrollLeft += event.deltaY;
      }}
      onPointerMove={handleMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={endDrag}
      onAuxClick={(event) => event.preventDefault()}
      onClick={(event) => {
        if (event.target === areaRef.current || event.target === surfaceRef.current) {
          onSelect(null);
          onSelectTube(null);
        }
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const type = event.dataTransfer.getData("text/component");
        const rect = surfaceRef.current?.getBoundingClientRect();
        if (!type || !rect) return;
        onDropComponent(
          type,
          snap((event.clientX - rect.left) / zoom - origin.x - 60),
          snap((event.clientY - rect.top) / zoom - origin.y - 40),
        );
      }}
      className={cn(
        "relative h-full min-h-[560px] w-full overflow-auto bg-background",
        panning && "cursor-grabbing select-none",
      )}
    >
      <div
        ref={surfaceRef}
        className="grid-plate relative"
        style={{ width: worldSize.width, height: worldSize.height, zoom }}
      >
        <div
          className="absolute"
          style={{
            left: origin.x,
            top: origin.y,
            width: worldSize.width - origin.x,
            height: worldSize.height - origin.y,
          }}
        >
          {guides.x !== undefined && (
            <div
              className="pointer-events-none absolute z-20 w-px bg-primary/70"
              style={{ left: guides.x, top: -origin.y, height: worldSize.height }}
            />
          )}
          {guides.y !== undefined && (
            <div
              className="pointer-events-none absolute z-20 h-px bg-primary/70"
              style={{ top: guides.y, left: -origin.x, width: worldSize.width }}
            />
          )}
          {/*
            O SVG precisa de um viewBox deslocado: sem ele o desenho começa em
            (0,0) e tudo que estiver em coordenada negativa é recortado — era a
            "parede" que cortava as mangueiras mas não os componentes, já que
            estes são divs absolutos e vazam para fora do container.
          */}
          <svg
            className="pointer-events-none absolute"
            style={{
              left: -origin.x,
              top: -origin.y,
              width: worldSize.width,
              height: worldSize.height,
            }}
            viewBox={`${-origin.x} ${-origin.y} ${worldSize.width} ${worldSize.height}`}
          >
            {circuit.tubes.map((tube) => {
              const route = tubeRoute(circuit, tube);
              if (!route) return null;
              const { path } = route;
              const pilot = pilots.has(tube.id);
              const charged =
                solved.pressurized.has(`${tube.from.componentId}:${tube.from.portId}`) ||
                solved.pressurized.has(`${tube.to.componentId}:${tube.to.portId}`);
              const conflicted =
                solved.conflicts.has(`${tube.from.componentId}:${tube.from.portId}`) ||
                solved.conflicts.has(`${tube.to.componentId}:${tube.to.portId}`);
              const isSelected = selectedTubeId === tube.id;
              return (
                <g key={tube.id}>
                  {/* faixa invisível e larga: alvo de clique confortável na linha */}
                  <path
                    d={path}
                    className={cn(
                      "pointer-events-auto fill-none stroke-transparent",
                      !editable ? "cursor-pointer" : pending ? "cursor-crosshair" : "cursor-move",
                    )}
                    strokeWidth={16}
                    strokeLinejoin="round"
                    onPointerDown={(event) => {
                      const point = worldPoint(event);
                      if (event.button !== 0 || !editable || !point) return;
                      event.stopPropagation();
                      movedRef.current = false;
                      if (pending) return;
                      tubeDragRef.current = {
                        id: tube.id,
                        offsetX: point.x - route.midX,
                        offsetY: point.y - route.midY,
                        start: point,
                        moved: false,
                      };
                      (event.target as Element).setPointerCapture?.(event.pointerId);
                    }}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (movedRef.current) return;
                      const point = worldPoint(event);
                      if (pending && editable && point) {
                        onConnectTube(tube.id, point);
                        return;
                      }
                      setTubePoint(point);
                      onSelectTube(tube.id);
                      onSelect(null);
                    }}
                  >
                    <title>
                      {editable
                        ? pending
                          ? "Emendar nesta mangueira"
                          : "Mangueira — clique para selecionar, arraste para reposicionar"
                        : "Mangueira — pare a simulação para editar"}
                    </title>
                  </path>
                  {isSelected && (
                    <path
                      d={path}
                      className="pointer-events-none fill-none stroke-primary"
                      strokeWidth={9}
                      strokeLinejoin="round"
                      opacity={0.35}
                    />
                  )}
                  {!pilot && (
                    <path
                      d={path}
                      className="pointer-events-none fill-none stroke-air-dim"
                      strokeWidth={5}
                      strokeLinejoin="round"
                    />
                  )}
                  <path
                    d={path}
                    className={cn(
                      "pointer-events-none fill-none",
                      conflicted
                        ? "stroke-destructive"
                        : charged
                          ? "stroke-air"
                          : pilot
                            ? "stroke-steel"
                            : "stroke-muted",
                    )}
                    strokeWidth={pilot ? 2 : 3}
                    strokeLinejoin="round"
                    strokeDasharray={pilot ? "7 5" : charged && !conflicted ? "10 8" : undefined}
                  >
                    {charged && !conflicted && (
                      <animate
                        attributeName="stroke-dashoffset"
                        from={pilot ? "12" : "18"}
                        to="0"
                        dur="0.6s"
                        repeatCount="indefinite"
                      />
                    )}
                  </path>
                </g>
              );
            })}
          </svg>

          {pending && "tubeId" in pending && (
            <div
              style={{ left: pending.point.x - 6, top: pending.point.y - 6 }}
              className="pointer-events-none absolute z-10 size-3 animate-pulse rounded-full bg-primary"
            />
          )}

          {/* ações da mangueira selecionada, ao lado do ponto clicado */}
          {(() => {
            if (!editable || pending) return null;
            const tube = circuit.tubes.find((item) => item.id === selectedTubeId);
            if (!tube) return null;
            const route = tubeRoute(circuit, tube);
            if (!route) return null;
            const point = tubePoint ?? { x: route.midX, y: route.midY };
            return (
              <div
                style={{ left: point.x + 10, top: point.y - 32 }}
                className="absolute z-10 flex gap-1"
              >
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onConnectTube(tube.id, point);
                  }}
                  title="Emendar outra mangueira neste ponto"
                  aria-label="Emendar outra mangueira neste ponto"
                  className="flex size-[22px] items-center justify-center rounded-full border border-primary bg-background text-primary shadow-sm transition-colors hover:bg-primary hover:text-background"
                >
                  <Plus className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onDeleteTube(tube.id);
                  }}
                  title="Remover esta mangueira (Delete)"
                  aria-label="Remover esta mangueira"
                  className="flex size-[22px] items-center justify-center rounded-full border border-destructive bg-background text-destructive shadow-sm transition-colors hover:bg-destructive hover:text-background"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            );
          })()}

          {circuit.components.map((comp) => {
            const def = CATALOG[comp.type];
            const transformedSize = componentSize(comp);
            const isSignal = isDirectionalValve(comp.type);
            const sensorOn =
              comp.type === "sensor"
                ? comp.trigger === "retracted"
                  ? (runtime.strokes[comp.targetId ?? ""] ?? 0) <= 0.02
                  : (runtime.strokes[comp.targetId ?? ""] ?? 0) >= 0.98
                : false;
            return (
              <div
                key={comp.id}
                style={{
                  left: comp.x,
                  top: comp.y,
                  width: transformedSize.width,
                  height: transformedSize.height,
                }}
                className={cn(
                  "group absolute select-none transition-[filter]",
                  selectedId === comp.id && "drop-shadow-[0_0_6px_var(--color-primary)]",
                  solved.actuated[comp.id] && "drop-shadow-[0_0_7px_var(--color-signal)]",
                  blockedId === comp.id &&
                    "animate-pulse drop-shadow-[0_0_8px_var(--color-destructive)]",
                )}
              >
                {selectedId === comp.id && editable && !pending && (
                  <button
                    type="button"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      onDeleteComponent(comp.id);
                    }}
                    title={`Remover ${comp.label} (Delete)`}
                    aria-label={`Remover ${comp.label}`}
                    className="absolute -right-2 -top-2 z-10 flex size-[22px] items-center justify-center rounded-full border border-destructive bg-background text-destructive shadow-sm transition-colors hover:bg-destructive hover:text-background"
                  >
                    <X className="size-3.5" />
                  </button>
                )}

                <div
                  onPointerDown={(event) => {
                    startDrag(event, comp);
                    if (event.button === 0) onPress(comp);
                  }}
                  onClick={() => handleGlyphClick(comp)}
                  className={cn(
                    "size-full",
                    editable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
                  )}
                >
                  <div
                    style={{
                      width: def.width,
                      height: def.height,
                      transform: componentTransform(comp),
                      transformOrigin: "top left",
                    }}
                  >
                    <div
                      className={cn(
                        comp.mirroredX && "component-mirror-x",
                        comp.mirroredY && "component-mirror-y",
                      )}
                      style={{
                        width: def.width,
                        height: def.height,
                        transform: `scale(${comp.mirroredX ? -1 : 1}, ${comp.mirroredY ? -1 : 1})`,
                        transformOrigin: "center",
                      }}
                    >
                      <ComponentGlyph
                        comp={comp}
                        stroke={runtime.strokes[comp.id] ?? 0}
                        actuated={!!solved.actuated[comp.id]}
                        actuatedRight={!!solved.actuated[rightSide(comp.id)]}
                        signal={isSignal ? !!runtime.signals[comp.id] : sensorOn}
                        pressurizedPorts={solved.pressurized}
                        count={runtime.counts?.[comp.id] ?? 0}
                      />
                    </div>
                  </div>
                </div>

                {portsForComponent(comp).map((port) => {
                  const key = `${comp.id}:${port.id}`;
                  const active = solved.pressurized.has(key);
                  const invalid = invalidPorts.has(key);
                  const conflicted = solved.conflicts.has(key);
                  const isStart =
                    pending !== null &&
                    "portId" in pending &&
                    pending.componentId === comp.id &&
                    pending.portId === port.id;
                  const isJunction = comp.type === "junction";
                  const name = portName(comp, port.id);
                  const title = isJunction
                    ? "Emenda"
                    : `${name.charAt(0).toUpperCase()}${name.slice(1)} — ${PORT_ROLE[port.kind]}`;
                  return (
                    <button
                      key={port.id}
                      type="button"
                      title={editable ? title : "Pare a simulação para ligar mangueiras"}
                      disabled={!editable}
                      // a emenda é só o ponto: arrastar por ele move, clicar liga
                      onPointerDown={isJunction ? (event) => startDrag(event, comp) : undefined}
                      onClick={(event) => {
                        event.stopPropagation();
                        if (isJunction && movedRef.current) return;
                        onPortClick(comp.id, port.id);
                      }}
                      aria-label={title}
                      style={{ left: port.x - 7, top: port.y - 7 }}
                      className={cn(
                        "absolute size-3.5 rounded-full border-2 transition-colors opacity-75 hover:opacity-100",
                        invalid
                          ? "animate-pulse border-destructive bg-destructive opacity-100 ring-4 ring-destructive/30"
                          : isStart
                            ? "border-primary bg-primary"
                            : conflicted
                              ? "border-destructive bg-destructive"
                              : active
                                ? "border-air bg-air"
                                : "border-steel bg-background hover:border-primary",
                        isJunction && !isStart && !invalid && "opacity-0 hover:opacity-100",
                      )}
                    ></button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
