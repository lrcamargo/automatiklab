import {
  CATALOG,
  hasMemory,
  hasPneumaticPilot,
  isDirectionalValve,
  isSpring,
} from "@/lib/pneumatics/catalog";
import {
  MAX_PRESSURE,
  MIN_PRESSURE,
  PRESSURE_UNITS,
  fromMPa,
  pressureStep,
  toMPa,
  type PressureUnit,
} from "@/lib/pneumatics/pressure";
import { setPressureUnit, usePressureUnit } from "@/lib/pneumatics/usePressureUnit";
import {
  cylinderSensors,
  isLimitSwitch,
  limitSwitchTarget,
  portName,
  sensorPosition,
} from "@/lib/pneumatics/circuit";
import { ACTUATIONS, ACTUATION_GROUPS } from "@/lib/pneumatics/types";
import type { Circuit, PlacedComponent, RuntimeState } from "@/lib/pneumatics/types";
import { useState } from "react";
import { FlipHorizontal, FlipVertical, RotateCw, Trash2 } from "lucide-react";

interface PropertiesPanelProps {
  circuit: Circuit;
  selected: PlacedComponent | null;
  runtime: RuntimeState;
  onChange: (patch: Partial<PlacedComponent>) => void;
  /** Altera outro componente: o cilindro configura os próprios sensores. */
  onChangeComponent: (id: string, patch: Partial<PlacedComponent>) => void;
  /** Insere um fim de curso já ligado ao cilindro. */
  onAddSensor: (cylinderId: string) => void;
  onDelete: () => void;
  onDeleteTube: (id: string) => void;
  /** Com a simulação rodando o painel fica somente leitura. */
  editable: boolean;
}

const fieldClass =
  "w-full rounded-sm border border-input bg-background px-2 py-1.5 text-sm outline-none focus:border-primary";
const labelClass =
  "mb-1 block font-mono text-[10px] uppercase tracking-widest text-muted-foreground";

interface PressureInputProps {
  /** em MPa, como no circuito */
  value: number;
  unit: PressureUnit;
  min: number;
  onChange: (value: number) => void;
}

/**
 * Enquanto a pessoa digita, o campo mostra o texto dela: assim dá para apagar
 * tudo e escrever outro número sem que o zero volte no meio.
 */
function PressureInput({ value, unit, min, onChange }: PressureInputProps) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      id="pressure"
      type="number"
      min={fromMPa(min, unit)}
      max={fromMPa(MAX_PRESSURE, unit)}
      step={pressureStep(unit)}
      className={fieldClass}
      value={typed ?? fromMPa(value, unit)}
      onChange={(event) => {
        const text = event.target.value;
        setTyped(text);
        if (text !== "") onChange(toMPa(Number(text), unit, min));
      }}
      onBlur={() => setTyped(null)}
    />
  );
}

interface SensorPositionProps {
  sensor: PlacedComponent;
  title: string;
  onChange: (position: number) => void;
}

/** Ponto do curso em que o sensor dispara: 0% é recuado e 100%, avançado. */
function SensorPosition({ sensor, title, onChange }: SensorPositionProps) {
  const percent = Math.round(sensorPosition(sensor) * 100);
  const id = `sensor-${sensor.id}`;
  const place = percent === 0 ? "recuado" : percent === 100 ? "avançado" : "no meio do curso";
  return (
    <div>
      <label className="mb-1 block text-xs" htmlFor={id}>
        {title}: {percent}% ({place})
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        onChange={(event) => onChange(Number(event.target.value) / 100)}
        className="w-full accent-[var(--color-primary)]"
      />
    </div>
  );
}

interface CylinderSensorsProps {
  circuit: Circuit;
  cylinder: PlacedComponent;
  onChangeSensor: (id: string, patch: Partial<PlacedComponent>) => void;
  onAdd: () => void;
}

