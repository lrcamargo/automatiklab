import { describe, expect, it } from "vitest";
import { solveCircuit, stepStrokes } from "./engine";
import type { Circuit, ComponentType, PlacedComponent, RuntimeState, Tube } from "./types";

type End = [component: string, port: string];

const part = (
  id: string,
  type: ComponentType,
  extra: Partial<PlacedComponent> = {},
): PlacedComponent => ({ id, type, x: 0, y: 0, label: id, ...extra });

const tubes = (...links: [End, End][]): Tube[] =>
  links.map(([from, to], index) => ({
    id: `t${index}`,
    medium: "pneumatic",
    from: { componentId: from[0], portId: from[1] },
    to: { componentId: to[0], portId: to[1] },
  }));

/** Curso percorrido em 0,1 s partindo do meio, com a 5/2 avançando ou recuando. */
function travel(circuit: Circuit, advance: boolean): number {
  const state: RuntimeState = { strokes: { c: 0.5 }, signals: { v: advance }, valvePositions: {} };
  const next = stepStrokes(circuit, state, solveCircuit(circuit, state), 0.1);
  return Math.abs((next["c"] ?? 0.5) - 0.5);
}

const base = [
  part("s", "source", { pressure: 0.6 }),
  part("v", "valve52", { actuation: "alavanca", returnType: "mola" }),
  part("c", "cylinderDouble"),
];

/** Regulador entre a porta 4 da válvula e a câmara traseira. */
const rear = (regulator: PlacedComponent, cylinderSide: "P" | "A"): Circuit => ({
  components: [...base, regulator],
  tubes: tubes(
    [
      ["s", "P"],
      ["v", "P"],
    ],
    [
      ["v", "B"],
      ["f", cylinderSide === "P" ? "A" : "P"],
    ],
    [
      ["f", cylinderSide],
      ["c", "A"],
    ],
    [
      ["v", "A"],
      ["c", "B"],
    ],
  ),
});

describe("velocidade definida pelo controle de fluxo", () => {
  it("sem regulador, avança e recua na velocidade livre", () => {
    const circuit: Circuit = {
      components: base,
      tubes: tubes(
        [
          ["s", "P"],
          ["v", "P"],
        ],
        [
          ["v", "B"],
          ["c", "A"],
        ],
        [
          ["v", "A"],
          ["c", "B"],
        ],
      ),
    };
    expect(travel(circuit, true)).toBeCloseTo(0.1);
    expect(travel(circuit, false)).toBeCloseTo(0.1);
  });

  it("o bidirecional limita o avanço e o recuo", () => {
    const circuit = rear(part("f", "throttle", { restriction: 0.3 }), "P");
    expect(travel(circuit, true)).toBeCloseTo(0.03);
    expect(travel(circuit, false)).toBeCloseTo(0.03);
  });

  it("o unidirecional limita só o ar que vai de 1 para 2", () => {
    const outlet = rear(part("f", "throttleOneWay", { restriction: 0.3 }), "P");
    expect(travel(outlet, true)).toBeCloseTo(0.1);
    expect(travel(outlet, false)).toBeCloseTo(0.03);

    const inlet = rear(part("f", "throttleOneWay", { restriction: 0.3 }), "A");
    expect(travel(inlet, true)).toBeCloseTo(0.03);
    expect(travel(inlet, false)).toBeCloseTo(0.1);
  });

  it("vale também longe do cilindro, antes da válvula", () => {
    const circuit: Circuit = {
      components: [...base, part("f", "throttle", { restriction: 0.2 })],
      tubes: tubes(
        [
          ["s", "P"],
          ["f", "P"],
        ],
        [
          ["f", "A"],
          ["v", "P"],
        ],
        [
          ["v", "B"],
          ["c", "A"],
        ],
        [
          ["v", "A"],
          ["c", "B"],
        ],
      ),
    };
    expect(travel(circuit, true)).toBeCloseTo(0.02);
  });

  it("o escape rápido desvia do regulador", () => {
    const circuit: Circuit = {
      components: [...base, part("f", "throttle", { restriction: 0.2 }), part("q", "quickExhaust")],
      tubes: tubes(
        [
          ["s", "P"],
          ["v", "P"],
        ],
        [
          ["v", "B"],
          ["f", "P"],
        ],
        [
          ["f", "A"],
          ["q", "P"],
        ],
        [
          ["q", "A"],
          ["c", "A"],
        ],
        [
          ["v", "A"],
          ["c", "B"],
        ],
      ),
    };
    expect(travel(circuit, true)).toBeCloseTo(0.02);
    expect(travel(circuit, false)).toBeCloseTo(0.1);
  });
});
