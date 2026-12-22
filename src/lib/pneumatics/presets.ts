import { JUNCTION_SIZE } from "./routing";
import type { Circuit, PlacedComponent, Tube } from "./types";

/*
 * Os circuitos de exemplo seguem o traçado usado na apostila:
 *
 *   - o atuador fica no topo, com as linhas de trabalho descendo até a
 *     válvula direcional;
 *   - a válvula direcional fica no meio, com as linhas de pilotagem saindo
 *     para os DOIS lados;
 *   - as válvulas de comando ficam à esquerda e à direita, na mesma altura,
 *     alimentando cada uma o seu piloto;
 *   - a linha de alimentação é um barramento horizontal na parte de baixo,
 *     do qual derivam a direcional e os dois comandos;
 *   - a unidade de preparação e a fonte de ar ficam junto à extremidade
 *     esquerda desse barramento, próximas ao corpo do diagrama (um pouco
 *     abaixo dele, para não afastar o desenho).
 *
 * As posições fazem as portas ligadas caírem na mesma coluna ou na mesma
 * altura, e por isso nenhuma mangueira precisa de ajuste manual. A constante
 * abaixo é a altura do barramento: a fonte, a unidade de preparação e as
 * emendas das derivações ficam todas nela.
 */
const SUPPLY_RAIL_Y = 600;

/** Emenda centrada em um ponto do barramento. */
const junction = (id: string, x: number, y = SUPPLY_RAIL_Y): PlacedComponent => ({
  id,
  type: "junction",
  x: x - JUNCTION_SIZE / 2,
  y: y - JUNCTION_SIZE / 2,
  label: "",
});

const tube = (id: string, from: [string, string], to: [string, string]): Tube => ({
  id,
  medium: "pneumatic",
  from: { componentId: from[0], portId: from[1] },
  to: { componentId: to[0], portId: to[1] },
});

/**
 * Circuito didático de dupla ação: dois comandos 3/2 pilotam uma 5/2 de dupla
 * pilotagem, que por sua vez comanda o cilindro de dupla ação.
 */
export function basicCircuit(): Circuit {
  return {
    components: [
      // atuador no topo
      {
        id: "cil1",
        type: "cylinderDouble",
        x: 246,
        y: 0,
        label: "1A1",
        speed: 0.8,
      },
      // direcional no meio, pilotada dos dois lados
      {
        id: "v1",
        type: "valve52",
        x: 120,
        y: 220,
        label: "1V1",
        actuation: "pilotoSimples",
        returnType: "pilotoSimples",
      },
      // comandos à esquerda e à direita
      {
        id: "s1",
        type: "valve32",
        actuation: "botao",
        returnType: "mola",
        x: -200,
        y: 380,
        label: "1S1",
        momentary: true,
      },
      {
        id: "s2",
        type: "valve32",
        actuation: "botao",
        returnType: "mola",
        x: 420,
        y: 380,
        label: "1S2",
        momentary: true,
      },
      // preparação e fonte na ponta esquerda do barramento
      {
        id: "z1",
        type: "conservationUnit",
        x: -340,
        y: SUPPLY_RAIL_Y - 52,
        label: "0Z1",
      },
      {
        id: "src1",
        type: "source",
        x: -460,
        y: SUPPLY_RAIL_Y - 42,
        label: "1P1",
        pressure: 0.6,
      },
      // escapes da direcional 5/2: portas 3 e 5
      { id: "ex5", type: "exhaust", x: 260, y: 352, label: "5" },
      { id: "ex3", type: "exhaust", x: 318, y: 352, label: "3" },
      { id: "exS1", type: "exhaust", x: -52, y: 512, label: "3" },
      { id: "exS2", type: "exhaust", x: 568, y: 512, label: "3" },
      junction("j1", -64),
      junction("j2", 306),
    ],
    tubes: [
      tube("t1", ["src1", "P"], ["z1", "P"]),
      // barramento de alimentação, com uma emenda para cada derivação
      tube("t2", ["z1", "A"], ["j1", "P"]),
      tube("t3", ["j1", "P"], ["s1", "P"]),
      tube("t4", ["j1", "P"], ["j2", "P"]),
      tube("t5", ["j2", "P"], ["v1", "P"]),
      tube("t6", ["j2", "P"], ["s2", "P"]),
      // linhas de pilotagem para os dois lados da direcional
      tube("t7", ["s1", "A"], ["v1", "14"]),
      tube("t8", ["s2", "A"], ["v1", "12"]),
      // linhas de trabalho subindo até o cilindro
      tube("t9", ["v1", "B"], ["cil1", "A"]),
      tube("t10", ["v1", "A"], ["cil1", "B"]),
      // escapes
      tube("t11", ["v1", "R1"], ["ex3", "R"]),
      tube("t12", ["v1", "R2"], ["ex5", "R"]),
      tube("t13", ["s1", "R"], ["exS1", "R"]),
      tube("t14", ["s2", "R"], ["exS2", "R"]),
    ],
  };
}

