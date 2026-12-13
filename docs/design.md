---
sidebar_position: 9
---

# Estrutura de design do FOCA

Este documento define a base visual e de interação do **FOCA**, plataforma de organização de estudos. A referência de partida é o APROVADO (aprovadoapp.com), um app de estudos. Ele é mobile, e o FOCA é desktop.

A regra tem duas partes:
1. **Design:** copiar a estrutura e os padrões de uso do APROVADO, não a marca.
2. **Funcionalidades:** só as que estão em `docs/escopo.md`. O APROVADO serve de referência visual, não de lista de funcionalidades.

> Status (04/12/2026): cores, layout, componentes, tema claro e escuro e fonte Geist definidos a partir das capturas de referência, em `aulas pda/referencias-aprovado/` (aprovado-8 a aprovado-14). Os pares de cor foram verificados com contraste WCAG AA nos dois temas. Ainda falta o desenho das telas de Tarefas e Planejar, que ficam nos seus cards.

---

## 1. Fonte e limites da referência

**O que foi observado nas capturas do APROVADO (app mobile, tema escuro):**

- Cabeçalho fino com botão de menu redondo à esquerda, título central e botão de ajustes redondo à direita.
- Títulos grandes em negrito e uma frase de apoio logo abaixo.
- Botão principal de cor forte, em pílula, com largura total no celular.
- Seletor de período em pílula (Hoje, Semana, Mês), com a opção selecionada em destaque claro.
- Estado vazio com ilustração, frase centralizada e um link de ação.
- Lista de matérias com uma faixa colorida à esquerda, o nome em destaque, um subtítulo e o tempo à direita.
- Cadastro em tela cheia, com fechar à esquerda e Salvar em pílula clara à direita.
- Menu lateral com itens, ícones e seções separadas por linhas.

**O que não foi possível observar:**

- Fonte exata e tamanhos. **A validar:** a fonte real do APROVADO não é conhecida. O FOCA usa Geist (seção 5).
- Telas de Home, Reviews e Study Cycle. Aparecem nas capturas, mas são funcionalidades que ficam fora do FOCA (seção 1, lista abaixo).

**Limites para o nosso projeto:**

- O APROVADO é mobile, então adaptamos a estrutura para telas largas. Não é uma cópia.
- Não copiamos logotipo, nome, ilustrações, textos nem a identidade visual exata. A paleta do FOCA (seção 4) é nossa: a cor de ação e os tons de destaque são diferentes da referência.
- A referência inspira o desenho. Não define os nossos critérios de aceite, que estão em `specs/`.

**Funcionalidades do APROVADO que ficam fora do FOCA:**

- Ciclo de estudos (matérias em sequência com barras de progresso).
- Revisões espaçadas (1 dia, 1 semana, 1 mês).
- Registro de exercícios com acertos e erros.
- Gráficos de desempenho e de tipo de estudo.
- Faixa de dias da última semana e ilustrações de estado vazio.
- Pacotes pagos de pagamento único.
- Login pelo Google ou por outra rede social (o FOCA usa Better Auth com e-mail e senha).

Se alguma dessas ideias voltar, ela entra primeiro em `docs/escopo.md` (fase 2) e depois em `specs/`.

---

## 2. Princípios

1. **Desktop primeiro.** Layout pensado para telas largas com teclado e mouse. O uso em tela pequena segue o critério FRO-09 (360 pixels, sem rolagem horizontal).
2. **Escopo fechado.** Cada tela e cada controle existe por causa de um item de `docs/escopo.md` ou de um critério em `specs/`. Nada de tela "para o futuro".
3. **Uma tarefa por tela.** Cada aba resolve uma coisa: tarefas, foco, materiais, planejamento, conteúdos.
4. **Estado sempre visível.** Carregamento, vazio e erro são telas próprias, nunca uma tela em branco.
5. **Acessível por padrão.** Teclado, contraste e rótulos são requisitos, não acabamento (FRO-08).
6. **Português do Brasil, sem travessão.** Microcopy direto, sem frases de efeito copiadas de outros produtos.

