# Roadmap

O detalhamento e o andamento de cada item ficam nas [issues](https://github.com/lrcamargo/automatiklab/issues) do GitHub.

## Núcleo pneumático didático

- [x] Converter a bancada para o padrão de diagrama técnico dos materiais de referência.
- [x] Adicionar impressão/PDF somente do circuito, sem cabeçalhos da interface/editor, com
      normalização de coordenadas negativas e escala automática para caber na página.
- [x] Iniciar com bancada limpa, agrupar os circuitos didáticos no menu suspenso Exemplos e
      centralizar automaticamente o exemplo escolhido.
- [x] Reproduzir os símbolos de acionamento e restaurar o deslocamento da bancada.
- [x] Transformar o botão pneumático em acionamento configurável da válvula 3/2.
- [x] Implementar pilotagem pneumática pelas portas 14 e 12.
- [x] Separar alimentação, escape, conflito e posição memorizada das válvulas no motor.
- [x] Validar conexões duplicadas e remover linhas órfãs após reconfiguração.
- [x] Corrigir identificações técnicas para não repetir V, A, P ou S.
- [x] Adicionar testes automatizados do motor e do modelo de circuito.
- [x] Excluir componentes e mangueiras por clique, com edição bloqueada durante a simulação.
- [x] Remover as paredes da bancada: componentes e mangueiras em coordenadas negativas.
- [x] Editar manualmente o trajeto das mangueiras arrastando os trechos horizontal e vertical.
- [x] Rotacionar e espelhar componentes preservando as posições transformadas das portas e mangueiras.
- [x] Alinhar portas desconectadas e afastadas em uma reta, corrigindo somente uma coordenada e exibindo uma guia visual, sem aproximar os componentes.
- [x] Impedir o início da simulação quando portas obrigatórias estão desconectadas, exibindo mensagem e destaque nos conectores.
- [x] Preservar o sentido de leitura dos textos durante o espelhamento dos símbolos.
- [x] Corrigir a simbologia de fluxo: setas retas, tampões em T e numeração da esquerda
      para a direita.
- [x] Completar a biblioteca conforme a apostila: OU, E, temporizadora, contador, retenção,
      escape rápido, reguladoras uni e bidirecional, escape/silenciador e Lubrifil.
- [x] Implementar válvulas 4/2 e 5/3 de centro fechado (parada intermediária).
- [x] Unificar o botão pneumático na válvula 3/2 com acionamento configurável.
- [x] Reorganizar a paleta em categorias expansíveis/recolhíveis.
- [x] Iniciar “Elementos de alimentação” com alimentação ideal, compressores fixo/ajustável, unidades de preparação, válvula de partida e bloco distribuidor.
- [x] Persistência local dos circuitos com `localStorage`, validação por esquema e
      importação/exportação em JSON.
- [x] Corrigir a simbologia do Lubrifil, do escape, do compressor, do escape rápido e das
      reguladoras de fluxo; acrescentar a unidade de conservação simplificada.
- [x] Corrigir os acionamentos: came arredondado, mola sem traço de topo, botão em
      semicírculo e remoção dos traços laterais das caixas das válvulas.
- [x] Proteger os projetos salvos: aviso de alterações, recuperação do circuito não salvo,
      confirmação ao excluir e preservação de registros que não puderem ser lidos.
- [x] Ligar a válvula 3/2 com rolete a um cilindro, como fim de curso.
- [x] Escolher a unidade de pressão (MPa, bar, kPa ou psi) e converter projetos antigos de bar
      para MPa.
- [x] Verificar tipos, testes, lint e build automaticamente no GitHub.
- [x] Comutar as válvulas 4/2 e 5/3 e unificar a regra dos pilotos 12 e 14, com o 14 à esquerda.
- [x] Emendar mangueiras em T, com ponto visível, e tracejar as linhas de pilotagem.
- [x] Traçar mangueiras retas entre portas alinhadas e alinhar portas nos dois eixos ao arrastar.
- [x] Mostrar símbolo e nome completo no menu, com item próprio para o fim de curso.
- [x] Redesenhar pelo material do SENAI: retenção, controle de fluxo unidirecional, escape rápido,
      temporizadora, motores, compressores, unidades de preparação e acionamentos.
- [x] Incluir o exemplo de ciclo automático com fins de curso.
- [x] Separar montagem, simulação e pausa, sem pressão durante a montagem.
- [x] Corrigir retenção, botão momentâneo, motores, escape bloqueado e válvula de partida.
- [x] Definir no cilindro os fins de curso que ele aciona e o ponto do curso de cada um (#77).
- [x] Incluir o exemplo de sequência com dois cilindros (#43).
- [x] Ajustar a velocidade dos atuadores só pelas válvulas de controle de fluxo, conforme o sentido do ar (#78).
- [x] Escolher a posição inicial das válvulas sem mola (#30).
- [ ] Aprovação final dos símbolos redesenhados e referência para a válvula de partida (#52).
- [ ] Melhorar a operação em telas pequenas e dispositivos por toque.

## Correções antes de novos recursos

- [ ] Etapa 2: comando duplo e testes por componente (#39 e #40).
- [ ] Etapa 3: rolete escamoteável (#42).
- [ ] Etapa 4: ajuste à tela, desfazer, telas menores e acessibilidade (#44 a #53).
- [ ] Etapa 5: estrutura das aulas e primeira aula guiada (#54 e #55).

## Referências comparativas de produto

- [ ] Avaliar a experiência de montagem e simulação do FluidSIM sem copiar sua interface.
- [ ] Estudar no Instrumind a contextualização dos exercícios em uma planta simulada.
- [ ] Usar o simulador de CLP da GVEnsino como referência para a futura integração lógica/processo.
- [ ] Estudar no OpenIndustry cenas industriais abertas, interatividade e evolução para gêmeos digitais.
- [ ] Manter comparações e decisões registradas em `docs/referencias-de-produto.md`.

## Próximas camadas

- [ ] Atividades guiadas com critérios de correção automática e modo de falhas.
- [ ] Domínio elétrico para eletropneumática e integração futura com CLP.
- [ ] Modelo físico quantitativo de pressão, vazão, volume, força, carga, consumo e perdas.
- [ ] Distinguir quantitativamente escape direto e silenciador por ruído e resistência ao fluxo.
- [ ] Modo opcional de cores técnicas ANSI para alimentação, pilotagem, restrição, escape e drenagem.
- [ ] Validações em níveis: erro, advertência e recomendação didática.
- [ ] Falhas didáticas: vazamento, filtro saturado, condensado, silenciador obstruído e mangueira estrangulada.
- [ ] Calculadoras de força de cilindro, conversão de unidades, consumo e dimensionamento de vazão.
- [ ] Módulo de produção e rede: reservatório, resfriador, secadores, drenos, ramais e anel de distribuição.
- [ ] Curso guiado preservando a bancada de montagem livre.
- [ ] Seleção futura de idioma da interface em português e inglês; português permanece o padrão.
- [ ] Contas de usuário e biblioteca de circuitos compartilhados.

## Estado da revisão visual — v0.9.0-beta.2

### Conferidos nesta etapa

- [x] Biblioteca com miniaturas compactas dos símbolos validados e modal com grupos de
      informação por função, aplicação industrial específica e conexões, sem dimensões físicas genéricas.
- [x] Fonte de ar e unidades de conservação completa/simplificada.
- [x] Válvula 4/2 com conexões alinhadas à posição de repouso.
- [x] Motor pneumático e motor pneumático reversível, com arcos abertos e pontas ajustadas para ampliar a abertura interna.
- [x] Cilindro pneumático rotativo como componente separado, com simbologia validada; animações ficam para uma etapa futura.
- [x] Elemento E e reguladora de fluxo bidirecional.

### Em revisão

- [x] Elemento OU validado visualmente, com obturador esquerdo ampliado ao redor da esfera.
- [x] Silenciador pneumático incluído conforme referência legível, separado do escape direto.
- [ ] Escape rápido: silenciador já encostado ao corpo e mecanismo OU aplicado; concluir comparação visual fina.
- [ ] Retenção, temporizadora e reguladora unidirecional.

### Próximos passos preservados

- [ ] Permitir definir as variantes do acionamento por rolete, incluindo fixo e
      articulado/escamoteável e o sentido de atuação.
- [ ] Revisar visualmente os próximos elementos de alimentação conforme as referências fornecidas.
