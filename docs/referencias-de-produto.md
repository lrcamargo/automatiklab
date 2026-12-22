# Referências comparativas de produto

Ferramentas usadas como comparação de experiência, ensino e integração. Elas **não** são fonte
normativa: a simbologia segue a ISO 1219, o material do SENAI e as imagens validadas. Interfaces,
marcas e ativos dessas ferramentas não devem ser copiados.

As observações abaixo vêm da leitura das páginas públicas em 22/12/2026. As ferramentas ainda não
foram usadas em profundidade.

## FluidSIM (Festo)

[Página do produto](https://www.festo.com/br/pt/e/formacao-tecnica/aprendizagem-digital/simulacao-e-modelagem-virtuais/fluidsim-id_1663056)

- **O que mostra:** montagem de circuitos com simulação em tempo real, escolha de falhas antes da
  simulação, medição virtual para diagnóstico e aulas atribuídas a alunos com componentes limitados.
- **O que aproveitar:** efeito imediato de cada alteração, falhas didáticas e aulas que liberam só o
  necessário para o exercício.
- **Issues:** #54, #61.

## Instrumind: simulador de planta

[Página do simulador](https://instrumind.academy/pt/simulador-de-planta/)

- **O que mostra:** fases apresentadas como ordem de serviço, efeito visível de uma configuração
  errada, pontuação maior para quem resolve sem dicas e explicação ao final de cada fase.
- **O que aproveitar:** o contexto industrial do exercício e a explicação do motivo da resposta.
- **Issues:** #54, #55, #66.

## GVEnsino: simulador de CLP

[Simulador](https://gvensino.com.br/sim/plc/)

- **O que mostra:** programação em Ladder com contatos, bobinas, temporizadores, contadores e
  comparadores, aplicada a cenários como portão, tanque, semáforo e cilindros.
- **O que aproveitar:** cenários pequenos e reconhecíveis para ligar a lógica ao processo.
- **Issues:** #65.

## OpenIndustry

[Projeto](https://www.openindustryproject.org/) ·
[Demonstração](https://www.openindustryproject.org/app/?scene=demo)

- **O que mostra:** cenas industriais em 3D no navegador, peças que se encaixam e são configuradas em
  um painel, tutorial para montar a primeira linha e comunicação com CLP. O código usa licença MIT.
- **O que aproveitar:** formatos abertos, extensão por novas peças e tutorial dentro da própria cena.
- **Issues:** #65, #66.

## Como usar estas referências

Ao avaliar uma funcionalidade, observar separadamente:

1. facilidade de inserir, localizar e configurar componentes;
2. clareza das conexões e dos estados durante a simulação;
3. qualidade das mensagens de erro e do diagnóstico;
4. progressão didática, exercícios e retorno ao estudante;
5. integração entre diagrama, lógica de controle e representação da planta;
6. desempenho e acessibilidade no navegador;
7. formatos abertos, interoperabilidade e possibilidade de extensão.

Decisões técnicas e visuais do AutoMatikLab devem continuar documentadas no README, no Roadmap e,
quando relacionadas a componentes, na Biblioteca.