/** Fins de curso que o cilindro aciona e o ponto do curso de cada um. */
function CylinderSensors({ circuit, cylinder, onChangeSensor, onAdd }: CylinderSensorsProps) {
  const sensors = cylinderSensors(circuit, cylinder.id);
  const available = circuit.components.filter(
    (component) => isLimitSwitch(component) && !limitSwitchTarget(circuit, component),
  );
  return (
    <div>
      <h3 className={labelClass}>Sensores de posição</h3>
      <p className="mb-2 text-[11px] leading-snug text-muted-foreground">
        Ao chegar ao ponto marcado, o cilindro aciona o fim de curso sozinho.
      </p>
      <ul className="space-y-2">
        {sensors.map((sensor) => (
          <li key={sensor.id} className="rounded-sm border border-border p-2">
            <SensorPosition
              sensor={sensor}
              title={sensor.label}
              onChange={(position) => onChangeSensor(sensor.id, { sensorPosition: position })}
            />
            <button
              type="button"
              onClick={() => onChangeSensor(sensor.id, { targetId: null })}
              className="text-[11px] text-destructive hover:underline"
              aria-label={`Desligar o sensor ${sensor.label} deste cilindro`}
            >
              desligar do cilindro
            </button>
          </li>
        ))}
      </ul>
      {available.length > 0 && (
        <select
          className={`${fieldClass} mt-2`}
          aria-label="Usar um fim de curso da bancada"
          value=""
          onChange={(event) => onChangeSensor(event.target.value, { targetId: cylinder.id })}
        >
          <option value="">Usar um fim de curso da bancada…</option>
          {available.map((component) => (
            <option key={component.id} value={component.id}>
              {component.label}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        onClick={onAdd}
        className="mt-2 w-full rounded-sm border border-primary px-2 py-1.5 text-xs text-primary transition-colors hover:bg-primary hover:text-background"
      >
        Inserir novo fim de curso
      </button>
    </div>
  );
}

/** Outra ponta de uma mangueira; peças sem identificação aparecem pelo nome. */
function describeRemote(component: PlacedComponent, portId: string) {
  switch (component.type) {
    case "junction":
      return "emenda";
    case "exhaust":
      return "escape";
    case "silencer":
      return "silenciador";
    default:
      return `${component.label}, ${portName(component, portId)}`;
  }
}

export function PropertiesPanel({
  circuit,
  selected,
  runtime,
  onChange,
  onChangeComponent,
  onAddSensor,
  onDelete,
  onDeleteTube,
  editable,
}: PropertiesPanelProps) {
  const pressureUnit = usePressureUnit();
  if (!selected) {
    return (
      <div className="p-4 text-sm text-muted-foreground">
        <h2 className="mb-2 font-mono text-xs uppercase tracking-widest">Propriedades</h2>
        <p>Selecione um componente na bancada para editar rótulo, acionamento e parâmetros.</p>
        <div className="mt-4 rounded-sm border border-border bg-surface p-3 text-xs leading-relaxed">
          <strong className="text-foreground">Como conectar:</strong> clique em uma porta e depois
          na porta de destino para criar a mangueira. Clique de novo na mesma porta ou use Esc para
          cancelar.
        </div>
        <div className="mt-2 rounded-sm border border-border bg-surface p-3 text-xs leading-relaxed">
          <strong className="text-foreground">Como emendar:</strong> clique em uma porta e depois em
          qualquer ponto de uma mangueira. Para sair da mangueira, selecione-a e use o botão +.
        </div>
        <div className="mt-2 rounded-sm border border-border bg-surface p-3 text-xs leading-relaxed">
          <strong className="text-foreground">Como remover:</strong> clique em um componente ou em
          uma mangueira para selecioná-lo e use o botão × que aparece, ou a tecla Delete. Remover um
          componente também remove as mangueiras ligadas a ele.
        </div>
      </div>
    );
  }

  const def = CATALOG[selected.type];
  const minPressure = selected.type === "source" ? MIN_PRESSURE : 0;
  const cylinders = circuit.components.filter(
    (c) => c.type === "cylinderSingle" || c.type === "cylinderDouble",
  );
  const connectedTubes = circuit.tubes.filter(
    (tube) => tube.from.componentId === selected.id || tube.to.componentId === selected.id,
  );
  const hasElectricalActuation = [selected.actuation, selected.returnType].some((type) =>
    type?.toLowerCase().includes("solenoide"),
  );

  return (
    <fieldset
      disabled={!editable}
      className="space-y-4 border-0 p-4 disabled:opacity-60 [&:disabled_button]:cursor-not-allowed"
    >
      <div>
        <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          Propriedades
        </h2>
        <p className="mt-1 text-sm font-semibold">{def.name}</p>
        <p className="mt-1 text-xs leading-snug text-muted-foreground">{def.description}</p>
      </div>

      {!editable && (
        <p className="rounded-sm border border-border bg-surface px-2 py-1.5 text-xs text-muted-foreground">
          Simulação em execução: pause para editar ou remover.
        </p>
      )}

      <div>
        <label className={labelClass} htmlFor="label">
          Identificação
        </label>
        <input
          id="label"
          className={fieldClass}
          value={selected.label}
          onChange={(event) => onChange({ label: event.target.value })}
        />
      </div>

      <div>
        <span className={labelClass}>Orientação</span>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() =>
              onChange({
                orientation: (((selected.orientation ?? 0) + 90) % 360) as 0 | 90 | 180 | 270,
              })
            }
            className="flex items-center justify-center gap-1 rounded-sm border border-border bg-surface px-2 py-1.5 text-xs hover:border-primary"
          >
            <RotateCw className="size-3.5" /> Girar
          </button>
          <button
            type="button"
            onClick={() => onChange({ mirroredX: !selected.mirroredX })}
            className="flex items-center justify-center gap-1 rounded-sm border border-border bg-surface px-2 py-1.5 text-xs hover:border-primary"
          >
            <FlipHorizontal className="size-3.5" /> Horizontal
          </button>
          <button
            type="button"
            onClick={() => onChange({ mirroredY: !selected.mirroredY })}
            className="flex items-center justify-center gap-1 rounded-sm border border-border bg-surface px-2 py-1.5 text-xs hover:border-primary"
          >
            <FlipVertical className="size-3.5" /> Vertical
          </button>
        </div>
        <p className="mt-1 font-mono text-[10px] text-muted-foreground">
          Rotação: {selected.orientation ?? 0}° · Espelho H: {selected.mirroredX ? "sim" : "não"} ·
          V: {selected.mirroredY ? "sim" : "não"}
        </p>
      </div>

      {[
        "source",
        "compressor",
        "variableCompressor",
        "lubrifil",
        "conservationUnit",
        "startupValve",
      ].includes(selected.type) && (
        <div className="space-y-3">
          <div>
            <label className={labelClass} htmlFor="pressure">
              Pressão de operação
            </label>
            <div className="grid grid-cols-[1fr_5.5rem] gap-2">
              <PressureInput
                key={`${selected.id}-${pressureUnit}`}
                value={selected.pressure ?? (selected.type === "source" ? 0.6 : 0.4)}
                unit={pressureUnit}
                min={minPressure}
                onChange={(pressure) => onChange({ pressure })}
              />
              <select
                aria-label="Unidade de pressão"
                className={fieldClass}
                value={pressureUnit}
                onChange={(event) => setPressureUnit(event.target.value as PressureUnit)}
              >
                {PRESSURE_UNITS.map((unit) => (
                  <option key={unit}>{unit}</option>
                ))}
              </select>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
              A unidade vale para toda a bancada. Trocar a unidade não altera a pressão.
            </p>
          </div>
          <div>
            <label className={labelClass} htmlFor="maxFlow">
              Vazão máxima/nominal (l/min)
            </label>
            <input
              id="maxFlow"
              type="number"
              min={0}
              max={5000}
              step={10}
              className={fieldClass}
              value={selected.maxFlow ?? 1000}
              onChange={(event) => onChange({ maxFlow: Number(event.target.value) })}
            />
          </div>
          {["source", "compressor", "variableCompressor"].includes(selected.type) && (
            <div>
              <label className={labelClass} htmlFor="volume">
                Volume (litros)
              </label>
              <input
                id="volume"
                type="number"
                min={0.001}
                max={1000}
                step={0.1}
                className={fieldClass}
                value={selected.volume ?? 0.1}
                onChange={(event) => onChange({ volume: Number(event.target.value) })}
              />
            </div>
          )}
          {["lubrifil", "conservationUnit", "startupValve"].includes(selected.type) && (
            <>
              <div>
                <label className={labelClass} htmlFor="filterFlow">
                  Vazão nominal do filtro (l/min)
                </label>
                <input
                  id="filterFlow"
                  type="number"
                  min={0.1}
                  max={5000}
                  step={10}
                  className={fieldClass}
                  value={selected.filterFlow ?? 1000}
                  onChange={(event) => onChange({ filterFlow: Number(event.target.value) })}
                />
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={!!selected.clogged}
                  onChange={(event) => onChange({ clogged: event.target.checked })}
                />
                Simular componente obstruído
              </label>
              {selected.clogged && (
                <div>
                  <label className={labelClass} htmlFor="cloggedFlow">
                    Vazão residual (l/min)
                  </label>
                  <input
                    id="cloggedFlow"
                    type="number"
                    min={0}
                    max={5000}
                    className={fieldClass}
                    value={selected.cloggedFlow ?? 10}
                    onChange={(event) => onChange({ cloggedFlow: Number(event.target.value) })}
                  />
                </div>
              )}
            </>
          )}
          {selected.type === "startupValve" && (
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={selected.initialOpen !== false}
                onChange={(event) => onChange({ initialOpen: event.target.checked })}
              />
              Posição inicial aberta
            </label>
          )}
          <p className="text-[11px] leading-snug text-muted-foreground">
            Os parâmetros ficam registrados no projeto. Pressão e estado aberto já afetam a
            simulação; vazão, volume e obstrução serão incorporados ao futuro modelo físico.
          </p>
        </div>
      )}

      {isDirectionalValve(selected.type) && (
        <>
          <div>
            <label className={labelClass} htmlFor="actuation">
              Acionamento (lado esquerdo)
            </label>
            <select
              id="actuation"
              className={fieldClass}
              value={selected.actuation ?? "botao"}
              onChange={(event) =>
                onChange({ actuation: event.target.value as PlacedComponent["actuation"] })
              }
            >
              {ACTUATION_GROUPS.map((group) => (
                <optgroup key={group} label={group}>
                  {ACTUATIONS.filter((item) => item.group === group).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="returnType">
              {selected.type === "valve53" ? "Acionamento" : "Retorno"} (lado direito)
            </label>
            <select
              id="returnType"
              className={fieldClass}
              value={selected.returnType ?? "mola"}
              onChange={(event) =>
                onChange({ returnType: event.target.value as PlacedComponent["returnType"] })
              }
            >
              {ACTUATION_GROUPS.map((group) => (
                <optgroup key={group} label={group}>
                  {ACTUATIONS.filter((item) => item.group === group).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        </>
      )}

      {hasMemory(selected) && (
        <div>
          <label className={labelClass} htmlFor="initialPosition">
            Posição ao iniciar
          </label>
          <select
            id="initialPosition"
            className={fieldClass}
            value={selected.initialActuated ? "left" : "right"}
            onChange={(event) => onChange({ initialActuated: event.target.value === "left" })}
          >
            {selected.type === "valve32" ? (
              <>
                <option value="right">Ligando 2 a 3 (sem ar na saída)</option>
                <option value="left">Ligando 1 a 2 (com ar na saída)</option>
              </>
            ) : (
              <>
                <option value="right">Ligando 1 a 2</option>
                <option value="left">Ligando 1 a 4</option>
              </>
            )}
          </select>
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
            Sem mola, a válvula fica nessa posição até receber o primeiro comando.
          </p>
        </div>
      )}

      {isDirectionalValve(selected.type) &&
        (hasPneumaticPilot(selected.actuation) || hasPneumaticPilot(selected.returnType)) && (
          <div className="rounded-sm border border-primary/40 bg-primary/5 p-3 text-xs leading-relaxed text-muted-foreground">
            O sinal em 12 liga 1 a 2.{" "}
            {selected.type === "valve32"
              ? "O sinal em 14 faz o retorno."
              : "O sinal em 14 liga 1 a 4."}{" "}
            Conecte a saída 2 da válvula de sinal à porta piloto correspondente.
          </div>
        )}

      {hasElectricalActuation && (
        <div className="rounded-sm border border-dashed border-border p-3 text-xs leading-relaxed text-muted-foreground">
          O símbolo elétrico já está disponível para preparar diagramas, mas sua bobina só será
          energizada quando o domínio eletropneumático for implementado.
        </div>
      )}

      {isDirectionalValve(selected.type) &&
        selected.type !== "valve53" &&
        selected.actuation === "botao" &&
        isSpring(selected.returnType) && (
          <div>
            <label className={labelClass} htmlFor="mode">
              Modo
            </label>
            <select
              id="mode"
              className={fieldClass}
              value={selected.momentary === false ? "trava" : "pulso"}
              onChange={(event) => onChange({ momentary: event.target.value === "pulso" })}
            >
              <option value="pulso">Momentâneo (enquanto aperta)</option>
              <option value="trava">Com trava (liga/desliga)</option>
            </select>
          </div>
        )}

      {isLimitSwitch(selected) && (
        <>
          <div>
            <label className={labelClass} htmlFor="target">
              Cilindro que aciona o rolete
            </label>
            <select
              id="target"
              className={fieldClass}
              value={selected.targetId ?? ""}
              onChange={(event) => onChange({ targetId: event.target.value || null })}
            >
              <option value="">— nenhum —</option>
              {cylinders.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          {selected.targetId ? (
            <SensorPosition
              sensor={selected}
              title="Ponto do curso que aciona"
              onChange={(position) => onChange({ sensorPosition: position })}
            />
          ) : (
            <p className="text-[11px] leading-snug text-muted-foreground">
              Escolha um cilindro para a válvula comutar sozinha. Sem ele, só o clique a aciona.
            </p>
          )}
        </>
      )}

      {/*
        Variantes do cilindro (Quadro 6 da apostila). Em vez de um tipo de
        componente para cada desenho, a paleta traz só simples e dupla ação e
        as variações são configuradas aqui.
      */}
      {selected.type === "cylinderSingle" && (
        <div>
          <label className={labelClass} htmlFor="springAction">
            Ação da mola
          </label>
          <select
            id="springAction"
            className={fieldClass}
            value={selected.springAction ?? "retornoMola"}
            onChange={(event) =>
              onChange({ springAction: event.target.value as "retornoMola" | "avancoMola" })
            }
          >
            <option value="retornoMola">
              Retorno por mola — entrada traseira (repouso recuado)
            </option>
            <option value="avancoMola">
              Avanço por mola — entrada dianteira (repouso avançado)
            </option>
          </select>
        </div>
      )}

      {selected.type === "cylinderDouble" && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={selected.throughRod === true}
            onChange={(event) => onChange({ throughRod: event.target.checked })}
            className="size-4 accent-[var(--color-primary)]"
          />
          Haste passante (sai pelos dois lados)
        </label>
      )}

      {(selected.type === "cylinderSingle" || selected.type === "cylinderDouble") && (
        <div>
          <label className={labelClass} htmlFor="cushioning">
            Amortecimento de fim de curso
          </label>
          <select
            id="cushioning"
            className={fieldClass}
            value={selected.cushioning ?? "nenhum"}
            onChange={(event) =>
              onChange({ cushioning: event.target.value as "nenhum" | "fixo" | "regulavel" })
            }
          >
            <option value="nenhum">Sem amortecimento</option>
            <option value="fixo">Amortecimento fixo (sem regulagem)</option>
            <option value="regulavel">Amortecimento regulável</option>
          </select>
        </div>
      )}

      {(selected.type === "cylinderSingle" || selected.type === "cylinderDouble") && (
        <CylinderSensors
          circuit={circuit}
          cylinder={selected}
          onChangeSensor={onChangeComponent}
          onAdd={() => onAddSensor(selected.id)}
        />
      )}

      {(selected.type === "cylinderSingle" ||
        selected.type === "cylinderDouble" ||
        selected.type === "rotaryMotor" ||
        selected.type === "rotaryOscillator" ||
        selected.type === "rotaryCylinder") && (
        <div>
          <p className="mt-1 font-mono text-[11px] text-muted-foreground">
            Curso atual: {Math.round((runtime.strokes[selected.id] ?? 0) * 100)}%
          </p>
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
            Para ajustar a velocidade, instale uma válvula de controle de fluxo na mangueira.
          </p>
        </div>
      )}

      {selected.type === "valveTimer" && (
        <div>
          <label className={labelClass} htmlFor="delay">
            Retardo ({(selected.delay ?? 2).toFixed(1)} s)
          </label>
          <input
            id="delay"
            type="range"
            min={0.2}
            max={10}
            step={0.1}
            value={selected.delay ?? 2}
            onChange={(event) => onChange({ delay: Number(event.target.value) })}
            className="w-full accent-[var(--color-primary)]"
          />
          <p className="mt-1 font-mono text-[11px] text-muted-foreground">
            Contagem: {(runtime.timerElapsed?.[selected.id] ?? 0).toFixed(1)} s
          </p>
        </div>
      )}

      {selected.type === "counter" && (
        <div>
          <label className={labelClass} htmlFor="preset">
            Pré-seleção (1 a 99999)
          </label>
          <input
            id="preset"
            type="number"
            min={1}
            max={99999}
            step={1}
            value={selected.preset ?? 1}
            onChange={(event) =>
              onChange({
                preset: Math.min(99999, Math.max(1, Math.round(Number(event.target.value) || 1))),
              })
            }
            className="w-full rounded-sm border border-border bg-surface px-2 py-1 font-mono text-sm"
          />
          <p className="mt-1 font-mono text-[11px] text-muted-foreground">
            Contagem: {runtime.counts?.[selected.id] ?? 0} — a saída 2 abre ao atingir a
            pré-seleção. O sinal em 10 zera o contador.
          </p>
        </div>
      )}

      {(selected.type === "throttle" || selected.type === "throttleOneWay") && (
        <div>
          <label className={labelClass} htmlFor="restriction">
            Abertura ({Math.round((selected.restriction ?? 1) * 100)}%)
          </label>
          <input
            id="restriction"
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={selected.restriction ?? 1}
            onChange={(event) => onChange({ restriction: Number(event.target.value) })}
            className="w-full accent-[var(--color-primary)]"
          />
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
            {selected.type === "throttle"
              ? "Limita o ar nos dois sentidos. Quanto menor a abertura, mais lento o atuador."
              : "Limita o ar de 1 para 2; de 2 para 1 a passagem é livre. Para controlar o ar que sai do cilindro, ligue a porta 1 a ele."}
          </p>
        </div>
      )}

      <div>
        <h3 className={labelClass}>Conexões pneumáticas</h3>
        {connectedTubes.length === 0 ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Este componente ainda não possui mangueiras.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {connectedTubes.map((tube) => {
              const selectedIsFrom = tube.from.componentId === selected.id;
              const localPort = selectedIsFrom ? tube.from.portId : tube.to.portId;
              const remote = selectedIsFrom ? tube.to : tube.from;
              const remoteComponent = circuit.components.find(
                (component) => component.id === remote.componentId,
              );
              return (
                <li
                  key={tube.id}
                  className="flex items-center justify-between gap-2 rounded-sm border border-border px-2 py-1.5 font-mono text-[11px]"
                >
                  <span className="min-w-0 truncate text-muted-foreground">
                    {portName(selected, localPort)} →{" "}
                    {remoteComponent ? describeRemote(remoteComponent, remote.portId) : "?"}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteTube(tube.id)}
                    className="shrink-0 text-destructive hover:underline"
                    aria-label={`Remover mangueira: ${portName(selected, localPort)}`}
                  >
                    remover
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <button
        type="button"
        onClick={onDelete}
        className="flex w-full items-center justify-center gap-2 rounded-sm border border-destructive/60 px-3 py-2 text-sm text-destructive transition-colors hover:bg-destructive/10"
      >
        <Trash2 className="size-4" /> Remover componente
      </button>
    </fieldset>
  );
}
