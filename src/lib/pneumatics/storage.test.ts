import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_PROJECT_NAME,
  StorageWriteError,
  clearDraft,
  countUnreadableProjects,
  deleteProject,
  exportProject,
  getProject,
  importProject,
  listProjects,
  loadDraft,
  renameProject,
  saveDraft,
  saveProject,
} from "./storage";
import type { Circuit } from "./types";

const STORAGE_KEY = "automatiklab.projects.v1";

/**
 * Os testes rodam em Node, sem DOM. O módulo só precisa de `window.localStorage`
 * com a API síncrona padrão, então um Map basta e evita puxar jsdom só por isso.
 */
class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  setItem(key: string, value: string) {
    this.data.set(key, String(value));
  }
}

const storage = new MemoryStorage();
globalThis.localStorage = storage;
(globalThis as { window?: unknown }).window = { localStorage: storage };

function circuit(): Circuit {
  return {
    components: [
      { id: "c1", type: "source", x: 0, y: 0, label: "0Z1", pressure: 6 },
      { id: "c2", type: "cylinderSingle", x: 300, y: 0, label: "1A1", speed: 1 },
    ],
    tubes: [
      {
        id: "t1",
        medium: "pneumatic",
        from: { componentId: "c1", portId: "P" },
        to: { componentId: "c2", portId: "A" },
      },
    ],
  };
}

describe("persistência local", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("grava e relê um projeto", () => {
    const saved = saveProject("Comando direto", circuit());
    const loaded = getProject(saved.id);
    expect(loaded?.name).toBe("Comando direto");
    expect(loaded?.circuit.components).toHaveLength(2);
    expect(loaded?.circuit.tubes).toHaveLength(1);
  });

  it("preserva rotação e espelhamento dos componentes", () => {
    const transformed = circuit();
    transformed.components[1] = {
      ...transformed.components[1]!,
      orientation: 90,
      mirroredX: true,
      mirroredY: true,
    };
    const saved = saveProject("Transformado", transformed);
    const component = getProject(saved.id)?.circuit.components[1];
    expect(component?.orientation).toBe(90);
    expect(component?.mirroredX).toBe(true);
    expect(component?.mirroredY).toBe(true);
  });

  it("sobrescreve o mesmo projeto e mantém a data de criação", () => {
    const first = saveProject("Projeto", circuit());
    const second = saveProject("Projeto", { components: [], tubes: [] }, first.id);
    expect(second.id).toBe(first.id);
    expect(second.createdAt).toBe(first.createdAt);
    expect(listProjects()).toHaveLength(1);
    expect(getProject(first.id)?.circuit.components).toHaveLength(0);
  });

  it("renomeia e exclui", () => {
    const saved = saveProject("Antigo", circuit());
    renameProject(saved.id, "Novo");
    expect(getProject(saved.id)?.name).toBe("Novo");
    deleteProject(saved.id);
    expect(getProject(saved.id)).toBeNull();
    expect(listProjects()).toHaveLength(0);
  });

  it("descarta mangueiras órfãs ao salvar", () => {
    const broken = circuit();
    broken.tubes.push({
      id: "t2",
      medium: "pneumatic",
      from: { componentId: "inexistente", portId: "P" },
      to: { componentId: "c2", portId: "A" },
    });
    const saved = saveProject("Com órfã", broken);
    expect(saved.circuit.tubes).toHaveLength(1);
  });

  it("ignora conteúdo corrompido em vez de quebrar", () => {
    localStorage.setItem(STORAGE_KEY, "{ isto não é json");
    expect(listProjects()).toEqual([]);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, projects: "nada" }));
    expect(listProjects()).toEqual([]);
  });

  it("descarta um projeto inválido sem perder os válidos", () => {
    const good = saveProject("Bom", circuit());
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    raw.projects.push({
      id: "ruim",
      name: "Ruim",
      createdAt: "x",
      updatedAt: "x",
      circuit: {
        components: [{ id: "c", type: "inexistente", x: 0, y: 0, label: "L" }],
        tubes: [],
      },
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(raw));
    const list = listProjects();
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe(good.id);
  });

  it("exporta e reimporta o mesmo circuito", () => {
    const text = exportProject("Ciclo único", circuit());
    const result = importProject(text);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.name).toBe("Ciclo único");
      expect(result.circuit.components).toHaveLength(2);
    }
  });

  it("aceita um circuito exportado sem envelope", () => {
    const result = importProject(JSON.stringify(circuit()));
    expect(result.ok).toBe(true);
  });

  it("recusa um arquivo que não é circuito", () => {
    expect(importProject("não é json").ok).toBe(false);
    expect(importProject(JSON.stringify({ foo: 1 })).ok).toBe(false);
  });
});

describe("proteção dos projetos salvos", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const longName = "x".repeat(MAX_PROJECT_NAME + 20);

  it("limita o nome ao salvar, renomear e importar", () => {
    const saved = saveProject(longName, circuit());
    expect(saved.name).toHaveLength(MAX_PROJECT_NAME);
    expect(getProject(saved.id)?.name).toBe(saved.name);

    renameProject(saved.id, `${longName}y`);
    expect(listProjects()).toHaveLength(1);

    const imported = importProject(JSON.stringify({ name: longName, circuit: circuit() }));
    expect(imported.ok && imported.name).toHaveLength(MAX_PROJECT_NAME);
  });

  it("traz de volta projetos gravados com nome acima do limite", () => {
    const project = { ...saveProject("Antigo", circuit()), name: longName };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, projects: [project] }));
    expect(listProjects().map((item) => item.id)).toEqual([project.id]);
  });

  it("não apaga da gravação um projeto que não conseguiu ler", () => {
    const unknown = { id: "futuro", name: "De outra versão", circuit: { components: "?" } };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, projects: [unknown] }));
    expect(countUnreadableProjects()).toBe(1);

    const saved = saveProject("Novo", circuit());
    renameProject(saved.id, "Renomeado");
    deleteProject(saved.id);

    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    expect(raw.projects).toEqual([unknown]);
  });

  it("guarda uma cópia quando a lista inteira está corrompida", () => {
    localStorage.setItem(STORAGE_KEY, "{ quebrado");
    saveProject("Novo", circuit());
    expect(localStorage.getItem("automatiklab.projects.backup")).toBe("{ quebrado");
    expect(listProjects()).toHaveLength(1);
  });

  it("avisa quando o navegador recusa a gravação e mantém o que existia", () => {
    const saved = saveProject("Existente", circuit());
    vi.spyOn(storage, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(() => saveProject("Outro", circuit())).toThrow(StorageWriteError);
    expect(listProjects().map((item) => item.id)).toEqual([saved.id]);
  });

  it("guarda e recupera o rascunho sem misturá-lo aos projetos", () => {
    const saved = saveProject("Base", circuit());
    saveDraft({ name: "Base", projectId: saved.id, circuit: { ...circuit(), tubes: [] } });

    expect(loadDraft()).toMatchObject({ name: "Base", projectId: saved.id });
    expect(loadDraft()?.circuit.tubes).toEqual([]);
    expect(getProject(saved.id)?.circuit.tubes).toHaveLength(1);

    deleteProject(saved.id);
    expect(loadDraft()?.projectId).toBe("");

    clearDraft();
    expect(loadDraft()).toBeNull();
  });

  it("ignora um rascunho corrompido", () => {
    localStorage.setItem("automatiklab.draft.v1", "{ quebrado");
    expect(loadDraft()).toBeNull();
  });
});
