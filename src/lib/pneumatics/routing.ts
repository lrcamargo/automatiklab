import { portsForComponent } from "./catalog";
import type { Circuit, PlacedComponent, Tube } from "./types";

export interface Point {
  x: number;
  y: number;
}

/** Ponta de uma mangueira na bancada, com o lado para o qual a porta aponta. */
export interface TubeEnd extends Point {
  dx: -1 | 0 | 1;
  dy: -1 | 0 | 1;
}

/** Cotovelos de uma mangueira: altura do trecho horizontal e coluna vertical. */
interface Bends {
  midY: number;
  midX: number;
}

/**
 * Traçado ortogonal de uma mangueira entre duas portas.
 *
 * Sem ajuste manual a linha sai reto da origem, corre na horizontal na altura
 * média e desce reto até o destino. `midY` levanta ou abaixa esse trecho
 * horizontal; `midX` desloca lateralmente o primeiro cotovelo, criando um
 * degrau que permite contornar componentes.
 */
export function tubePath(a: Point, b: Point, midY?: number, midX?: number): string {
  const y = midY ?? a.y + (b.y - a.y) / 2;
  // sem ajuste lateral a coluna vertical fica sobre a porta de destino
  const x = midX ?? b.x;
  if (x === b.x) return `M${a.x} ${a.y} V${y} H${b.x} V${b.y}`;
  return `M${a.x} ${a.y} V${y} H${x} V${b.y} H${b.x}`;
}

/**
 * Cotovelos usados enquanto a pessoa não arrasta a mangueira. Uma porta lateral
 * pede saída na horizontal: duas portas laterais na mesma altura viram uma reta,
 * e uma lateral com uma vertical se ligam com um só cotovelo.
 */
function automaticBends(a: TubeEnd, b: TubeEnd): Bends {
  const beside = (from: TubeEnd, to: Point) => from.dx !== 0 && (to.x - from.x) * from.dx > 0;
  // uma emenda não tem lado: aceita chegada por qualquer direção
  const above = (from: TubeEnd, to: Point) =>
    from.dx === 0 && (from.dy === 0 || (to.y - from.y) * from.dy > 0);

  const joint = (end: TubeEnd) => end.dx === 0 && end.dy === 0;

  if (beside(a, b) && beside(b, a)) return { midY: a.y, midX: (a.x + b.x) / 2 };
  if (beside(a, b) && above(b, a)) return { midY: a.y, midX: b.x };
  if (above(a, b) && beside(b, a)) return { midY: b.y, midX: b.x };
  if (joint(a) && above(b, a)) return { midY: a.y, midX: b.x };
  if (joint(b) && above(a, b)) return { midY: b.y, midX: b.x };
  // portas viradas para o mesmo lado: a linha contorna por fora
  if (a.dy === 1 && b.dy === 1) return { midY: Math.max(a.y, b.y) + CLEARANCE, midX: b.x };
  if (a.dy === -1 && b.dy === -1) return { midY: Math.min(a.y, b.y) - CLEARANCE, midX: b.x };
  return { midY: a.y + (b.y - a.y) / 2, midX: b.x };
}

/** Folga entre a porta e o trecho que contorna os componentes. */
const CLEARANCE = 24;

const samePoint = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

/** Remove pontos repetidos e os que ficam no meio de um trecho reto. */
function simplify(points: Point[]): Point[] {
  const result: Point[] = [];
  for (const point of points) {
    const last = result.at(-1);
    if (last && samePoint(last, point)) continue;
    const before = result.at(-2);
    if (
      last &&
      before &&
      ((before.x === last.x && last.x === point.x) || (before.y === last.y && last.y === point.y))
    ) {
      result.pop();
    }
    result.push(point);
  }
  return result;
}

const corners = (a: Point, b: Point, { midY, midX }: Bends): Point[] => [
  { x: a.x, y: a.y },
  { x: a.x, y: midY },
  { x: midX, y: midY },
  { x: midX, y: b.y },
  { x: b.x, y: b.y },
];

export interface TubeRoute extends Bends {
  a: TubeEnd;
  b: TubeEnd;
  path: string;
}

function tubeEnd(circuit: Circuit, end: Tube["from"]): TubeEnd | null {
  const component = circuit.components.find((item) => item.id === end.componentId);
  const port = component && portsForComponent(component).find((item) => item.id === end.portId);
  if (!component || !port) return null;
  return {
    x: component.x + port.x,
    y: component.y + port.y,
    dx: port.dx ?? 0,
    dy: port.dy ?? 0,
  };
}

