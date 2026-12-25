import { z } from "zod";
import { CATALOG } from "./catalog";
import { sanitizeCircuit } from "./circuit";
import { updateLegacyValves } from "./legacyValves";
import { convertLegacyPressure, hasAmbiguousPressure } from "./pressure";
import type { Circuit, PlacedComponent } from "./types";

/**
 * Persistência local dos circuitos.
 *
 * Os projetos ficam em `localStorage` sob uma única chave, num envelope com
 * versão. Tudo que entra passa por um esquema zod antes de virar `Circuit`:
 * o conteúdo do `localStorage` é entrada não confiável — pode ter sido
 * editado à mão, exportado de uma versão antiga ou corrompido — e um objeto
 * malformado chegando ao motor quebraria a bancada inteira.
 */

const STORAGE_KEY = "automatiklab.projects.v1";
/** Cópia do conteúdo bruto quando a lista inteira não pôde ser lida. */
const BACKUP_KEY = "automatiklab.projects.backup";
/** Circuito em edição que ainda não foi salvo como projeto. */
const DRAFT_KEY = "automatiklab.draft.v1";

export const MAX_PROJECT_NAME = 80;
export const DEFAULT_PROJECT_NAME = "Circuito sem título";

/**
 * Versão do formato gravado.
 * 1: pressão em bar até a beta.18 e em MPa desde a beta.19, sem distinção.
 * 2: pressão sempre em MPa.
 */
export const STORAGE_VERSION = 2;

const componentTypeSchema = z.enum(
  Object.keys(CATALOG) as [keyof typeof CATALOG, ...(keyof typeof CATALOG)[]],
);

const actuationSchema = z.enum([
  "manual",
  "botao",
  "alavanca",
  "pedal",
  "mola",
  "centragemMolas",
  "came",
  "rolete",
  "roleteEscamoteavel",
  "pilotoSimples",
  "pilotoDuplo",
  "servoPilotoSimples",
  "servoPilotoDuplo",
  "solenoideSimples",
  "solenoideDuplo",
  "solenoideProporcional",
  "servoSolenoideDuploManual",
]);

const componentSchema = z.object({
  id: z.string().min(1),
  type: componentTypeSchema,
  x: z.number().finite(),
  y: z.number().finite(),
  label: z.string(),
  momentary: z.boolean().optional(),
  targetId: z.string().nullable().optional(),
  trigger: z.enum(["extended", "retracted"]).optional(),
  sensorPosition: z.number().min(0).max(1).optional(),
  pressure: z.number().finite().optional(),
  maxFlow: z.number().finite().optional(),
  volume: z.number().finite().optional(),
  filterFlow: z.number().finite().optional(),
  clogged: z.boolean().optional(),
  cloggedFlow: z.number().finite().optional(),
  initialOpen: z.boolean().optional(),
  actuation: actuationSchema.optional(),
  returnType: actuationSchema.optional(),
  delay: z.number().finite().optional(),
  restriction: z.number().finite().optional(),
  initialActuated: z.boolean().optional(),
  preset: z.number().int().min(1).max(99999).optional(),
  springAction: z.enum(["retornoMola", "avancoMola"]).optional(),
  throughRod: z.boolean().optional(),
  cushioning: z.enum(["nenhum", "fixo", "regulavel"]).optional(),
  orientation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(),
  mirroredX: z.boolean().optional(),
  mirroredY: z.boolean().optional(),
  rotation: z.number().finite().optional(),
});

const endpointSchema = z.object({
  componentId: z.string().min(1),
  portId: z.string().min(1),
});

const tubeSchema = z.object({
  id: z.string().min(1),
  medium: z.literal("pneumatic"),
  from: endpointSchema,
  to: endpointSchema,
  midY: z.number().finite().optional(),
  midX: z.number().finite().optional(),
});

export const circuitSchema = z.object({
  components: z.array(componentSchema),
  tubes: z.array(tubeSchema),
});

/**
 * O projeto compila com `exactOptionalPropertyTypes`, então um campo opcional
 * precisa estar ausente e não presente com `undefined`. O zod devolve as
 * chaves opcionais explicitamente, por isso removemos as indefinidas antes de
 * entregar o objeto como `Circuit`.
 */
function stripUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T;
}

function toCircuit(parsed: z.infer<typeof circuitSchema>): Circuit {
  return updateLegacyValves({
    components: parsed.components.map((component) =>
      convertLegacyPressure(stripUndefined(component) as PlacedComponent),
    ),
    tubes: parsed.tubes.map((tube) => stripUndefined(tube)),
  } as Circuit);
}

