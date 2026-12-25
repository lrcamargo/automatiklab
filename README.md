# AutoMatikLab

Plataforma web de simulação educacional de **pneumática industrial**, em português (PT-BR).
O objetivo é permitir que estudantes e instrutores montem circuitos livremente numa bancada
virtual — arrastando componentes, ligando mangueiras porta a porta e vendo o ar, os pilotos e
os cilindros responderem — em vez de apenas rodar exemplos prontos.

**Aplicação publicada**: https://automatiklab.lovable.app

## Como este projeto é desenvolvido

O AutoMatikLab é desenvolvido com **Lovable** e **assistentes de IA**: as funcionalidades são
especificadas em linguagem natural, implementadas em par com o assistente e revisadas pela
mantenedora.

1. Todo trabalho começa em uma [issue](https://github.com/lrcamargo/automatiklab/issues), com o critério de conclusão. As etapas ficam nos
   [milestones](https://github.com/lrcamargo/automatiklab/milestones).
2. A alteração é feita em um ramo separado e vira um pull request pequeno, ligado à issue.
3. O GitHub verifica tipos, testes, lint e build a cada envio.
4. Depois de aprovada, a alteração entra na `main`, que é sincronizada com o Lovable, de onde a
   aplicação é publicada.

O histórico publicado da `main` não deve ser reescrito, porque isso afeta o projeto no Lovable. As
issues com a etiqueta `retroativo` registram entregas anteriores a esse fluxo.

## O que já funciona

- Bancada com grade, rotação, espelhamento e exclusão. Ao arrastar, a porta se encaixa na coluna e na
  altura das portas vizinhas, com guias visuais, sem encostar um componente no outro.
- Emendas em T: uma mangueira pode começar ou terminar em qualquer ponto de outra. As linhas de
  pilotagem aparecem tracejadas.
- Biblioteca e menu de componentes com símbolo e nome completo: alimentação ideal, compressores fixo e ajustável, unidades
  de preparação de ar, válvula de partida, bloco distribuidor, escape para a atmosfera,
  válvulas direcionais 3/2, 4/2, 5/2 e 5/3, cilindros de simples e dupla ação,
  cilindro rotativo, motores pneumáticos simples e reversível, elementos lógicos, temporizadora,
  contador, retenção, escape rápido e controles de fluxo.
- Os cartões da Biblioteca mostram miniaturas dos símbolos; ao clicar, abrem um
  modal com desenho ampliado e grupos de informação sobre função, aplicação industrial e conexões.
  Itens ainda não aprovados aparecem com o aviso “Símbolo em conferência”.
- Fim de curso: no painel do cilindro, a pessoa escolhe os sensores e o ponto do curso de cada um. Ao
  chegar ao ponto, o cilindro comuta a válvula 3/2 com rolete sozinho. As marcas aparecem no desenho do cilindro.
- Acionamentos configuráveis nas válvulas 3/2, 4/2, 5/2 e 5/3: botão, alavanca, pedal, rolete, mola, piloto
  e servo-piloto. Solenoides estão disponíveis só como desenho.
- Pilotagem pneumática pelas portas 12 e 14, com memória nas válvulas de duplo piloto. O 12 liga 1 a 2
  e o 14 liga 1 a 4; nas válvulas com porta 4, o 14 fica à esquerda, como no material do SENAI.
- Propagação topológica de alimentação e escape, movimento dos cilindros, detecção de conflito
  e validação das portas obrigatórias antes de iniciar a simulação.
- Simulação em três estados: na montagem as linhas ficam sem pressão, a pausa congela o circuito e
  editar volta à montagem.
- O cilindro só se move quando a câmara oposta descarrega, a retenção bloqueia o retorno do ar e a
  válvula de partida, aberta ou fechada com um clique, descarrega o comando quando fecha.
- Válvulas sem mola têm a posição inicial definida no painel e a mantêm até receber o primeiro comando.
- A velocidade dos atuadores é ajustada pelas válvulas de controle de fluxo: a bidirecional limita os dois
  sentidos, e a unidirecional, só de 1 para 2.
- Pressão em MPa, bar, kPa ou psi, à escolha no painel de propriedades. O arquivo guarda sempre MPa,
  e projetos antigos em bar são convertidos ao abrir.
- Impressão/PDF somente do circuito, com enquadramento automático e sem cabeçalhos da interface ou do editor.
- Persistência local dos circuitos no navegador: salvar, abrir, renomear, excluir e
  exportar/importar em `.json`.
- Proteção do trabalho: aviso antes de trocar um circuito com alterações, recuperação do circuito
  não salvo e confirmação ao excluir um projeto.
- Bancada inicia limpa; o menu **Exemplos** traz simples ação, dupla ação,
  um ciclo automático com fins de curso e uma sequência com dois cilindros. Ao carregar, o circuito é enquadrado na área visível.
- Circuitos de exemplo e testes automatizados do núcleo pneumático.

## Limitações conhecidas

- O rolete escamoteável ainda responde só ao clique ([#42](https://github.com/lrcamargo/automatiklab/issues/42)).
- O controle de fluxo muda a velocidade de forma proporcional à abertura, sem calcular vazão.
- Vazão, volume e obstrução são gravados no projeto, mas ainda não afetam a simulação
  ([#59](https://github.com/lrcamargo/automatiklab/issues/59)).
- A montagem exige tela de computador ([#46](https://github.com/lrcamargo/automatiklab/issues/46)).

As aulas guiadas ainda não existem; a estrutura está planejada em [#54](https://github.com/lrcamargo/automatiklab/issues/54).

## Tecnologias

- **TypeScript** e **React 19** para a aplicação e os símbolos SVG.
- **TanStack Router/Start** para rotas e estrutura web.
- **Vite 8** e **Nitro** para desenvolvimento, build e implantação.
- **Tailwind CSS 4** e **Radix UI** para estilos e componentes acessíveis.
- **Zod** para validar projetos persistidos e importados.
- **Vitest** para os testes automatizados.

## Desenvolvimento

O projeto requer **Node.js 22.12 ou superior**.

```sh
git clone https://github.com/lrcamargo/automatiklab.git
cd automatiklab
npm ci
npm run dev
```

Verificações antes de enviar uma alteração:

```sh
npm run typecheck
npm test
npm run lint
npm run build
```

## Núcleo pneumático

O simulador usa um modelo topológico leve: linhas ideais propagam alimentação e escape entre
portas conectadas, enquanto as válvulas de sinal comandam os pilotos 12 e 14. Pressão, vazão,
força e perdas quantitativas ainda não fazem parte desta etapa — o foco é a lógica de comando,
que é o que os materiais didáticos de pneumática exercitam.

As principais camadas ficam em `src/lib/pneumatics`:

| Arquivo            | Responsabilidade                                                            |
| ------------------ | --------------------------------------------------------------------------- |
| `types.ts`         | Tipos de componente, portas e estado de runtime                             |
| `catalog.ts`       | Dimensões, famílias e coordenadas das portas de cada símbolo                |
| `circuit.ts`       | Modelo do circuito, ligações, rótulos técnicos e validações                 |
| `routing.ts`       | Traçado das mangueiras, emendas em T e alinhamento de portas                |
| `legacyValves.ts`  | Ajuste dos pilotos em projetos antigos                                      |
| `engine.ts`        | Solucionador topológico, posições das válvulas, temporizadores e contadores |
| `presets.ts`       | Circuitos de exemplo                                                        |
| `useSimulation.ts` | Laço de simulação em React                                                  |
| `storage.ts`       | Projetos e rascunho em `localStorage`, validação e import/export            |

A bancada e a simbologia SVG ficam em `src/components/simulator`.

## Contato

- Instagram: [@instleticia](https://instagram.com/instleticia)
- TikTok: [@lercamargo](https://tiktok.com/@lercamargo)

## Referências

Ferramentas usadas como comparação de experiência, sem valor de norma, estão em
[`docs/referencias-de-produto.md`](docs/referencias-de-produto.md).

A simbologia segue a ISO 1219 e o material didático de pneumática do SENAI utilizado como
referência técnica (numeração DIN ISO 5599-3: `1` alimentação, `2`/`4` utilização, `3`/`5`
escapes, `10`/`12`/`14` pilotos).