---

## 3. Layout desktop

**Decidido.**

- **Barra lateral fixa à esquerda, com 240 pixels de largura e a altura inteira da tela.** Fundo de superfície, com uma linha separadora à direita. Contém as cinco abas, na ordem: Tarefas, Foco, Materiais, Planejar, Conteúdos (FRO-01).
- **Item selecionado:** fundo de seleção mais claro e texto de cor principal. A marcação também vai no atributo de página atual, para leitor de tela.
- **Área principal** à direita, com largura máxima de conteúdo para leitura e cabeçalho da aba no topo (título e ação principal).
- **Celular (até 480 pixels):** a barra vira um menu. O botão de menu fica no topo, à esquerda, em formato redondo com borda, como na referência. Ao abrir, as abas aparecem em lista logo abaixo (FRO-09).

**Decidido:** ícone Lucide ao lado do nome de cada aba, para facilitar a leitura na barra. Tarefas: lista de tarefas; Foco: cronômetro; Materiais: livro; Planejar: calendário; Conteúdos: faíscas.

**Tema:** botão "Tema escuro" no topo da área principal, com o estado em `aria-pressed` (FRO-10). Ao abrir, o tema segue a preferência do sistema operacional (FRO-11).

**Grade:** espaçamento em múltiplos de 4 pixels. Conteúdo de até 1.120 pixels.

---

## 4. Cores

**Decidido: tema claro e escuro.** Os valores abaixo estão no `apps/web/src/index.css`. A primeira tabela é o tema escuro; a segunda, o claro.

| Papel (tema escuro) | Uso | Valor | Contraste AA |
|---|---|---|---|
| Fundo | Área principal | `#121212` | base |
| Superfície | Barra lateral, cartões, modais | `#1C1C1F` | base |
| Seleção | Aba selecionada, item de lista em foco | `#2A2A30` | base |
| Borda | Separadores e campos | `#2A2A30` | base |
| Texto principal | Títulos e corpo | `#F4F4F5` | 17,0:1 sobre o fundo; 15,5:1 sobre a superfície |
| Texto secundário | Legendas e apoio | `#A1A1AA` | 7,3:1 sobre o fundo; 6,6:1 sobre a superfície |
| Primária | Botão principal, com texto `#FFFFFF` | `#4F46E5` | 6,3:1 |
| Destaque | Links e ícones de apoio | `#A5B4FC` | 9,4:1 sobre o fundo |
| Foco | Anel de foco de teclado | `#818CF8` | 6,3:1 sobre o fundo; 5,7:1 sobre a superfície |
| Sucesso | Meta batida, tarefa concluída | `#4ADE80` | 10,8:1 |
| Aviso | Prazo próximo, limite quase atingido | `#FBBF24` | 11,2:1 |
| Erro | Campo inválido, falha de API | `#F87171` | 6,8:1 |

Tema claro:

| Papel (tema claro) | Uso | Valor | Contraste AA |
|---|---|---|---|
| Fundo | Área principal | `#FAFAFA` | base |
| Superfície | Barra lateral, cartões | `#FFFFFF` | base |
| Seleção | Aba selecionada | `#E4E4E7` | 14,0:1 com o texto principal |
| Texto principal | Títulos e corpo | `#18181B` | 17,0:1 sobre o fundo; 17,7:1 sobre a superfície |
| Texto secundário | Legendas e apoio | `#52525B` | 7,4:1 sobre o fundo; 7,7:1 sobre a superfície |
| Primária | Botão principal, com texto `#FFFFFF` | `#4F46E5` | 6,3:1 |
| Destaque | Links | `#4338CA` | 7,6:1 sobre o fundo |
| Foco | Anel de foco de teclado | `#4F46E5` | 6,0:1 sobre o fundo |
| Sucesso | Meta batida, tarefa concluída | `#15803D` | 4,8:1 |
| Aviso | Prazo próximo | `#B45309` | 4,8:1 |
| Erro | Campo inválido, falha de API | `#DC2626` | 4,6:1 |

