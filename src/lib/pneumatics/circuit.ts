import { portsForComponent } from "./catalog";
import { splitTube, tidyJunctions, tubeRoute, type Point } from "./routing";
import type { Circuit, ComponentType, PlacedComponent, Tube } from "./types";

export interface PortEndpoint {
  componentId: string;
  portId: string;
}

export type ConnectionValidation =
  { valid: true; medium: Tube["medium"] } | { valid: false; message: string };

const TECHNICAL_PREFIX: Record<ComponentType, string> = {
  source: "1P",
  compressor: "0P",
  variableCompressor: "0P",
  startupValve: "0Z",
  manifold: "0X",
  valve32: "1V",
  valve52: "1V",
  valve42: "1V",
  valve53: "1V",
  cylinderSingle: "1A",
  cylinderDouble: "1A",
  sensor: "1S",
  // escape e elementos de processamento seguem a notação da apostila
  exhaust: "0Z",
  silencer: "0Z",
  valveOr: "1V",
  valveAnd: "1V",
  valveTimer: "1V",
  checkValve: "1V",
  quickExhaust: "1Y",
  throttleOneWay: "1Y",
  throttle: "1Y",
  counter: "1C",
  lubrifil: "0Z",
  conservationUnit: "0Z",
  rotaryMotor: "1A",
  rotaryOscillator: "1A",
  rotaryCylinder: "1A",
  junction: "",
};

export function nextTechnicalLabel(type: ComponentType, components: PlacedComponent[]) {
  const prefix = TECHNICAL_PREFIX[type];
  const expression = new RegExp(`^${prefix}(\\d+)$`, "i");
  const greatest = components.reduce((maximum, component) => {
    const match = expression.exec(component.label.trim());
    const value = match?.[1] ? Number(match[1]) : 0;
    return Math.max(maximum, value);
  }, 0);
  return `${prefix}${greatest + 1}`;
}

export function getPort(circuit: Circuit, endpoint: PortEndpoint) {
  const component = circuit.components.find((item) => item.id === endpoint.componentId);
  if (!component) return null;
  const port = portsForComponent(component).find((item) => item.id === endpoint.portId);
  return port ? { component, port } : null;
}

const sameEndpoint = (a: PortEndpoint, b: PortEndpoint) =>
  a.componentId === b.componentId && a.portId === b.portId;

export function validateConnection(
  circuit: Circuit,
  from: PortEndpoint,
  to: PortEndpoint,
): ConnectionValidation {
  if (sameEndpoint(from, to)) {
    return { valid: false, message: "Selecione uma porta de destino diferente." };
  }

  const source = getPort(circuit, from);
  const destination = getPort(circuit, to);
  if (!source || !destination) {
    return { valid: false, message: "Uma das portas não existe na configuração atual." };
  }

  if (source.port.domain !== destination.port.domain) {
    return { valid: false, message: "As portas pertencem a domínios incompatíveis." };
  }

  const duplicate = circuit.tubes.some(
    (tube) =>
      (sameEndpoint(tube.from, from) && sameEndpoint(tube.to, to)) ||
      (sameEndpoint(tube.from, to) && sameEndpoint(tube.to, from)),
  );
  if (duplicate) {
    return { valid: false, message: "Estas portas já estão conectadas." };
  }

  return { valid: true, medium: source.port.domain };
}

/** Ponta de uma nova mangueira: uma porta ou um ponto no meio de outra mangueira. */
export type ConnectionPoint = PortEndpoint | { tubeId: string; point: Point };

export type ConnectionResult =
  { valid: true; circuit: Circuit } | { valid: false; message: string };

/** Clique junto à ponta da mangueira usa a própria porta, sem criar emenda. */
const END_REACH = 8;

/**
 * Liga dois pontos da bancada. Quando um deles está no meio de uma mangueira,
 * abre ali uma emenda em T. `nextId` gera os ids do que for criado.
 */
