import { hasMemory, hasPneumaticPilot, isDirectionalValve, isSpring, pilotPorts } from "./catalog";
import { limitSwitchTarget, sensorReached } from "./circuit";
import {
  portKey,
  rightSide,
  type Circuit,
  type PlacedComponent,
  type RuntimeState,
  type SolveResult,
} from "./types";

/** Caminhos do ar, por sentido: `flows` leva a pressão e `drains`, a descarga. */
interface Adjacency {
  flows: Paths;
  drains: Paths;
}

/** Passagens que saem de cada porta, com a abertura de cada uma (1 = livre). */
type Paths = Map<string, { to: string; opening: number }[]>;

interface NetworkState {
  pressurized: Set<string>;
  vented: Set<string>;
  conflicts: Set<string>;
  supplyOpening: Map<string, number>;
  ventOpening: Map<string, number>;
}

const append = (paths: Paths, from: string, to: string, opening: number) => {
  const targets = paths.get(from);
  if (targets) targets.push({ to, opening });
  else paths.set(from, [{ to, opening }]);
};

/** Passagem em um só sentido: o ar vai de `a` para `b` e nunca volta. */
const linkOneWay = (adjacency: Adjacency, a: string, b: string, opening = 1) => {
  append(adjacency.flows, a, b, opening);
  // a descarga é procurada a partir do escape, no sentido contrário ao do ar
  append(adjacency.drains, b, a, opening);
};

const link = (adjacency: Adjacency, a: string, b: string, opening = 1) => {
  linkOneWay(adjacency, a, b, opening);
  linkOneWay(adjacency, b, a, opening);
};

/**
 * Portas alcançadas e a abertura do melhor caminho até cada uma. O trecho mais
 * fechado limita o caminho; havendo desvio livre, o ar passa por ele.
 */
const walk = (paths: Paths, starts: Iterable<string>) => {
  const openings = new Map<string, number>();
  const queue = [...starts];
  for (const start of queue) openings.set(start, 1);

  for (const node of queue) {
    const reached = openings.get(node) ?? 0;
    for (const { to, opening } of paths.get(node) ?? []) {
      const next = Math.min(reached, opening);
      if (next > (openings.get(to) ?? 0)) {
        openings.set(to, next);
        queue.push(to);
      }
    }
  }

  return openings;
};

/** A posição inicial vem das propriedades; cada clique na simulação a inverte. */
export const startupValveOpen = (comp: PlacedComponent, runtime: RuntimeState) =>
  (comp.initialOpen !== false) !== !!runtime.signals[comp.id];

/** O cilindro associado está na ponta do curso que aciona o rolete. */
const limitSwitchActive = (
  circuit: Circuit,
  comp: Circuit["components"][number],
  runtime: RuntimeState,
) => {
  const target = limitSwitchTarget(circuit, comp);
  if (!target) return false;
  return sensorReached(comp, runtime.strokes[target.id] ?? 0);
};

/**
 * Monta o grafo fluídico para uma posição definida das válvulas e resolve
 * alimentação, escape e conflitos. As linhas são ideais nesta etapa: não há
 * perda de carga, e só as válvulas de controle de fluxo limitam a passagem.
 */