Regras:

- Nenhuma informação pode depender só de cor. Estado sempre tem texto ou ícone junto.
- Todo par de texto e fundo tem contraste de pelo menos 4,5 para 1 (WCAG AA). Os valores acima foram calculados com a fórmula do WCAG. Ao mudar uma cor, calcular de novo.
- Os valores são tokens do shadcn (`--background`, `--primary` etc.). Telas usam os nomes semânticos, nunca o hexadecimal direto.

---

## 5. Tipografia

**Decidido, a validar.**

- Família: **Geist** (variável, já instalada no projeto). Sem serifa e gratuita. **A validar:** se o time prefere outra fonte.
- Escala: título de página 28 pixels, título de seção 20 pixels, corpo 16 pixels, legenda 14 pixels. Pesos: 600 para títulos e 400 para corpo.
- Altura de linha de 1,5 no corpo.
- Números de tempo e de metas usam fonte tabular (`tabular-nums`), para não "pular" ao atualizar.
- Sem itálico decorativo. Itálico só em citação.
- Títulos em sentence case, sem caixa alta. A referência usa caixa alta em alguns botões e seções; o FOCA não.

---

## 6. Componentes

Base: Tailwind com shadcn/ui (decisão 17). Componentes próprios só quando o shadcn/ui não cobrir.

| Componente | Onde aparece | Observação |
|---|---|---|
| Botão principal | Todas as abas | Pílula, texto normal (não caixa alta). Largura total no celular, tamanho natural no desktop |
| Botão secundário e de ação destrutiva | Todas as abas | Destrutiva pede confirmação |
| Botão de ícone | Menu, fechar, adicionar, ajustes | Formato redondo com borda sutil. Nome acessível quando não há texto |
| Aba (barra lateral) | Navegação principal | Marca a aba selecionada com cor e `aria-current` |
| Seletor segmentado | Filtros de período (por exemplo, Hoje, Semana, Mês) | Trilho escuro em pílula, opção selecionada em destaque. Usar `ToggleGroup` do shadcn, que cobre de 2 a 5 opções |
| Cartão | Tarefas, materiais, resumos | Título, metadados e uma ação |
| Lista | Tarefas, materiais | Filtros por matéria e status acima da lista |
| Formulário | Tarefa, cadastro, login | Mensagem de erro no campo (TAR-05) |
| Modal | Confirmação, login | Fecha com Esc e devolve o foco ao elemento que o abriu. Em celular, tela cheia com fechar à esquerda e Salvar à direita |
| Barra de progresso | Foco | Texto com o valor, não só a barra |
| Badge | Status de tarefa, matéria | Texto curto e cor de apoio |
| Cronômetro | Foco | Número grande, controles claros (iniciar, pausar, encerrar) |
| Estado vazio | Todas as listas | Ícone Lucide, frase curta e uma ação. Sem ilustração |

---

## 7. Estados

Toda tela de dados tem os quatro estados abaixo. Mensagens em português do Brasil.

| Estado | Quando | Conteúdo |
|---|---|---|
| Carregando | Enquanto a API responde | Indicador discreto no lugar do conteúdo (FRO-07) |
| Vazio | Nenhum item cadastrado | Frase curta e uma ação ("Criar primeira tarefa") |
| Erro | Falha da API | Mensagem recebida da API ou genérica, com "Tentar de novo" (FRO-05, FRO-06) |
| Servidor acordando | Após 90 segundos sem resposta | Erro com "Tentar de novo", porque a API pode dormir no plano gratuito (TAR-07) |

Erro genérico nunca mostra detalhe técnico.

---

## 8. Telas principais

Cada aba resolve uma parte do fluxo de estudo. A referência do APROVADO serve de inspiração para o tipo de informação, não para o desenho.

