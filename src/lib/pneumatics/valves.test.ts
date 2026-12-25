import { describe, expect, it } from "vitest";
import { pilotPorts, portsForComponent, type DirectionalValve } from "./catalog";
import { solveCircuit, stepStrokes } from "./engine";
import { automaticCycleCircuit } from "./presets";
import { importProject } from "./storage";
import { portKey, rightSide, type Circuit, type PlacedComponent, type RuntimeState } from "./types";

const runtime = (patch: Partial<RuntimeState> = {}): RuntimeState => ({
  strokes: {},
  signals: {},
  valvePositions: {},
  ...patch,
});

/** Válvula alimentada em 1, com uma fonte à parte em cada porta de piloto pedida. */
const piloted = (
  type: DirectionalValve,
  pilots: string[],
  patch: Partial<PlacedComponent> = {},
): Circuit => ({
  components: [
    {
      id: "v",
      type,
      x: 0,
      y: 0,
      label: "1V1",
      actuation: "pilotoSimples",
      returnType: "pilotoSimples",
      ...patch,
    },
    ...["P", ...pilots].map((port): PlacedComponent => ({
      id: `src${port}`,
      type: "source",
      x: 0,
      y: 0,
      label: port,
      pressure: 0.6,
    })),
  ],
  tubes: ["P", ...pilots].map((port) => ({
    id: `t${port}`,
    medium: "pneumatic",
    from: { componentId: `src${port}`, portId: "P" },
    to: { componentId: "v", portId: port },
  })),
});

/** Saídas com pressão: A é a porta 2, e B é a porta 4. */
const outputs = (circuit: Circuit, state = runtime()) => {
  const solved = solveCircuit(circuit, state);
  return ["A", "B"].filter((port) => solved.pressurized.has(portKey("v", port))).join("");
};

const FOUR_WAY = ["valve42", "valve52", "valve53"] as const;

describe("pilotos 12 e 14", () => {
  it("12 liga 1 a 2 e 14 liga 1 a 4", () => {
    for (const type of FOUR_WAY) {
      expect(outputs(piloted(type, ["12"]), runtime({ valvePositions: { v: true } }))).toBe("A");
      expect(outputs(piloted(type, ["14"]))).toBe("B");
    }
  });

  it("vale também com piloto de um lado e mola do outro", () => {
    for (const type of ["valve42", "valve52"] as const) {
      expect(outputs(piloted(type, ["14"], { returnType: "mola" }))).toBe("B");
      expect(outputs(piloted(type, [], { returnType: "mola" }))).toBe("A");
      expect(outputs(piloted(type, ["12"], { actuation: "mola" }))).toBe("A");
      expect(outputs(piloted(type, [], { actuation: "mola" }))).toBe("B");
    }
  });

  it("na 3/2, 12 abre, 14 fecha e a posição é memorizada", () => {
    expect(outputs(piloted("valve32", ["12"]))).toBe("A");
    expect(outputs(piloted("valve32", ["14"]), runtime({ valvePositions: { v: true } }))).toBe("");
    expect(outputs(piloted("valve32", []), runtime({ valvePositions: { v: true } }))).toBe("A");
  });

  it("4/2 e 5/2 guardam a posição sem sinal e com os dois sinais", () => {
    for (const type of ["valve42", "valve52"] as const) {
      for (const pilots of [[], ["12", "14"]]) {
        expect(outputs(piloted(type, pilots), runtime({ valvePositions: { v: true } }))).toBe("B");
        expect(outputs(piloted(type, pilots), runtime({ valvePositions: { v: false } }))).toBe("A");
      }
    }
  });

  it("sem mola, parte da posição escolhida até receber um comando", () => {
    const left = { initialActuated: true };
    expect(outputs(piloted("valve52", []))).toBe("A");
    expect(outputs(piloted("valve52", [], left))).toBe("B");
    expect(outputs(piloted("valve42", [], left))).toBe("B");
    expect(outputs(piloted("valve32", [], left))).toBe("A");
    // o comando e a posição memorizada valem mais que a inicial
    expect(outputs(piloted("valve52", ["12"], left))).toBe("A");
    expect(outputs(piloted("valve52", [], left), runtime({ valvePositions: { v: false } }))).toBe(
      "A",
    );
  });

  it("com mola ou centro fechado, a posição inicial não tem efeito", () => {
    const left = { initialActuated: true };
    expect(outputs(piloted("valve52", [], { ...left, returnType: "mola" }))).toBe("A");
    expect(outputs(piloted("valve53", [], left))).toBe("");
  });

  it("5/3 volta ao centro sem sinal e com os dois sinais", () => {
    const wasLeft = runtime({ valvePositions: { v: true } });
    expect(outputs(piloted("valve53", []), wasLeft)).toBe("");
    expect(outputs(piloted("valve53", ["12", "14"]), wasLeft)).toBe("");
  });

  it("5/3 aceita comando manual dos dois lados", () => {
    const circuit = piloted("valve53", [], { actuation: "alavanca", returnType: "alavanca" });
    expect(outputs(circuit, runtime({ signals: { v: true } }))).toBe("B");
    expect(outputs(circuit, runtime({ signals: { [rightSide("v")]: true } }))).toBe("A");
  });

  it("desenha as portas na ordem do material do SENAI", () => {
    for (const type of FOUR_WAY) {
      const ports = portsForComponent(piloted(type, []).components[0]!);
      const x = (label: string) => ports.find((port) => port.label === label)!.x;
      expect(pilotPorts(type)).toEqual({ left: "14", right: "12" });
      expect(x("14")).toBeLessThan(x("4"));
      expect(x("4")).toBeLessThan(x("2"));
      expect(x("2")).toBeLessThan(x("12"));
      expect(x("1")).toBeLessThan(x("3"));
      if (type !== "valve42") expect(x("5")).toBeLessThan(x("1"));
    }
  });
});

