import { describe, expect, it } from "vitest";
import { solveAtRest, solveCircuit, stepStrokes, stepTimers, strokeDirection } from "./engine";
import { automaticCycleCircuit, basicCircuit, springReturnCircuit } from "./presets";
import {
  portKey,
  type Circuit,
  type ComponentType,
  type PlacedComponent,
  type RuntimeState,
  type SolveResult,
} from "./types";

const runtime = (patch: Partial<RuntimeState> = {}): RuntimeState => ({
  strokes: {},
  signals: {},
  valvePositions: {},
  ...patch,
});

describe("motor pneumático topológico", () => {
  it("leva o sinal do botão pela porta 2 até o piloto 12 à esquerda", () => {
    const circuit = springReturnCircuit();

    const idle = solveCircuit(circuit, runtime());
    expect(idle.actuated["v1"]).toBe(false);
    expect(idle.vented.has(portKey("v1", "12"))).toBe(true);
    expect(idle.pressurized.has(portKey("cil1", "A"))).toBe(false);

    const commanded = solveCircuit(circuit, runtime({ signals: { s1: true } }));
    expect(commanded.actuated["v1"]).toBe(true);
    expect(commanded.pressurized.has(portKey("s1", "A"))).toBe(true);
    expect(commanded.pressurized.has(portKey("v1", "12"))).toBe(true);
    expect(commanded.pressurized.has(portKey("cil1", "A"))).toBe(true);
  });

  it("retorna a válvula por mola quando o piloto é despressurizado", () => {
    const circuit = springReturnCircuit();
    const released = solveCircuit(circuit, runtime({ valvePositions: { v1: true } }));

    expect(released.actuated["v1"]).toBe(false);
  });

  it("começa com o cilindro recuado e só avança com o botão", () => {
    const circuit = basicCircuit();
    const cylinder = circuit.components.find((component) => component.id === "cil1")!;
    const idle = solveCircuit(circuit, runtime());
    expect(strokeDirection(cylinder, idle)).toBe(-1);
    expect(stepStrokes(circuit, runtime(), idle, 1)["cil1"]).toBe(0);
    const commanded = solveCircuit(circuit, runtime({ signals: { s1: true } }));
    expect(strokeDirection(cylinder, commanded)).toBe(1);
  });

  it("comuta a válvula 5/2 e pressuriza a câmara correspondente", () => {
    const circuit = basicCircuit();
    const commanded = solveCircuit(circuit, runtime({ signals: { s1: true } }));

    expect(commanded.actuated["v1"]).toBe(true);
    expect(commanded.pressurized.has(portKey("cil1", "A"))).toBe(true);
    expect(commanded.pressurized.has(portKey("cil1", "B"))).toBe(false);
  });

  it("conserva a posição de uma válvula com duplo piloto", () => {
    const circuit: Circuit = {
      components: [
        { id: "src", type: "source", x: 0, y: 0, label: "1P1", pressure: 6 },
        {
          id: "advance",
          type: "valve32",
          x: 0,
          y: 0,
          label: "1S1",
          actuation: "botao",
          returnType: "mola",
        },
        {
          id: "return",
          type: "valve32",
          x: 0,
          y: 0,
          label: "1S2",
          actuation: "botao",
          returnType: "mola",
        },
        {
          id: "valve",
          type: "valve52",
          x: 0,
          y: 0,
          label: "1V1",
          actuation: "pilotoSimples",
          returnType: "pilotoSimples",
        },
      ],
      tubes: [
        {
          id: "s1",
          medium: "pneumatic",
          from: { componentId: "src", portId: "P" },
          to: { componentId: "advance", portId: "P" },
        },
        {
          id: "s2",
          medium: "pneumatic",
          from: { componentId: "src", portId: "P" },
          to: { componentId: "return", portId: "P" },
        },
        {
          id: "p12",
          medium: "pneumatic",
          from: { componentId: "advance", portId: "A" },
          to: { componentId: "valve", portId: "12" },
        },
        {
          id: "p14",
          medium: "pneumatic",
          from: { componentId: "return", portId: "A" },
          to: { componentId: "valve", portId: "14" },
        },
      ],
    };

    const advanced = solveCircuit(circuit, runtime({ signals: { advance: true } }));
    expect(advanced.actuated["valve"]).toBe(false);

    const memorized = solveCircuit(circuit, runtime({ valvePositions: advanced.actuated }));
    expect(memorized.actuated["valve"]).toBe(false);

    const returned = solveCircuit(
      circuit,
      runtime({
        signals: { return: true },
        valvePositions: memorized.actuated,
      }),
    );
    expect(returned.actuated["valve"]).toBe(true);
  });

  it("detecta alimentação ligada diretamente ao escape", () => {
    const circuit: Circuit = {
      components: [
        { id: "src", type: "source", x: 0, y: 0, label: "1P1", pressure: 6 },
        {
          id: "valve",
          type: "valve32",
          x: 0,
          y: 0,
          label: "1V1",
          actuation: "botao",
          returnType: "mola",
        },
      ],
      tubes: [
        {
          id: "line",
          medium: "pneumatic",
          from: { componentId: "src", portId: "P" },
          to: { componentId: "valve", portId: "R" },
        },
      ],
    };

    const solved = solveCircuit(circuit, runtime());
    expect(solved.conflicts.has(portKey("src", "P"))).toBe(true);
    expect(solved.pressurized.has(portKey("src", "P"))).toBe(false);
  });

  it("move o cilindro sem ultrapassar os limites do curso", () => {
    const circuit = springReturnCircuit();
    const state = runtime({ strokes: { cil1: 0.9 }, signals: { s1: true } });
    const solved = solveCircuit(circuit, state);

    const cylinder = circuit.components.find((component) => component.id === "cil1")!;
    expect(strokeDirection(cylinder, solved)).toBe(1);
    expect(stepStrokes(circuit, state, solved, 1)["cil1"]).toBe(1);
  });
});

