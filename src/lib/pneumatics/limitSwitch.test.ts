import { describe, expect, it } from "vitest";
import { cylinderSensors, removeComponent } from "./circuit";
import { solveCircuit, stepStrokes } from "./engine";
import { basicCircuit, twoCylinderCircuit } from "./presets";
import type { Circuit, PlacedComponent, RuntimeState } from "./types";

const runtime = (patch: Partial<RuntimeState> = {}): RuntimeState => ({
  strokes: {},
  signals: {},
  valvePositions: {},
  ...patch,
});

const withComponent = (id: string, patch: Partial<PlacedComponent>): Circuit => {
  const circuit = basicCircuit();
  return {
    ...circuit,
    components: circuit.components.map((component) =>
      component.id === id ? { ...component, ...patch } : component,
    ),
  };
};

const actuated = (patch: Partial<PlacedComponent>, stroke: number) =>
  solveCircuit(
    withComponent("s1", { actuation: "rolete", ...patch }),
    runtime({ strokes: { cil1: stroke } }),
  ).actuated["s1"];

describe("fim de curso", () => {
  it("comuta só na posição escolhida", () => {
    expect(actuated({ targetId: "cil1", trigger: "extended" }, 1)).toBe(true);
    expect(actuated({ targetId: "cil1", trigger: "extended" }, 0.5)).toBe(false);
    expect(actuated({ targetId: "cil1", trigger: "retracted" }, 0)).toBe(true);
    expect(actuated({ targetId: "cil1", trigger: "retracted" }, 0.5)).toBe(false);
  });

  it("não dispara sem cilindro nem com outro acionamento", () => {
    expect(actuated({ trigger: "retracted" }, 0)).toBe(false);
    expect(actuated({ targetId: "excluido", trigger: "retracted" }, 0)).toBe(false);
    expect(actuated({ actuation: "botao", targetId: "cil1" }, 1)).toBe(false);
  });

  it("perde a associação quando o cilindro é excluído", () => {
    const circuit = withComponent("s1", { actuation: "rolete", targetId: "cil1" });
    const left = removeComponent(circuit, "cil1").components.find((item) => item.id === "s1");
    expect(left?.targetId).toBeNull();
  });

  it("mantém o cilindro em ciclo automático, sem botões", () => {
    const start = withComponent("s1", {
      actuation: "rolete",
      targetId: "cil1",
      trigger: "retracted",
    });
    const circuit: Circuit = {
      ...start,
      components: start.components.map((component) =>
        component.id === "s2"
          ? { ...component, actuation: "rolete", targetId: "cil1", trigger: "extended" }
          : component,
      ),
    };

    let state = runtime();
    const ends: number[] = [];
    for (let i = 0; i < 1500; i += 1) {
      const solved = solveCircuit(circuit, state);
      state = {
        ...state,
        valvePositions: solved.actuated,
        strokes: stepStrokes(circuit, state, solved, 0.02),
      };
      const stroke = state.strokes["cil1"] ?? 0;
      const end = stroke >= 0.98 ? 1 : stroke <= 0.02 ? 0 : null;
      if (end !== null && ends.at(-1) !== end) ends.push(end);
    }
    expect(ends.length).toBeGreaterThan(5);
  });

  it("dispara em um ponto escolhido no meio do curso", () => {
    const patch = { targetId: "cil1", sensorPosition: 0.6 };
    expect(actuated(patch, 0.6)).toBe(true);
    expect(actuated(patch, 0.3)).toBe(false);
    expect(actuated(patch, 1)).toBe(false);
  });

  it("não perde a passagem da haste nem na maior velocidade", () => {
    // 2 cursos por segundo no quadro mais longo da simulação, 0,05 s
    for (let start = 0; start < 0.1; start += 0.01) {
      const hits = Array.from({ length: 11 }, (_, i) => start + i * 0.1).filter((stroke) =>
        actuated({ targetId: "cil1", sensorPosition: 0.55 }, stroke),
      );
      expect(hits.length).toBeGreaterThan(0);
    }
  });

  it("lista os sensores do cilindro do recuado para o avançado", () => {
    const circuit = withComponent("s2", { actuation: "rolete", targetId: "cil1" });
    circuit.components.push({
      ...circuit.components.find((item) => item.id === "s2")!,
      id: "s9",
      sensorPosition: 0.2,
    });
    expect(cylinderSensors(circuit, "cil1").map((item) => item.id)).toEqual(["s9", "s2"]);
  });

  it("sequencia dois cilindros a partir de um toque no botão", () => {
    const circuit = twoCylinderCircuit();
    let state = runtime();
    const events: string[] = [];
    for (let i = 0; i < 400; i += 1) {
      state = { ...state, signals: { s1: i < 8 } };
      const solved = solveCircuit(circuit, state);
      expect(solved.conflicts.size).toBe(0);
      state = {
        ...state,
        valvePositions: solved.actuated,
        strokes: stepStrokes(circuit, state, solved, 0.02),
      };
      for (const id of ["cil1", "cil2"]) {
        const stroke = state.strokes[id] ?? 0;
        const moved = events.filter((event) => event.startsWith(id)).at(-1) ?? `${id}-`;
        const event = stroke === 1 ? `${id}+` : stroke === 0 ? `${id}-` : moved;
        if (event !== moved) events.push(event);
      }
    }
    expect(events).toEqual(["cil1+", "cil2+", "cil1-", "cil2-"]);
  });
});
