import { describe, expect, it } from "vitest";
import { portsForComponent } from "./catalog";
import { connect, removeTube } from "./circuit";
import { solveCircuit } from "./engine";
import { automaticCycleCircuit, basicCircuit, springReturnCircuit } from "./presets";
import { alignToPorts, pilotTubes, tidyJunctions, tubeRoute } from "./routing";
import type { Circuit, ComponentType, PlacedComponent, Tube } from "./types";

const place = (id: string, type: ComponentType, x: number, y: number): PlacedComponent => ({
  id,
  type,
  x,
  y,
  label: id,
});

const hose = (id: string, from: string, to: string, bends: Partial<Tube> = {}): Tube => {
  const end = (text: string) => {
    const [componentId = "", portId = ""] = text.split(":");
    return { componentId, portId };
  };
  return { id, medium: "pneumatic", from: end(from), to: end(to), ...bends };
};

let count = 0;
const nextId = (type: string) => `${type}-${count++}`;

const pathOf = (circuit: Circuit, id: string) => {
  const tube = circuit.tubes.find((item) => item.id === id);
  const route = tube && tubeRoute(circuit, tube);
  if (!route) throw new Error(`mangueira ${id} sem traçado`);
  return route;
};

/** fonte à esquerda e unidade de preparação à direita, com as portas na mesma altura */
const line = (): Circuit => ({
  components: [{ ...place("src", "source", 0, 10), pressure: 0.6 }, place("z", "lubrifil", 200, 0)],
  tubes: [hose("t", "src:P", "z:P")],
});

describe("traçado automático", () => {
  it("liga em linha reta duas portas laterais na mesma altura", () => {
    const { a, b, midY } = pathOf(line(), "t");
    expect(a.y).toBe(b.y);
    expect(midY).toBe(a.y);
  });

  it("sai de uma porta inferior e chega na lateral com um só cotovelo", () => {
    const circuit: Circuit = {
      components: [place("v", "valve32", 0, 0), place("z", "lubrifil", 400, 200)],
      tubes: [hose("t", "v:P", "z:P")],
    };
    const { b, midY, midX } = pathOf(circuit, "t");
    expect(midY).toBe(b.y);
    expect(midX).toBe(b.x);
  });

  it("respeita o ajuste manual de projetos salvos", () => {
    const circuit = line();
    circuit.tubes[0] = hose("t", "src:P", "z:P", { midY: -80 });
    expect(pathOf(circuit, "t").midY).toBe(-80);
  });

  it.each([
    ["simples ação", springReturnCircuit()],
    ["dupla ação", basicCircuit()],
    ["ciclo automático", automaticCycleCircuit()],
  ])("no exemplo de %s o ar sai da fonte em linha reta", (_, circuit) => {
    const { a, b, midY } = pathOf(circuit, "t1");
    expect(a.y).toBe(b.y);
    expect(midY).toBe(a.y);
    // escapes e derivações: portas ligadas ficam na mesma coluna
    for (const tube of circuit.tubes.filter((item) => item.to.componentId.startsWith("ex"))) {
      const route = pathOf(circuit, tube.id);
      expect(route.a.x).toBe(route.b.x);
    }
  });
});