| Aba | Tela principal | Informação prioritária |
|---|---|---|
| Tarefas | Lista com filtros por matéria e status | Prazo, data planejada, status (GRA-04) |
| Foco | Cronômetro com controles e registro de distrações | Tempo efetivo, distrações, histórico (GRA-06) |
| Materiais | Lista de textos, PDFs e áudios | Origem, data e botão de ouvir (MAT, GRA-08) |
| Planejar | Chat com o Agente Planejador e cartão de proposta | Proposta com Confirmar e Rejeitar (HOM-08) |
| Conteúdos | Chat com o Agente de Conteúdos e cartões de resumo e áudio | Cartões criados pelo agente (MAR-09) |

Nas abas ainda sem tela (Planejar e Conteúdos), o estado inicial da base é uma página vazia com o nome da aba (FRO-03). A aba Materiais passou a ter tela no MAR-06.

---

### Matérias (referência do APROVADO)

A tela de matérias não é uma aba nova. Fica dentro da aba Tarefas, com um acesso "Matérias" (proposta), para manter as cinco abas da FRO-01. Requisitos em `specs/tarefas.md`, TAR-09 a TAR-13.

**Lista:**
- Cabeçalho com o título "Matérias" e a ação "Nova matéria" à direita. No modo estreito, a ação vira um botão "+" redondo.
- Cada linha tem uma faixa vertical com a cor da matéria à esquerda, o nome em destaque e um subtítulo com a quantidade de tarefas.
- Linha inteira clicável e com indicação de que abre (seta à direita). A cor nunca é a única informação.
- Estado vazio: frase curta e botão "Criar primeira matéria".

**Cadastro:**
- Em desktop, modal com campo de nome (rótulo visível), escolha de cor e botões Cancelar e Salvar.
- No modo estreito, tela cheia com fechar à esquerda e Salvar à direita, como na referência.
- Cor livre: o campo aceita seletor de cor e valor hexadecimal digitado, ambos operáveis pelo teclado. Os controles deslizantes da referência ficam de fora, por serem difíceis de operar sem mouse.
- A cor escolhida só aparece como faixa e como ponto de destaque. O texto da matéria é sempre a cor de texto padrão, para manter o contraste AA.

**Exemplos:** as matérias das capturas (como Bootcamp, PDA e Inglês) servem só para mostrar densidade e variação de cor. O FOCA não cadastra nenhuma matéria por conta própria.

**Fora desta tela:** tempo total por matéria (depende de vínculo com foco, pendente na spec) e a seção "Conteúdos" dentro da matéria da referência, que não existe no FOCA. A aba Conteúdos do FOCA é o Agente de Conteúdos.

---

## 9. Tom e microcopy

- Direto e em segunda pessoa ("Sua tarefa foi salva"), sem exclamação em erro.
- Frases curtas. Um verbo por ação de botão ("Salvar", "Confirmar", "Excluir").
- Erro explica o que aconteceu e o que fazer, sem culpar a pessoa.
- Sem frases copiadas do APROVADO nem de outro produto. As frases de apoio da referência (citações) não são usadas.
- Sem travessão.

---

## 10. Acessibilidade

- Toda ação funciona só com teclado (FRO-08). Foco visível em todo controle, com o anel `#818CF8` (seção 4).
- Todo campo tem rótulo visível. Placeholder não substitui rótulo.
- Contraste AA no texto e nos componentes de interface.
- Ícone sem texto tem nome acessível.
- Ditado e leitura em voz alta aparecem só quando o navegador suporta a API (AV-10, MAT-11).

**Pergunta em aberto:** o contraste e os rótulos de leitor de tela já estão em pergunta na spec `specs/GRA-01-base-front.md`, seção 9. Os valores desta página já passam no AA, mas a verificação com leitor de tela ainda não foi feita.

---

## 11. Próximos passos

1. **Time aprovar os dois temas, a paleta e a barra lateral** antes do primeiro PR do front (GRA-01).
2. **Fonte:** Geist, confirmada.
3. **Aplicar o padrão nas telas de negócio:** Tarefas (GRA-04) e Foco (GRA-06) usam os componentes da seção 6.
4. **Verificar com leitor de tela** os rótulos das telas que tiverem formulário.
