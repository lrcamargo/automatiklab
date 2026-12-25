import type {
  ActuationType,
  Circuit,
  ComponentDef,
  ComponentType,
  PlacedComponent,
  PortDef,
} from "./types";

const pneumaticPort = (
  id: string,
  label: string,
  x: number,
  y: number,
  kind: PortDef["kind"],
): PortDef => ({ id, label, x, y, kind, domain: "pneumatic" });

export const CATALOG: Record<ComponentType, ComponentDef> = {
  source: {
    type: "source",
    name: "Alimentação de ar comprimido",
    description:
      "Fornece o ar comprimido necessário e incorpora controle de pressão ajustável para entregar a pressão de operação desejada.",
    family: "alimentacao",
    width: 82,
    height: 82,
    ports: [pneumaticPort("P", "", 82, 42, "supply")],
  },
  compressor: {
    type: "compressor",
    name: "Compressor de ar",
    description:
      "Fornece o ar comprimido necessário ao circuito e limita a pressão ao valor de operação configurado.",
    family: "alimentacao",
    width: 120,
    height: 110,
    ports: [pneumaticPort("P", "", 60, 0, "supply")],
  },
  variableCompressor: {
    type: "variableCompressor",
    name: "Compressor de ar ajustável",
    description:
      "Fornece ar comprimido com pressão limitada e permite ajustar também a vazão máxima em operação e na simulação.",
    family: "alimentacao",
    width: 120,
    height: 110,
    ports: [pneumaticPort("P", "", 60, 0, "supply")],
  },
  startupValve: {
    type: "startupValve",
    name: "Válvula de partida com filtro e regulador",
    description:
      "Filtra água e impurezas, regula a pressão e permite pressurizar ou exaurir todo o comando por uma válvula liga/desliga.",
    family: "alimentacao",
    width: 230,
    height: 130,
    ports: [pneumaticPort("P", "1", 0, 62, "supply"), pneumaticPort("A", "2", 230, 62, "work")],
  },
  manifold: {
    type: "manifold",
    name: "Bloco distribuidor",
    description: "Distribui uma alimentação comum de ar comprimido para oito conexões individuais.",
    family: "alimentacao",
    width: 180,
    height: 130,
    ports: [
      pneumaticPort("P", "1", 0, 65, "supply"),
      ...Array.from({ length: 4 }, (_, index) =>
        pneumaticPort(`A${index + 1}`, `${index + 1}`, 68 + index * 28, 0, "work"),
      ),
      ...Array.from({ length: 4 }, (_, index) =>
        pneumaticPort(`A${index + 5}`, `${index + 5}`, 68 + index * 28, 130, "work"),
      ),
    ],
  },
  valve32: {
    type: "valve32",
    name: "Válvula direcional 3/2",
    description:
      "Três vias e duas posições. Em repouso conecta o trabalho ao escape; acionada, liga a alimentação ao trabalho.",
    family: "comando",
    width: 240,
    height: 129,
    ports: [
      pneumaticPort("A", "2", 150, 0, "work"),
      pneumaticPort("P", "1", 136, 129, "supply"),
      pneumaticPort("R", "3", 166, 112, "exhaust"),
    ],
  },
  valve52: {
    type: "valve52",
    name: "Válvula direcional 5/2",
    description:
      "Cinco vias e duas posições. Alterna a pressão entre as duas câmaras de um cilindro de dupla ação.",
    family: "comando",
    width: 288,
    height: 129,
    ports: [
      // como no material do SENAI: 4 | 2 em cima, 5 | 1 | 3 embaixo
      pneumaticPort("B", "4", 166, 0, "work"),
      pneumaticPort("A", "2", 210, 0, "work"),
      pneumaticPort("R2", "5", 158, 112, "exhaust"),
      pneumaticPort("P", "1", 186, 129, "supply"),
      pneumaticPort("R1", "3", 216, 112, "exhaust"),
    ],
  },
  valve42: {
    type: "valve42",
    name: "Válvula direcional 4/2",
    description:
      "Quatro vias e duas posições. Comanda cilindro de dupla ação sem parada intermediária, com escape único.",
    family: "comando",
    width: 312,
    height: 129,
    ports: [
      // 4 | 2 em cima, 1 | 3 embaixo
      pneumaticPort("B", "4", 190, 0, "work"),
      pneumaticPort("A", "2", 234, 0, "work"),
      pneumaticPort("P", "1", 190, 129, "supply"),
      pneumaticPort("R", "3", 234, 112, "exhaust"),
    ],
  },
  valve53: {
    type: "valve53",
    name: "Válvula direcional 5/3 (centro fechado)",
    description:
      "Cinco vias e três posições. No centro todas as vias ficam bloqueadas, permitindo parada intermediária do cilindro.",
    family: "comando",
    width: 398,
    height: 129,
    ports: [
      // 4 | 2 em cima, 5 | 1 | 3 embaixo
      pneumaticPort("B", "4", 208, 0, "work"),
      pneumaticPort("A", "2", 252, 0, "work"),
      pneumaticPort("R2", "5", 200, 112, "exhaust"),
      pneumaticPort("P", "1", 228, 129, "supply"),
      pneumaticPort("R1", "3", 258, 112, "exhaust"),
    ],
  },
  counter: {
    type: "counter",
    name: "Contador pneumático",
    description:
      "Conta pulsos na porta 12 e emite sinal em 2 ao atingir o valor pré-ajustado. A porta 10 zera a contagem.",
    family: "sinal",
    width: 168,
    height: 120,
    ports: [
      pneumaticPort("A", "2", 168, 40, "work"),
      pneumaticPort("Z", "12", 0, 40, "control"),
      pneumaticPort("Y", "10", 0, 86, "control"),
      pneumaticPort("P", "1", 84, 120, "supply"),
    ],
  },
  lubrifil: {
    type: "lubrifil",
    name: "Unidade de preparação (simplificada)",
    description:
      "Representação compacta do conjunto de filtro com dreno, regulador com manômetro e lubrificador.",
    family: "alimentacao",
    width: 120,
    height: 108,
    ports: [pneumaticPort("P", "1", 0, 52, "supply"), pneumaticPort("A", "2", 120, 52, "work")],
  },
  conservationUnit: {
    type: "conservationUnit",
    name: "Unidade de preparação (completa)",
    description:
      "Filtro com dreno, válvula reguladora de pressão, manômetro e lubrificador, que preparam o ar antes do circuito.",
    family: "alimentacao",
    width: 228,
    height: 120,
    ports: [pneumaticPort("P", "1", 0, 52, "supply"), pneumaticPort("A", "2", 228, 52, "work")],
  },
  cylinderSingle: {
    type: "cylinderSingle",
    name: "Cilindro de simples ação",
    description:
      "Avança com ar na câmara traseira e retorna por mola quando a linha é despressurizada.",
    family: "atuacao",
    width: 242,
    height: 100,
    ports: [pneumaticPort("A", "traseira", 40, 100, "work")],
  },
  cylinderDouble: {
    type: "cylinderDouble",
    name: "Cilindro de dupla ação",
    description: "Avança e recua por ar comprimido, com pressão alternada entre as duas câmaras.",
    family: "atuacao",
    width: 242,
    height: 100,
    ports: [
      pneumaticPort("A", "traseira", 40, 100, "work"),
      pneumaticPort("B", "dianteira", 168, 100, "work"),
    ],
  },
  rotaryMotor: {
    type: "rotaryMotor",
    name: "Motor pneumático",
    description: "Motor pneumático com apenas um sentido de rotação.",
    family: "atuacao",
    width: 132,
    height: 132,
    ports: [pneumaticPort("A", "2", 66, 0, "work"), pneumaticPort("B", "4", 66, 132, "work")],
  },
  rotaryOscillator: {
    type: "rotaryOscillator",
    name: "Motor pneumático reversível",
    description: "Motor pneumático com dois sentidos de rotação, conforme a entrada pressurizada.",
    family: "atuacao",
    width: 132,
    height: 132,
    ports: [pneumaticPort("A", "2", 66, 0, "work"), pneumaticPort("B", "4", 66, 132, "work")],
  },
  rotaryCylinder: {
    type: "rotaryCylinder",
    name: "Cilindro pneumático rotativo",
    description:
      "Atuador pneumático de movimento angular limitado, comandado alternadamente pelas portas 2 e 4.",
    family: "atuacao",
    width: 156,
    height: 108,
    ports: [pneumaticPort("A", "2", 0, 40, "work"), pneumaticPort("B", "4", 0, 74, "work")],
  },
  sensor: {
    type: "sensor",
    name: "Fim de curso (válvula 3/2 com rolete)",
    description:
      "Válvula 3/2 com rolete, acionada sozinha pelo cilindro. No painel do cilindro, escolha o sensor e o ponto do curso em que ele envia sinal pela porta 2.",
    family: "comando",
    width: 148,
    height: 110,
    ports: [
      pneumaticPort("A", "2", 80, 20, "work"),
      pneumaticPort("P", "1", 70, 102, "supply"),
      pneumaticPort("R", "3", 92, 92, "exhaust"),
    ],
  },
  exhaust: {
    type: "exhaust",
    name: "Escape para a atmosfera",
    description: "Descarrega o ar da linha diretamente para a atmosfera.",
    family: "fluxo",
    // bem menor que os demais componentes: é só o triângulo de exaustão
    width: 36,
    height: 42,
    ports: [pneumaticPort("R", "", 18, 0, "exhaust")],
  },
  silencer: {
    type: "silencer",
    name: "Silenciador pneumático",
    description:
      "Reduz o ruído da descarga de ar por meio de chicanas internas, sem impedir a exaustão para a atmosfera.",
    family: "fluxo",
    width: 44,
    height: 24,
    ports: [pneumaticPort("R", "", 0, 12, "exhaust")],
  },
  valveOr: {
    type: "valveOr",
    name: "Elemento OU (válvula alternadora)",
    description:
      "Recebe sinais nas duas entradas 1 e envia o de maior pressão para 2. Só falta sinal em 2 quando as duas entradas estão despressurizadas.",
    family: "sinal",
    width: 120,
    height: 110,
    ports: [
      pneumaticPort("A", "2", 60, 0, "work"),
      pneumaticPort("P1", "1", 0, 56, "supply"),
      pneumaticPort("P2", "1", 120, 56, "supply"),
    ],
  },
  valveAnd: {
    type: "valveAnd",
    name: "Elemento E (válvula de simultaneidade)",
    description:
      "Só envia sinal para 2 quando as duas entradas 1 estão pressurizadas ao mesmo tempo. Usada em comando bimanual de segurança.",
    family: "sinal",
    width: 120,
    height: 110,
    ports: [
      pneumaticPort("A", "2", 60, 0, "work"),
      pneumaticPort("P1", "1", 0, 56, "supply"),
      pneumaticPort("P2", "1", 120, 56, "supply"),
    ],
  },
  valveTimer: {
    type: "valveTimer",
    name: "Válvula temporizadora",
    description:
      "Retarda o sinal pneumático: a saída 2 só é liberada depois do tempo ajustado com sinal presente em 12.",
    family: "sinal",
    width: 212,
    height: 129,
    ports: [
      pneumaticPort("A", "2", 140, 0, "work"),
      pneumaticPort("Z", "12", 0, 61, "control"),
      pneumaticPort("P", "1", 132, 129, "supply"),
      pneumaticPort("R", "3", 152, 112, "exhaust"),
    ],
  },
  checkValve: {
    type: "checkValve",
    name: "Válvula de retenção",
    description: "Permite a passagem do ar em um sentido e bloqueia o sentido contrário.",
    family: "fluxo",
    width: 120,
    height: 72,
    ports: [pneumaticPort("P", "1", 0, 36, "supply"), pneumaticPort("A", "2", 120, 36, "work")],
  },
  quickExhaust: {
    type: "quickExhaust",
    name: "Válvula de escape rápido",
    description:
      "Descarrega a câmara do cilindro direto para a atmosfera pela via 3, acelerando o movimento.",
    family: "fluxo",
    width: 160,
    height: 100,
    ports: [
      pneumaticPort("P", "1", 0, 56, "supply"),
      pneumaticPort("A", "2", 68, 0, "work"),
      pneumaticPort("R", "3", 160, 56, "exhaust"),
    ],
  },
  throttleOneWay: {
    type: "throttleOneWay",
    name: "Controle de fluxo unidirecional",
    description:
      "Estrangula o ar em um sentido e libera passagem plena no outro, pela retenção em paralelo. Controla a velocidade do cilindro.",
    family: "fluxo",
    width: 132,
    height: 96,
    ports: [pneumaticPort("P", "1", 0, 48, "supply"), pneumaticPort("A", "2", 132, 48, "work")],
  },
  throttle: {
    type: "throttle",
    name: "Controle de fluxo bidirecional",
    description: "Estrangula a passagem nos dois sentidos, com ajuste único de abertura.",
    family: "fluxo",
    width: 120,
    height: 84,
    ports: [pneumaticPort("P", "1", 0, 42, "supply"), pneumaticPort("A", "2", 120, 42, "work")],
  },
  junction: {
    type: "junction",
    name: "Emenda",
    description: "União de três ou mais mangueiras em um ponto da linha.",
    family: "fluxo",
    width: 12,
    height: 12,
    ports: [pneumaticPort("P", "de emenda", 6, 6, "work")],
  },
};