describe("emenda em T", () => {
  const branch = (circuit = line(), point = { x: 150, y: 52 }) => {
    const base = { ...circuit, components: [...circuit.components, place("s", "valve32", 0, 200)] };
    const result = connect(base, { componentId: "s", portId: "P" }, { tubeId: "t", point }, nextId);
    if (!result.valid) throw new Error(result.message);
    return result.circuit;
  };

  it("leva a pressão da mangueira para a derivação", () => {
    const circuit = branch();
    expect(circuit.components.filter((item) => item.type === "junction")).toHaveLength(1);
    expect(circuit.tubes).toHaveLength(3);
    const solved = solveCircuit(circuit, { strokes: {}, signals: {}, valvePositions: {} });
    expect(solved.pressurized.has("z:P")).toBe(true);
    expect(solved.pressurized.has("s:P")).toBe(true);
  });

  it("mantém a linha original reta e a derivação na coluna da porta", () => {
    const circuit = branch();
    const junction = circuit.components.find((item) => item.type === "junction")!;
    const port = portsForComponent(junction)[0]!;
    // clique em x=150 e porta 1 da válvula em x=136
    expect({ x: junction.x + port.x, y: junction.y + port.y }).toEqual({ x: 136, y: 52 });
    for (const tube of circuit.tubes) expect(tube.midY).toBeUndefined();
  });

  it("não muda o desenho de uma mangueira ajustada à mão, e o desfaz ao remover", () => {
    const start = line();
    start.tubes[0] = hose("t", "src:P", "z:P", { midY: 120, midX: 160 });
    const circuit = branch(start, { x: 120, y: 120 });
    const added = circuit.tubes.at(-1)!;
    const restored = removeTube(circuit, added.id);
    expect(restored.components.some((item) => item.type === "junction")).toBe(false);
    expect(restored.tubes).toHaveLength(1);
    expect(pathOf(restored, "t").path).toBe(pathOf(start, "t").path);
  });

  it("liga direto na porta quando o clique é na ponta da mangueira", () => {
    const circuit = branch(line(), { x: 86, y: 52 });
    expect(circuit.components.some((item) => item.type === "junction")).toBe(false);
    expect(circuit.tubes.at(-1)?.to).toEqual({ componentId: "src", portId: "P" });
  });

  it("recusa emendar a mangueira na própria porta ou nela mesma", () => {
    const end = { tubeId: "t", point: { x: 150, y: 52 } };
    expect(connect(line(), { componentId: "z", portId: "P" }, end, nextId).valid).toBe(false);
    expect(connect(line(), end, { ...end, point: { x: 120, y: 52 } }, nextId).valid).toBe(false);
  });

  it("une duas mangueiras diferentes", () => {
    const circuit: Circuit = {
      components: [
        ...line().components,
        place("src2", "source", 0, 210),
        place("z2", "lubrifil", 200, 200),
      ],
      tubes: [...line().tubes, hose("u", "src2:P", "z2:P")],
    };
    const result = connect(
      circuit,
      { tubeId: "t", point: { x: 140, y: 52 } },
      { tubeId: "u", point: { x: 145, y: 252 } },
      nextId,
    );
    if (!result.valid) throw new Error(result.message);
    expect(result.circuit.tubes).toHaveLength(5);
    const bridge = pathOf(result.circuit, result.circuit.tubes.at(-1)!.id);
    expect(bridge.a.x).toBe(bridge.b.x);
  });

  it("retira a emenda que ficou com uma única mangueira", () => {
    const circuit = tidyJunctions({
      components: [...line().components, place("j", "junction", 140, 46)],
      tubes: [hose("t", "src:P", "j:P")],
    });
    expect(circuit.components).toHaveLength(2);
    expect(circuit.tubes).toHaveLength(0);
  });
});

describe("linhas de pilotagem", () => {
  it("marca só as mangueiras que chegam aos pilotos", () => {
    expect([...pilotTubes(basicCircuit())].sort()).toEqual(["t7", "t8"]);
  });
});

describe("alinhamento durante o arraste", () => {
  it("encaixa a porta na linha da vizinha quando está perto", () => {
    // a porta da unidade fica 7 px abaixo da porta da fonte
    const aligned = alignToPorts(line(), "z", { x: 203, y: 7 });
    expect(aligned.y).toBe(0);
    expect(aligned.guideY).toBe(52);
  });

  it("não encosta uma porta na outra", () => {
    // portas quase no mesmo ponto: só um dos eixos pode ser corrigido
    const aligned = alignToPorts(line(), "z", { x: 80, y: 3 });
    expect([aligned.x, aligned.y].filter((value) => value !== undefined)).toHaveLength(1);
  });

  it("deixa livre o componente que está longe das outras portas", () => {
    expect(alignToPorts(line(), "z", { x: 400, y: 300 })).toEqual({
      x: undefined,
      guideX: undefined,
      y: undefined,
      guideY: undefined,
    });
  });
});