/**
 * Circuito de simples ação: um comando 3/2 pilota a direcional 3/2, que
 * alimenta o cilindro de simples ação com retorno por mola.
 */
export function springReturnCircuit(): Circuit {
  return {
    components: [
      {
        id: "cil1",
        type: "cylinderSingle",
        x: 230,
        y: 0,
        label: "1A1",
        speed: 1,
      },
      {
        id: "v1",
        type: "valve32",
        x: 120,
        y: 220,
        label: "1V1",
        actuation: "pilotoSimples",
        returnType: "mola",
      },
      {
        id: "s1",
        type: "valve32",
        actuation: "botao",
        returnType: "mola",
        x: -200,
        y: 380,
        label: "1S1",
        momentary: true,
      },
      {
        id: "z1",
        type: "conservationUnit",
        x: -340,
        y: SUPPLY_RAIL_Y - 52,
        label: "0Z1",
      },
      {
        id: "src1",
        type: "source",
        x: -460,
        y: SUPPLY_RAIL_Y - 42,
        label: "1P1",
        pressure: 0.6,
      },
      { id: "ex3", type: "exhaust", x: 268, y: 352, label: "3" },
      { id: "exS1", type: "exhaust", x: -52, y: 512, label: "3" },
      junction("j1", -64),
    ],
    tubes: [
      tube("t1", ["src1", "P"], ["z1", "P"]),
      tube("t2", ["z1", "A"], ["j1", "P"]),
      tube("t3", ["j1", "P"], ["s1", "P"]),
      tube("t4", ["j1", "P"], ["v1", "P"]),
      tube("t5", ["s1", "A"], ["v1", "12"]),
      tube("t6", ["v1", "A"], ["cil1", "A"]),
      tube("t7", ["v1", "R"], ["ex3", "R"]),
      tube("t8", ["s1", "R"], ["exS1", "R"]),
    ],
  };
}

/** Altura do barramento no ciclo automático, abaixo da válvula de partida. */
const CYCLE_RAIL_Y = 800;

/**
 * Ciclo automático: os dois botões do circuito de dupla ação dão lugar a fins
 * de curso. A alavanca 1S3 alimenta o fim de curso recuado: ligada, o cilindro
 * vai e volta; desligada, ele termina o ciclo e para recuado.
 */
export function automaticCycleCircuit(): Circuit {
  const base = basicCircuit();
  return {
    components: [
      ...base.components.map((component): PlacedComponent => {
        switch (component.id) {
          case "s1":
            return { ...component, actuation: "rolete", targetId: "cil1", sensorPosition: 0 };
          case "s2":
            return { ...component, actuation: "rolete", targetId: "cil1", sensorPosition: 1 };
          case "j1":
            // a primeira derivação passa a alimentar a partida, um pouco à esquerda
            return junction("j1", -78, CYCLE_RAIL_Y);
          case "z1":
          case "src1":
          case "j2":
            return { ...component, y: component.y + CYCLE_RAIL_Y - SUPPLY_RAIL_Y };
          default:
            return component;
        }
      }),
      {
        id: "s3",
        type: "valve32",
        actuation: "alavanca",
        returnType: "mola",
        x: -214,
        y: 584,
        label: "1S3",
      },
      { id: "exS3", type: "exhaust", x: -66, y: 716, label: "3" },
    ],
    tubes: [
      // o barramento alimenta a partida, e ela alimenta o fim de curso recuado
      ...base.tubes.map((item) => (item.id === "t3" ? tube("t3", ["j1", "P"], ["s3", "P"]) : item)),
      tube("t15", ["s3", "A"], ["s1", "P"]),
      tube("t16", ["s3", "R"], ["exS3", "R"]),
    ],
  };
}

/** Barramento da sequência, abaixo dos comandos. */
const SEQUENCE_RAIL_Y = 660;

