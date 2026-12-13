---
sidebar_position: 7
---

# Spec GRA-03: API de tarefas e matérias

## 1. Problema

A tela de tarefas (GRA-04) roda sobre um mock. Sem a API real não há tarefas nem matérias persistidas por pessoa, e as regras de autorização (TAR-02, TAR-04, TAR-13) e de validação (TAR-05, TAR-12) existem só no papel.

## 2. Solução

Dois módulos novos em `apps/api/src/modules/`, `subjects` e `tasks`, com routes, controller, service, repository e schemas, seguindo o modelo de `modules/exemplo`. Uma nova migration adiciona a cor da matéria. O contrato é o da seção 6 da `specs/GRA-04-tela-tarefas.md`, sem alterações. Todas as rotas são privadas (`requireAuth`), todo acesso ao banco filtra por `userId` e o `userId` vem sempre da sessão.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| TAP-01 | Se uma requisição a `/subjects` ou `/tasks` chegar sem sessão válida, então o sistema deve responder 401 com `UNAUTHORIZED` (TAR-02). | rota |
| TAP-02 | Quando a pessoa pedir `GET /subjects`, o sistema deve devolver só as matérias dela, cada uma com `id`, `nome` e `cor`, em ordem alfabética (TAR-09, lado da API). | rota |
| TAP-03 | Quando a pessoa enviar `POST /subjects` com nome preenchido e cor `#RRGGBB`, o sistema deve salvar a matéria vinculada a ela e responder 201 com a matéria criada (TAR-11). | rota |
| TAP-04 | Se o nome da matéria estiver vazio ou a cor não for `#RRGGBB`, então o sistema deve responder 400 `VALIDATION_ERROR` com o nome do campo, sem repetir o valor e sem criar nada (TAR-12). | rota |
| TAP-05 | Se a pessoa já tiver uma matéria com o mesmo nome, então o sistema deve responder 400 `VALIDATION_ERROR` com mensagem em português e não criar outra. | rota |
| TAP-06 | Quando a pessoa enviar `POST /tasks` com título, prazo e campos opcionais válidos, o sistema deve salvar a tarefa vinculada a ela com status `pendente` e responder 201 com a tarefa criada (TAR-03). | rota |
| TAP-07 | Se o título estiver vazio, o prazo faltar ou for inválido, ou a duração não for um inteiro de 1 a 1.440, então o sistema deve responder 400 `VALIDATION_ERROR` com os nomes dos campos e não criar nada (TAR-05). | rota |
| TAP-08 | O sistema deve aceitar datas em ISO 8601 com fuso, gravá-las em UTC e devolvê-las sempre em ISO 8601 UTC (terminadas em `Z`) (TAR-08). | rota |
| TAP-09 | Quando a pessoa pedir `GET /tasks`, o sistema deve devolver só as tarefas dela, com `id`, `titulo`, `subjectId`, `prazo`, `dataPlanejada`, `duracaoEstimadaMin` e `status`, ordenadas por prazo crescente. | rota |
| TAP-10 | Se `subjectId` apontar para matéria de outro usuário ou inexistente, então o sistema deve responder 404 `NOT_FOUND`, sem vincular e sem criar nem alterar a tarefa (TAR-13). | rota (autorização) |
| TAP-11 | Quando a pessoa enviar `PATCH /tasks/:id` com um subconjunto dos campos, o sistema deve alterar só esses campos e responder 200 com a tarefa atualizada. | rota |
| TAP-12 | Quando a pessoa enviar `PATCH /tasks/:id` com um `status` válido, o sistema deve salvar o novo status e devolvê-lo (TAR-06, lado da API). | rota |
| TAP-13 | Se o corpo do `PATCH` for vazio, tiver campo inválido (inclusive `status` fora da lista, `prazo` nulo ou título vazio) ou o `id` não for um UUID, então o sistema deve responder 400 `VALIDATION_ERROR` e não alterar nada (TAR-05). | rota |
| TAP-14 | Se a tarefa do `PATCH` for de outro usuário ou não existir, então o sistema deve responder 404 `NOT_FOUND` e não alterar nada (TAR-04). | rota (autorização) |
| TAP-15 | O sistema deve ignorar `userId` enviado no corpo de qualquer requisição: o dono vem sempre da sessão. | rota (autorização) |
| TAP-16 | O sistema deve ter uma migration que adiciona `Subject.cor`, texto não nulo com valor padrão `#6366F1`, sem alterar a migration inicial; matérias já existentes recebem o padrão. | unitário (migration) |
| TAP-17 | O front deve enviar e ler tarefas e matérias com os nomes do contrato da API (`titulo`, `prazo`, `dataPlanejada`, `duracaoEstimadaMin`, `status` em português, `nome` e `cor`) e, se uma tarefa vier sem prazo, mostrá-la com o prazo não definido em vez de falhar a lista. | componente, navegador |

