import { useId } from "react";
import { formatPressure } from "@/lib/pneumatics/pressure";
import { sensorPosition, sensorReached } from "@/lib/pneumatics/circuit";
import { usePressureUnit } from "@/lib/pneumatics/usePressureUnit";
import { CATALOG, VALVE_COMMANDS, isSpring, portsForComponent } from "@/lib/pneumatics/catalog";
import type { ActuationType, PlacedComponent } from "@/lib/pneumatics/types";

interface GlyphProps {
  comp: PlacedComponent;
  stroke: number;
  actuated: boolean;
  /** 5/3 na posição da direita */
  actuatedRight?: boolean;
  signal: boolean;
  pressurizedPorts: Set<string>;
  /** contador pneumático: leitura atual do mostrador */
  count?: number;
  /** cilindro: fins de curso que ele aciona */
  sensors?: PlacedComponent[];
  technical?: boolean;
}

const baseLine = "fill-none stroke-steel";

/**
 * Via de passagem. O material de referência desenha a seta como um traço
 * *reto* entre as duas conexões do quadro, com a ponta indicando o sentido do
 * fluxo — nunca em cotovelo.
 */
function FlowArrow({ d, active = false }: { d: string; active?: boolean }) {
  // cada seta leva a própria ponta: uma ponta compartilhada some na impressão,
  // porque a original fica na bancada, que não é impressa
  const head = `flow-arrow-${useId().replace(/\W/g, "")}`;
  return (
    <g>
      <marker id={head} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto">
        <path d="M0 0 L5 2.5 L0 5 Z" className={active ? "fill-air" : "fill-steel"} />
      </marker>
      <path
        d={d}
        className={active ? "fill-none stroke-air" : baseLine}
        strokeWidth={2}
        strokeLinecap="butt"
        markerEnd={`url(#${head})`}
      />
    </g>
  );
}

/**
 * Conexão de bloqueio (tampão). Conforme o material de referência, é
 * identificada "em ângulos retos": a haste encontra um traço transversal
 * formando um T. Nunca acompanha uma seta na mesma via.
 */
function Blocked({ x, y, up = true }: { x: number; y: number; up?: boolean }) {
  const end = up ? y - 13 : y + 13;
  return (
    <path
      d={`M${x} ${y} V${end} M${x - 7} ${end} H${x + 7}`}
      className={baseLine}
      strokeWidth={2}
      strokeLinecap="butt"
    />
  );
}

function Spring({ x, y }: { x: number; y: number }) {
  return (
    <path
      d={`M${x} ${y} h5 l5 -8 l8 16 l8 -16 l8 16 l8 -16 l5 8 h5`}
      className={baseLine}
      strokeWidth={1.7}
    />
  );
}

/** número normalizado desenhado à direita da porta, nunca sobre a linha */
function PortNumber({ x, y, value }: { x: number; y: number; value: string }) {
  return (
    <text
      x={x + 6}
      y={y + 3}
      textAnchor="start"
      className="fill-muted-foreground font-mono text-[9px] font-semibold"
    >
      {value}
    </text>
  );
}

/**
 * Símbolo de acionamento desenhado ao lado da caixa da válvula, na escala dos
 * diagramas didáticos (ISO 1219). `x` é a borda da caixa e `dir` o lado:
 * -1 desenha para a esquerda, +1 para a direita.
 */