function solveNetwork(
  circuit: Circuit,
  runtime: RuntimeState,
  actuated: Record<string, boolean>,
  previous?: NetworkState,
): NetworkState {
  const adjacency: Adjacency = { flows: new Map(), drains: new Map() };
  const sources = new Set<string>();
  const exhausts = new Set<string>();

  for (const tube of circuit.tubes) {
    link(
      adjacency,
      portKey(tube.from.componentId, tube.from.portId),
      portKey(tube.to.componentId, tube.to.portId),
    );
  }

  for (const comp of circuit.components) {
    const key = (port: string) => portKey(comp.id, port);

    switch (comp.type) {
      case "source":
      case "compressor":
      case "variableCompressor":
        if ((comp.pressure ?? 0.6) > 0) sources.add(key("P"));
        break;
      case "startupValve":
        // fechada, corta a alimentação e descarrega o comando
        if (startupValveOpen(comp, runtime)) link(adjacency, key("P"), key("A"));
        else exhausts.add(key("A"));
        break;
      case "manifold":
        for (let outlet = 1; outlet <= 8; outlet += 1) link(adjacency, key("P"), key(`A${outlet}`));
        break;

      case "sensor": {
        const active = limitSwitchActive(circuit, comp, runtime);
        exhausts.add(key("R"));
        if (active) link(adjacency, key("P"), key("A"));
        else link(adjacency, key("A"), key("R"));
        break;
      }

      case "valve32":
        exhausts.add(key("R"));
        if (actuated[comp.id]) link(adjacency, key("P"), key("A"));
        else link(adjacency, key("A"), key("R"));
        break;

      case "valve52":
        exhausts.add(key("R1"));
        exhausts.add(key("R2"));
        if (actuated[comp.id]) {
          // posição acionada: 1 → 4 e 2 → 3
          link(adjacency, key("P"), key("B"));
          link(adjacency, key("A"), key("R1"));
        } else {
          // posição de repouso: 1 → 2 e 4 → 5
          link(adjacency, key("P"), key("A"));
          link(adjacency, key("B"), key("R2"));
        }
        break;

      /*
       * 4/2: quatro vias, duas posições, escape único em 3. Acionada liga
       * 1→4 e 2→3; em repouso liga 1→2 e 4→3.
       */
      case "valve42":
        exhausts.add(key("R"));
        if (actuated[comp.id]) {
          link(adjacency, key("P"), key("B"));
          link(adjacency, key("A"), key("R"));
        } else {
          link(adjacency, key("P"), key("A"));
          link(adjacency, key("B"), key("R"));
        }
        break;

      // 5/3 centro fechado: sem comando, todas as vias ficam bloqueadas.
      case "valve53":
        exhausts.add(key("R1"));
        exhausts.add(key("R2"));
        if (actuated[comp.id]) {
          link(adjacency, key("P"), key("B"));
          link(adjacency, key("A"), key("R1"));
        } else if (actuated[rightSide(comp.id)]) {
          link(adjacency, key("P"), key("A"));
          link(adjacency, key("B"), key("R2"));
        }
        break;

      /*
       * Contador: emite sinal em 2 quando a contagem atinge o pré-ajuste.
       * A contagem em si avança em stepCounters, fora do grafo.
       */
      case "counter":
        if ((runtime.counts?.[comp.id] ?? 0) >= (comp.preset ?? 1)) {
          link(adjacency, key("P"), key("A"));
        }
        break;

      // unidade de conservação: passagem direta, condiciona sem bloquear
      case "lubrifil":
      case "conservationUnit":
        link(adjacency, key("P"), key("A"));
        break;

      // escape: sempre atmosfera
      case "exhaust":
      case "silencer":
        exhausts.add(key("R"));
        break;

      /*
       * Alternadora (OU): a esfera fecha o lado sem pressão, então a saída 2
       * acompanha a entrada pressurizada. Sem nenhuma pressão a saída fica
       * ligada às duas entradas, para poder despressurizar.
       */
      case "valveOr": {
        // primeira passada: elemento isolado, só para descobrir as entradas
        if (!previous) break;
        const p1 = previous.pressurized.has(key("P1"));
        const p2 = previous.pressurized.has(key("P2"));
        if (p1) link(adjacency, key("P1"), key("A"));
        if (p2) link(adjacency, key("P2"), key("A"));
        if (!p1 && !p2) {
          link(adjacency, key("P1"), key("A"));
          link(adjacency, key("P2"), key("A"));
        }
        break;
      }

      /*
       * Simultaneidade (E): só há saída com as duas entradas pressurizadas, e
       * passa a de menor pressão. Com uma só entrada ativa a válvula
       * autobloqueia; sem nenhuma, a saída drena pelas entradas.
       */
      case "valveAnd": {
        if (!previous) break;
        const p1 = previous.pressurized.has(key("P1"));
        const p2 = previous.pressurized.has(key("P2"));
        // passa só com as duas entradas ativas; sem nenhuma, drena pelas entradas
        if ((p1 && p2) || (!p1 && !p2)) {
          link(adjacency, key("P1"), key("A"));
          link(adjacency, key("P2"), key("A"));
        }
        break;
      }

      /*
       * Temporizadora 3/2: comporta-se como uma 3/2 NF cujo piloto 12 só
       * comuta depois do retardo. A contagem fica no runtime.
       */
      case "valveTimer":
        exhausts.add(key("R"));
        if (runtime.timers?.[comp.id]) link(adjacency, key("P"), key("A"));
        else link(adjacency, key("A"), key("R"));
        break;

      // retenção: o ar passa de 1 para 2 e não volta
      case "checkValve":
        linkOneWay(adjacency, key("P"), key("A"));
        break;

      // controle de fluxo: não bloqueia, mas limita a velocidade do atuador
      case "throttle":
        link(adjacency, key("P"), key("A"), comp.restriction ?? 1);
        break;

      // de 1 para 2 o ar é estrangulado; de 2 para 1 passa livre pela retenção
      case "throttleOneWay":
        linkOneWay(adjacency, key("P"), key("A"), comp.restriction ?? 1);
        linkOneWay(adjacency, key("A"), key("P"));
        break;

      /*
       * Escape rápido: com pressão em 1 alimenta 2; sem pressão em 1 a via 2
       * descarrega direto pela atmosfera em 3, sem voltar pela linha.
       */
      case "quickExhaust": {
        exhausts.add(key("R"));
        if (!previous) break;
        if (previous.pressurized.has(key("P"))) link(adjacency, key("P"), key("A"));
        else link(adjacency, key("A"), key("R"));
        break;
      }

      default:
        break;
    }
  }

  const supplyOpening = walk(adjacency.flows, sources);
  const ventOpening = walk(adjacency.drains, exhausts);
  const supplied = [...supplyOpening.keys()];
  const vented = new Set(ventOpening.keys());
  const conflicts = new Set(supplied.filter((node) => vented.has(node)));
  const pressurized = new Set(supplied.filter((node) => !vented.has(node)));

  return { pressurized, vented, conflicts, supplyOpening, ventOpening };
}

