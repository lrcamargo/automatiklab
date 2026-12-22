import { useSyncExternalStore } from "react";
import { DEFAULT_PRESSURE_UNIT, PRESSURE_UNITS, type PressureUnit } from "./pressure";

/** Preferência da pessoa, guardada no navegador e não no projeto. */
const UNIT_KEY = "automatiklab.pressureUnit";

const listeners = new Set<() => void>();
let current: PressureUnit | null = null;

function parseUnit(value: string | null): PressureUnit {
  return PRESSURE_UNITS.find((unit) => unit === value) ?? DEFAULT_PRESSURE_UNIT;
}

function getUnit(): PressureUnit {
  if (current === null) {
    try {
      current = parseUnit(window.localStorage.getItem(UNIT_KEY));
    } catch {
      current = DEFAULT_PRESSURE_UNIT;
    }
  }
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setPressureUnit(unit: PressureUnit): void {
  current = unit;
  try {
    window.localStorage.setItem(UNIT_KEY, unit);
  } catch {
    // sem armazenamento a escolha vale só até recarregar a página
  }
  listeners.forEach((listener) => listener());
}

export function usePressureUnit(): PressureUnit {
  return useSyncExternalStore(subscribe, getUnit, () => DEFAULT_PRESSURE_UNIT);
}