const PNEUMATIC_PILOTS = new Set<ActuationType>([
  "pilotoSimples",
  "pilotoDuplo",
  "servoPilotoSimples",
  "servoPilotoDuplo",
]);

export const hasPneumaticPilot = (type: ActuationType | undefined) =>
  type !== undefined && PNEUMATIC_PILOTS.has(type);

export const isSpring = (type: ActuationType | undefined) =>
  type === "mola" || type === "centragemMolas";

/** Válvula de duas posições sem mola: guarda a última posição comandada. */
export const hasMemory = (
  component: Pick<PlacedComponent, "type" | "actuation" | "returnType">,
): boolean =>
  isDirectionalValve(component.type) &&
  component.type !== "valve53" &&
  !isSpring(component.actuation) &&
  !isSpring(component.returnType);

/** Comando que a pessoa aciona clicando na válvula. */
export const isDirectCommand = (type: ActuationType | undefined) =>
  type !== undefined &&
  !isSpring(type) &&
  !hasPneumaticPilot(type) &&
  !type.toLowerCase().includes("solenoide");

/*
 * Distância da porta de piloto até a borda da caixa.
 *
 * O piloto simples e o duplo desenham um único triângulo por lado (a dupla
 * pilotagem vem de haver piloto nos dois lados, não de dois triângulos
 * empilhados), então ocupam a mesma largura. O servo-piloto desenha o
 * pré-comando em série e por isso precisa de mais espaço.
 */