export function connect(
  circuit: Circuit,
  from: ConnectionPoint,
  to: ConnectionPoint,
  nextId: (type: string) => string,
): ConnectionResult {
  if ("tubeId" in from && "tubeId" in to && from.tubeId === to.tubeId) {
    return { valid: false, message: "Escolha outra mangueira ou uma porta." };
  }
  let current = circuit;
  const resolve = (end: ConnectionPoint, other: ConnectionPoint): PortEndpoint | null => {
    if (!("tubeId" in end)) return end;
    const tube = current.tubes.find((item) => item.id === end.tubeId);
    const route = tube && tubeRoute(current, tube);
    if (!tube || !route) return null;
    const reaches = ({ x, y }: Point) => Math.hypot(x - end.point.x, y - end.point.y) <= END_REACH;
    if (reaches(route.a)) return tube.from;
    if (reaches(route.b)) return tube.to;
    const id = nextId("junction");
    const align = "tubeId" in other ? undefined : other;
    const split = splitTube(current, tube.id, end.point, id, align);
    if (!split) return null;
    current = split;
    return { componentId: id, portId: "P" };
  };
  // a porta de uma mangueira não pode ser ligada de novo à própria mangueira
  const touches = (end: ConnectionPoint, other: ConnectionPoint) => {
    if (!("tubeId" in end) || "tubeId" in other) return false;
    const tube = circuit.tubes.find((item) => item.id === end.tubeId);
    return !!tube && (sameEndpoint(tube.from, other) || sameEndpoint(tube.to, other));
  };
  if (touches(from, to) || touches(to, from)) {
    return { valid: false, message: "Esta porta já está ligada a esta mangueira." };
  }
  const start = resolve(from, to);
  const finish = resolve(to, start ?? from);
  if (!start || !finish) {
    return { valid: false, message: "A mangueira escolhida não existe mais." };
  }
  const validation = validateConnection(current, start, finish);
  if (!validation.valid) return validation;
  return {
    valid: true,
    circuit: {
      ...current,
      tubes: [
        ...current.tubes,
        { id: nextId("tube"), medium: validation.medium, from: start, to: finish },
      ],
    },
  };
}

/** Nome de uma porta para textos da interface, igual ao desenhado no símbolo. */
export function portName(component: PlacedComponent, portId: string): string {
  const label = portsForComponent(component).find((port) => port.id === portId)?.label;
  if (component.type === "junction") return "emenda";
  return label ? `porta ${label}` : "conexão";
}

/** Remove um componente e, junto, toda mangueira ligada a ele. */
export function removeComponent(circuit: Circuit, componentId: string): Circuit {
  return tidyJunctions({
    components: circuit.components
      .filter((component) => component.id !== componentId)
      .map((component) =>
        component.targetId === componentId ? { ...component, targetId: null } : component,
      ),
    tubes: circuit.tubes.filter(
      (tube) => tube.from.componentId !== componentId && tube.to.componentId !== componentId,
    ),
  });
}

/**
 * Fim de curso: válvula 3/2 acionada por rolete e associada a um cilindro.
 * O componente `sensor` saiu da paleta, mas continua valendo em projetos antigos.
 */
export function isLimitSwitch(component: PlacedComponent): boolean {
  return (
    component.type === "sensor" ||
    (component.type === "valve32" && component.actuation === "rolete")
  );
}

/** Cilindro que aciona o fim de curso, ou `null` se não houver associação. */
export function limitSwitchTarget(
  circuit: Circuit,
  component: PlacedComponent,
): PlacedComponent | null {
  if (!isLimitSwitch(component) || !component.targetId) return null;
  return circuit.components.find((item) => item.id === component.targetId) ?? null;
}

/** Ponto do curso que aciona o fim de curso; projetos antigos só têm o lado. */
export const sensorPosition = (component: PlacedComponent): number =>
  component.sensorPosition ?? (component.trigger === "retracted" ? 0 : 1);

/** Folga do sensor: justa nas pontas e maior no meio, onde a haste só passa. */
export function sensorReached(component: PlacedComponent, stroke: number): boolean {
  const position = sensorPosition(component);
  const reach = position === 0 || position === 1 ? 0.02 : 0.06;
  return Math.abs(stroke - position) <= reach;
}

/** Fins de curso acionados por um cilindro, do recuado para o avançado. */
export const cylinderSensors = (circuit: Circuit, cylinderId: string): PlacedComponent[] =>
  circuit.components
    .filter((component) => isLimitSwitch(component) && component.targetId === cylinderId)
    .sort((a, b) => sensorPosition(a) - sensorPosition(b));

/** Remove uma única mangueira, preservando os componentes. */
export function removeTube(circuit: Circuit, tubeId: string): Circuit {
  return tidyJunctions({
    ...circuit,
    tubes: circuit.tubes.filter((tube) => tube.id !== tubeId),
  });
}

/** Quantidade de mangueiras conectadas a um componente. */
export function countAttachedTubes(circuit: Circuit, componentId: string): number {
  return circuit.tubes.filter(
    (tube) => tube.from.componentId === componentId || tube.to.componentId === componentId,
  ).length;
}

/** Remove linhas órfãs quando uma porta configurável deixa de existir. */
export function sanitizeCircuit(circuit: Circuit): Circuit {
  const tubes = circuit.tubes.filter(
    (tube) => getPort(circuit, tube.from) !== null && getPort(circuit, tube.to) !== null,
  );
  return tidyJunctions(tubes.length === circuit.tubes.length ? circuit : { ...circuit, tubes });
}