/** Só a válvula sem mola parte da posição escolhida; a mola define as demais. */
const startsActuated = (comp: PlacedComponent) => hasMemory(comp) && !!comp.initialActuated;

function nextValvePositions(
  circuit: Circuit,
  runtime: RuntimeState,
  network: NetworkState,
  previous: Record<string, boolean>,
) {
  const next: Record<string, boolean> = {};

  for (const comp of circuit.components) {
    if (!isDirectionalValve(comp.type)) continue;

    const last = previous[comp.id] ?? runtime.valvePositions[comp.id] ?? startsActuated(comp);
    const pilots = pilotPorts(comp.type);
    // o rolete do fim de curso age como a mão no botão: empurra enquanto encosta
    const left =
      !!runtime.signals[comp.id] ||
      limitSwitchActive(circuit, comp, runtime) ||
      (hasPneumaticPilot(comp.actuation) && network.pressurized.has(portKey(comp.id, pilots.left)));
    const right =
      !!runtime.signals[rightSide(comp.id)] ||
      (hasPneumaticPilot(comp.returnType) &&
        network.pressurized.has(portKey(comp.id, pilots.right)));

    if (comp.type === "valve53") {
      // as molas centram a válvula sem comando ou com os dois ao mesmo tempo
      next[comp.id] = left && !right;
      next[rightSide(comp.id)] = right && !left;
    } else if (left !== right) {
      next[comp.id] = left;
    } else if (left) {
      next[comp.id] = last;
    } else if (isSpring(comp.returnType)) {
      next[comp.id] = false;
    } else if (isSpring(comp.actuation)) {
      next[comp.id] = true;
    } else {
      // sem mola nem sinal, a válvula guarda a última posição
      next[comp.id] = last;
    }
  }

  return next;
}