/** Traçado de uma mangueira na bancada, ou `null` se faltar uma das portas. */
export function tubeRoute(circuit: Circuit, tube: Tube): TubeRoute | null {
  const a = tubeEnd(circuit, tube.from);
  const b = tubeEnd(circuit, tube.to);
  if (!a || !b) return null;
  const automatic =
    tube.midY === undefined && tube.midX === undefined
      ? automaticBends(a, b)
      : { midY: tube.midY ?? a.y + (b.y - a.y) / 2, midX: tube.midX ?? b.x };
  return { a, b, ...automatic, path: tubePath(a, b, automatic.midY, automatic.midX) };
}

/** Largura do componente de emenda; a porta fica no centro. */
export const JUNCTION_SIZE = 12;

/** Ponto da mangueira mais próximo do clique e a direção do trecho. */
function nearestOnRoute(route: TubeRoute, click: Point) {
  const points = simplify(corners(route.a, route.b, route));
  let best: { point: Point; distance: number; from: Point; to: Point } | null = null;
  for (let i = 1; i < points.length; i += 1) {
    const from = points[i - 1]!;
    const to = points[i]!;
    const limit = (value: number, p: number, q: number) =>
      Math.min(Math.max(value, Math.min(p, q)), Math.max(p, q));
    const point = { x: limit(click.x, from.x, to.x), y: limit(click.y, from.y, to.y) };
    const distance = Math.hypot(point.x - click.x, point.y - click.y);
    if (!best || distance < best.distance) best = { point, distance, from, to };
  }
  return best;
}

/**
 * Ajusta a mangueira para passar pelos pontos dados. Quando o traçado automático
 * já passa por eles, nada é fixado e a linha continua seguindo os componentes.
 */
function fitTube(circuit: Circuit, tube: Tube, points: Point[]): Tube {
  const line = simplify(points);
  const middle = line.slice(1, -1);
  const heights = [line[0], line.at(-1), ...middle].flatMap((point) => (point ? [point.y] : []));
  const candidates: Pick<Tube, "midY" | "midX">[] = [
    {},
    ...heights.map((midY) => ({ midY })),
    ...heights.flatMap((midY) => middle.map(({ x }) => ({ midY, midX: x }))),
  ];
  const wanted = JSON.stringify(line);
  const bends = candidates.find((candidate) => {
    const route = tubeRoute(circuit, { ...tube, ...candidate });
    return route && JSON.stringify(simplify(corners(route.a, route.b, route))) === wanted;
  });
  return { ...tube, ...bends };
}

/**
 * Abre uma emenda em T na mangueira, sem mudar o desenho dela. `align` puxa a
 * emenda para a coluna ou a altura da porta que será ligada, quando ela está
 * perto do clique, para a derivação sair reta.
 */
export function splitTube(
  circuit: Circuit,
  tubeId: string,
  click: Point,
  junctionId: string,
  align?: Tube["from"],
): Circuit | null {
  const tube = circuit.tubes.find((item) => item.id === tubeId);
  const route = tube && tubeRoute(circuit, tube);
  if (!tube || !route) return null;
  const target = align ? tubeEnd(circuit, align) : null;
  const direct = nearestOnRoute(route, click);
  if (!direct) return null;
  const { from, to } = direct;
  const point = { ...direct.point };
  const between = (value: number, p: number, q: number) =>
    value >= Math.min(p, q) && value <= Math.max(p, q);
  if (target && from.y === to.y && Math.abs(target.x - point.x) <= 30) {
    if (between(target.x, from.x, to.x)) point.x = target.x;
  } else if (target && from.x === to.x && Math.abs(target.y - point.y) <= 30) {
    if (between(target.y, from.y, to.y)) point.y = target.y;
  }

  const points = simplify(corners(route.a, route.b, route));
  const index = points.findIndex(
    (item, i) => i > 0 && samePoint(points[i - 1]!, from) && samePoint(item, to),
  );
  const junction: PlacedComponent = {
    id: junctionId,
    type: "junction",
    x: point.x - JUNCTION_SIZE / 2,
    y: point.y - JUNCTION_SIZE / 2,
    label: "",
  };
  const end = { componentId: junctionId, portId: "P" };
  const { id, medium } = tube;
  const components = [...circuit.components, junction];
  const placed = { components, tubes: [] };
  return {
    components,
    tubes: circuit.tubes.flatMap((item) =>
      item === tube
        ? [
            fitTube(placed, { id, medium, from: tube.from, to: end }, [
              ...points.slice(0, index),
              point,
            ]),
            fitTube(placed, { id: `${junctionId}-b`, medium, from: end, to: tube.to }, [
              point,
              ...points.slice(index),
            ]),
          ]
        : [item],
    ),
  };
}

/**
 * Mangueiras de pilotagem, desenhadas tracejadas: as que chegam a um piloto e,
 * antes de uma emenda, a que só alimenta pilotos.
 */