function ActuationSymbol({
  type,
  x,
  y,
  dir,
  active,
}: {
  type: ActuationType;
  x: number;
  y: number;
  dir: 1 | -1;
  active: boolean;
}) {
  const cls = active ? "fill-none stroke-signal" : baseLine;
  const filled = active ? "fill-signal stroke-signal" : "fill-background stroke-steel";
  const soft = active ? "fill-signal/20 stroke-signal" : "fill-background stroke-steel";
  const p = (d: number, off = 0) => `${x + dir * d} ${y + off}`;
  const px = (d: number) => x + dir * d;
  /** rect ocupando as distâncias d0..d0+w a partir da borda */
  const rectAt = (d0: number, w: number, h: number) => ({
    x: dir > 0 ? px(d0) : px(d0 + w),
    y: y - h / 2,
    width: w,
    height: h,
  });
  /** haste dupla que liga o acionamento manual ao corpo da válvula */
  const doubleStem = (to: number) => (
    <path
      d={`M${p(0, -5)} L${p(to, -5)} M${p(0, 5)} L${p(to, 5)}`}
      className={cls}
      strokeWidth={1.8}
    />
  );

  const spring = (d0: number) => (
    <path
      d={`M${p(d0)} L${p(d0 + 6, -11)} L${p(d0 + 14, 11)} L${p(d0 + 22, -11)} L${p(d0 + 30, 11)} L${p(d0 + 38, -11)} L${p(d0 + 44)}`}
      className={cls}
      strokeWidth={1.8}
    />
  );

  /** Piloto pneumático (Quadro 13): triângulo apontado para a válvula e o traço de ligação. */
  const pilot = (d0: number) => {
    const tip = px(d0);
    const back = px(d0 + 16);
    return (
      <g>
        <path
          d={`M${back} ${y - 8} L${tip} ${y} L${back} ${y + 8} Z`}
          className={soft}
          strokeWidth={1.6}
        />
        <path d={`M${p(d0 + 16)} L${p(d0 + 23)}`} className={cls} strokeWidth={1.6} />
      </g>
    );
  };

  /**
   * Solenoides do Quadro 12: uma bobina (diagonal), duas bobinas (pico sem
   * cruzamento) e proporcional (diagonais cruzadas, uma delas com seta).
   */
  const solenoidBox = (d0: number, kind: "single" | "double" | "proportional" = "single") => {
    const r = rectAt(d0, 34, 24);
    const near = d0 + 3;
    const middle = d0 + 17;
    const far = d0 + 31;
    return (
      <g>
        <rect {...r} className={soft} strokeWidth={1.8} />
        {kind === "single" && (
          <path d={`M${p(far, 9)} L${p(near, -9)}`} className={cls} strokeWidth={1.8} />
        )}
        {kind === "double" && (
          <g>
            {/* duas bobinas: diagonais inclinadas juntas, mas com vão entre as pontas */}
            <path d={`M${p(far, 9)} L${p(middle + 2, -9)}`} className={cls} strokeWidth={1.8} />
            <path d={`M${p(middle - 2, -9)} L${p(near, 9)}`} className={cls} strokeWidth={1.8} />
          </g>
        )}
        {kind === "proportional" && (
          <g>
            {/* duas diagonais realmente cruzadas */}
            <path d={`M${p(far, 9)} L${p(near, -9)}`} className={cls} strokeWidth={1.8} />
            <path d={`M${p(near - 2, 14)} L${p(far + 4, -16)}`} className={cls} strokeWidth={1.8} />
            {/* seta cheia na ponta externa da segunda diagonal */}
            <path
              d={`M${p(far + 4, -16)} L${p(far - 4, -13)} L${p(far + 1, -7)} Z`}
              className={filled}
              strokeWidth={0}
            />
          </g>
        )}
      </g>
    );
  };

  /** Rolete (Quadro 11): círculo VAZADO com um ponto no centro. */
  const roller = (d0: number, cy = y) => (
    <g>
      <circle
        cx={px(d0)}
        cy={cy}
        r={7}
        className="fill-background stroke-steel"
        strokeWidth={1.8}
      />
      <circle cx={px(d0)} cy={cy} r={2} className="fill-steel stroke-steel" strokeWidth={0} />
    </g>
  );

  /** pré-comando do servo-piloto: caixa com o triângulo apontado para a válvula */
  const servoBox = (d0: number) => (
    <g>
      <rect {...rectAt(d0, 22, 24)} className={soft} strokeWidth={1.8} />
      <path
        d={`M${p(d0 + 22, -12)} L${p(d0 + 6)} L${p(d0 + 22, 12)}`}
        className={cls}
        strokeWidth={1.6}
      />
    </g>
  );

  switch (type) {
    // A mola é apenas o ziguezague encostado na caixa: não leva traço de topo.
    case "mola":
      return <g>{spring(2)}</g>;
    case "centragemMolas":
      return <g>{spring(2)}</g>;
    // Acionamento geral (manutenção): haste dupla com a barra na ponta.
    case "manual":
      return (
        <g>
          {doubleStem(26)}
          <path d={`M${p(26, -12)} L${p(26, 12)}`} className={cls} strokeWidth={1.8} />
        </g>
      );
    // Alavanca: haste dupla e, na ponta, o braço vertical com a esfera no topo.
    case "alavanca":
      return (
        <g>
          {doubleStem(26)}
          <path d={`M${p(26, 5)} L${p(26, -15)}`} className={cls} strokeWidth={1.8} />
          <circle cx={px(26)} cy={y - 20} r={5} className={cls} strokeWidth={1.8} />
        </g>
      );
    // Pedal: haste dupla e a placa inclinada, dobrada na parte de cima.
    case "pedal":
      return (
        <g>
          <path
            d={`M${p(0, -5)} L${p(25, -5)} M${p(0, 5)} L${p(28, 5)}`}
            className={cls}
            strokeWidth={1.8}
          />
          <path
            d={`M${p(32, -17)} L${p(22, -14)} L${p(32, 17)}`}
            className={cls}
            strokeWidth={1.8}
          />
        </g>
      );
    /*
     * Pino adaptador (Quadro 11): haste de ponta ARREDONDADA, com o
     * comprimento ajustável — não um bloco reto.
     */
    case "came":
      return (
        <g>
          <path
            d={`M${p(1, -9)} L${p(24, -9)} A9 9 0 0 ${dir > 0 ? 1 : 0} ${p(24, 9)} L${p(1, 9)}`}
            className={cls}
            strokeWidth={1.8}
            fill="none"
          />
          <path d={`M${p(1, -9)} L${p(1, 9)}`} className={cls} strokeWidth={1.8} />
        </g>
      );
    /*
     * Rolete fixo (Quadro 11): círculo vazado com ponto central, ligado à
     * válvula por uma haste horizontal. Aciona em qualquer sentido.
     */
    case "rolete":
      return (
        <g>
          {doubleStem(24)}
          {roller(29)}
        </g>
      );
    /*
     * Rolete escamoteável: a haste termina em uma articulação, e dela desce o
     * braço com o rolete. A seta indica o único sentido em que ele aciona.
     */
    case "roleteEscamoteavel":
      return (
        <g>
          <path
            d={`M${p(0, -5)} L${p(26, -5)} M${p(0, 5)} L${p(26, 5)}`}
            className={cls}
            strokeWidth={1.8}
          />
          <path
            d={`M${p(24, -3)} L${p(38, 17)} M${p(33, 3)} L${p(46, 21)}`}
            className={cls}
            strokeWidth={1.8}
          />
          <circle cx={px(29)} cy={y} r={5.5} className={soft} strokeWidth={1.8} />
          {roller(43, y + 20)}
          <path
            d={`M${p(20, -18)} L${p(44, -18)} M${p(38, -22)} L${p(44, -18)} L${p(38, -14)}`}
            className={cls}
            strokeWidth={1.4}
          />
        </g>
      );
    /*
     * Pilotagem pneumática.
     *
     * "Piloto duplo" descreve a válvula inteira — pilotada dos DOIS lados —
     * e não dois triângulos empilhados de um lado só. Por isso cada lado
     * desenha apenas o seu piloto; é a combinação entre acionamento e retorno
     * que produz a dupla pilotagem.
     *
     * O servo-piloto (piloto positivo interno) acrescenta o pré-comando: um
     * piloto menor alimentando o piloto principal, desenhados em série.
     */
    case "pilotoSimples":
    case "pilotoDuplo":
      return <g>{pilot(1)}</g>;
    /*
     * Servo-piloto (acionamento indireto): o piloto externo aciona o
     * pré-comando, um triângulo dentro da caixa encostada na válvula.
     */
    case "servoPilotoSimples":
    case "servoPilotoDuplo":
      return (
        <g>
          {servoBox(0)}
          {pilot(22)}
          <path d={`M${p(45)} L${p(56)}`} className={cls} strokeWidth={1.6} />
        </g>
      );
    case "solenoideSimples":
      return <g>{solenoidBox(1)}</g>;
    case "solenoideDuplo":
      return <g>{solenoidBox(1, "double")}</g>;
    case "solenoideProporcional":
      return <g>{solenoidBox(1, "proportional")}</g>;
    /*
     * Servo-solenoide com acionamento manual de manutenção: junto à válvula, o
     * pré-comando; atrás dele, o manual em cima e a bobina embaixo.
     */
    case "servoSolenoideDuploManual":
      return (
        <g>
          {servoBox(0)}
          <path
            d={`M${p(22)} L${p(54)} L${p(54, 12)} L${p(22, 12)}`}
            className={cls}
            strokeWidth={1.8}
          />
          <path d={`M${p(44, 12)} L${p(32)}`} className={cls} strokeWidth={1.8} />
          <path
            d={`M${p(22, -9)} L${p(54, -9)} M${p(22, -4)} L${p(54, -4)} M${p(54, -13)} L${p(54)}`}
            className={cls}
            strokeWidth={1.5}
          />
        </g>
      );
    /*
     * Botão pulsador: um semicírculo fechado sobre a haste — a face plana
     * encosta na haste e a curva é a cabeça do botão.
     */
    case "botao":
    default:
      return (
        <g>
          {/* corpo centralizado; termina exatamente na linha inicial do semicírculo */}
          <rect {...rectAt(1, 27, 8)} className={soft} strokeWidth={1.8} />
          <path
            d={`M${p(28, -12)} L${p(28, 12)} A12 12 0 0 ${dir > 0 ? 0 : 1} ${p(28, -12)} Z`}
            className={soft}
            strokeWidth={1.8}
          />
        </g>
      );
  }
}