describe("elementos de processamento de sinal", () => {
  const base = (extra: Circuit["components"], tubes: Circuit["tubes"]): Circuit => ({
    components: [{ id: "src", type: "source", x: 0, y: 0, label: "1P1", pressure: 6 }, ...extra],
    tubes,
  });
  const run = (circuit: Circuit) =>
    solveCircuit(circuit, { strokes: {}, signals: {}, valvePositions: {} });

  it("OU: entrega sinal quando qualquer entrada é pressurizada", () => {
    const circuit = base(
      [
        { id: "or", type: "valveOr", x: 0, y: 0, label: "1V1" },
        { id: "esc", type: "exhaust", x: 0, y: 0, label: "0Z1" },
      ],
      [
        {
          id: "t1",
          medium: "pneumatic",
          from: { componentId: "src", portId: "P" },
          to: { componentId: "or", portId: "P1" },
        },
        {
          id: "t2",
          medium: "pneumatic",
          from: { componentId: "or", portId: "P2" },
          to: { componentId: "esc", portId: "R" },
        },
      ],
    );
    expect(run(circuit).pressurized.has("or:A")).toBe(true);
  });

  it("E: exige as duas entradas pressurizadas", () => {
    const oneInput = base(
      [{ id: "and", type: "valveAnd", x: 0, y: 0, label: "1V1" }],
      [
        {
          id: "t1",
          medium: "pneumatic",
          from: { componentId: "src", portId: "P" },
          to: { componentId: "and", portId: "P1" },
        },
      ],
    );
    expect(run(oneInput).pressurized.has("and:A")).toBe(false);

    const bothInputs = base(
      [
        { id: "and", type: "valveAnd", x: 0, y: 0, label: "1V1" },
        { id: "src2", type: "source", x: 0, y: 0, label: "1P2", pressure: 6 },
      ],
      [
        {
          id: "t1",
          medium: "pneumatic",
          from: { componentId: "src", portId: "P" },
          to: { componentId: "and", portId: "P1" },
        },
        {
          id: "t2",
          medium: "pneumatic",
          from: { componentId: "src2", portId: "P" },
          to: { componentId: "and", portId: "P2" },
        },
      ],
    );
    expect(run(bothInputs).pressurized.has("and:A")).toBe(true);
  });

  it("temporizadora só libera a saída depois do retardo", () => {
    const circuit = base(
      [{ id: "tm", type: "valveTimer", x: 0, y: 0, label: "1V1", delay: 1 }],
      [
        {
          id: "t1",
          medium: "pneumatic",
          from: { componentId: "src", portId: "P" },
          to: { componentId: "tm", portId: "P" },
        },
      ],
    );
    const waiting = solveCircuit(circuit, {
      strokes: {},
      signals: {},
      valvePositions: {},
      timers: { tm: false },
    });
    expect(waiting.pressurized.has("tm:A")).toBe(false);

    const elapsed = solveCircuit(circuit, {
      strokes: {},
      signals: {},
      valvePositions: {},
      timers: { tm: true },
    });
    expect(elapsed.pressurized.has("tm:A")).toBe(true);
  });

  it("stepTimers zera a contagem quando o sinal em 12 some", () => {
    const circuit = base(
      [{ id: "tm", type: "valveTimer", x: 0, y: 0, label: "1V1", delay: 1 }],
      [],
    );
    const solved = run(circuit);
    const out = stepTimers(
      circuit,
      { strokes: {}, signals: {}, valvePositions: {}, timerElapsed: { tm: 0.8 } },
      solved,
      0.5,
    );
    expect(out.timerElapsed["tm"]).toBe(0);
    expect(out.timers["tm"]).toBe(false);
  });

  it("escape descarrega a linha ligada a ele", () => {
    const circuit = base(
      [{ id: "esc", type: "exhaust", x: 0, y: 0, label: "0Z1" }],
      [
        {
          id: "t1",
          medium: "pneumatic",
          from: { componentId: "src", portId: "P" },
          to: { componentId: "esc", portId: "R" },
        },
      ],
    );
    expect(run(circuit).conflicts.size).toBeGreaterThan(0);
  });
});

