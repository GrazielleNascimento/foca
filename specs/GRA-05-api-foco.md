---
sidebar_position: 8
---

# Spec GRA-05: API do timer de foco

## 1. Problema

O timer de foco (GRA-06) precisa salvar as sessões por pessoa, e o Agente Planejador precisa ler o histórico (tool `consultar_foco`, HOM-05). Sem a API, FOC-04 e FOC-05 existem só no papel e o Planejador não tem como saber quanto a pessoa estudou.

## 2. Solução

Um módulo novo, `apps/api/src/modules/focus`, com routes, controller, service, repository e schemas, no modelo de `modules/tasks`. A tabela `FocusSession` já existe (ANI-02), então não há migration. Todas as rotas são privadas (`requireAuth`), todo acesso ao banco filtra por `userId` e o `userId` vem sempre da sessão.

Contrato (prefixo `/api/v1`):

| Rota | Entrada | Resposta |
|---|---|---|
| `POST /focus-sessions` | corpo vazio | 201 com a sessão: `{ id, iniciadaEm, encerradaEm: null, segundosEfetivos: 0, distracoes: 0 }` |
| `GET /focus-sessions/:id` | | 200 com a sessão |
| `PATCH /focus-sessions/:id` | `{ segundosEfetivos, distracoes }` | 200 com a sessão encerrada (`encerradaEm` preenchido) |
| `GET /focus-sessions/resumo?de=AAAA-MM-DD&ate=AAAA-MM-DD` | período de 1 a 92 dias | 200 com `[{ dia, minutosFocados, distracoes, sessoes }]` |

Datas em ISO 8601 UTC. O resumo agrupa pelo dia do início da sessão no fuso de São Paulo e é o formato da tool `consultar_foco` (`docs/agentes/planejador.md`: minutos focados e distrações por dia). O service exporta `resumirPorDia(userId, { de, ate })` para a tool usar sem passar pela rota; ele valida o período de novo, então os limites valem para os dois caminhos.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| FAP-01 | Se uma requisição a `/focus-sessions` chegar sem sessão válida, então o sistema deve responder 401 com `UNAUTHORIZED`. | rota |
| FAP-02 | Quando a pessoa enviar `POST /focus-sessions`, o sistema deve registrar o início com a hora do servidor e responder 201 com a sessão aberta (FOC-01, lado da API). | rota |
| FAP-03 | Quando a pessoa enviar `PATCH /focus-sessions/:id` com `segundosEfetivos` e `distracoes` válidos, o sistema deve gravar os dois e a hora de encerramento numa única transação e responder 200 com a sessão encerrada (FOC-04). | rota |
| FAP-04 | Se `segundosEfetivos` ou `distracoes` não forem inteiros de 0 em diante, ou `segundosEfetivos` passar do tempo decorrido desde o início, então o sistema deve responder 400 `VALIDATION_ERROR` e não encerrar a sessão. | rota |
| FAP-05 | Se a sessão já estiver encerrada, então o sistema deve responder 400 `VALIDATION_ERROR` e manter os valores gravados. | rota |
| FAP-06 | Se a sessão for de outra pessoa ou não existir, então o sistema deve responder 404 `NOT_FOUND` na leitura e no encerramento, sem alterar nada e com a mesma resposta nos dois casos (FOC-05). | rota (autorização) |
| FAP-07 | Quando a pessoa pedir `GET /focus-sessions/resumo` com `de` e `ate`, o sistema deve devolver, só das sessões encerradas dela, um item por dia com sessão, em ordem de data, com minutos focados (soma dos segundos efetivos, arredondada para baixo), distrações e número de sessões. | rota |
| FAP-08 | Se `de` ou `ate` faltarem, não forem datas `AAAA-MM-DD`, `de` for depois de `ate` ou o período passar de 92 dias, então o sistema deve responder 400 `VALIDATION_ERROR`. | rota |
| FAP-09 | O sistema deve ignorar `userId` enviado no corpo ou na consulta: o dono vem sempre da sessão. | rota (autorização) |
| FAP-10 | Quando a pessoa iniciar uma sessão com outra aberta, o sistema deve encerrar a anterior com 0 segundos efetivos e 0 distrações na mesma transação, para que nunca haja duas sessões contando tempo ao mesmo tempo. | rota |

