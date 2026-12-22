import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Pause,
  Play,
  RotateCcw,
  Save,
  FolderOpen,
  Trash,
  Printer,
  ChevronDown,
} from "lucide-react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Canvas } from "@/components/simulator/Canvas";
import { Palette } from "@/components/simulator/Palette";
import { PropertiesPanel } from "@/components/simulator/PropertiesPanel";
import { TechnicalDiagram } from "@/components/simulator/TechnicalDiagram";
import { ProjectsDialog } from "@/components/simulator/ProjectsDialog";
import { RecoverDraftDialog, UnsavedChangesDialog } from "@/components/simulator/ProjectGuards";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  freePosition,
  initialVariant,
  isDirectCommand,
  isDirectionalValve,
  isSpring,
  portsForComponent,
} from "@/lib/pneumatics/catalog";
import {
  countAttachedTubes,
  connect,
  cylinderSensors,
  nextTechnicalLabel,
  limitSwitchTarget,
  removeComponent,
  removeTube,
  sanitizeCircuit,
  sensorPosition,
  type ConnectionPoint,
} from "@/lib/pneumatics/circuit";
import {
  automaticCycleCircuit,
  basicCircuit,
  springReturnCircuit,
  twoCylinderCircuit,
} from "@/lib/pneumatics/presets";
import {
  DEFAULT_PROJECT_NAME,
  clearDraft,
  loadDraft,
  normalizeProjectName,
  saveDraft,
  saveProject,
  type CircuitDraft,
} from "@/lib/pneumatics/storage";
import { pressureReviewMessage } from "@/lib/pneumatics/pressure";
import { useSimulation } from "@/lib/pneumatics/useSimulation";
import { startupValveOpen } from "@/lib/pneumatics/engine";
import {
  rightSide,
  type Circuit,
  type ComponentType,
  type PlacedComponent,
} from "@/lib/pneumatics/types";