export function pilotTubes(circuit: Circuit): Set<string> {
  const isControl = (end: Tube["from"]) => {
    const component = circuit.components.find((item) => item.id === end.componentId);
    if (!component) return false;
    return portsForComponent(component).some(
      (port) => port.id === end.portId && port.kind === "control",
    );
  };
  const pilots = new Set(
    circuit.tubes.filter((tube) => isControl(tube.from) || isControl(tube.to)).map(({ id }) => id),
  );
  const junctions = circuit.components.filter((component) => component.type === "junction");
  for (let changed = true; changed;) {
    changed = false;
    for (const { id } of junctions) {
      const others = circuit.tubes.filter(
        (tube) =>
          (tube.from.componentId === id || tube.to.componentId === id) && !pilots.has(tube.id),
      );
      const [last] = others;
      if (others.length === 1 && last) {
        pilots.add(last.id);
        changed = true;
      }
    }
  }
  return pilots;
}

/**
 * Desfaz as emendas que perderam a derivação: com duas mangueiras, elas voltam
 * a ser uma só; com menos, a emenda sai junto com a sobra.
 */
export function tidyJunctions(circuit: Circuit): Circuit {
  let current = circuit;
  for (;;) {
    const attached = (junction: PlacedComponent) =>
      current.tubes.filter(
        (tube) => tube.from.componentId === junction.id || tube.to.componentId === junction.id,
      );
    const junction = current.components.find(
      (component) => component.type === "junction" && attached(component).length < 3,
    );
    if (!junction) return current;

    const [first, second] = attached(junction);
    const others = current.tubes.filter((tube) => tube !== first && tube !== second);
    const merged = first && second ? mergeTubes(current, junction.id, first, second) : null;
    current = {
      components: current.components.filter((component) => component !== junction),
      tubes: merged ? [...others, merged] : others,
    };
  }
}

function mergeTubes(circuit: Circuit, junctionId: string, first: Tube, second: Tube): Tube | null {
  const oriented = (tube: Tube, towards: boolean) => {
    const route = tubeRoute(circuit, tube);
    const points = route ? corners(route.a, route.b, route) : [];
    const matches = (towards ? tube.to : tube.from).componentId === junctionId;
    return {
      points: matches ? points : [...points].reverse(),
      outer: tube.from.componentId === junctionId ? tube.to : tube.from,
    };
  };
  const start = oriented(first, true);
  const finish = oriented(second, false);
  if (
    start.outer.componentId === finish.outer.componentId &&
    start.outer.portId === finish.outer.portId
  ) {
    return null;
  }
  const tube = { id: first.id, medium: first.medium, from: start.outer, to: finish.outer };
  return fitTube(circuit, tube, [...start.points, ...finish.points]);
}

/** Distância em que a porta arrastada se encaixa na linha de outra porta. */
const ALIGN_REACH = 12;

/**
 * Alinhamento durante o arraste: põe uma porta do componente na coluna e outra
 * na altura de portas vizinhas. Nunca junta duas portas no mesmo ponto, para os
 * componentes não se encostarem.
 */
export function alignToPorts(circuit: Circuit, componentId: string, free: Point) {
  const moving = circuit.components.find((component) => component.id === componentId);
  if (!moving) return {};
  const linked = new Set(
    circuit.tubes.flatMap(({ from, to }) => [
      `${from.componentId}:${from.portId}>${to.componentId}:${to.portId}`,
      `${to.componentId}:${to.portId}>${from.componentId}:${from.portId}`,
    ]),
  );
  const pairs = circuit.components
    .filter((other) => other.id !== componentId)
    .flatMap((other) =>
      portsForComponent(other).flatMap((target) =>
        portsForComponent(moving).map((port) => {
          const pair = `${componentId}:${port.id}>${other.id}:${target.id}`;
          return {
            guideX: other.x + target.x,
            guideY: other.y + target.y,
            x: other.x + target.x - port.x,
            y: other.y + target.y - port.y,
            // portas já ligadas entre si vêm antes das demais
            handicap: linked.has(pair) ? 0 : ALIGN_REACH,
          };
        }),
      ),
    );
  const nearest = (axis: "x" | "y", allowed = (_: (typeof pairs)[number]) => true) =>
    pairs
      .filter((item) => Math.abs(item[axis] - free[axis]) <= ALIGN_REACH && allowed(item))
      .sort(
        (a, b) =>
          Math.abs(a[axis] - free[axis]) +
          a.handicap -
          (Math.abs(b[axis] - free[axis]) + b.handicap),
      )[0];
  const column = nearest("x");
  // mesma coluna e mesma altura para um par de portas poria uma sobre a outra
  const row = nearest(
    "y",
    ({ y }) => !pairs.some((other) => other.x === column?.x && other.y === y),
  );
  return { x: column?.x, guideX: column?.guideX, y: row?.y, guideY: row?.guideY };
}