## 4. Cenários BDD

```gherkin
Cenário: encerrar uma sessão de foco (FAP-03)
  Dado que Ana iniciou uma sessão de foco há 30 minutos
  Quando ela encerra a sessão com 1500 segundos efetivos e 2 distrações
  Então a resposta é 200 com encerradaEm preenchido
  E a sessão fica gravada com 1500 segundos e 2 distrações

Cenário: sessão de outra pessoa (FAP-06)
  Dado que Bia tem uma sessão de foco aberta
  Quando Ana tenta encerrar a sessão de Bia
  Então a resposta é 404 NOT_FOUND
  E a sessão de Bia continua aberta

Cenário: resumo por dia (FAP-07)
  Dado que Ana encerrou duas sessões no dia 10/12 e uma no dia 11/12
  Quando ela pede o resumo de 10/12 a 11/12
  Então recebe dois itens, um por dia, com os minutos e as distrações somados
```

## 5. Fatias verticais

| Fatia | Conteúdo | Critérios |
|---|---|---|
| F1 | Módulo `focus`: iniciar, ler e encerrar, com transação, validação, autorização e OpenAPI | FAP-01 a FAP-06, FAP-09, FAP-10 |
| F2 | Resumo por período e `resumirPorDia` exportado para a tool `consultar_foco` | FAP-07, FAP-08 |

## 6. Decisões de implementação

- O início e o encerramento usam o relógio da API, nunca o do navegador nem o `now()` do banco: o relógio da pessoa pode estar errado, e dois relógios diferentes distorceriam o tempo decorrido.
- Uma sessão aberta por vez (FAP-10): sem isso, abrir dez sessões e encerrar todas depois de uma hora daria dez horas de foco, porque o teto do decorrido vale por sessão. A sessão abandonada é encerrada com 0, então não conta tempo. Dois POST exatamente simultâneos ainda podem deixar duas abertas (não há índice único parcial, que exigiria mudar o schema); a próxima sessão encerra as duas.
- O GRA-06 deve encerrar a sessão atual antes de iniciar outra; se não encerrar, ela vira sessão abandonada com 0 segundos.
- Id que não é UUID responde 400 `VALIDATION_ERROR`, como nas tarefas; id UUID que não existe ou é de outra pessoa responde 404.
- `segundosEfetivos` não pode passar do tempo decorrido desde o início (com 5 segundos de folga para a latência). O timer pausa quando a aba fica oculta, então o efetivo é sempre menor ou igual ao decorrido. Não há teto de 24 horas: o limite do schema só protege o inteiro do banco.
- Encerrar de novo responde 400 e não 409, porque o contrato do projeto só prevê 400, 401 e 404.
- O encerramento roda em `prisma.$transaction`: lê a sessão da pessoa, valida e grava os três campos com um `updateMany` que exige `encerradaEm` nulo no WHERE (um único UPDATE), então de dois encerramentos simultâneos só um grava.
- O dia do resumo usa o fuso de São Paulo como deslocamento fixo de UTC-3 (sem horário de verão desde 2019), o mesmo nos limites do período e no dia de cada sessão. O período é limitado a 92 dias para a consulta não varrer o histórico inteiro.
- Sessão aberta não entra no resumo: ainda não tem tempo efetivo.

## 7. Fora de escopo

- Vincular a sessão a uma matéria (pergunta em aberto da GRA-01; exige mudar o schema, que é da Anica).
- Excluir ou editar uma sessão encerrada.
- A tela do timer (GRA-06) e a tool `consultar_foco` (HOM-05).
