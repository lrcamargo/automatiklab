import type { ActuationType, ComponentDef, ComponentType, PlacedComponent, PortDef } from "./types";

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
    short: "Alimentação",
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
    short: "Compressor",
    description:
      "Fornece o ar comprimido necessário ao circuito e limita a pressão ao valor de operação configurado.",
    family: "alimentacao",
    width: 120,
    height: 110,
    ports: [pneumaticPort("P", "", 60, 110, "supply")],
  },
  variableCompressor: {
    type: "variableCompressor",
    name: "Compressor de ar ajustável",
    short: "Compressor ajustável",
    description:
      "Fornece ar comprimido com pressão limitada e permite ajustar também a vazão máxima em operação e na simulação.",
    family: "alimentacao",
    width: 120,
    height: 110,
    ports: [pneumaticPort("P", "", 60, 110, "supply")],
  },
  startupValve: {
    type: "startupValve",
    name: "Válvula de partida com filtro e regulador",
    short: "Válvula de partida",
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
    short: "Distribuidor 8 vias",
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
    short: "3/2 vias",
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
    short: "5/2 vias",
    description:
      "Cinco vias e duas posições. Alterna a pressão entre as duas câmaras de um cilindro de dupla ação.",
    family: "comando",
    width: 288,
    height: 129,
    ports: [
      // vias numeradas da esquerda para a direita: 2 | 4 em cima, 3 | 1 | 5 embaixo
      pneumaticPort("A", "2", 166, 0, "work"),
      pneumaticPort("B", "4", 210, 0, "work"),
      pneumaticPort("R1", "3", 158, 112, "exhaust"),
      pneumaticPort("P", "1", 186, 129, "supply"),
      pneumaticPort("R2", "5", 216, 112, "exhaust"),
    ],
  },
  valve42: {
    type: "valve42",
    name: "Válvula direcional 4/2",
    short: "4/2 vias",
    description:
      "Quatro vias e duas posições. Comanda cilindro de dupla ação sem parada intermediária, com escape único.",
    family: "comando",
    width: 264,
    height: 129,
    ports: [
      pneumaticPort("A", "2", 190, 0, "work"),
      pneumaticPort("B", "4", 234, 0, "work"),
      pneumaticPort("R", "3", 190, 112, "exhaust"),
      pneumaticPort("P", "1", 234, 129, "supply"),
    ],
  },
  valve53: {
    type: "valve53",
    name: "Válvula direcional 5/3 centro fechado",
    short: "5/3 centro fechado",
    description:
      "Cinco vias e três posições. No centro todas as vias ficam bloqueadas, permitindo parada intermediária do cilindro.",
    family: "comando",
    width: 372,
    height: 129,
    ports: [
      pneumaticPort("A", "2", 208, 0, "work"),
      pneumaticPort("B", "4", 252, 0, "work"),
      pneumaticPort("R1", "3", 200, 112, "exhaust"),
      pneumaticPort("P", "1", 228, 129, "supply"),
      pneumaticPort("R2", "5", 258, 112, "exhaust"),
    ],
  },
  counter: {
    type: "counter",
    name: "Contador pneumático",
    short: "Contador",
    description:
      "Conta pulsos na porta Z e emite sinal em A ao atingir o valor pré-ajustado. A porta Y zera a contagem.",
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
    name: "Unidade de preparação de ar — simplificada",
    short: "Preparação simplificada",
    description:
      "Reúne filtro de ar com separador de água e regulador de pressão em uma representação compacta.",
    family: "alimentacao",
    width: 120,
    height: 108,
    ports: [pneumaticPort("P", "1", 0, 52, "supply"), pneumaticPort("A", "2", 120, 52, "work")],
  },
  conservationUnit: {
    type: "conservationUnit",
    name: "Unidade de preparação de ar",
    short: "Preparação de ar",
    description:
      "Conjunto detalhado de filtro com separador de água, regulador de pressão e manômetro para preparar o ar antes do circuito.",
    family: "alimentacao",
    width: 228,
    height: 120,
    ports: [pneumaticPort("P", "1", 0, 52, "supply"), pneumaticPort("A", "2", 228, 52, "work")],
  },
  cylinderSingle: {
    type: "cylinderSingle",
    name: "Cilindro de simples ação",
    short: "Simples ação",
    description:
      "Avança com ar na câmara traseira e retorna por mola quando a linha é despressurizada.",
    family: "atuacao",
    width: 242,
    height: 100,
    ports: [pneumaticPort("A", "2", 40, 100, "work")],
  },
  cylinderDouble: {
    type: "cylinderDouble",
    name: "Cilindro de dupla ação",
    short: "Dupla ação",
    description: "Avança e recua por ar comprimido, com pressão alternada entre as duas câmaras.",
    family: "atuacao",
    width: 242,
    height: 100,
    ports: [pneumaticPort("A", "2", 40, 100, "work"), pneumaticPort("B", "4", 168, 100, "work")],
  },
  rotaryMotor: {
    type: "rotaryMotor",
    name: "Motor pneumático",
    short: "Motor",
    description: "Motor pneumático com apenas um sentido de rotação.",
    family: "atuacao",
    width: 132,
    height: 132,
    ports: [pneumaticPort("A", "2", 66, 0, "work"), pneumaticPort("B", "4", 66, 132, "work")],
  },
  rotaryOscillator: {
    type: "rotaryOscillator",
    name: "Motor pneumático reversível",
    short: "Motor reversível",
    description: "Motor pneumático com dois sentidos de rotação, conforme a entrada pressurizada.",
    family: "atuacao",
    width: 132,
    height: 132,
    ports: [pneumaticPort("A", "2", 66, 0, "work"), pneumaticPort("B", "4", 66, 132, "work")],
  },
  rotaryCylinder: {
    type: "rotaryCylinder",
    name: "Cilindro pneumático rotativo",
    short: "Cilindro rotativo",
    description:
      "Atuador pneumático de movimento angular limitado, comandado alternadamente pelas portas 2 e 4.",
    family: "atuacao",
    width: 156,
    height: 108,
    ports: [pneumaticPort("A", "2", 0, 40, "work"), pneumaticPort("B", "4", 0, 74, "work")],
  },
  sensor: {
    type: "sensor",
    name: "Válvula 3/2 de fim de curso",
    short: "Fim de curso",
    description:
      "Válvula de sinal 3/2 acionada mecanicamente pelo cilindro. Gera um sinal pneumático pela porta 2.",
    family: "sinal",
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
    short: "Escape",
    description:
      "Silenciador de exaustão. Liga uma via de escape à atmosfera, descarregando a linha.",
    family: "alimentacao",
    // bem menor que os demais componentes: é só o triângulo de exaustão
    width: 36,
    height: 42,
    ports: [pneumaticPort("R", "3", 18, 0, "exhaust")],
  },
  silencer: {
    type: "silencer",
    name: "Silenciador pneumático",
    short: "Silenciador",
    description:
      "Reduz o ruído da descarga de ar por meio de chicanas internas, sem impedir a exaustão para a atmosfera.",
    family: "alimentacao",
    width: 44,
    height: 24,
    ports: [pneumaticPort("R", "", 0, 12, "exhaust")],
  },
  valveOr: {
    type: "valveOr",
    name: "Válvula alternadora (OU)",
    short: "Elemento OU",
    description:
      "Recebe sinais em 1 e 1' e envia o de maior pressão para 2. Só falta sinal em 2 quando as duas entradas estão despressurizadas.",
    family: "sinal",
    width: 120,
    height: 110,
    ports: [
      pneumaticPort("A", "A", 60, 0, "work"),
      pneumaticPort("P1", "X", 0, 56, "supply"),
      pneumaticPort("P2", "Y", 120, 56, "supply"),
    ],
  },
  valveAnd: {
    type: "valveAnd",
    name: "Válvula de simultaneidade (E)",
    short: "Elemento E",
    description:
      "Só envia sinal para 2 quando as duas entradas 1 e 1' estão pressurizadas ao mesmo tempo. Usada em comando bimanual de segurança.",
    family: "sinal",
    width: 120,
    height: 110,
    ports: [
      pneumaticPort("A", "A", 60, 0, "work"),
      pneumaticPort("P1", "P", 0, 56, "supply"),
      pneumaticPort("P2", "P", 120, 56, "supply"),
    ],
  },
  valveTimer: {
    type: "valveTimer",
    name: "Válvula temporizadora",
    short: "Temporizadora",
    description:
      "Retarda o sinal pneumático: a saída 2 só é liberada depois do tempo ajustado com sinal presente em 12.",
    family: "sinal",
    width: 168,
    height: 129,
    ports: [
      pneumaticPort("A", "2", 104, 0, "work"),
      pneumaticPort("Z", "12", 0, 61, "control"),
      pneumaticPort("P", "1", 90, 129, "supply"),
      pneumaticPort("R", "3", 120, 112, "exhaust"),
    ],
  },
  checkValve: {
    type: "checkValve",
    name: "Válvula de retenção",
    short: "Retenção",
    description: "Permite a passagem do ar em um sentido e bloqueia o sentido contrário.",
    family: "sinal",
    width: 120,
    height: 72,
    ports: [pneumaticPort("P", "1", 0, 36, "supply"), pneumaticPort("A", "2", 120, 36, "work")],
  },
  quickExhaust: {
    type: "quickExhaust",
    name: "Válvula de escape rápido",
    short: "Escape rápido",
    description:
      "Descarrega a câmara do cilindro direto para a atmosfera pela via 3, acelerando o movimento.",
    family: "atuacao",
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
    name: "Reguladora de fluxo unidirecional",
    short: "Fluxo unidirecional",
    description:
      "Estrangula o ar em um sentido e libera passagem plena no outro, pela retenção em paralelo. Controla a velocidade do cilindro.",
    family: "atuacao",
    width: 132,
    height: 96,
    ports: [pneumaticPort("P", "1", 0, 48, "supply"), pneumaticPort("A", "2", 132, 48, "work")],
  },
  throttle: {
    type: "throttle",
    name: "Reguladora de fluxo bidirecional",
    short: "Fluxo bidirecional",
    description: "Estrangula a passagem nos dois sentidos, com ajuste único de abertura.",
    family: "atuacao",
    width: 120,
    height: 84,
    ports: [pneumaticPort("P", "1", 0, 42, "supply"), pneumaticPort("A", "2", 120, 42, "work")],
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

export function componentSize(comp: PlacedComponent) {
  const def = CATALOG[comp.type];
  const quarterTurn = comp.orientation === 90 || comp.orientation === 270;
  return {
    width: quarterTurn ? def.height : def.width,
    height: quarterTurn ? def.width : def.height,
  };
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

const transformPort = (comp: PlacedComponent, port: PortDef): PortDef => {
  const def = CATALOG[comp.type];
  let x = comp.mirroredX ? def.width - port.x : port.x;
  let y = comp.mirroredY ? def.height - port.y : port.y;
  switch (comp.orientation ?? 0) {
    case 90:
      [x, y] = [def.height - y, x];
      break;
    case 180:
      [x, y] = [def.width - x, def.height - y];
      break;
    case 270:
      [x, y] = [y, def.width - x];
      break;
  }
  return { ...port, x, y };
};

/** Retorna portas visíveis já espelhadas/rotacionadas. */
export function portsForComponent(comp: PlacedComponent): PortDef[] {
  const ports = [...CATALOG[comp.type].ports];
  if (comp.type === "valve32" || comp.type === "valve52") {
    if (hasPneumaticPilot(comp.actuation)) {
      ports.push(pneumaticPort("12", "12", 72 - pilotOffset(comp.actuation), 61, "control"));
    }
    if (hasPneumaticPilot(comp.returnType)) {
      const rightEdge = comp.type === "valve32" ? 176 : 224;
      ports.push(
        pneumaticPort("14", "14", rightEdge + pilotOffset(comp.returnType), 61, "control"),
      );
    }
  }
  return ports.map((port) => transformPort(comp, port));
}

export const FAMILIES: { id: ComponentDef["family"]; label: string }[] = [
  { id: "alimentacao", label: "Elementos de alimentação" },
  { id: "comando", label: "Comando" },
  { id: "atuacao", label: "Atuação" },
  { id: "sinal", label: "Sinais pneumáticos" },
];

export const CATALOG_LIST = Object.values(CATALOG).filter(
  (component) => component.type !== "sensor",
);