describe("projetos anteriores à troca dos pilotos", () => {
  const reopen = (circuit: Circuit): Circuit => {
    const result = importProject(JSON.stringify({ version: 2, circuit }));
    if (!result.ok) throw new Error(result.error);
    return result.circuit;
  };

  it("leva a mangueira para o novo número quando há piloto em um lado só", () => {
    const left = reopen(piloted("valve52", ["12"], { returnType: "mola" }));
    expect(left.tubes).toHaveLength(2);
    expect(outputs(left)).toBe("B");

    const right = reopen(piloted("valve52", ["14"], { actuation: "mola" }));
    expect(right.tubes).toHaveLength(2);
    expect(outputs(right)).toBe("A");
  });

  it("não mexe em pilotos duplos, na 3/2 nem em arquivos já atualizados", () => {
    for (const circuit of [
      piloted("valve52", ["12", "14"]),
      piloted("valve52", ["14"], { returnType: "mola" }),
      piloted("valve32", ["12"], { returnType: "mola" }),
    ]) {
      expect(reopen(circuit).tubes).toEqual(circuit.tubes);
    }
  });

  it("dá um piloto a cada lado da 5/3 antiga", () => {
    const old = piloted("valve53", [], { actuation: "pilotoDuplo", returnType: "centragemMolas" });
    expect(reopen(old).components[0]).toMatchObject({
      actuation: "pilotoSimples",
      returnType: "pilotoSimples",
    });
  });
});

describe("exemplo de ciclo automático", () => {
  const run = (state: RuntimeState, seconds: number) => {
    const circuit = automaticCycleCircuit();
    const strokes: number[] = [];
    let current = state;
    for (let i = 0; i < seconds * 50; i += 1) {
      const solved = solveCircuit(circuit, current);
      current = {
        ...current,
        valvePositions: solved.actuated,
        strokes: stepStrokes(circuit, current, solved, 0.02),
      };
      strokes.push(current.strokes["cil1"] ?? 0);
    }
    return { current, strokes };
  };

  it("espera a alavanca, repete o ciclo e para recuado", () => {
    expect(Math.max(...run(runtime(), 5).strokes)).toBe(0);

    const running = run(runtime({ signals: { s3: true } }), 20);
    const arrivals = running.strokes.filter(
      (stroke, i) => stroke >= 0.98 && (running.strokes[i - 1] ?? 0) < 0.98,
    );
    expect(arrivals.length).toBeGreaterThan(3);

    const stopped = run({ ...running.current, signals: {} }, 5);
    expect(stopped.strokes.at(-1)).toBe(0);
  });
});
