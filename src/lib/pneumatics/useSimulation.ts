import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { solveAtRest, solveCircuit, stepCounters, stepStrokes, stepTimers } from "./engine";
import type { Circuit, RuntimeState, SolveResult } from "./types";

const emptyRuntime = (): RuntimeState => ({
  strokes: {},
  signals: {},
  valvePositions: {},
  timers: {},
  timerElapsed: {},
  counts: {},
  countEdges: {},
});

/** Na montagem não há pressão; a pausa congela o último instante simulado. */
export type SimulationPhase = "montagem" | "simulação" | "pausa";

export function useSimulation(circuit: Circuit, running: boolean) {
  const [runtime, setRuntime] = useState<RuntimeState>(emptyRuntime);
  const [solved, setSolved] = useState<SolveResult | null>(null);
  const atRest = useMemo(() => solveAtRest(circuit), [circuit]);
  const circuitRef = useRef(circuit);
  const runtimeRef = useRef(runtime);
  circuitRef.current = circuit;

  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const deltaSeconds = Math.min(0.05, (now - last) / 1000);
      last = now;

      const previous = runtimeRef.current;
      const result = solveCircuit(circuitRef.current, previous);
      const timing = stepTimers(circuitRef.current, previous, result, deltaSeconds);
      const counting = stepCounters(circuitRef.current, previous, result);
      const next: RuntimeState = {
        ...previous,
        strokes: stepStrokes(circuitRef.current, previous, result, deltaSeconds),
        valvePositions: result.actuated,
        timers: timing.timers,
        timerElapsed: timing.timerElapsed,
        counts: counting.counts,
        countEdges: counting.countEdges,
      };

      runtimeRef.current = next;
      setRuntime(next);
      setSolved(result);
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running]);

  const updateRuntime = useCallback((updater: (previous: RuntimeState) => RuntimeState) => {
    // a referência muda na hora: se esperasse a renderização, um quadro da
    // simulação poderia gravar por cima e o clique (ou a soltura) se perderia
    const next = updater(runtimeRef.current);
    runtimeRef.current = next;
    setRuntime(next);
  }, []);

  const setSignal = useCallback(
    (id: string, value: boolean) => {
      updateRuntime((previous) => ({
        ...previous,
        signals: { ...previous.signals, [id]: value },
      }));
    },
    [updateRuntime],
  );

  const toggleSignal = useCallback(
    (id: string) => {
      updateRuntime((previous) => ({
        ...previous,
        signals: { ...previous.signals, [id]: !previous.signals[id] },
      }));
    },
    [updateRuntime],
  );

  const reset = useCallback(() => {
    const next = emptyRuntime();
    runtimeRef.current = next;
    setRuntime(next);
    setSolved(null);
  }, []);

  // editar o circuito desfaz a pausa: o instante congelado já não vale
  useEffect(() => reset(), [circuit, reset]);

  const phase: SimulationPhase = running ? "simulação" : solved ? "pausa" : "montagem";
  return { runtime, solved: solved ?? atRest, phase, setSignal, toggleSignal, reset };
}
