import type { PlacedComponent } from "./types";

/**
 * Pressão: o circuito guarda sempre MPa. A unidade escolhida pela pessoa só
 * muda o que aparece na tela e o que ela digita, nunca o arquivo.
 */
export const PRESSURE_UNITS = ["MPa", "bar", "kPa", "psi"] as const;
export type PressureUnit = (typeof PRESSURE_UNITS)[number];
export const DEFAULT_PRESSURE_UNIT: PressureUnit = "MPa";

export const MIN_PRESSURE = -0.1;
export const MAX_PRESSURE = 2;

const UNITS: Record<PressureUnit, { perMPa: number; decimals: number; step: number }> = {
  MPa: { perMPa: 1, decimals: 3, step: 0.1 },
  bar: { perMPa: 10, decimals: 2, step: 0.5 },
  kPa: { perMPa: 1000, decimals: 0, step: 50 },
  psi: { perMPa: 145.0377, decimals: 1, step: 5 },
};

export function pressureStep(unit: PressureUnit): number {
  return UNITS[unit].step;
}

export function fromMPa(value: number, unit: PressureUnit): number {
  const { perMPa, decimals } = UNITS[unit];
  return Number((value * perMPa).toFixed(decimals));
}

/** Converte o valor digitado e o mantém dentro da faixa aceita. */
export function toMPa(value: number, unit: PressureUnit, min = MIN_PRESSURE): number {
  const converted = Number((value / UNITS[unit].perMPa).toFixed(6));
  return Math.min(MAX_PRESSURE, Math.max(min, converted));
}

export function formatPressure(value: number, unit: PressureUnit): string {
  const shown = fromMPa(value, unit).toLocaleString("pt-BR", {
    minimumFractionDigits: unit === "MPa" || unit === "bar" ? 1 : 0,
    maximumFractionDigits: UNITS[unit].decimals,
    useGrouping: false,
  });
  return `${shown} ${unit}`;
}

/**
 * Até a beta.18 a alimentação era gravada em bar, de 0 a 10 em passos de 0,5.
 * Desde a beta.19 o número é MPa, com máximo de 2, e o arquivo não dizia qual
 * das duas unidades usava. Acima de 2 só pode ser bar.
 */
export function convertLegacyPressure(component: PlacedComponent): PlacedComponent {
  const { type, pressure } = component;
  if (type !== "source" || pressure === undefined || pressure <= MAX_PRESSURE) return component;
  return { ...component, pressure: toMPa(pressure, "bar") };
}

/** Valor que existia nas duas escalas (0,5, 1, 1,5 e 2): só a pessoa sabe qual é. */
export function hasAmbiguousPressure({
  type,
  pressure,
}: {
  type: string;
  pressure?: number | undefined;
}): boolean {
  return (
    type === "source" &&
    pressure !== undefined &&
    pressure > 0 &&
    pressure <= MAX_PRESSURE &&
    Number.isInteger(pressure * 2)
  );
}

/** Aviso exibido ao abrir um circuito antigo com pressão duvidosa. */
export function pressureReviewMessage(labels: string[]): string {
  return `Circuito de uma versão anterior: confira a pressão de ${labels.join(", ")}.`;
}