const pilotOffset = (type: ActuationType | undefined) => {
  switch (type) {
    case "servoPilotoSimples":
    case "servoPilotoDuplo":
      return 56;
    default:
      return 24;
  }
};

export type DirectionalValve = "valve32" | "valve42" | "valve52" | "valve53";

/** Onde os comandos encostam no corpo da válvula: paredes laterais e altura. */
export const VALVE_COMMANDS: Record<DirectionalValve, { left: number; right: number; y: number }> =
  {
    valve32: { left: 72, right: 176, y: 61 },
    valve42: { left: 100, right: 252, y: 61 },
    valve52: { left: 72, right: 224, y: 61 },
    // na 5/3 as molas de centragem ficam em cima e os comandos embaixo
    valve53: { left: 110, right: 338, y: 76 },
  };

export function isDirectionalValve(type: ComponentType): type is DirectionalValve {
  return type in VALVE_COMMANDS;
}

/**
 * Número do piloto de cada lado. O sinal em 12 liga 1 a 2 e o sinal em 14 liga
 * 1 a 4. Nas válvulas com porta 4, o 14 fica à esquerda, como no material do
 * SENAI. Na 3/2 o 12 aciona e o 14 faz o retorno.
 */
export function pilotPorts(type: DirectionalValve): { left: "12" | "14"; right: "12" | "14" } {
  return type === "valve32" ? { left: "12", right: "14" } : { left: "14", right: "12" };
}