const sameNetwork = (a: NetworkState, b: NetworkState) =>
  a.pressurized.size === b.pressurized.size &&
  [...a.pressurized].every((node) => b.pressurized.has(node));

/**
 * Elementos OU, E e escape rápido mudam de caminho conforme a pressão que eles
 * mesmos ajudam a produzir. Reaplica o grafo até estabilizar.
 */
function settleNetwork(
  circuit: Circuit,
  runtime: RuntimeState,
  actuated: Record<string, boolean>,
): NetworkState {
  let network = solveNetwork(circuit, runtime, actuated);
  for (let index = 0; index < 6; index += 1) {
    const next = solveNetwork(circuit, runtime, actuated, network);
    if (sameNetwork(network, next)) return next;
    network = next;
  }
  return network;
}

const samePositions = (a: Record<string, boolean>, b: Record<string, boolean>) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) => !!a[key] === !!b[key]);
};

/**
 * Resolve o estado pneumático do circuito.
 *
 * O algoritmo itera entre a propagação de ar e a posição das válvulas para que
 * um sinal conectado à porta piloto 14/12 possa comutar outra válvula. O modelo
 * é topológico e determinístico; pressão e vazão quantitativas ficam para a
 * futura camada física.
 */
export function solveCircuit(circuit: Circuit, runtime: RuntimeState): SolveResult {
  let actuated: Record<string, boolean> = {};
  for (const comp of circuit.components) {
    if (isDirectionalValve(comp.type)) {
      actuated[comp.id] = runtime.valvePositions[comp.id] ?? startsActuated(comp);
    }
  }

  let network = settleNetwork(circuit, runtime, actuated);
  const maxIterations = Math.max(4, circuit.components.length * 2);

  for (let iteration = 0; iteration < maxIterations; iteration += 1) {
    const next = nextValvePositions(circuit, runtime, network, actuated);
    if (samePositions(actuated, next)) break;
    actuated = next;
    network = settleNetwork(circuit, runtime, actuated);
  }

  return { ...network, actuated };
}

/** Circuito em montagem: válvulas na posição de repouso e nenhuma pressão. */
export function solveAtRest(circuit: Circuit): SolveResult {
  const withoutSupply = {
    ...circuit,
    components: circuit.components.map((component) => ({ ...component, pressure: 0 })),
  };
  return solveCircuit(withoutSupply, { strokes: {}, signals: {}, valvePositions: {} });
}

/**
 * Avança a contagem das válvulas temporizadoras. O retardo só corre enquanto
 * houver sinal na porta 12; ao perder o sinal a contagem zera e a válvula
 * volta imediatamente à posição de repouso.
 */
export function stepTimers(
  circuit: Circuit,
  runtime: RuntimeState,
  solved: SolveResult,
  deltaSeconds: number,
): { timers: Record<string, boolean>; timerElapsed: Record<string, number> } {
  const timers: Record<string, boolean> = {};
  const timerElapsed: Record<string, number> = {};

  for (const comp of circuit.components) {
    if (comp.type !== "valveTimer") continue;
    const signal = solved.pressurized.has(portKey(comp.id, "Z"));
    if (!signal) {
      timers[comp.id] = false;
      timerElapsed[comp.id] = 0;
      continue;
    }
    const elapsed = (runtime.timerElapsed?.[comp.id] ?? 0) + deltaSeconds;
    timerElapsed[comp.id] = elapsed;
    timers[comp.id] = elapsed >= (comp.delay ?? 2);
  }

  return { timers, timerElapsed };
}

/**
 * Avança os contadores pneumáticos. A contagem sobe na borda de subida do
 * sinal em Z; um sinal em Y zera imediatamente.
 */
