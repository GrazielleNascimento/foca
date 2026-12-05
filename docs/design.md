---
sidebar_position: 9
---

# Estrutura de design do FOCA

Este documento define a base visual e de interação do **FOCA**, plataforma de organização de estudos. A referência de partida é o APROVADO (aprovadoapp.com), um app de estudos. Ele é mobile, e o FOCA é desktop.

A regra tem duas partes:
1. **Design:** copiar a estrutura e os padrões de uso do APROVADO, não a marca.
2. **Funcionalidades:** só as que estão em `docs/escopo.md`. O APROVADO serve de referência visual, não de lista de funcionalidades.

> Status: rascunho. Itens marcados como **a validar** dependem de inspeção do site de referência (cores, fontes e espaçamentos exatos). Itens marcados como **proposta** são decisões nossas, para o time aprovar.

---

## 1. Fonte e limites da referência

**O que foi observado no APROVADO (site de marketing, em 03/12/2026):**

- Página única em coluna, com seções que alternam imagem e texto.
- Cabeçalho com logotipo, link de ajuda e seletor de idioma (English e Português, em `/pt`).
- Modais de login e de criação de conta, com campos de nome, e-mail, senha, aceite de termos e botões de cancelar e confirmar.
- Três pacotes pagos de pagamento único, sem assinatura.
- Funcionalidades: horas líquidas com cronômetro, meta de foco, histórico de motivação, alarme de concentração, análise de progresso, uso offline.
- Pacotes com planejamento semanal ou mensal, ciclo de estudos com barras de progresso, revisões espaçadas (1 dia, 1 semana, 1 mês), registro de exercícios e gráficos de desempenho.

**O que não foi possível observar:**

- Cores, fontes, tamanhos, pesos e espaçamentos. O site foi lido como texto, sem CSS. **A validar:** abrir o site no navegador e ler os valores no DevTools.
- Telas do app (Home, Reviews, Study Planning, Study Cycle). Estão citadas no site, mas não foram lidas. **A validar:** capturas de tela do app.
- Estados de vazio, carregamento e erro. **A validar** com o app.

**Limites para o nosso projeto:**

- O APROVADO é mobile, então precisamos adaptar a estrutura para telas largas. Não é uma cópia.
- Não copiamos logotipo, nome, imagens, textos nem a identidade visual exata. Isso evita problema de marca e de direito autoral.
- A referência inspira o desenho. Não define os nossos critérios de aceite, que estão em `specs/`.

**Funcionalidades do APROVADO que ficam fora do FOCA:**

- Ciclo de estudos (matérias em sequência com barras de progresso).
- Revisões espaçadas (1 dia, 1 semana, 1 mês).
- Registro de exercícios com acertos e erros.
- Gráficos de desempenho e de tipo de estudo.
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

**Proposta.**

- **Barra lateral fixa à esquerda** com as cinco abas, na ordem: Tarefas, Foco, Materiais, Planejar, Conteúdos (FRO-01). Em telas estreitas, a barra vira um menu que abre por botão.
- **Área principal** à direita, com largura máxima de conteúdo para leitura e cabeçalho da aba no topo (título e ação principal).
- **Sem barra superior** além do necessário para o usuário e a sessão.

Referência observada: o APROVADO organiza o conteúdo em blocos alternados e não tem barra lateral visível (no site de marketing). A barra lateral é nossa escolha, porque o produto tem cinco áreas de trabalho.

**A validar:** largura da barra, largura máxima de conteúdo e grade de espaçamento. Valores sugeridos: barra de 240 pixels, conteúdo de até 1.120 pixels, espaçamento em múltiplos de 4 pixels.

---

## 4. Cores

**Proposta, a validar contra o APROVADO e contra o contraste WCAG AA.**

| Papel | Uso | Valor proposto |
|---|---|---|
| Fundo | Área principal | Quase branco neutro |
| Superfície | Cards e modais | Branco |
| Texto principal | Títulos e corpo | Cinza muito escuro |
| Texto secundário | Legendas e apoio | Cinza médio |
| Primária | Ações principais, aba selecionada | Azul ou verde escuro, a definir |
| Sucesso | Tarefa concluída, meta batida | Verde |
| Aviso | Prazo próximo, limite quase atingido | Âmbar |
| Erro | Campo inválido, falha de API | Vermelho |