describe("variantes de atuador", () => {
  const cyl = (extra: Partial<PlacedComponent>): PlacedComponent => ({
    id: "cyl",
    type: "cylinderSingle",
    x: 0,
    y: 0,
    label: "1A1",
    ...extra,
  });

  const solvedWith = (pressurized: string[], vented: string[] = []): SolveResult => ({
    pressurized: new Set(pressurized),
    vented: new Set(vented),
    conflicts: new Set(),
    actuated: {},
    supplyOpening: new Map(),
    ventOpening: new Map(),
  });

  it("cilindro de simples ação com retorno por mola avança com ar em A", () => {
    const comp = cyl({ springAction: "retornoMola" });
    expect(strokeDirection(comp, solvedWith(["cyl:A"]))).toBe(1);
    expect(strokeDirection(comp, solvedWith([], ["cyl:A"]))).toBe(-1);
  });

  it("cilindro com avanço por mola inverte: o ar recua e a mola avança", () => {
    const comp = cyl({ springAction: "avancoMola" });
    expect(strokeDirection(comp, solvedWith(["cyl:A"]))).toBe(-1);
    expect(strokeDirection(comp, solvedWith([], ["cyl:A"]))).toBe(1);
  });

  it("a mola não vence o ar preso na câmara", () => {
    expect(strokeDirection(cyl({}), solvedWith([]))).toBe(0);
  });

  it("cilindro de dupla ação só anda se a câmara oposta descarregar", () => {
    const comp = cyl({ type: "cylinderDouble" });
    expect(strokeDirection(comp, solvedWith(["cyl:A"]))).toBe(0);
    expect(strokeDirection(comp, solvedWith(["cyl:A"], ["cyl:B"]))).toBe(1);
    expect(strokeDirection(comp, solvedWith(["cyl:B"], ["cyl:A"]))).toBe(-1);
    expect(strokeDirection(comp, solvedWith(["cyl:A", "cyl:B"]))).toBe(0);
  });

  it("motor de um sentido gira só com ar na porta 2", () => {
    const motor: PlacedComponent = { id: "m", type: "rotaryMotor", x: 0, y: 0, label: "1A1" };
    expect(strokeDirection(motor, solvedWith(["m:A"], ["m:B"]))).toBe(1);
    expect(strokeDirection(motor, solvedWith(["m:B"], ["m:A"]))).toBe(0);
    expect(strokeDirection(motor, solvedWith([], ["m:A", "m:B"]))).toBe(0);
  });

  it("motor reversível gira conforme a entrada, sem parar no fim da volta", () => {
    const osc: PlacedComponent = { id: "o", type: "rotaryOscillator", x: 0, y: 0, label: "1A1" };
    const forward = solvedWith(["o:A"], ["o:B"]);
    const backward = solvedWith(["o:B"], ["o:A"]);
    expect(strokeDirection(osc, forward)).toBe(1);
    expect(strokeDirection(osc, backward)).toBe(-1);

    const circuit: Circuit = { components: [osc], tubes: [] };
    const near = stepStrokes(circuit, runtime({ strokes: { o: 0.95 } }), forward, 0.1);
    expect(near["o"]).toBeCloseTo(0.05);
    const back = stepStrokes(circuit, runtime({ strokes: { o: 0.05 } }), backward, 0.1);
    expect(back["o"]).toBeCloseTo(0.95);
  });
});