export const Route = createFileRoute("/simulador")({
  head: () => ({
    meta: [
      { title: "Bancada de simulação pneumática | AutoMatikLab" },
      {
        name: "description",
        content:
          "Monte circuitos pneumáticos em grade, ligue mangueiras entre portas e veja o cilindro avançar em tempo real.",
      },
      { property: "og:title", content: "Bancada de simulação pneumática | AutoMatikLab" },
      {
        property: "og:description",
        content:
          "Componentes, área de montagem em grade e painel de propriedades para praticar automação pneumática.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SimulatorPage,
});

const emptyCircuit = (): Circuit => ({ components: [], tubes: [] });

const PHASE_LABEL = {
  montagem: "em montagem",
  simulação: "executando",
  pausa: "pausado",
} as const;

/** duração mínima de um acionamento, em milissegundos */
const MIN_PRESS = 150;

let counter = 0;
const nextId = (type: string) => `${type}-${Date.now().toString(36)}-${counter++}`;
function SimulatorPage() {
  const [circuit, setCircuit] = useState<Circuit>(emptyCircuit);
  /** último circuito salvo ou carregado; diferente do atual = há alterações */
  const [savedCircuit, setSavedCircuit] = useState<Circuit | null>(circuit);
  const [running, setRunning] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedTubeId, setSelectedTubeId] = useState<string | null>(null);
  /** início da mangueira em criação: uma porta ou um ponto de outra mangueira */
  const [pending, setPending] = useState<ConnectionPoint | null>(null);
  const [blockedId, setBlockedId] = useState<string | null>(null);
  /** projeto aberto: nome exibido e id gravado (vazio enquanto nunca foi salvo) */
  const [projectName, setProjectName] = useState(DEFAULT_PROJECT_NAME);
  const [projectId, setProjectId] = useState("");
  // bancada vazia sem projeto aberto não tem nada a perder
  const dirty = circuit !== savedCircuit && (circuit.components.length > 0 || projectId !== "");
  /** troca de circuito à espera da decisão sobre as alterações não salvas */
  const [pendingReplace, setPendingReplace] = useState<(() => void) | null>(null);
  const [recoverable, setRecoverable] = useState<CircuitDraft | null>(null);
  /** o rascunho só é gravado depois de decidido o destino do anterior */
  const [draftReady, setDraftReady] = useState(false);
  const draftWarned = useRef(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [canvasFocusToken, setCanvasFocusToken] = useState(0);
  const [connectionMessage, setConnectionMessage] = useState<string | null>(null);
  const [invalidPorts, setInvalidPorts] = useState<Set<string>>(new Set());
  const blockedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const examplesTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { runtime, solved, phase, setSignal, toggleSignal, reset } = useSimulation(
    circuit,
    running,
  );

  const flagBlocked = (id: string) => {
    setBlockedId(id);
    if (blockedTimer.current) clearTimeout(blockedTimer.current);
    blockedTimer.current = setTimeout(() => setBlockedId(null), 900);
  };

  const showMessage = (message: string, duration = 2600) => {
    setConnectionMessage(message);
    if (messageTimer.current) clearTimeout(messageTimer.current);
    messageTimer.current = setTimeout(() => setConnectionMessage(null), duration);
  };

  const showFailure = (error: unknown) =>
    showMessage(error instanceof Error ? error.message : "Não foi possível gravar.", 8000);

  useEffect(() => {
    const draft = loadDraft();
    if (draft) setRecoverable(draft);
    else setDraftReady(true);
  }, []);

  /** Guarda o circuito em edição para o caso de a página fechar sem salvar. */
  useEffect(() => {
    if (!draftReady) return;
    if (!dirty) {
      clearDraft();
      return;
    }
    const store = () => {
      try {
        saveDraft({ name: projectName, projectId, circuit });
      } catch (error) {
        if (draftWarned.current) return;
        draftWarned.current = true;
        showFailure(error);
      }
    };
    const timer = setTimeout(store, 400);
    window.addEventListener("pagehide", store);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", store);
    };
    // showFailure só usa refs e setters estáveis; incluí-lo regravaria a cada quadro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftReady, dirty, circuit, projectName, projectId]);

  const toggleSimulation = () => {
    if (running) {
      setRunning(false);
      return;
    }

    const connected = new Set<string>();
    for (const tube of circuit.tubes) {
      connected.add(`${tube.from.componentId}:${tube.from.portId}`);
      connected.add(`${tube.to.componentId}:${tube.to.portId}`);
    }
    const missing = new Set<string>();
    for (const comp of circuit.components) {
      for (const port of portsForComponent(comp)) {
        // Escapes das válvulas podem descarregar livremente. Já um componente
        // de escape ou silenciador colocado na bancada deve estar ligado.
        const required =
          (port.kind !== "exhaust" || comp.type === "exhaust" || comp.type === "silencer") &&
          !(comp.type === "manifold" && port.kind === "work");
        const key = `${comp.id}:${port.id}`;
        if (required && !connected.has(key)) missing.add(key);
      }
    }

    setInvalidPorts(missing);
    if (missing.size > 0) {
      showMessage(
        `${missing.size} ${missing.size === 1 ? "conector obrigatório está desconectado" : "conectores obrigatórios estão desconectados"}.`,
      );
      return;
    }
    setRunning(true);
  };

  /** Sinal do botão que só atua enquanto é apertado, se a válvula tiver um. */
  const momentaryKey = (comp: PlacedComponent): string | null => {
    if (!isDirectionalValve(comp.type) || comp.type === "valve53") return null;
    if (comp.momentary === false || limitSwitchTarget(circuit, comp)) return null;
    if (comp.actuation === "botao" && isSpring(comp.returnType)) return comp.id;
    if (comp.returnType === "botao" && isSpring(comp.actuation)) return rightSide(comp.id);
    return null;
  };

  /** Aperta o botão momentâneo até a pessoa soltar, em qualquer ponto da tela. */
  const pressComponent = (comp: PlacedComponent) => {
    const key = running ? momentaryKey(comp) : null;
    if (!key) return;
    setSignal(key, true);
    const pressedAt = performance.now();
    const events = ["pointerup", "pointercancel", "blur"] as const;
    const release = () => {
      for (const name of events) window.removeEventListener(name, release);
      // um toque muito curto ainda precisa comutar a válvula
      const remaining = MIN_PRESS - (performance.now() - pressedAt);
      setTimeout(() => setSignal(key, false), Math.max(0, remaining));
    };
    for (const name of events) window.addEventListener(name, release);
  };

  /** clique direto no símbolo: respeita o tipo de acionamento configurado */
  const activateComponent = (comp: PlacedComponent) => {
    setSelectedId(comp.id);
    // parada, a bancada serve só para montar
    if (!running) return;
    if (comp.type === "startupValve") {
      toggleSignal(comp.id);
      showMessage(
        startupValveOpen(comp, runtime)
          ? "Válvula de partida fechada: o comando descarregou."
          : "Válvula de partida aberta.",
      );
      return;
    }
    if (isDirectionalValve(comp.type)) {
      const cylinder = limitSwitchTarget(circuit, comp);
      if (cylinder) {
        flagBlocked(comp.id);
        showMessage(`Este fim de curso é acionado pelo cilindro ${cylinder.label}.`);
        return;
      }
      const left = isDirectCommand(comp.actuation);
      const right = isDirectCommand(comp.returnType);
      if (!left && !right) {
        flagBlocked(comp.id);
        const pilots = portsForComponent(comp).filter((port) => port.kind === "control");
        showMessage(
          pilots.length > 0
            ? `Esta válvula é comandada pelo piloto ${pilots.map((port) => port.label).join(" ou ")}.`
            : "O comando elétrico será habilitado no módulo de eletropneumática.",
        );
        return;
      }

      const leftKey = comp.id;
      const rightKey = rightSide(comp.id);
      if (comp.type === "valve53") {
        // cada clique passa à próxima posição: centro, esquerda, direita
        const wasLeft = !!runtime.signals[leftKey];
        const wasRight = !!runtime.signals[rightKey];
        const goLeft = left && !wasLeft && !wasRight;
        setSignal(leftKey, goLeft);
        setSignal(rightKey, right && !goLeft && !wasRight);
        return;
      }

      // o botão momentâneo já foi tratado enquanto estava apertado
      if (momentaryKey(comp)) return;
      const key = left && !(right && solved.actuated[comp.id]) ? leftKey : rightKey;
      if (isSpring(comp.returnType) || isSpring(comp.actuation)) {
        toggleSignal(key);
      } else {
        // sem mola, a válvula guarda a posição e basta um toque
        setSignal(key, true);
        setTimeout(() => setSignal(key, false), MIN_PRESS);
      }
      return;
    }
  };

  const selected = useMemo(
    () => circuit.components.find((c) => c.id === selectedId) ?? null,
    [circuit, selectedId],
  );

  const addComponent = (
    item: ComponentType,
    position?: { x: number; y: number },
    patch: Partial<PlacedComponent> = {},
  ): PlacedComponent | null => {
    if (running) {
      showMessage("Pause a simulação para montar o circuito.");
      return null;
    }
    const variant = initialVariant(item);
    const { type } = variant;
    const id = nextId(type);
    const { x, y } = position ?? freePosition(circuit, type);
    const comp: PlacedComponent = {
      id,
      ...variant,
      x,
      y,
      label: nextTechnicalLabel(item, circuit.components),
      momentary: isDirectionalValve(type) && type !== "valve53" ? true : undefined,
      pressure:
        type === "source" || type === "compressor" || type === "variableCompressor"
          ? 0.6
          : type === "lubrifil" || type === "conservationUnit" || type === "startupValve"
            ? 0.4
            : undefined,
      maxFlow:
        type === "source" || type === "compressor" || type === "variableCompressor"
          ? 1000
          : type === "lubrifil" || type === "conservationUnit"
            ? 750
            : type === "startupValve"
              ? 110
              : undefined,
      volume:
        type === "source" || type === "compressor" || type === "variableCompressor"
          ? 0.1
          : undefined,
      filterFlow:
        type === "lubrifil" || type === "conservationUnit" || type === "startupValve"
          ? 1000
          : undefined,
      cloggedFlow:
        type === "lubrifil" || type === "conservationUnit" || type === "startupValve"
          ? 10
          : undefined,
      initialOpen: type === "startupValve" ? true : undefined,
      preset: type === "counter" ? 1 : undefined,
      speed:
        type.startsWith("cylinder") ||
        type === "rotaryMotor" ||
        type === "rotaryOscillator" ||
        type === "rotaryCylinder"
          ? 1
          : undefined,
      springAction: type === "cylinderSingle" ? "retornoMola" : undefined,
      cushioning: type.startsWith("cylinder") ? "nenhum" : undefined,
      delay: type === "valveTimer" ? 2 : undefined,
      restriction: type === "throttle" || type === "throttleOneWay" ? 1 : undefined,
      ...patch,
    };
    setCircuit((prev) => ({ ...prev, components: [...prev.components, comp] }));
    setSelectedId(id);
    return comp;
  };

  /** Fim de curso novo para um cilindro: o primeiro avançado, o segundo recuado. */
  const addSensor = (cylinderId: string) => {
    const extended = cylinderSensors(circuit, cylinderId).some(
      (sensor) => sensorPosition(sensor) === 1,
    );
    const sensor = addComponent("sensor", undefined, {
      targetId: cylinderId,
      sensorPosition: extended ? 0 : 1,
    });
    if (!sensor) return;
    // o cilindro continua selecionado para ajustar o ponto ou inserir outro
    setSelectedId(cylinderId);
    showMessage(`${sensor.label} inserido na bancada e ligado ao cilindro.`);
  };

  const moveComponent = (id: string, x: number, y: number) =>
    setCircuit((prev) => ({
      ...prev,
      components: prev.components.map((c) => (c.id === id ? { ...c, x, y } : c)),
    }));

  const patchComponent = (id: string | null, patch: Partial<PlacedComponent>) =>
    setCircuit((previous) =>
      sanitizeCircuit({
        ...previous,
        components: previous.components.map((component) =>
          component.id === id ? { ...component, ...patch } : component,
        ),
      }),
    );

  /** remove um componente e todas as mangueiras ligadas a ele */
  const deleteComponent = (id: string) => {
    if (running) {
      showMessage("Pause a simulação para remover componentes.");
      return;
    }
    const target = circuit.components.find((component) => component.id === id);
    const attached = countAttachedTubes(circuit, id);

    setCircuit((previous) => removeComponent(previous, id));

    if (selectedId === id) setSelectedId(null);
    setPending(null);

    showMessage(
      attached > 0
        ? `${target?.label ?? "Componente"} removido com ${attached} ${
            attached === 1 ? "mangueira" : "mangueiras"
          }.`
        : `${target?.label ?? "Componente"} removido.`,
    );
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    deleteComponent(selectedId);
  };

  /** Cria a mangueira entre o início escolhido e o ponto clicado. */
  const connectTo = (target: ConnectionPoint) => {
    if (running) {
      showMessage("Pause a simulação para ligar mangueiras.");
      return;
    }
    if (!pending) {
      setPending(target);
      return;
    }
    const result = connect(circuit, pending, target, nextId);
    if (!result.valid) {
      showMessage(result.message);
      return;
    }
    setCircuit(result.circuit);
    setPending(null);
    setSelectedTubeId(null);
  };

  const handlePortClick = (componentId: string, portId: string) => {
    const samePort =
      pending &&
      "portId" in pending &&
      pending.componentId === componentId &&
      pending.portId === portId;
    if (samePort) setPending(null);
    else connectTo({ componentId, portId });
  };

  useEffect(() => {
    if (!pending) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPending(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pending]);

  const deleteTube = (id: string) => {
    if (running) {
      showMessage("Pause a simulação para remover mangueiras.");
      return;
    }
    setCircuit((previous) => removeTube(previous, id));
    if (selectedTubeId === id) setSelectedTubeId(null);
    setPending(null);
    showMessage("Mangueira removida.");
  };

  /** reposiciona os cotovelos da mangueira arrastada na bancada */
  const moveTube = (id: string, midY: number, midX: number) =>
    setCircuit((previous) => ({
      ...previous,
      tubes: previous.tubes.map((tube) => (tube.id === id ? { ...tube, midY, midX } : tube)),
    }));

  /** Troca o circuito da bancada, sempre parada e com a identidade informada. */
  const replaceCircuit = (next: Circuit, name = DEFAULT_PROJECT_NAME, id = "") => {
    setRunning(false);
    setCircuit(next);
    setSavedCircuit(next);
    setProjectName(name);
    setProjectId(id);
    setInvalidPorts(new Set());
    setCanvasFocusToken((value) => value + 1);
    setSelectedId(null);
    setSelectedTubeId(null);
    setPending(null);
    reset();
  };

  /** Executa a troca na hora ou, com alterações não salvas, pergunta antes. */
  const requestReplace = (replace: () => void) => {
    if (dirty) setPendingReplace(() => replace);
    else replace();
  };

  /** Exemplos e bancada vazia começam um circuito novo, sem projeto vinculado. */
  const loadPreset = (preset: Circuit) => requestReplace(() => replaceCircuit(preset));

  /** Carrega um circuito salvo ou importado, assumindo sua identidade. */
  const loadProject = (loaded: Circuit, name: string, id: string, message?: string) =>
    requestReplace(() => {
      replaceCircuit(loaded, name, id);
      if (message) showMessage(message, 8000);
    });

  const recoverDraft = (draft: CircuitDraft) => {
    replaceCircuit(draft.circuit, draft.name, draft.projectId);
    // continua marcado como não salvo
    setSavedCircuit(null);
    setRecoverable(null);
    setDraftReady(true);
    if (draft.pressureReview.length) {
      showMessage(pressureReviewMessage(draft.pressureReview), 8000);
    }
  };

  const discardDraft = () => {
    clearDraft();
    setRecoverable(null);
    setDraftReady(true);
  };

  /**
   * Grava o circuito atual. Na primeira vez pede o nome; depois sobrescreve o
   * mesmo projeto, e "Salvar como" fica por conta de renomear na biblioteca.
   * Devolve se o circuito foi realmente gravado.
   */
  const saveCurrent = (): boolean => {
    const name = projectId
      ? projectName
      : normalizeProjectName(window.prompt("Nome do projeto:", projectName) ?? "");
    if (!name) return false;
    try {
      const saved = saveProject(name, circuit, projectId || undefined);
      setProjectId(saved.id);
      setProjectName(saved.name);
      setSavedCircuit(circuit);
      showMessage(`Projeto "${saved.name}" salvo neste navegador.`);
      return true;
    } catch (error) {
      showFailure(error);
      return false;
    }
  };

  const handleSave = () => {
    if (!saveCurrent()) return;
    // Abre imediatamente a biblioteca: permite trocar de projeto ou exportar
    // o circuito recém-salvo sem procurar outro comando.
    setProjectsOpen(true);
  };

  const keepExamplesOpen = () => {
    if (examplesTimer.current) clearTimeout(examplesTimer.current);
    setExamplesOpen(true);
  };

  const scheduleExamplesClose = () => {
    if (examplesTimer.current) clearTimeout(examplesTimer.current);
    examplesTimer.current = setTimeout(() => setExamplesOpen(false), 160);
  };

  const activeCylinders = circuit.components.filter((c) => c.type.startsWith("cylinder"));

  const printTechnicalDiagram = () => {
    setSelectedId(null);
    setSelectedTubeId(null);
    setPending(null);
    window.setTimeout(() => window.print(), 80);
  };

  return (
    <div className="simulator-page flex h-screen flex-col overflow-hidden">
      <div className="editor-only">
        <SiteHeader />
      </div>

      <div className="editor-only flex items-center gap-2 overflow-x-auto border-b border-border bg-surface px-4 py-2">
        <span className="shrink-0 font-mono text-[10px] font-semibold uppercase text-primary">
          Modo editor
        </span>
        <Button type="button" onClick={toggleSimulation} size="sm">
          {running ? <Pause className="size-4" /> : <Play className="size-4" />}
          {running ? "Pausar" : "Simular"}
        </Button>
        <Button type="button" onClick={reset} variant="outline" size="sm">
          <RotateCcw className="size-4" /> Reiniciar
        </Button>
        <DropdownMenu modal={false} open={examplesOpen} onOpenChange={setExamplesOpen}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onMouseEnter={keepExamplesOpen}
              onMouseLeave={scheduleExamplesClose}
            >
              Exemplos <ChevronDown className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            onMouseEnter={keepExamplesOpen}
            onMouseLeave={scheduleExamplesClose}
          >
            <DropdownMenuItem
              onSelect={() => {
                loadPreset(springReturnCircuit());
                setExamplesOpen(false);
              }}
            >
              Cilindro de simples ação
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                loadPreset(basicCircuit());
                setExamplesOpen(false);
              }}
            >
              Cilindro de dupla ação
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                loadPreset(automaticCycleCircuit());
                setExamplesOpen(false);
              }}
            >
              Ciclo automático com fins de curso
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                loadPreset(twoCylinderCircuit());
                setExamplesOpen(false);
              }}
            >
              Sequência com dois cilindros
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          type="button"
          onClick={() => loadPreset(emptyCircuit())}
          variant="outline"
          size="sm"
        >
          <Trash className="size-4" /> Limpar
        </Button>

        <div className="ml-auto flex items-center gap-2">
          <Button
            type="button"
            onClick={printTechnicalDiagram}
            variant="secondary"
            size="sm"
            title="Abrir a impressão limpa; escolha Salvar como PDF para exportar"
          >
            <Printer className="size-4" /> Imprimir / Exportar
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            title="Gravar o circuito neste navegador"
            variant="outline"
            size="sm"
          >
            <Save className="size-4" /> Salvar projeto
          </Button>
          <Button
            type="button"
            onClick={() => setProjectsOpen(true)}
            title="Abrir, renomear, exportar ou importar circuitos"
            variant="outline"
            size="sm"
          >
            <FolderOpen className="size-4" /> Meus projetos
          </Button>
        </div>
      </div>

      <div className="editor-only flex min-h-0 flex-1">
        <aside className="hidden w-64 shrink-0 border-r border-border bg-sidebar lg:block">
          <Palette onAdd={(type) => addComponent(type)} editable={!running} />
        </aside>

        <main className="relative min-w-0 flex-1">
          <Canvas
            circuit={circuit}
            runtime={runtime}
            solved={solved}
            selectedId={selectedId}
            selectedTubeId={selectedTubeId}
            pending={pending}
            onSelect={setSelectedId}
            onSelectTube={setSelectedTubeId}
            onDeleteComponent={deleteComponent}
            onDeleteTube={deleteTube}
            onMoveTube={moveTube}
            editable={!running}
            focusToken={canvasFocusToken}
            onMove={moveComponent}
            onPortClick={handlePortClick}
            onConnectTube={(tubeId, point) => connectTo({ tubeId, point })}
            onActivate={activateComponent}
            onPress={pressComponent}
            blockedId={blockedId}
            invalidPorts={invalidPorts}
            onDropComponent={(type, x, y) => addComponent(type as ComponentType, { x, y })}
          />
          <div className="pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
            {connectionMessage && (
              <div className="rounded-sm border border-destructive bg-surface px-3 py-1.5 text-xs">
                {connectionMessage}
              </div>
            )}
            {blockedId && !connectionMessage && (
              <div className="rounded-sm border border-destructive bg-surface px-3 py-1.5 text-xs">
                Sem pressão válida: verifique a alimentação, os escapes e as conexões.
              </div>
            )}
            {solved.conflicts.size > 0 && (
              <div className="rounded-sm border border-destructive bg-surface px-3 py-1.5 text-xs text-destructive">
                Conflito: uma linha alimentada está ligada diretamente ao escape.
              </div>
            )}
            {pending && (
              <div className="rounded-sm border border-primary bg-surface px-3 py-1.5 text-xs">
                Clique na porta de destino ou em um ponto de outra mangueira. Esc cancela.
              </div>
            )}
          </div>
        </main>

        <aside className="hidden w-80 shrink-0 overflow-y-auto border-l border-border bg-sidebar xl:block">
          <PropertiesPanel
            circuit={circuit}
            selected={selected}
            runtime={runtime}
            onChange={(patch) => patchComponent(selectedId, patch)}
            onChangeComponent={patchComponent}
            onAddSensor={addSensor}
            onDelete={deleteSelected}
            onDeleteTube={deleteTube}
            editable={!running}
          />
          <div className="border-t border-border p-4">
            <h3 className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              Monitor
            </h3>
            <ul className="mt-2 space-y-1 font-mono text-xs">
              <li className="flex justify-between">
                <span className="text-muted-foreground">Estado</span>
                <span>{PHASE_LABEL[phase]}</span>
              </li>
              <li className="flex justify-between">
                <span className="text-muted-foreground">Componentes</span>
                <span>
                  {circuit.components.filter((component) => component.type !== "junction").length}
                </span>
              </li>
              <li className="flex justify-between">
                <span className="text-muted-foreground">Mangueiras</span>
                <span>{circuit.tubes.length}</span>
              </li>
              {solved.conflicts.size > 0 && (
                <li className="flex justify-between text-destructive">
                  <span>Conflitos</span>
                  <span>{solved.conflicts.size}</span>
                </li>
              )}
              {activeCylinders.map((cyl) => (
                <li key={cyl.id} className="flex justify-between">
                  <span className="text-muted-foreground">{cyl.label}</span>
                  <span>{Math.round((runtime.strokes[cyl.id] ?? 0) * 100)}%</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
      <TechnicalDiagram circuit={circuit} runtime={runtime} solved={solved} />

      <ProjectsDialog
        open={projectsOpen}
        onOpenChange={setProjectsOpen}
        circuit={circuit}
        currentName={projectName}
        onLoad={loadProject}
        onRenamed={(id, name) => {
          if (id === projectId) setProjectName(name);
        }}
        onDeleted={(id) => {
          if (id !== projectId) return;
          // o circuito continua na bancada, agora sem projeto gravado
          setProjectId("");
          setSavedCircuit(null);
        }}
        onMessage={showMessage}
      />

      <UnsavedChangesDialog
        open={pendingReplace !== null}
        onCancel={() => setPendingReplace(null)}
        onDiscard={() => {
          pendingReplace?.();
          setPendingReplace(null);
        }}
        onSave={() => {
          // sem gravar, a troca é cancelada e o circuito permanece na bancada
          if (saveCurrent()) pendingReplace?.();
          setPendingReplace(null);
        }}
      />
      <RecoverDraftDialog draft={recoverable} onRecover={recoverDraft} onDiscard={discardDraft} />
    </div>
  );
}