/**
 * Sequência com dois cilindros: o botão 1S1 avança 1A1; no fim do curso, 1S2
 * avança 2A1; e, no fim do curso dele, 2S1 recua os dois.
 */
export function twoCylinderCircuit(): Circuit {
  const cylinder = (id: string, x: number, label: string): PlacedComponent => ({
    id,
    type: "cylinderDouble",
    x,
    y: 0,
    label,
    speed: 0.8,
  });
  const directional = (id: string, x: number, label: string): PlacedComponent => ({
    id,
    type: "valve52",
    x,
    y: 220,
    label,
    actuation: "pilotoSimples",
    returnType: "pilotoSimples",
  });
  const command = (id: string, x: number, label: string): PlacedComponent => ({
    id,
    type: "valve32",
    x,
    y: 440,
    label,
    actuation: "rolete",
    returnType: "mola",
  });
  const exhaust = (id: string, x: number, y: number): PlacedComponent => ({
    id,
    type: "exhaust",
    x,
    y,
    label: "3",
  });
  const rail = (id: string, x: number) => junction(id, x, SEQUENCE_RAIL_Y);

  return {
    components: [
      cylinder("cil1", 246, "1A1"),
      cylinder("cil2", 886, "2A1"),
      directional("v1", 120, "1V1"),
      directional("v2", 760, "2V1"),
      { ...command("s1", -200, "1S1"), actuation: "botao", momentary: true },
      { ...command("s2", 520, "1S2"), targetId: "cil1", sensorPosition: 1 },
      { ...command("s3", 1060, "2S1"), targetId: "cil2", sensorPosition: 1 },
      { id: "z1", type: "conservationUnit", x: -340, y: SEQUENCE_RAIL_Y - 52, label: "0Z1" },
      {
        id: "src1",
        type: "source",
        x: -460,
        y: SEQUENCE_RAIL_Y - 42,
        label: "1P1",
        pressure: 0.6,
      },
      exhaust("ex1", 260, 352),
      exhaust("ex2", 318, 352),
      exhaust("ex3", 900, 352),
      exhaust("ex4", 958, 352),
      exhaust("exS1", -52, 572),
      exhaust("exS2", 668, 572),
      exhaust("exS3", 1208, 572),
      rail("j1", -64),
      rail("j2", 306),
      rail("j3", 656),
      rail("j4", 946),
      // o sinal de 2S1 se divide para recuar os dois cilindros
      junction("j5", 1210, 412),
    ],
    tubes: [
      tube("t1", ["src1", "P"], ["z1", "P"]),
      tube("t2", ["z1", "A"], ["j1", "P"]),
      tube("t3", ["j1", "P"], ["s1", "P"]),
      tube("t4", ["j1", "P"], ["j2", "P"]),
      tube("t5", ["j2", "P"], ["v1", "P"]),
      tube("t6", ["j2", "P"], ["j3", "P"]),
      tube("t7", ["j3", "P"], ["s2", "P"]),
      tube("t8", ["j3", "P"], ["j4", "P"]),
      tube("t9", ["j4", "P"], ["v2", "P"]),
      tube("t10", ["j4", "P"], ["s3", "P"]),
      // pilotagem
      tube("t11", ["s1", "A"], ["v1", "14"]),
      tube("t12", ["s2", "A"], ["v2", "14"]),
      tube("t13", ["s3", "A"], ["j5", "P"]),
      tube("t14", ["j5", "P"], ["v2", "12"]),
      { ...tube("t15", ["j5", "P"], ["v1", "12"]), midY: 412, midX: 430 },
      // trabalho
      tube("t16", ["v1", "B"], ["cil1", "A"]),
      tube("t17", ["v1", "A"], ["cil1", "B"]),
      tube("t18", ["v2", "B"], ["cil2", "A"]),
      tube("t19", ["v2", "A"], ["cil2", "B"]),
      // escapes
      tube("t20", ["v1", "R2"], ["ex1", "R"]),
      tube("t21", ["v1", "R1"], ["ex2", "R"]),
      tube("t22", ["v2", "R2"], ["ex3", "R"]),
      tube("t23", ["v2", "R1"], ["ex4", "R"]),
      tube("t24", ["s1", "R"], ["exS1", "R"]),
      tube("t25", ["s2", "R"], ["exS2", "R"]),
      tube("t26", ["s3", "R"], ["exS3", "R"]),
    ],
  };
}