describe("sentido e corte do ar", () => {
  const place = (id: string, type: ComponentType, extra: Partial<PlacedComponent> = {}) => ({
    id,
    type,
    x: 0,
    y: 0,
    label: id,
    ...extra,
  });
  const hose = (from: string, to: string): Circuit["tubes"][number] => {
    const end = (text: string) => {
      const [componentId = "", portId = ""] = text.split(":");
      return { componentId, portId };
    };
    return { id: `${from}-${to}`, medium: "pneumatic", from: end(from), to: end(to) };
  };
  const source = place("src", "source", { pressure: 0.6 });

  it("a retenção leva pressão de 1 para 2 e bloqueia de 2 para 1", () => {
    const components = [source, place("r", "checkValve")];
    const free = solveCircuit({ components, tubes: [hose("src:P", "r:P")] }, runtime());
    expect(free.pressurized.has("r:A")).toBe(true);
    const blocked = solveCircuit({ components, tubes: [hose("src:P", "r:A")] }, runtime());
    expect(blocked.pressurized.has("r:P")).toBe(false);
  });

  it("a retenção descarrega de 1 para 2 e segura de 2 para 1", () => {
    const components = [place("e", "exhaust"), place("r", "checkValve")];
    const free = solveCircuit({ components, tubes: [hose("r:A", "e:R")] }, runtime());
    expect(free.vented.has("r:P")).toBe(true);
    const held = solveCircuit({ components, tubes: [hose("r:P", "e:R")] }, runtime());
    expect(held.vented.has("r:A")).toBe(false);
  });

  it("a válvula de partida fechada descarrega o comando e abre com o clique", () => {
    const circuit: Circuit = {
      components: [source, place("z", "startupValve", { initialOpen: false })],
      tubes: [hose("src:P", "z:P")],
    };
    const closed = solveCircuit(circuit, runtime());
    expect(closed.vented.has("z:A")).toBe(true);
    expect(closed.conflicts.size).toBe(0);
    const open = solveCircuit(circuit, runtime({ signals: { z: true } }));
    expect(open.pressurized.has("z:A")).toBe(true);
  });

  it("a 5/3 de centro fechado segura o cilindro no meio do curso", () => {
    const circuit: Circuit = {
      components: [
        source,
        place("v", "valve53", { actuation: "alavanca", returnType: "alavanca" }),
        place("c", "cylinderDouble"),
      ],
      tubes: [hose("src:P", "v:P"), hose("v:B", "c:A"), hose("v:A", "c:B")],
    };
    const half = { strokes: { c: 0.5 } };
    const stroke = (state: RuntimeState) =>
      stepStrokes(circuit, state, solveCircuit(circuit, state), 0.1)["c"];
    expect(stroke(runtime(half))).toBe(0.5);
    expect(stroke(runtime({ ...half, signals: { v: true } }))).toBeCloseTo(0.6);
  });

  it("na montagem não há pressão, mas as molas e os roletes ficam no lugar", () => {
    const basic = solveAtRest(basicCircuit());
    expect(basic.pressurized.size).toBe(0);
    const cycle = solveAtRest(automaticCycleCircuit());
    expect(cycle.actuated["s1"]).toBe(true);
    expect(cycle.actuated["s2"]).toBe(false);
  });
});