/**
 * Rótulos das fontes cuja unidade não dá para saber. Olha o conteúdo gravado,
 * antes da conversão: 10 bar viram 1 MPa, e esse 1 não é duvidoso.
 */
function pressuresToReview(
  version: number | undefined,
  circuit: z.infer<typeof circuitSchema>,
): string[] {
  if ((version ?? 1) >= 2) return [];
  return circuit.components.filter(hasAmbiguousPressure).map((component) => component.label);
}

/** Nome sem espaços nas pontas e dentro do limite aceito na gravação. */
export function normalizeProjectName(name: string): string {
  return Array.from(name.trim()).slice(0, MAX_PROJECT_NAME).join("").trim();
}

export const projectSchema = z.object({
  id: z.string().min(1),
  // Versões anteriores gravavam nomes acima do limite: encurtar em vez de
  // recusar traz esses projetos de volta à lista.
  name: z.string().transform((name) => normalizeProjectName(name) || "Sem título"),
  createdAt: z.string(),
  updatedAt: z.string(),
  // fontes com pressão duvidosa vindas do formato 1; some quando a pessoa salva de novo
  pressureReview: z.array(z.string()).optional(),
  circuit: circuitSchema,
});

/*
 * O envelope valida a casca, não cada projeto: a lista entra como `unknown[]`
 * e cada item é validado isoladamente em `loadProjects`. Se o array inteiro
 * fosse tipado aqui, um único projeto corrompido invalidaria o envelope e
 * apagaria da vista todos os projetos bons do usuário.
 */
const envelopeSchema = z.object({
  version: z.number().int(),
  projects: z.array(z.unknown()),
});

/**
 * Projeto pronto para uso na bancada: igual ao esquema, mas com o circuito já
 * normalizado para `Circuit` (sem chaves opcionais presentes como `undefined`).
 */
export interface StoredProject extends Omit<z.infer<typeof projectSchema>, "circuit"> {
  circuit: Circuit;
}