/** Símbolos técnicos pneumáticos inspirados no padrão didático ISO 1219 dos materiais de referência. */
export function ComponentGlyph({
  comp,
  stroke,
  actuated,
  actuatedRight = false,
  signal,
  pressurizedPorts,
  count = 0,
  sensors = [],
  technical = false,
}: GlyphProps) {
  const pressureUnit = usePressureUnit();
  const def = CATALOG[comp.type];
  const live = (port: string) => pressurizedPorts.has(`${comp.id}:${port}`);
  const activeBox = (active: boolean) =>
    active && !technical ? "fill-primary/15 stroke-primary" : "fill-background stroke-steel";

  switch (comp.type) {
    case "source":
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Fonte de ar comprimido"
        >
          <text x={8} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          {/* Fonte pneumática: somente o triângulo vazado, sem círculo/eixo. */}
          <path
            d="M18 25 L48 42 L18 59 Z"
            className="fill-background stroke-steel"
            strokeWidth={2}
          />
          <path
            d="M48 42 H82"
            className={live("P") ? "fill-none stroke-air" : baseLine}
            strokeWidth={2}
          />
          <text x={8} y={76} className="fill-air font-mono text-[10px] font-semibold">
            {formatPressure(comp.pressure ?? 0.6, pressureUnit)}
          </text>
        </svg>
      );

    case "compressor":
    case "variableCompressor": {
      const variable = comp.type === "variableCompressor";
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label={def.name}
        >
          <text x={4} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <circle
            cx={60}
            cy={52}
            r={34}
            className="fill-background stroke-steel"
            strokeWidth={1.8}
          />
          <path
            d="M60 19 L70 37 L50 37 Z"
            className="fill-background stroke-steel"
            strokeWidth={1.6}
          />
          <path
            d="M60 0 V18"
            className={live("P") ? "stroke-air" : "stroke-steel"}
            strokeWidth={1.8}
          />
          {/* eixo de acionamento e sentido de rotação */}
          <path d="M94 47 H116 M94 57 H116" className={baseLine} strokeWidth={1.6} />
          <FlowArrow d="M112 74 Q98 52 111 32" />
          {variable && <FlowArrow d="M28 85 L91 18" />}
        </svg>
      );
    }

    case "startupValve":
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label={def.name}
        >
          <text x={4} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <rect
            x={18}
            y={20}
            width={194}
            height={92}
            className="fill-none stroke-steel"
            strokeWidth={1.3}
            strokeDasharray="5 3"
          />
          <path
            d="M0 62 H36 M36 62 L54 44 L72 62 L54 80 Z M54 80 V106"
            className={baseLine}
            strokeWidth={1.6}
            fill="none"
          />
          <rect
            x={88}
            y={46}
            width={38}
            height={32}
            className="fill-background stroke-steel"
            strokeWidth={1.6}
          />
          <path d="M72 62 H88 M126 62 H148" className={baseLine} strokeWidth={1.8} />
          <circle
            cx={112}
            cy={29}
            r={14}
            className="fill-background stroke-steel"
            strokeWidth={1.5}
          />
          <path d="M112 29 L105 22 M112 43 V46 M97 29 H88" className={baseLine} strokeWidth={1.3} />
          <rect
            x={148}
            y={42}
            width={42}
            height={40}
            className="fill-background stroke-steel"
            strokeWidth={1.6}
          />
          <FlowArrow d="M153 62 L184 62" active={live("A")} />
          <path
            d="M190 62 H230 M169 42 V30 M162 30 H176 M169 82 V98 M162 98 H176"
            className={baseLine}
            strokeWidth={1.6}
          />
          <PortNumber x={2} y={54} value="1" />
          <PortNumber x={214} y={54} value="2" />
        </svg>
      );

    case "manifold":
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label={def.name}
        >
          <text x={4} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <rect
            x={28}
            y={22}
            width={136}
            height={86}
            className="fill-none stroke-steel"
            strokeWidth={1.5}
            strokeDasharray="5 3"
          />
          <path d="M0 65 H164 M48 42 H156 M48 88 H156" className={baseLine} strokeWidth={1.7} />
          <path
            d="M68 0 V42 M96 0 V42 M124 0 V42 M152 0 V42 M68 88 V130 M96 88 V130 M124 88 V130 M152 88 V130"
            className={baseLine}
            strokeWidth={1.5}
          />
          {[68, 96, 124, 152].map((x) => (
            <circle
              key={`t-${x}`}
              cx={x}
              cy={42}
              r={4}
              className="fill-background stroke-steel"
              strokeWidth={1.3}
            />
          ))}
          {[68, 96, 124, 152].map((x) => (
            <circle
              key={`b-${x}`}
              cx={x}
              cy={88}
              r={4}
              className="fill-background stroke-steel"
              strokeWidth={1.3}
            />
          ))}
        </svg>
      );

    case "valve32": {
      const y = 34;
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Válvula direcional 3/2 normalmente fechada"
        >
          <text x={72} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <rect
            x={72}
            y={y}
            width={52}
            height={54}
            className={activeBox(actuated)}
            strokeWidth={1.7}
          />
          <rect
            x={124}
            y={y}
            width={52}
            height={54}
            className={activeBox(!actuated)}
            strokeWidth={1.7}
          />
          {/* quadro acionado (deslocado -52): 1 -> 2 reto; a via 3 fica tampada */}
          <FlowArrow d="M84 84 L98 40" active={actuated && live("P")} />
          <Blocked x={114} y={84} />
          {/* quadro em repouso: 2 -> 3 reto; a via 1 fica tampada */}
          <FlowArrow d="M150 38 L166 82" active={!actuated && live("A")} />
          <Blocked x={136} y={84} />
          <path d="M150 0 V34 M136 88 V129 M166 88 V112" className={baseLine} strokeWidth={1.7} />
          <ActuationSymbol
            type={comp.actuation ?? "botao"}
            x={72}
            y={61}
            dir={-1}
            active={signal || actuated}
          />
          <ActuationSymbol type={comp.returnType ?? "mola"} x={176} y={61} dir={1} active={false} />
          {portsForComponent(comp)
            .filter((port) => port.kind === "control")
            .map((port) => (
              <PortNumber key={port.id} x={port.x} y={port.y - 10} value={port.label} />
            ))}
          <PortNumber x={150} y={8} value="2" />
          <PortNumber x={136} y={120} value="1" />
          <PortNumber x={166} y={104} value="3" />
        </svg>
      );
    }

    case "valve52": {
      const y = 34;
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Válvula direcional 5/2"
        >
          <text x={72} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <rect
            x={72}
            y={y}
            width={76}
            height={54}
            className={activeBox(actuated)}
            strokeWidth={1.7}
          />
          <rect
            x={148}
            y={y}
            width={76}
            height={54}
            className={activeBox(!actuated)}
            strokeWidth={1.7}
          />
          {/* quadro acionado (deslocado -76): 1 -> 4 e 2 -> 3; a via 5 fica tampada */}
          <FlowArrow d="M110 84 L90 40" active={actuated && live("P")} />
          <FlowArrow d="M134 38 L140 82" active={actuated && live("A")} />
          <Blocked x={82} y={84} />
          {/* quadro em repouso: 1 -> 2 e 4 -> 5; a via 3 fica tampada */}
          <FlowArrow d="M186 84 L210 40" active={!actuated && live("P")} />
          <FlowArrow d="M166 38 L158 82" active={!actuated && live("B")} />
          <Blocked x={216} y={84} />
          <path
            d="M166 0 V34 M210 0 V34 M158 88 V112 M186 88 V129 M216 88 V112"
            className={baseLine}
            strokeWidth={1.7}
          />
          <ActuationSymbol
            type={comp.actuation ?? "botao"}
            x={72}
            y={61}
            dir={-1}
            active={signal || actuated}
          />
          <ActuationSymbol type={comp.returnType ?? "mola"} x={224} y={61} dir={1} active={false} />
          {portsForComponent(comp)
            .filter((port) => port.kind === "control")
            .map((port) => (
              <PortNumber key={port.id} x={port.x} y={port.y - 10} value={port.label} />
            ))}
          <PortNumber x={166} y={8} value="4" />
          <PortNumber x={210} y={8} value="2" />
          <PortNumber x={158} y={104} value="5" />
          <PortNumber x={186} y={120} value="1" />
          <PortNumber x={216} y={104} value="3" />
        </svg>
      );
    }

    /*
     * Cilindros — ISO 1219 (Quadro 6 da apostila SENAI).
     *
     * Um único símbolo cobre todas as variantes, escolhidas no painel:
     *  - simples ação com retorno por mola (ar atrás, repouso recuado);
     *  - simples ação com avanço por mola (ar na frente, repouso avançado);
     *  - dupla ação, opcionalmente com haste passante;
     *  - amortecimento de fim de curso fixo ou regulável.
     *
     * A mola é o ziguezague que ocupa a câmara do lado contra o qual ela
     * empurra; o amortecimento é o retângulo estreito junto ao fundo, com a
     * seta diagonal quando é regulável.
     */
    case "cylinderSingle":
    case "cylinderDouble": {
      const bodyX = 20;
      const bodyY = 24;
      const bodyW = 168;
      const bodyH = 48;
      const single = comp.type === "cylinderSingle";
      const frontSpring = single && comp.springAction === "avancoMola";
      const throughRod = !single && comp.throughRod === true;
      const cushioning = comp.cushioning ?? "nenhum";
      const pistonX = bodyX + 20 + stroke * 104;
      const midY = bodyY + bodyH / 2;

      // sensores no mesmo ponto dividem uma marca
      const marks = [...new Set(sensors.map(sensorPosition))].map((position) => {
        const here = sensors.filter((sensor) => sensorPosition(sensor) === position);
        return {
          position,
          label: here.map((sensor) => sensor.label).join(" "),
          reached: !technical && here.some((sensor) => sensorReached(sensor, stroke)),
        };
      });

      /** ziguezague da mola entre dois x, preenchendo a câmara */
      const springPath = (from: number, to: number) => {
        const span = Math.max(0, to - from);
        const coils = 6;
        const step = span / (coils * 2);
        const top = bodyY + 6;
        const bottom = bodyY + bodyH - 6;
        let d = `M${from} ${midY}`;
        for (let i = 0; i < coils * 2; i += 1) {
          d += ` L${from + step * (i + 0.5)} ${i % 2 === 0 ? top : bottom}`;
        }
        return `${d} L${to} ${midY}`;
      };

      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label={`Cilindro de ${single ? "simples" : "dupla"} ação`}
        >
          {/* com sensores, o rótulo cede o lugar às marcas e vai para o lado da haste */}
          <text
            x={sensors.length ? 194 : 20}
            y={sensors.length ? 34 : 13}
            className="fill-foreground font-mono text-[10px] font-semibold"
          >
            {comp.label}
          </text>
          {marks.map(({ position, label, reached }) => {
            const x = bodyX + 20 + position * 104;
            return (
              <g key={position}>
                <path
                  d={`M${x} 12 V${bodyY}`}
                  className={reached ? "stroke-signal" : "stroke-steel"}
                  strokeWidth={reached ? 3 : 2}
                />
                <text
                  x={x}
                  y={9}
                  textAnchor="middle"
                  className={`font-mono text-[9px] font-semibold ${reached ? "fill-signal" : "fill-muted-foreground"}`}
                >
                  {label}
                </text>
              </g>
            );
          })}
          <rect
            x={bodyX}
            y={bodyY}
            width={bodyW}
            height={bodyH}
            className="fill-background stroke-steel"
            strokeWidth={2}
          />
          {!technical && !frontSpring && (
            <rect
              x={bodyX + 2}
              y={bodyY + 2}
              width={Math.max(0, pistonX - bodyX - 3)}
              height={bodyH - 4}
              className={live("A") ? "fill-air/30" : "fill-transparent"}
            />
          )}
          {!technical && (!single || frontSpring) && (
            <rect
              x={pistonX + 3}
              y={bodyY + 2}
              width={Math.max(0, bodyX + bodyW - pistonX - 5)}
              height={bodyH - 4}
              className={live(frontSpring ? "A" : "B") ? "fill-air/30" : "fill-transparent"}
            />
          )}
          {/* êmbolo */}
          <path
            d={`M${pistonX} ${bodyY} V${bodyY + bodyH}`}
            className="stroke-steel"
            strokeWidth={4}
          />
          {/* haste dianteira, sempre presente */}
          <path d={`M${pistonX + 2} ${midY} H232`} className="stroke-steel" strokeWidth={4} />
          {/* haste passante: sai também pelo fundo */}
          {throughRod && (
            <path d={`M0 ${midY} H${pistonX - 2}`} className="stroke-steel" strokeWidth={4} />
          )}
          {/* mola: à frente do êmbolo (avanço por mola) ou atrás (retorno) */}
          {single &&
            (frontSpring ? (
              <path
                d={springPath(bodyX + 2, pistonX - 2)}
                className={baseLine}
                strokeWidth={1.6}
                fill="none"
              />
            ) : (
              <path
                d={springPath(pistonX + 2, bodyX + bodyW - 2)}
                className={baseLine}
                strokeWidth={1.6}
                fill="none"
              />
            ))}
          {/* amortecimento de fim de curso */}
          {cushioning !== "nenhum" && (
            <>
              <rect
                x={bodyX + 6}
                y={bodyY + 8}
                width={14}
                height={bodyH - 16}
                className={baseLine}
                strokeWidth={1.4}
                fill="none"
              />
              {cushioning === "regulavel" && (
                <>
                  <path
                    d={`M${bodyX + 2} ${bodyY + bodyH - 4} L${bodyX + 26} ${bodyY + 4}`}
                    className={baseLine}
                    strokeWidth={1.5}
                  />
                  <path
                    d={`M${bodyX + 26} ${bodyY + 4} L${bodyX + 18} ${bodyY + 7} M${bodyX + 26} ${bodyY + 4} L${bodyX + 23} ${bodyY + 12}`}
                    className={baseLine}
                    strokeWidth={1.4}
                  />
                </>
              )}
            </>
          )}
          {/* entradas de ar */}
          <path
            d={`M${frontSpring ? 168 : 40} ${bodyY + bodyH} V100`}
            className={live("A") ? "fill-none stroke-air" : baseLine}
            strokeWidth={2}
          />
          {!single && (
            <path
              d={`M168 ${bodyY + bodyH} V100`}
              className={live("B") ? "fill-none stroke-air" : baseLine}
              strokeWidth={2}
            />
          )}
        </svg>
      );
    }

    /* Motor pneumático de um sentido: um triângulo na entrada, apontado para o centro. */
    case "rotaryMotor": {
      const a = live("A");
      const b = live("B");
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Motor pneumático com um sentido de rotação"
        >
          <text x={4} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <circle cx={66} cy={66} r={38} className={activeBox(a || b)} strokeWidth={2} />
          <path
            d="M56 29 L76 29 L66 46 Z"
            className={a || b ? "fill-air stroke-air" : "fill-background stroke-steel"}
            strokeWidth={1.4}
          />
          <path d="M66 0 V28 M66 104 V132" className={baseLine} strokeWidth={2} />
          <path d="M104 60 H130 M104 72 H130" className={baseLine} strokeWidth={1.7} />
          <path d="M112 82 Q132 66 112 50" className={baseLine} strokeWidth={1.6} fill="none" />
          <path
            d="M112 50 L122 49.7 M112 50 L117 58.4"
            className={baseLine}
            strokeWidth={1.5}
            transform="rotate(10 112 50)"
          />
          <PortNumber x={70} y={20} value="2" />
          <PortNumber x={70} y={124} value="4" />
        </svg>
      );
    }

    /* Motor pneumático reversível: um triângulo em cada via, apontado para o centro. */
    case "rotaryOscillator": {
      const a = live("A");
      const b = live("B");
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Motor pneumático reversível"
        >
          <text x={4} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <circle cx={66} cy={66} r={38} className={activeBox(a || b)} strokeWidth={2} />
          <path
            d="M56 29 L76 29 L66 46 Z"
            className={a ? "fill-air stroke-air" : "fill-background stroke-steel"}
            strokeWidth={1.4}
          />
          <path
            d="M56 103 L76 103 L66 86 Z"
            className={b ? "fill-air stroke-air" : "fill-background stroke-steel"}
            strokeWidth={1.4}
          />
          <path d="M66 0 V28 M66 104 V132" className={baseLine} strokeWidth={2} />
          <path d="M104 58 H130 M104 74 H130" className={baseLine} strokeWidth={1.7} />
          <path d="M112 84 Q134 66 112 48" className={baseLine} strokeWidth={1.6} fill="none" />
          <path
            d="M112 48 L122 47.7 M112 48 L117 56.4"
            className={baseLine}
            strokeWidth={1.5}
            transform="rotate(10 112 48)"
          />
          <path
            d="M112 84 L122 83.7 M112 84 L117 75.6"
            className={baseLine}
            strokeWidth={1.5}
            transform="rotate(-10 112 84)"
          />
          <PortNumber x={70} y={20} value="2" />
          <PortNumber x={70} y={124} value="4" />
        </svg>
      );
    }

    case "rotaryCylinder": {
      const a = live("A");
      const b = live("B");
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Cilindro pneumático rotativo"
        >
          <text x={4} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <path d="M58 20 A38 38 0 0 1 58 96 V20 Z" className={activeBox(a || b)} strokeWidth={2} />
          {/* entradas à esquerda; os triângulos ficam dentro do semicírculo */}
          <path d="M0 40 H58 M0 74 H58" className={baseLine} strokeWidth={2} />
          <path
            d="M58 35 L70 40 L58 45 Z M58 69 L70 74 L58 79 Z"
            className="fill-background stroke-steel"
            strokeWidth={1.5}
          />
          {/* duas linhas paralelas do eixo no centro */}
          <path d="M94 52 H126 M94 64 H126" className={baseLine} strokeWidth={2} />
          <PortNumber x={4} y={32} value="2" />
          <PortNumber x={4} y={66} value="4" />
        </svg>
      );
    }

    case "sensor":
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Válvula 3/2 de fim de curso por rolete"
        >
          <text x={28} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <rect
            x={28}
            y={36}
            width={34}
            height={38}
            className={activeBox(signal)}
            strokeWidth={1.5}
          />
          <rect
            x={62}
            y={36}
            width={34}
            height={38}
            className={activeBox(!signal)}
            strokeWidth={1.5}
          />
          {/* acionado (deslocado -36): 1 -> 2 reto; via 3 tampada */}
          <FlowArrow d="M34 70 L44 43" active={signal && live("P")} />
          <Blocked x={56} y={70} />
          {/* repouso: 2 -> 3 reto; via 1 tampada */}
          <FlowArrow d="M80 40 L92 68" active={!signal && live("A")} />
          <Blocked x={70} y={70} />
          <path d="M80 20 V36 M70 74 V102 M92 74 V92" className={baseLine} strokeWidth={1.6} />
          <path d="M86 104 H98 M88 100 H96 M90 96 H94" className={baseLine} strokeWidth={1.2} />
          <circle
            cx={10}
            cy={25}
            r={7}
            className={signal ? "fill-signal/20 stroke-signal" : "fill-background stroke-steel"}
            strokeWidth={1.5}
          />
          <path
            d="M15 30 L28 47"
            className={signal ? "stroke-signal" : "stroke-steel"}
            strokeWidth={2}
          />
          <Spring x={96} y={55} />
          <PortNumber x={80} y={24} value="2" />
          <PortNumber x={70} y={96} value="1" />
          <PortNumber x={92} y={86} value="3" />
        </svg>
      );

    /* Escape direto para a atmosfera, sem identificação numérica. */
    case "exhaust":
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Escape para a atmosfera"
        >
          <path
            d="M18 0 V18"
            className={live("R") ? "fill-none stroke-air" : baseLine}
            strokeWidth={2}
          />
          <path d="M8 18 L28 18 L18 35 Z" className={baseLine} strokeWidth={2} />
        </svg>
      );

    /* Silenciador com chicanas alternadas conforme a referência fornecida. */
    case "silencer":
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Silenciador pneumático"
        >
          <path d="M0 12 H10" className={baseLine} strokeWidth={1.2} />
          <rect
            x={10}
            y={4}
            width={24}
            height={16}
            className={activeBox(false)}
            strokeWidth={1.2}
          />
          <path d="M21 4 V10 M16 14 V20 M28 14 V20" className={baseLine} strokeWidth={1.05} />
          <path d="M34 6 L43 12 L34 18 Z" className={baseLine} strokeWidth={1.2} fill="none" />
        </svg>
      );

    /* Elementos lógicos: entradas laterais e saída A no topo. */
    case "valveOr":
    case "valveAnd": {
      const isOr = comp.type === "valveOr";
      const out = live("A");
      const p1 = live("P1");
      const p2 = live("P2");
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label={isOr ? "Elemento OU" : "Elemento E"}
        >
          <text x={4} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <rect x={20} y={34} width={80} height={44} className={activeBox(out)} strokeWidth={1.8} />
          <path d="M60 0 V34 M0 56 H20 M100 56 H120" className={baseLine} strokeWidth={2} />
          {isOr ? (
            <>
              {/* obturadores com as pontas apoiadas nas paredes externas */}
              <path d="M20 56 H100" className={baseLine} strokeWidth={1.5} />
              <path
                d="M37 44 L20 56 L37 68 M86 46 L100 56 L86 66"
                className={baseLine}
                strokeWidth={1.6}
                fill="none"
              />
              {/* obturador esquerdo aberto ao redor da esfera, com linhas tangentes */}
              <circle
                cx={30.3}
                cy={56}
                r={6}
                className="fill-background stroke-steel"
                strokeWidth={1.7}
              />
              <circle cx={60} cy={56} r={2.8} className="fill-steel stroke-steel" strokeWidth={0} />
            </>
          ) : (
            <>
              {/* Elemento E: êmbolo horizontal entre as duas entradas. */}
              <path
                d="M38 48 V64 M82 48 V64 M38 52 H82 M38 60 H82"
                className={baseLine}
                strokeWidth={1.7}
                fill="none"
              />
              <path
                d="M52 34 V48 M68 34 V48 M52 64 V78 M68 64 V78"
                className={baseLine}
                strokeWidth={1.3}
              />
            </>
          )}
          <PortNumber x={60} y={8} value="2" />
          <PortNumber x={4} y={48} value="1" />
          <PortNumber x={108} y={48} value="1" />
        </svg>
      );
    }

    /*
     * Temporizadora: 3/2 NF com retorno por mola e, no lugar do acionamento, a
     * caixa do tempo ajustável. O sinal na porta 12 inicia a contagem.
     */
    case "valveTimer": {
      const done = live("A");
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Válvula temporizadora"
        >
          <text x={4} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <path d="M0 61 H42" className={baseLine} strokeWidth={1.5} strokeDasharray="4 3" />
          <rect
            x={42}
            y={47}
            width={44}
            height={28}
            className="fill-background stroke-steel"
            strokeWidth={1.7}
          />
          <text x={47} y={66} className="fill-foreground font-mono text-[12px]">
            t
          </text>
          <FlowArrow d="M50 83 L72 39" />
          <path
            d="M72 47 L86 61 L72 75 Z"
            className="fill-background stroke-steel"
            strokeWidth={1.5}
          />
          <rect
            x={86}
            y={34}
            width={38}
            height={54}
            className={activeBox(done)}
            strokeWidth={1.7}
          />
          <rect
            x={124}
            y={34}
            width={38}
            height={54}
            className={activeBox(!done)}
            strokeWidth={1.7}
          />
          {/* quadro acionado (deslocado -38): 1 -> 2; quadro em repouso: 2 -> 3 */}
          <FlowArrow d="M94 84 L102 40" active={done && live("P")} />
          <Blocked x={114} y={84} />
          <FlowArrow d="M140 38 L152 82" active={!done && live("A")} />
          <Blocked x={132} y={84} />
          <path d="M140 0 V34 M132 88 V129 M152 88 V112" className={baseLine} strokeWidth={1.7} />
          <ActuationSymbol type="mola" x={162} y={61} dir={1} active={false} />
          <text x={42} y={98} className="fill-air font-mono text-[10px] font-semibold">
            {(comp.delay ?? 2).toLocaleString("pt-BR", { minimumFractionDigits: 1 })} s
          </text>
          <PortNumber x={140} y={8} value="2" />
          <PortNumber x={132} y={120} value="1" />
          <PortNumber x={152} y={104} value="3" />
          <PortNumber x={0} y={52} value="12" />
        </svg>
      );
    }

    /*
     * Retenção com mola: a esfera veda contra o assento cônico do lado da
     * entrada. O ar passa de 1 para 2 empurrando a esfera contra a mola.
     */
    case "checkValve": {
      const flowing = live("A");
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Válvula de retenção"
        >
          <text x={4} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <path
            d="M0 36 H40 M100 36 H120"
            className={flowing ? "fill-none stroke-air" : baseLine}
            strokeWidth={2}
          />
          <path d="M54 20 L40 36 L54 52" className={baseLine} strokeWidth={1.8} />
          <circle
            cx={52}
            cy={36}
            r={9}
            className={flowing ? "fill-air/30 stroke-air" : "fill-background stroke-steel"}
            strokeWidth={1.8}
          />
          <path
            d="M61 36 L65 24 L72 48 L79 24 L86 48 L93 24 L100 36"
            className={baseLine}
            strokeWidth={1.7}
          />
          <PortNumber x={4} y={28} value="1" />
          <PortNumber x={104} y={28} value="2" />
        </svg>
      );
    }

    /* Escape rápido: elemento seletor interno e silenciador na descarga 3. */
    case "quickExhaust": {
      const flowing = live("A");
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Válvula de escape rápido"
        >
          <text x={4} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <rect
            x={20}
            y={28}
            width={96}
            height={56}
            className={activeBox(flowing)}
            strokeWidth={1.8}
          />
          <path d="M0 56 H116 M68 0 V28" className={baseLine} strokeWidth={2} />
          {/* linha central contínua atrás da esfera e dos dois obturadores */}
          <path d="M20 56 H116" className={baseLine} strokeWidth={1.5} />
          <path
            d="M42 42 L20 56 L42 70 M92 42 L116 56 L92 70"
            className={baseLine}
            strokeWidth={1.8}
            fill="none"
          />
          <circle
            cx={33}
            cy={56}
            r={8}
            className="fill-background stroke-steel"
            strokeWidth={1.8}
          />
          <circle cx={68} cy={56} r={2.8} className="fill-steel stroke-steel" strokeWidth={0} />
          <path d="M68 28 V56" className={baseLine} strokeWidth={2} />
          {/* realimentação e silenciador encostado no corpo principal */}
          <path
            d="M68 26 L80 16 H131 V42"
            className={baseLine}
            strokeWidth={1.2}
            strokeDasharray="4 3"
            fill="none"
          />
          <rect
            x={116}
            y={42}
            width={30}
            height={28}
            className="fill-background stroke-steel"
            strokeWidth={1.5}
          />
          <path d="M131 42 V52 M124 60 V70 M138 60 V70" className={baseLine} strokeWidth={1.3} />
          <path d="M146 45 L159 56 L146 67 Z" className={baseLine} strokeWidth={1.5} fill="none" />
          <PortNumber x={2} y={48} value="1" />
          <PortNumber x={72} y={8} value="2" />
          <PortNumber x={122} y={82} value="3" />
        </svg>
      );
    }

    /* Reguladoras de fluxo conforme o Quadro de válvulas de fluxo. */
    case "throttle":
    case "throttleOneWay": {
      const oneWay = comp.type === "throttleOneWay";
      const flowing = live("A");
      const line = flowing ? "fill-none stroke-air" : baseLine;
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label={oneWay ? "Controle de fluxo unidirecional" : "Controle de fluxo bidirecional"}
        >
          <text x={4} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          {oneWay ? (
            <>
              {/* envoltória do conjunto, com a reguladora e a retenção em paralelo */}
              <rect
                x={16}
                y={20}
                width={100}
                height={72}
                className="fill-none stroke-steel"
                strokeWidth={1.3}
                strokeDasharray="9 3 2 3"
              />
              <path d="M0 48 H132" className={line} strokeWidth={2} />
              <path d="M34 48 V76 H98 V48" className={line} strokeWidth={1.7} />
              <circle cx={34} cy={48} r={3} className="fill-steel" />
              <circle cx={98} cy={48} r={3} className="fill-steel" />
              <path
                d="M50 38 Q66 48 82 38 M50 58 Q66 48 82 58"
                className={baseLine}
                strokeWidth={1.8}
              />
              <FlowArrow d="M59 63 L74 30" />
              {/* passagem livre de 2 para 1; de 1 para 2 a esfera veda no assento */}
              <path d="M66 66 L77 76 L66 86" className={baseLine} strokeWidth={1.7} />
              <circle
                cx={65}
                cy={76}
                r={7}
                className="fill-background stroke-steel"
                strokeWidth={1.7}
              />
            </>
          ) : (
            <>
              {/* estrangulador ajustável bidirecional: dois arcos e seta transversal */}
              <path d="M0 42 H120" className={line} strokeWidth={2} />
              <path
                d="M42 31 Q60 42 78 31 M42 53 Q60 42 78 53"
                className={baseLine}
                strokeWidth={1.8}
                fill="none"
              />
              <path
                d="M54 66 Q58 42 66 18 M66 18 L60 26 M66 18 L69 28"
                className={baseLine}
                strokeWidth={1.7}
                fill="none"
              />
            </>
          )}
          <PortNumber x={0} y={oneWay ? 40 : 34} value="1" />
          <PortNumber x={oneWay ? 118 : 104} y={oneWay ? 40 : 34} value="2" />
        </svg>
      );
    }

    /* 4/2 vias: dois quadros, quatro vias, escape único em 3. */
    case "valve42": {
      const y = 34;
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Válvula direcional 4/2"
        >
          <text x={100} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <rect
            x={100}
            y={y}
            width={76}
            height={54}
            className={activeBox(actuated)}
            strokeWidth={1.7}
          />
          <rect
            x={176}
            y={y}
            width={76}
            height={54}
            className={activeBox(!actuated)}
            strokeWidth={1.7}
          />
          {/* acionada: 1 -> 4 e 2 -> 3 */}
          <FlowArrow d="M114 84 L114 40" active={actuated && live("P")} />
          <FlowArrow d="M158 38 L158 82" active={actuated && live("A")} />
          {/* repouso: 1 -> 2 e 4 -> 3 */}
          <FlowArrow d="M190 84 L234 40" active={!actuated && live("P")} />
          <FlowArrow d="M190 38 L234 82" active={!actuated && live("B")} />
          <path
            d="M190 0 V34 M234 0 V34 M190 88 V129 M234 88 V112"
            className={baseLine}
            strokeWidth={1.7}
          />
          <ActuationSymbol
            type={comp.actuation ?? "botao"}
            x={100}
            y={61}
            dir={-1}
            active={signal || actuated}
          />
          <ActuationSymbol type={comp.returnType ?? "mola"} x={252} y={61} dir={1} active={false} />
          {portsForComponent(comp)
            .filter((port) => port.kind === "control")
            .map((port) => (
              <PortNumber key={port.id} x={port.x} y={port.y - 10} value={port.label} />
            ))}
          <PortNumber x={190} y={8} value="4" />
          <PortNumber x={234} y={8} value="2" />
          <PortNumber x={190} y={120} value="1" />
          <PortNumber x={234} y={104} value="3" />
        </svg>
      );
    }

    /* 5/3 centro fechado: o quadro central bloqueia todas as vias. */
    case "valve53": {
      const y = 34;
      const centered = !actuated && !actuatedRight;
      const commandY = VALVE_COMMANDS.valve53.y;
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Válvula direcional 5/3 com centro fechado"
        >
          <text x={110} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <rect
            x={110}
            y={y}
            width={76}
            height={54}
            className={activeBox(actuated)}
            strokeWidth={1.7}
          />
          <rect
            x={186}
            y={y}
            width={76}
            height={54}
            className={activeBox(centered)}
            strokeWidth={1.7}
          />
          <rect
            x={262}
            y={y}
            width={76}
            height={54}
            className={activeBox(actuatedRight)}
            strokeWidth={1.7}
          />
          {/* quadro esquerdo: 1 -> 4 e 2 -> 3 */}
          <FlowArrow d="M152 84 L132 40" active={actuated && live("P")} />
          <FlowArrow d="M176 38 L176 82" active={actuated && live("A")} />
          <Blocked x={124} y={84} />
          {/* centro fechado: todas as vias tampadas */}
          <Blocked x={200} y={84} />
          <Blocked x={228} y={84} />
          <Blocked x={252} y={84} />
          <Blocked x={208} y={34} up={false} />
          <Blocked x={252} y={34} up={false} />
          {/* quadro direito: 1 -> 2 e 4 -> 5 */}
          <FlowArrow d="M304 84 L328 40" active={actuatedRight && live("P")} />
          <FlowArrow d="M284 38 L276 82" active={actuatedRight && live("B")} />
          <Blocked x={328} y={84} />
          <path
            d="M208 0 V34 M252 0 V34 M200 88 V112 M228 88 V129 M258 88 V112"
            className={baseLine}
            strokeWidth={1.7}
          />
          {/* molas de centragem sempre presentes; os comandos ficam abaixo delas */}
          <ActuationSymbol type="centragemMolas" x={110} y={46} dir={-1} active={false} />
          <ActuationSymbol type="centragemMolas" x={338} y={46} dir={1} active={false} />
          {!isSpring(comp.actuation) && (
            <ActuationSymbol
              type={comp.actuation ?? "pilotoSimples"}
              x={110}
              y={commandY}
              dir={-1}
              active={actuated}
            />
          )}
          {!isSpring(comp.returnType) && (
            <ActuationSymbol
              type={comp.returnType ?? "pilotoSimples"}
              x={338}
              y={commandY}
              dir={1}
              active={actuatedRight}
            />
          )}
          {portsForComponent(comp)
            .filter((port) => port.kind === "control")
            .map((port) => (
              <PortNumber key={port.id} x={port.x} y={port.y - 10} value={port.label} />
            ))}
          <PortNumber x={208} y={8} value="4" />
          <PortNumber x={252} y={8} value="2" />
          <PortNumber x={200} y={104} value="5" />
          <PortNumber x={228} y={120} value="1" />
          <PortNumber x={258} y={104} value="3" />
        </svg>
      );
    }

    /* Contador pneumático: mostrador de cinco dígitos, portas Z, Y, P e A. */
    case "counter": {
      const reached = live("A");
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Contador pneumático"
        >
          <text x={4} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <rect
            x={20}
            y={22}
            width={128}
            height={76}
            className={activeBox(reached)}
            strokeWidth={1.8}
          />
          <rect
            x={38}
            y={36}
            width={92}
            height={26}
            className="fill-background stroke-steel"
            strokeWidth={1.4}
          />
          <text
            x={84}
            y={55}
            textAnchor="middle"
            className="fill-air font-mono text-[13px] font-semibold"
          >
            {String(Math.min(99999, Math.max(0, Math.round(count)))).padStart(5, "0")}
          </text>
          <text
            x={84}
            y={82}
            textAnchor="middle"
            className="fill-muted-foreground font-mono text-[9px]"
          >
            pré {comp.preset ?? 1}
          </text>
          <path d="M0 40 H20" className={baseLine} strokeWidth={1.7} />
          <path d="M0 86 H20" className={baseLine} strokeWidth={1.7} />
          <path
            d="M148 40 H168"
            className={reached ? "fill-none stroke-air" : baseLine}
            strokeWidth={1.7}
          />
          <path d="M84 98 V120" className={baseLine} strokeWidth={1.7} />
          <PortNumber x={0} y={32} value="12" />
          <PortNumber x={0} y={78} value="10" />
          <PortNumber x={150} y={32} value="2" />
          <PortNumber x={86} y={112} value="1" />
        </svg>
      );
    }

    /*
     * Unidade de preparação COMPLETA — Quadro 5 da apostila.
     *
     * Envoltória tracejada contendo, da esquerda para a direita:
     *   - filtro com dreno: losango com linha tracejada vertical e a seta do
     *     dreno apontando para baixo;
     *   - reguladora de pressão: corpo com a seta no sentido do fluxo, a mola
     *     em cima e a realimentação tracejada embaixo;
     *   - manômetro: círculo com ponteiro, derivado da linha;
     *   - lubrificador: losango com a gota no topo.
     * A linha de fluxo entra pela esquerda e sai pela direita.
     */
    case "conservationUnit": {
      const flowing = live("A");
      const diamond = (cx: number, cy: number) =>
        `M${cx} ${cy - 18} L${cx + 20} ${cy} L${cx} ${cy + 18} L${cx - 20} ${cy} Z`;
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Unidade de preparação completa: filtro, regulador, manômetro e lubrificador"
        >
          <text x={4} y={9} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>

          {/* envoltória tracejada da unidade */}
          <rect
            x={10}
            y={14}
            width={208}
            height={94}
            className="fill-none stroke-steel"
            strokeWidth={1}
            strokeDasharray="5 4"
          />

          {/* linha de fluxo atravessando a unidade */}
          <path
            d="M0 52 H228"
            className={flowing ? "fill-none stroke-air" : baseLine}
            strokeWidth={2}
          />

          {/* filtro com dreno */}
          <path d={diamond(46, 52)} className="fill-background stroke-steel" strokeWidth={1.6} />
          <path d="M46 34 V70" className={baseLine} strokeWidth={1.2} strokeDasharray="3 3" />
          <path d="M46 70 V88" className={baseLine} strokeWidth={1.3} />
          <path d="M41 81 L46 90 L51 81" className={baseLine} strokeWidth={1.3} fill="none" />

          {/* reguladora de pressão */}
          <rect
            x={96}
            y={38}
            width={30}
            height={28}
            className="fill-background stroke-steel"
            strokeWidth={1.6}
          />
          <FlowArrow d="M96 52 H122" active={flowing} />
          <path
            d="M104 38 L98 34 L110 31 L98 28 L110 25 L104 22"
            className={baseLine}
            strokeWidth={1.3}
          />
          <path
            d="M111 66 V80 H136 V52"
            className={baseLine}
            strokeWidth={1.2}
            strokeDasharray="4 3"
          />

          {/* manômetro derivado da linha */}
          <path d="M154 52 V34" className={baseLine} strokeWidth={1.2} />
          <circle
            cx={154}
            cy={26}
            r={8}
            className="fill-background stroke-steel"
            strokeWidth={1.4}
          />
          <path d="M154 26 L159 21" className={baseLine} strokeWidth={1.2} />

          {/* lubrificador */}
          <path d={diamond(190, 52)} className="fill-background stroke-steel" strokeWidth={1.6} />
          <path d="M190 34 V41" className={baseLine} strokeWidth={1.4} />

          <PortNumber x={2} y={44} value="1" />
          <PortNumber x={212} y={44} value="2" />
        </svg>
      );
    }

    /* Unidade de preparação simplificada — Quadro 5, figura da direita. */
    case "lubrifil": {
      const flowing = live("A");
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Unidade de preparação simplificada"
        >
          <text x={4} y={13} className="fill-foreground font-mono text-[10px] font-semibold">
            {comp.label}
          </text>
          <path
            d="M0 52 H120"
            className={flowing ? "fill-none stroke-air" : baseLine}
            strokeWidth={2}
          />
          <rect
            x={14}
            y={32}
            width={92}
            height={40}
            className={activeBox(flowing)}
            strokeWidth={1.8}
          />
          {/* filtro com dreno, a poucos milímetros da parede esquerda */}
          <path d="M22 32 V72" className={baseLine} strokeWidth={1.3} strokeDasharray="4 3" />
          <path d="M22 76 V86" className={baseLine} strokeWidth={1.3} />
          <path d="M17 84 L27 84 L22 93 Z" className="fill-steel" />
          {/* manômetro centralizado; seta atravessa o diâmetro interno */}
          <circle
            cx={60}
            cy={52}
            r={12}
            className="fill-background stroke-steel"
            strokeWidth={1.5}
          />
          <path d="M52 60 L68 44" className={baseLine} strokeWidth={1.4} />
          <path d="M68 44 L63 45 M68 44 L67 49" className={baseLine} strokeWidth={1.3} />
          <PortNumber x={2} y={44} value="1" />
          <PortNumber x={104} y={44} value="2" />
        </svg>
      );
    }

    case "junction":
      return (
        <svg
          width={def.width}
          height={def.height}
          viewBox={`0 0 ${def.width} ${def.height}`}
          aria-label="Emenda"
        >
          <circle cx={6} cy={6} r={5} className={live("P") ? "fill-air" : "fill-steel"} />
        </svg>
      );

    default:
      return null;
  }
}