Regras:

- Nenhuma informação pode depender só de cor. Estado sempre tem texto ou ícone junto.
- Cada par de texto e fundo precisa de contraste de pelo menos 4,5 para 1 (WCAG AA). **A validar** com uma ferramenta gratuita antes de fechar a paleta.
- Modo escuro fica fora do MVP.

---

## 5. Tipografia

**Proposta, a validar.**

- Família: uma única fonte sem serifa, gratuita (por exemplo, Inter). **A validar** com a fonte real do APROVADO.
- Escala: título de página 28 pixels, título de seção 20 pixels, corpo 16 pixels, legenda 14 pixels. Pesos: 600 para títulos e 400 para corpo.
- Altura de linha de 1,5 no corpo.
- Números de tempo e de metas usam fonte tabular, para não "pular" ao atualizar.

---

## 6. Componentes

Base: Tailwind com shadcn/ui (decisão 17). Componentes próprios só quando o shadcn/ui não cobrir.

| Componente | Onde aparece | Observação |
|---|---|---|
| Botão | Todas as abas | Três variações: principal, secundário e de ação destrutiva. Destrutiva pede confirmação |
| Aba (menu lateral) | Navegação principal | Marca a aba selecionada com texto e cor |
| Card | Tarefas, materiais, resumos | Título, metadados e uma ação |
| Lista | Tarefas, materiais | Filtros por matéria e status acima da lista |
| Formulário | Tarefa, cadastro, login | Mensagem de erro no campo (TAR-05) |
| Modal | Confirmação, login | Fecha com Esc e devolve o foco ao elemento que o abriu |
| Barra de progresso | Foco, ciclo de estudos | Texto com o valor, não só a barra |
| Badge | Status de tarefa, matéria | Texto curto e cor de apoio |
| Cronômetro | Foco | Número grande, controles claros (iniciar, pausar, encerrar) |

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

Nas abas Materiais, Planejar e Conteúdos, o estado inicial da base é uma página vazia com o nome da aba (FRO-03).

---

### Matérias (referência do APROVADO)

A tela de matérias não é uma aba nova. Fica dentro da aba Tarefas, com um acesso "Matérias" (proposta), para manter as cinco abas da FRO-01. Requisitos em `specs/tarefas.md`, TAR-09 a TAR-13.

**Lista:**
- Cabeçalho com o título "Matérias" e a ação "Nova matéria" à direita. No modo estreito, a ação vira um botão "+".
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

## 9. Tom e microcopy

- Direto e em segunda pessoa ("Sua tarefa foi salva"), sem exclamação em erro.
- Frases curtas. Um verbo por ação de botão ("Salvar", "Confirmar", "Excluir").
- Erro explica o que aconteceu e o que fazer, sem culpar a pessoa.
- Sem frases copiadas do APROVADO nem de outro produto.
- Sem travessão.

---

## 10. Acessibilidade

- Toda ação funciona só com teclado (FRO-08). Foco visível em todo controle.
- Todo campo tem rótulo visível. Placeholder não substitui rótulo.
- Contraste AA no texto e nos componentes de interface.
- Ícone sem texto tem nome acessível.
- Ditado e leitura em voz alta aparecem só quando o navegador suporta a API (AV-10, MAT-11).

**Pergunta em aberto:** o contraste e os rótulos de leitor de tela já estão em pergunta na spec `specs/GRA-01-base-front.md`, seção 9. Esta página segue a mesma decisão quando ela for tomada.

---

## 11. Próximos passos

1. **Inspecionar o APROVADO no navegador** (DevTools) para ler cores, fontes e espaçamentos. Resultado vai para a seção 4 e 5.
2. **Obter capturas de tela do app** (Home, Study Planning, Study Cycle, Reviews), para definir o desenho das telas de Tarefas e Planejar. Quem tem o app instalado pode fazer as capturas.
3. **Time aprovar a paleta e a barra lateral** antes do primeiro PR do front (GRA-01).
4. **Validar contraste** de todos os pares da paleta.