export function componentSize(comp: PlacedComponent) {
  const def = CATALOG[comp.type];
  const quarterTurn = comp.orientation === 90 || comp.orientation === 270;
  return {
    width: quarterTurn ? def.height : def.width,
    height: quarterTurn ? def.width : def.height,
  };
}

/**
 * Lugar para um componente inserido por clique: a primeira posição livre a
 * partir do canto da bancada, para um não nascer em cima do outro.
 */
export function freePosition(circuit: Circuit, type: ComponentType): { x: number; y: number } {
  const { width, height } = CATALOG[type];
  const gap = 24;
  const overlaps = (x: number, y: number) =>
    circuit.components.some((other) => {
      const size = componentSize(other);
      return (
        x < other.x + size.width + gap &&
        other.x < x + width + gap &&
        y < other.y + size.height + gap &&
        other.y < y + height + gap
      );
    });
  for (let y = 96; ; y += 48) {
    for (let x = 96; x <= 720; x += 48) {
      if (!overlaps(x, y)) return { x, y };
    }
  }
}

/** Transformação CSS aplicada ao glifo original dentro da caixa transformada. */
export function componentTransform(comp: PlacedComponent): string {
  const { width, height } = CATALOG[comp.type];
  switch (comp.orientation ?? 0) {
    case 90:
      return `translate(${height}px, 0) rotate(90deg)`;
    case 180:
      return `translate(${width}px, ${height}px) rotate(180deg)`;
    case 270:
      return `translate(0, ${width}px) rotate(270deg)`;
    default:
      return "none";
  }
}

