import { describe, expect, it } from "vitest";
import { removeComponent } from "./circuit";
import { solveCircuit, stepStrokes } from "./engine";
import { basicCircuit } from "./presets";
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
});
