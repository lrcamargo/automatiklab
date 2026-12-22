import { beforeEach, describe, expect, it } from "vitest";
import { formatPressure, fromMPa, toMPa } from "./pressure";
import {
  STORAGE_VERSION,
  exportProject,
  getProject,
  importProject,
  loadDraft,
  saveProject,
} from "./storage";
import type { Circuit } from "./types";

// Os testes rodam em Node, sem DOM: basta a parte do armazenamento que o módulo usa.
const data = new Map<string, string>();
const localStorage = {
  getItem: (key: string) => data.get(key) ?? null,
  setItem: (key: string, value: string) => void data.set(key, value),
  removeItem: (key: string) => void data.delete(key),
  clear: () => data.clear(),
};
(globalThis as { window?: unknown }).window = { localStorage };

const source = (pressure: number): Circuit => ({
  components: [{ id: "s", type: "source", x: 0, y: 0, label: "1P1", pressure }],
  tubes: [],
});

const imported = (version: number | undefined, pressure: number) => {
  const result = importProject(JSON.stringify({ version, name: "x", circuit: source(pressure) }));
  if (!result.ok) throw new Error(result.error);
  return { pressure: result.circuit.components[0]?.pressure, review: result.pressureReview };
};

const storeV1 = (...pressures: number[]) =>
  window.localStorage.setItem(
    "automatiklab.projects.v1",
    JSON.stringify({
      version: 1,
      projects: pressures.map((pressure, i) => ({
        id: `p${i}`,
        name: `Projeto ${i}`,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        circuit: source(pressure),
      })),
    }),
  );

describe("unidades de pressão", () => {
  it("converte o mesmo valor para cada unidade", () => {
    expect(formatPressure(0.6, "MPa")).toBe("0,6 MPa");
    expect(formatPressure(0.6, "bar")).toBe("6,0 bar");
    expect(formatPressure(0.6, "kPa")).toBe("600 kPa");
    expect(formatPressure(0.6, "psi")).toBe("87 psi");
  });

  it("devolve o número digitado em qualquer unidade", () => {
    expect(fromMPa(toMPa(87.5, "psi"), "psi")).toBe(87.5);
    expect(fromMPa(toMPa(6.25, "bar"), "bar")).toBe(6.25);
    expect(fromMPa(toMPa(605, "kPa"), "kPa")).toBe(605);
  });

  it("mantém a pressão dentro da faixa", () => {
    expect(toMPa(300, "bar")).toBe(2);
    expect(toMPa(-5, "bar")).toBe(-0.1);
    expect(toMPa(-5, "bar", 0)).toBe(0);
  });
});

describe("projetos com pressão em bar", () => {
  beforeEach(() => window.localStorage.clear());

  it("converte o que só pode ser bar", () => {
    expect(imported(1, 6)).toEqual({ pressure: 0.6, review: [] });
    expect(imported(undefined, 10)).toEqual({ pressure: 1, review: [] });
  });

  it("não altera os valores já em MPa", () => {
    expect(imported(1, 0.6)).toEqual({ pressure: 0.6, review: [] });
    expect(imported(2, 1)).toEqual({ pressure: 1, review: [] });
    expect(imported(1, 0)).toEqual({ pressure: 0, review: [] });
  });

  it("mantém o valor duvidoso e pede conferência", () => {
    for (const value of [0.5, 1, 1.5, 2]) {
      expect(imported(1, value)).toEqual({ pressure: value, review: ["1P1"] });
    }
  });

  it("não converte duas vezes ao exportar e importar", () => {
    storeV1(6);
    const text = exportProject("x", getProject("p0")!.circuit);
    expect(JSON.parse(text).version).toBe(STORAGE_VERSION);
    const result = importProject(text);
    expect(result.ok && result.circuit.components[0]?.pressure).toBe(0.6);
  });

  it("lembra a conferência até o próprio projeto ser salvo", () => {
    storeV1(6, 1);
    saveProject("Outro", source(0.6));
    expect(getProject("p0")).toMatchObject({ pressureReview: [] });
    expect(getProject("p1")).toMatchObject({ pressureReview: ["1P1"] });
    saveProject("Projeto 1", source(1), "p1");
    expect(getProject("p1")?.pressureReview).toEqual([]);
  });

  it("converte o rascunho gravado antes da mudança", () => {
    window.localStorage.setItem(
      "automatiklab.draft.v1",
      JSON.stringify({ name: "x", projectId: "", savedAt: "", circuit: source(6) }),
    );
    expect(loadDraft()?.circuit.components[0]?.pressure).toBe(0.6);
  });
});