Notas:
- TAR-02, TAR-03, TAR-04, TAR-05, TAR-06, TAR-08, TAR-09 (lado da API), TAR-11, TAR-12 e TAR-13 vêm de `specs/tarefas.md`. Os testes citam o ID `TAP` e, entre parênteses, o ID `TAR` que cobrem.
- `DELETE /tasks/:id` está fora do escopo: a rota não existe e responde 404 de rota inexistente.

Verificado por (testes):

| ID | Teste |
|---|---|
| TAP-01 a TAP-05 | `apps/api/src/modules/subjects/subjects.test.ts` |
| TAP-06 a TAP-15 | `apps/api/src/modules/tasks/tasks.test.ts` |
| TAP-16 | `apps/api/src/db/migration-cor.test.ts` |
| TAP-17 | `apps/web/src/features/tasks/components/TelaDeTarefas.test.tsx` e verificação no navegador contra a API real (seção 5, F5) |

## 4. Cenários BDD

```
Cenário: matéria de outro usuário (TAP-10)
  Dado que o usuário u1 tem a matéria "Redes"
  Quando o usuário u2 cria uma tarefa com o subjectId dessa matéria
  Então a resposta é 404 e nenhuma tarefa é criada para u2

Cenário: alterar tarefa alheia (TAP-14)
  Dado que o usuário u1 tem uma tarefa
  Quando o usuário u2 envia PATCH nessa tarefa
  Então a resposta é 404 e a tarefa de u1 continua igual

Cenário: data em UTC (TAP-08)
  Dado o prazo "2026-12-10T21:00:00-03:00"
  Quando a pessoa cria a tarefa
  Então a resposta traz "2026-12-11T00:00:00.000Z"

Cenário: nome de matéria repetido (TAP-05)
  Dado que a pessoa já tem a matéria "Redes"
  Quando ela cria outra matéria "Redes"
  Então a resposta é 400 e a lista continua com uma só
```

## 5. Fatias verticais

A ordem é fixa. Cada fatia termina com lint, typecheck e testes verdes em Node 26, a revisão de autorização, o `cto-review`, o `/code-review` e a regressão da GRA-04 (52 unitários do web e 10 e2e).

**F1: migration e base de testes com banco (feita).** Cobre TAP-16.
- Camadas: schema Prisma, migration SQL, helper de teste com Postgres em memória.
- Entrega: `Subject.cor` na migration `..._subject_cor`, cliente Prisma regenerado, teste de migration no estilo de `db/migration.test.ts`, e o helper que sobe o PGlite, aplica as migrations e entrega um `PrismaClient` para os testes de repository e de rota.
- Arquivos: `apps/api/prisma/schema.prisma` (só a Anica altera; esta é a mudança do card), `prisma/migrations/<data>_subject_cor/migration.sql`, `src/db/migration-cor.test.ts`, `src/test/banco.ts`.

**F2: matérias (feita).** Cobre TAP-01 a TAP-05 e TAP-15 (em matérias).
- Camadas: schemas Zod, repository (Prisma), service, controller, routes; registro em `modules/index.ts`.
- Dependência: F1.
- Arquivos: `src/modules/subjects/*`, `src/modules/index.ts`, `src/app.ts` (recebe o cliente Prisma).

**F3: criar e listar tarefas (feita).** Cobre TAP-06 a TAP-10 e TAP-15 (em tarefas).
- Dependência: F2 (o service de tarefas confere a matéria pelo service ou repository de matérias).
- Arquivos: `src/modules/tasks/*`.

**F4: alterar tarefa e status (feita).** Cobre TAP-11 a TAP-14.
- Dependência: F3.
- Arquivos: `src/modules/tasks/*`.