export function stepCounters(
  circuit: Circuit,
  runtime: RuntimeState,
  solved: SolveResult,
): { counts: Record<string, number>; countEdges: Record<string, boolean> } {
  const counts: Record<string, number> = { ...runtime.counts };
  const countEdges: Record<string, boolean> = {};

  for (const comp of circuit.components) {
    if (comp.type !== "counter") continue;
    const pulse = solved.pressurized.has(portKey(comp.id, "Z"));
    const reset = solved.pressurized.has(portKey(comp.id, "Y"));
    const previousPulse = runtime.countEdges?.[comp.id] ?? false;

    if (reset) counts[comp.id] = 0;
    else if (pulse && !previousPulse) {
      counts[comp.id] = Math.min(99999, (counts[comp.id] ?? 0) + 1);
    } else counts[comp.id] = counts[comp.id] ?? 0;

    countEdges[comp.id] = pulse;
  }

  return { counts, countEdges };
}

/** Cursos por segundo com a passagem do ar toda livre. */
const FREE_SPEED = 1;

/**
 * Abertura que limita o atuador: a menor entre o caminho que alimenta uma
 * câmara e o que descarrega a outra.
 */
function flowOpening(comp: PlacedComponent, solved: SolveResult): number {
  const openings = ["A", "B"].map((port) => {
    const key = portKey(comp.id, port);
    const path = solved.pressurized.has(key) ? solved.supplyOpening : solved.ventOpening;
    return path.get(key) ?? 1;
  });
  return Math.min(...openings);
}

/** avança a posição dos cilindros com base nas pressões calculadas */
export function stepStrokes(
  circuit: Circuit,
  runtime: RuntimeState,
  solved: SolveResult,
  deltaSeconds: number,
): Record<string, number> {
  const next: Record<string, number> = { ...runtime.strokes };

  for (const comp of circuit.components) {
    if (
      comp.type !== "cylinderSingle" &&
      comp.type !== "cylinderDouble" &&
      comp.type !== "rotaryMotor" &&
      comp.type !== "rotaryOscillator" &&
      comp.type !== "rotaryCylinder"
    )
      continue;
    const current = next[comp.id] ?? 0;
    const speed = FREE_SPEED * flowOpening(comp, solved) * deltaSeconds;
    const direction = strokeDirection(comp, solved);
    const position = current + direction * speed;
    // o motor dá voltas; cilindros param no fim do curso
    const continuous = comp.type === "rotaryMotor" || comp.type === "rotaryOscillator";
    next[comp.id] = continuous ? (position + 1) % 1 : clamp(position, 0, 1);
  }

  return next;
}

/**
 * Direção admissível do atuador. 1 = avanço, -1 = recuo, 0 = parado.
 *
 * Além de pressão de um lado, o movimento exige descarga do outro: com o
 * escape bloqueado, o ar preso segura o êmbolo. O mesmo vale para a mola, que
 * só empurra depois que a câmara descarrega.
 */
export function strokeDirection(comp: PlacedComponent, solved: SolveResult): -1 | 0 | 1 {
  const pressurized = (port: string) => solved.pressurized.has(portKey(comp.id, port));
  const vented = (port: string) => solved.vented.has(portKey(comp.id, port));
  const forward = pressurized("A") && vented("B");
  const backward = pressurized("B") && vented("A");

  switch (comp.type) {
    // motor de um sentido: a entrada é sempre a porta 2
    case "rotaryMotor":
      return forward ? 1 : 0;
    case "rotaryOscillator":
    case "rotaryCylinder":
    case "cylinderDouble":
      if (forward) return 1;
      return backward ? -1 : 0;
    case "cylinderSingle": {
      /*
       * Com avanço por mola (entrada dianteira) a lógica se inverte: a mola
       * mantém a haste avançada e o ar comprimido é quem a recua.
       */
      const byAir = comp.springAction === "avancoMola" ? -1 : 1;
      if (pressurized("A")) return byAir;
      if (vented("A")) return byAir === 1 ? -1 : 1;
      return 0;
    }
    default:
      return 0;
  }
}

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
