import { hasPneumaticPilot, isDirectionalValve, pilotPorts } from "./catalog";
import type { Circuit, PlacedComponent, Tube } from "./types";

/**
 * Até a beta.23 o piloto 12 da 5/2 ficava à esquerda e o 14 à direita, e a 5/3
 * vinha com "piloto duplo" em um lado só.
 *
 * Com pilotos nos dois lados, as mangueiras continuam certas: 12 ainda liga 1 a
 * 2, e 14 liga 1 a 4. Com piloto em um lado só, o número daquele lado mudou, e
 * a mangueira precisa acompanhar para a válvula funcionar como antes. A troca só
 * alcança mangueiras em portas que não existem mais, então pode ser repetida.
 */
export function updateLegacyValves(circuit: Circuit): Circuit {
  const components = circuit.components.map((component): PlacedComponent =>
    component.type === "valve53" && component.actuation === "pilotoDuplo"
      ? { ...component, actuation: "pilotoSimples", returnType: "pilotoSimples" }
      : component,
  );
  const byId = new Map(components.map((component) => [component.id, component]));

  const update = (end: Tube["from"]): Tube["from"] => {
    const valve = byId.get(end.componentId);
    if (!valve || !isDirectionalValve(valve.type)) return end;
    if (end.portId !== "12" && end.portId !== "14") return end;
    const left = hasPneumaticPilot(valve.actuation);
    const right = hasPneumaticPilot(valve.returnType);
    if (left === right) return end;
    const pilots = pilotPorts(valve.type);
    return { ...end, portId: left ? pilots.left : pilots.right };
  };

  return {
    components,
    tubes: circuit.tubes.map((tube): Tube => ({
      ...tube,
      from: update(tube.from),
      to: update(tube.to),
    })),
  };
}