**F5: ligar o front à API real (feita, com o mock mantido).** Cobre TAP-17.
- O front passou a usar os nomes do contrato da API (antes estavam em inglês) e aceita tarefa sem prazo vinda da API.
- Verificado no navegador, com a ANI-05 já na `main`: front sem mock (`VITE_USAR_MOCK=false`), API real com Better Auth e Postgres 17 (Docker) com as migrations aplicadas por `prisma migrate deploy`. Percorrido: tela de entrada, cadastro real, estado vazio, carregando, erro de rede com "Tentar de novo", validação no campo com foco, criar (ordem por prazo), editar, mudar status e recarregar (persistiu), filtros com e sem resultado, e uma segunda pessoa que não vê as tarefas da primeira.
- A verificação achou um defeito que os testes não pegavam: com filtro sem resultado, a tela mostrava o aviso e também "Você ainda não tem tarefas". Corrigido, com teste (TTA-04).
- `handlersDeTarefas` **não** foi removido: os e2e do front ainda sobem com o mock (inclusive o login simulado, `handlersDeAuth`, com o TODO da ANI-05), e tirar só o mock de tarefas quebraria os e2e da GRA-04. A infraestrutura de e2e contra a API real (ANI-08, em `e2e/`) já está na `main`; os dois mocks saem juntos num PR próprio, que leva os e2e de tarefas de `apps/web/e2e` para lá.

**F6: limpeza (feita).** Remove `modules/exemplo` e o comentário `// GRA-03` de `modules/index.ts`, depois que `tasks` serve de modelo. Os critérios API-11 e API-12 passam a ser verificados por `tasks.test.ts` (atualizar a nota da `specs/ANI-01-base-api.md`).

## 6. Decisões de implementação

Pontos que pedem seu OK antes de codar:

1. **Teste com banco real em memória.** Os repositories usam Prisma, e o PGlite do projeto não fala com o Prisma sozinho. Proposta: uma devDependency gratuita, `@electric-sql/pglite-socket`, que expõe o PGlite como servidor Postgres local; o `PrismaPg` conecta nele. Assim os testes de rota e de autorização passam por service, repository e SQL de verdade, sem Docker e sem mocks do Prisma. Risco: o PGlite atende uma conexão por vez; a F1 começa com esse teste de viabilidade. Se não funcionar, o plano B é rodar os testes de repository e de rota contra o `DATABASE_URL` do CI e do Neon, pulando-os localmente quando a variável faltar. Descartado: repository em memória só para testes (não testa o Prisma nem o SQL) e mock do Prisma.
2. **Cliente Prisma injetado.** `createApp` ganha o parâmetro opcional `prisma`; `server.ts` cria o cliente com `createPrismaClient(config.DATABASE_URL)`. Cada módulo recebe o cliente no próprio `createXRouter`. Sem banco configurado (desenvolvimento sem `DATABASE_URL`), as rotas de matérias e tarefas não são registradas e a API segue subindo.
3. **Nome de matéria repetido responde 400.** O schema tem `@@unique([userId, nome])`. O contrato só prevê 400, 401 e 404, então o conflito vira 400 `VALIDATION_ERROR` com mensagem própria (sem criar o código `409`). A comparação é exata, depois de aparar espaços, como o índice do banco.
4. **Cor padrão `#6366F1`** (o índigo da cor de ação do tema, decisão 43). Só existe para as matérias criadas antes da migration; a API sempre recebe a cor.
5. **Datas.** `z.iso.datetime({ offset: true })`: aceita `Z` ou deslocamento, converte para `Date` e responde em UTC. Data sem fuso é recusada com 400, para não adivinhar o fuso.
6. **Ordenação por prazo** crescente, com `null` por último (o banco permite nulo; a API não grava nulo hoje). Desempate por `criadaEm` para a ordem ser estável.
7. **PATCH** aceita só `titulo`, `subjectId`, `prazo`, `dataPlanejada`, `duracaoEstimadaMin` e `status`; campos desconhecidos são descartados. `prazo` não pode ser `null`; os outros três opcionais podem. A busca e a gravação usam `where: { id, userId }` em uma consulta só, para a checagem de dono e a alteração não terem janela entre si.
8. **Respostas** trazem só os campos do contrato (sem `userId`, `criadaEm` nem `atualizadaEm`).
9. **Matérias**: `GET` ordenado por nome. Edição e exclusão de matéria não existem (o card não pede).

## 7. Fora de escopo

- `DELETE /tasks/:id` (ação destrutiva; o card não pede).
- Edição e exclusão de matéria.
- Autenticação real (Better Auth, ANI-05): até lá, só o cabeçalho `x-test-user-id` autentica em teste.
- Paginação e filtros no servidor (os filtros do GRA-04 rodam no front).
- Tools dos agentes que usam tarefas (cards do Planejador).