/** Lado para o qual a porta aponta, antes de girar ou espelhar o componente. */
const portSide = (comp: PlacedComponent, port: PortDef): [-1 | 0 | 1, -1 | 0 | 1] => {
  const { width, height } = CATALOG[comp.type];
  if (comp.type === "junction") return [0, 0];
  const sideways =
    port.kind === "control" || Math.min(port.x, width - port.x) < Math.min(port.y, height - port.y);
  if (sideways) return [port.x < width / 2 ? -1 : 1, 0];
  return [0, port.y < height / 2 ? -1 : 1];
};

const opposite = (side: -1 | 0 | 1) => (side === 0 ? 0 : side === 1 ? -1 : 1);

const transformPort = (comp: PlacedComponent, port: PortDef): PortDef => {
  const def = CATALOG[comp.type];
  let [dx, dy] = portSide(comp, port);
  if (comp.mirroredX) dx = opposite(dx);
  if (comp.mirroredY) dy = opposite(dy);
  let x = comp.mirroredX ? def.width - port.x : port.x;
  let y = comp.mirroredY ? def.height - port.y : port.y;
  switch (comp.orientation ?? 0) {
    case 90:
      [x, y] = [def.height - y, x];
      [dx, dy] = [opposite(dy), dx];
      break;
    case 180:
      [x, y] = [def.width - x, def.height - y];
      [dx, dy] = [opposite(dx), opposite(dy)];
      break;
    case 270:
      [x, y] = [y, def.width - x];
      [dx, dy] = [dy, opposite(dx)];
      break;
  }
  return { ...port, x, y, dx, dy };
};

/** Retorna portas visíveis já espelhadas/rotacionadas. */
export function portsForComponent(comp: PlacedComponent): PortDef[] {
  const ports = [...CATALOG[comp.type].ports];
  if (isDirectionalValve(comp.type)) {
    const { left, right, y } = VALVE_COMMANDS[comp.type];
    const pilots = pilotPorts(comp.type);
    if (hasPneumaticPilot(comp.actuation)) {
      const x = left - pilotOffset(comp.actuation);
      ports.push(pneumaticPort(pilots.left, pilots.left, x, y, "control"));
    }
    if (hasPneumaticPilot(comp.returnType)) {
      const x = right + pilotOffset(comp.returnType);
      ports.push(pneumaticPort(pilots.right, pilots.right, x, y, "control"));
    }
  }
  if (comp.type === "cylinderSingle" && comp.springAction === "avancoMola") {
    // com avanço por mola, o ar entra pela frente (Quadro 6 do SENAI)
    return [pneumaticPort("A", "dianteira", 168, 100, "work")].map((port) =>
      transformPort(comp, port),
    );
  }
  return ports.map((port) => transformPort(comp, port));
}

export const FAMILIES: { id: ComponentDef["family"]; label: string }[] = [
  { id: "alimentacao", label: "Elementos de alimentação" },
  { id: "comando", label: "Válvulas direcionais" },
  { id: "atuacao", label: "Atuadores" },
  { id: "fluxo", label: "Controle de fluxo e escape" },
  { id: "sinal", label: "Lógica e temporização" },
];

/** Componentes do menu e da Biblioteca. A emenda nasce na própria mangueira. */
export const CATALOG_LIST = Object.values(CATALOG).filter(
  (component) => component.type !== "junction",
);

/**
 * Aparência inicial de um item do menu. O fim de curso é uma válvula 3/2 com
 * rolete; o antigo componente próprio só existe em projetos salvos.
 */
export function initialVariant(
  type: ComponentType,
): Pick<PlacedComponent, "type" | "actuation" | "returnType" | "sensorPosition"> {
  switch (type) {
    case "sensor":
      return { type: "valve32", actuation: "rolete", returnType: "mola", sensorPosition: 1 };
    case "valve32":
    case "valve42":
    case "valve52":
      return { type, actuation: "botao", returnType: "mola" };
    case "valve53":
      return { type, actuation: "pilotoSimples", returnType: "pilotoSimples" };
    default:
      return { type };
  }
}