/** Resumo para listagem, sem carregar o circuito inteiro na tela. */
export interface ProjectSummary {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  componentCount: number;
  tubeCount: number;
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

/** O navegador recusou a gravação: armazenamento cheio ou bloqueado. */
export class StorageWriteError extends Error {
  constructor(cause: unknown) {
    super("O navegador não conseguiu gravar. Exporte o circuito em .json para não perdê-lo.", {
      cause,
    });
    this.name = "StorageWriteError";
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch (error) {
    throw new StorageWriteError(error);
  }
}

interface StoredCollection {
  projects: StoredProject[];
  /** itens que não validam: ficam fora da lista, mas voltam na gravação */
  unreadable: unknown[];
  /** conteúdo bruto, quando nem o envelope pôde ser lido */
  corrupted: string | null;
}

/**
 * Lê o envelope. Qualquer falha — chave ausente, JSON inválido, esquema
 * incompatível — devolve lista vazia em vez de lançar: um projeto corrompido
 * não pode impedir o simulador de abrir. O que não foi lido é devolvido à
 * parte, para que a próxima gravação não o apague.
 */
function readCollection(): StoredCollection {
  const empty: StoredCollection = { projects: [], unreadable: [], corrupted: null };
  if (!isBrowser()) return empty;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = envelopeSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return { ...empty, corrupted: raw };
    const collection: StoredCollection = { ...empty };
    collection.projects = [];
    collection.unreadable = [];
    for (const entry of parsed.data.projects) {
      const project = projectSchema.safeParse(entry);
      if (project.success) {
        const circuit = toCircuit(project.data.circuit);
        collection.projects.push({
          ...project.data,
          pressureReview:
            project.data.pressureReview ??
            pressuresToReview(parsed.data.version, project.data.circuit),
          circuit,
        });
      } else {
        collection.unreadable.push(entry);
      }
    }
    return collection;
  } catch {
    return { ...empty, corrupted: raw };
  }
}

export function loadProjects(): StoredProject[] {
  return readCollection().projects;
}

/** Quantos projetos gravados existem, mas não puderam ser lidos. */
export function countUnreadableProjects(): number {
  return readCollection().unreadable.length;
}

/** Lê, altera e regrava a lista sem perder o que não pôde ser lido. */
function updateProjects(change: (projects: StoredProject[]) => StoredProject[]): void {
  if (!isBrowser()) return;
  const { projects, unreadable, corrupted } = readCollection();
  if (corrupted !== null) write(BACKUP_KEY, corrupted);
  write(
    STORAGE_KEY,
    JSON.stringify({
      version: STORAGE_VERSION,
      projects: [...change(projects), ...unreadable],
    }),
  );
}

export function listProjects(): ProjectSummary[] {
  return loadProjects()
    .map((project) => ({
      id: project.id,
      name: project.name,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      componentCount: project.circuit.components.length,
      tubeCount: project.circuit.tubes.length,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function newId(): string {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Grava um circuito. Com `id` sobrescreve o projeto correspondente mantendo a
 * data de criação; sem `id`, cria um novo. Devolve o projeto gravado.
 */
export function saveProject(name: string, circuit: Circuit, id?: string): StoredProject {
  const now = new Date().toISOString();
  const clean = sanitizeCircuit(circuit);
  const existing = id ? getProject(id) : null;
  const saved: StoredProject = {
    id: existing?.id ?? newId(),
    name: normalizeProjectName(name) || "Sem título",
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    circuit: clean,
  };
  updateProjects((projects) =>
    existing
      ? projects.map((project) => (project.id === saved.id ? saved : project))
      : [...projects, saved],
  );
  return saved;
}

export function deleteProject(id: string): void {
  updateProjects((projects) => projects.filter((project) => project.id !== id));
}

export function renameProject(id: string, name: string): void {
  const now = new Date().toISOString();
  updateProjects((projects) =>
    projects.map((project) =>
      project.id === id
        ? { ...project, name: normalizeProjectName(name) || project.name, updatedAt: now }
        : project,
    ),
  );
}

export function getProject(id: string): StoredProject | null {
  return loadProjects().find((project) => project.id === id) ?? null;
}

const draftSchema = z.object({
  version: z.number().int().optional(),
  name: z.string(),
  projectId: z.string(),
  savedAt: z.string(),
  circuit: circuitSchema,
});

/** Circuito em edição, guardado à parte dos projetos até a pessoa salvar. */
export interface CircuitDraft {
  name: string;
  /** projeto de origem; vazio quando o circuito nunca foi salvo */
  projectId: string;
  savedAt: string;
  pressureReview: string[];
  circuit: Circuit;
}

export function saveDraft(draft: Omit<CircuitDraft, "savedAt" | "pressureReview">): void {
  if (!isBrowser()) return;
  write(
    DRAFT_KEY,
    JSON.stringify({ version: STORAGE_VERSION, ...draft, savedAt: new Date().toISOString() }),
  );
}

export function loadDraft(): CircuitDraft | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = draftSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    // o projeto de origem pode ter sido excluído em outra aba
    const projectId = getProject(parsed.data.projectId) ? parsed.data.projectId : "";
    const { version, name, savedAt } = parsed.data;
    const circuit = toCircuit(parsed.data.circuit);
    return {
      name,
      projectId,
      savedAt,
      pressureReview: pressuresToReview(version, parsed.data.circuit),
      circuit,
    };
  } catch {
    return null;
  }
}

export function clearDraft(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // sem acesso ao armazenamento não há rascunho para apagar
  }
}

/** Serializa um circuito para download em `.json`. */
export function exportProject(name: string, circuit: Circuit): string {
  return JSON.stringify(
    { version: STORAGE_VERSION, name, circuit: sanitizeCircuit(circuit) },
    null,
    2,
  );
}

const importSchema = z.object({
  version: z.number().int().optional(),
  name: z.string().optional(),
  circuit: circuitSchema,
});

/**
 * Lê um `.json` exportado. Aceita tanto o envelope completo quanto um circuito
 * solto, e devolve um erro legível em vez de lançar.
 */
export function importProject(
  text: string,
):
  | { ok: true; name: string; circuit: Circuit; pressureReview: string[] }
  | { ok: false; error: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "O arquivo não é um JSON válido." };
  }
  const wrapped = importSchema.safeParse(data);
  if (wrapped.success) {
    const circuit = sanitizeCircuit(toCircuit(wrapped.data.circuit));
    return {
      ok: true,
      name: normalizeProjectName(wrapped.data.name ?? "") || "Circuito importado",
      circuit,
      pressureReview: pressuresToReview(wrapped.data.version, wrapped.data.circuit),
    };
  }
  const bare = circuitSchema.safeParse(data);
  if (bare.success) {
    const circuit = sanitizeCircuit(toCircuit(bare.data));
    return {
      ok: true,
      name: "Circuito importado",
      circuit,
      pressureReview: pressuresToReview(undefined, bare.data),
    };
  }
  return { ok: false, error: "O arquivo não contém um circuito reconhecível." };
}
