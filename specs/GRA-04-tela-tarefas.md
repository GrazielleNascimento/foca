---
sidebar_position: 6
---

# Spec GRA-04: tela de tarefas

## 1. Problema

Depois do login, a aba Tarefas mostra só o título. A pessoa não consegue ver, criar, editar nem acompanhar o status das tarefas de estudo, que é o primeiro fluxo central do FOCA (ponto de controle de 05/12).

## 2. Solução

Uma tela na aba Tarefas com a lista das tarefas da pessoa, filtros por matéria e por status acima da lista, um formulário para criar e editar tarefas com a mensagem de erro em cada campo, e um seletor de status em cada tarefa que salva sem recarregar a página. A tela tem os estados de carregamento, vazio e erro do `docs/design.md`. Enquanto a API de tarefas (GRA-03) não existe, o mock da API responde às rotas com o mesmo contrato, e a troca para a API real acontece só ao desligar o mock.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| TTA-01 | Quando a pessoa abrir a aba Tarefas, o sistema deve mostrar as tarefas dela com título, matéria, prazo, data planejada, duração estimada e status. | componente |
| TTA-02 | Se a pessoa não tiver tarefas, então o sistema deve mostrar uma frase curta e a ação "Criar primeira tarefa". | componente |
| TAR-03 | Quando um usuário logado criar uma tarefa com título, matéria e prazo válidos, o sistema deve salvá-la vinculada a ele e exibi-la na lista. | componente, e2e |
| TAR-05 | Se o título estiver vazio ou o prazo for inválido, então o formulário deve mostrar a mensagem no campo, ligada a ele para leitores de tela, e levar o foco ao primeiro campo inválido. | componente, e2e |
| TTA-03 | Quando a pessoa editar uma tarefa e salvar, o sistema deve salvar as alterações e mostrá-las na lista. | componente |
| TAR-06 | Quando o usuário mudar o status de uma tarefa, o sistema deve salvar o novo status e atualizar a lista sem recarregar a página. | componente, e2e |
| TTA-04 | Quando a pessoa escolher uma matéria, um status ou os dois nos filtros, o sistema deve mostrar só as tarefas que atendem a todos os filtros escolhidos e, se nenhuma atender, avisar e oferecer limpar os filtros. | componente, e2e |
| TTA-05 | Se a API recusar ou não concluir a criação, a edição ou a mudança de status, então o sistema deve mostrar a mensagem em português, sem detalhes técnicos, e manter os dados que a pessoa digitou ou o status anterior. | componente |
| TAR-07 | Enquanto a API não responder, o front deve mostrar um estado de carregamento e, após 90 segundos, uma mensagem de erro com opção de tentar de novo. | componente |
| TAR-08 | O sistema deve enviar as datas em UTC e exibi-las no fuso do usuário. | componente |

TAR-03 a TAR-08 vêm de `specs/tarefas.md` (parte do front). TTA-01 a TTA-05 cobrem o que o card GRA-04 pede além deles: lista, estado vazio, edição, filtros e erro nas ações.

Verificado por (testes):

| ID | Teste |
|---|---|
| TTA-01 | `apps/web/src/features/tasks/components/TelaDeTarefas.test.tsx` |
| TTA-02 | `TelaDeTarefas.test.tsx` |
| TAR-03 | `apps/web/src/features/tasks/components/TelaDeTarefas.test.tsx`, `apps/web/e2e/tarefas.spec.ts` e `e2e/tests/tarefas.spec.ts` (API real, GRA-07) |
| TAR-05 | `FormularioDeTarefa.test.tsx`, `apps/web/e2e/tarefas.spec.ts` e `e2e/tests/tarefas.spec.ts` (API real, GRA-07) |
| TTA-03 | `TelaDeTarefas.test.tsx` |
| TAR-06 | `TelaDeTarefas.test.tsx`, `apps/web/e2e/tarefas.spec.ts` e `e2e/tests/tarefas.spec.ts` (API real, GRA-07) |
| TTA-04 | `TelaDeTarefas.test.tsx` e `apps/web/e2e/tarefas.spec.ts` |
| TTA-05 | `TelaDeTarefas.test.tsx` |
| TAR-07 | `TelaDeTarefas.test.tsx` |
| TAR-08 | `TelaDeTarefas.test.tsx` |

## 4. Cenários BDD

```
Cenário: lista vazia (TTA-02)
  Dado que a pessoa não tem tarefas
  Quando ela abre a aba Tarefas
  Então vê "Você ainda não tem tarefas" e o botão "Criar primeira tarefa"

Cenário: criar tarefa (TAR-03)
  Dado que a pessoa abriu o formulário de nova tarefa
  Quando ela preenche título e prazo válidos e salva
  Então a tarefa aparece na lista com o prazo no fuso dela

Cenário: erro no campo (TAR-05)
  Dado que a pessoa deixou o título vazio
  Quando ela salva
  Então a mensagem aparece junto ao campo de título e o foco vai para ele

Cenário: mudar status (TAR-06)
  Dado que a pessoa tem uma tarefa pendente
  Quando ela escolhe "Concluída" no status da tarefa
  Então a tarefa mostra "Concluída" sem a página recarregar

Cenário: filtro sem resultado (TTA-04)
  Dado que a pessoa tem só tarefas pendentes
  Quando ela filtra por "Concluída"
  Então vê que nenhuma tarefa atende aos filtros e pode limpar os filtros
```

## 5. Fatias verticais

Plano definido antes de implementar. A ordem é 1, 2, 3 e 4; cada fatia termina com os testes dela passando e a tela conferida no navegador.

**Fatia 1: listar com carregando, vazio e erro.** Cobre TTA-01, TTA-02, TAR-07 e TAR-08 (exibição).
- Camadas: tipos e esquemas Zod, service de tarefas, hook de consulta, componente de tela, mock da API, ligação na casca.
- Dependência: nenhuma. A API real (GRA-03) não é necessária, o mock a substitui.
- Entrega: a aba Tarefas lista as tarefas da pessoa, ou o estado vazio, ou o erro com "Tentar de novo".
- Arquivos: `apps/web/src/features/tasks/types/tarefa.ts`, `services/tarefas.ts`, `hooks/useTarefas.ts`, `components/TelaDeTarefas.tsx` e `.test.tsx`, `apps/web/src/lib/mocks/tarefas.ts` e `handlers.ts`, `apps/web/src/lib/api/cliente.ts`, `useRequisicao.ts`, `apps/web/src/lib/layout/Casca.tsx`.

**Fatia 2: criar tarefa com validação no campo.** Cobre TAR-03, TAR-05, TAR-08 (envio em UTC) e TTA-05 (criação).
- Camadas: componente de formulário, service, mutação, mock e e2e.
- Dependência: fatia 1.
- Entrega: "Nova tarefa" abre o formulário; erro no campo com foco; a tarefa salva aparece na lista.
- Arquivos: `components/FormularioDeTarefa.tsx` e `.test.tsx`, `TelaDeTarefas.tsx`, `services/tarefas.ts`, `apps/web/e2e/tarefas.spec.ts`.

**Fatia 3: mudar status e editar.** Cobre TAR-06, TTA-03 e TTA-05 (edição e status).
- Camadas: seletor de status no item, formulário em modo edição, service, mutação, mock e e2e.
- Dependência: fatia 2.
- Entrega: o status muda na lista sem recarregar; "Editar" abre o formulário preenchido e salva.
- Arquivos: `components/ItemDeTarefa.tsx`, `TelaDeTarefas.tsx` e `.test.tsx`, `services/tarefas.ts`, `apps/web/e2e/tarefas.spec.ts`.

**Fatia 4: filtros por matéria e status.** Cobre TTA-04.
- Camadas: componente de filtros e teste; e2e.
- Dependência: fatia 1.
- Entrega: filtros acima da lista, combináveis, com aviso e "Limpar filtros" quando nada atende.
- Arquivos: `components/FiltrosDeTarefas.tsx`, `TelaDeTarefas.tsx` e `.test.tsx`, `apps/web/e2e/tarefas.spec.ts`.

## 6. Decisões de implementação

- Contrato usado pelo mock e proposto para o GRA-03 (rotas de `docs/arquitetura.md`, prefixo `/api/v1`):
  - Os campos usam os mesmos nomes do schema Prisma (ANI-02), em português, para a API não precisar de camada de mapeamento. Só `subjectId` mantém o nome da relação. É o contrato implementado na GRA-03.
  - `GET /subjects` devolve `[{ id, nome, cor }]`.
  - `GET /tasks` devolve `[{ id, titulo, subjectId, prazo, dataPlanejada, duracaoEstimadaMin, status }]`, ordenado pelo prazo.
  - `POST /tasks` recebe `{ titulo, subjectId, prazo, dataPlanejada, duracaoEstimadaMin }` e devolve 201 com a tarefa criada com status `pendente`.
  - `PATCH /tasks/:id` recebe qualquer subconjunto dos campos, incluindo `status`, e devolve a tarefa.
  - `status` é `pendente`, `em_andamento` ou `concluida` (na tela: Pendente, Em andamento, Concluída). Datas em ISO 8601 UTC; `subjectId`, `dataPlanejada` e `duracaoEstimadaMin` podem ser `null`. Na leitura, `prazo` também pode vir `null` (tarefa criada fora da tela, como pelo Planejador); a lista mostra "Não definido". Ao editar uma tarefa assim, o formulário pede o prazo para salvar, porque a API exige `prazo` na escrita.
  - Erros no formato padrão `{ "error": { "code", "message" } }`: 400 `VALIDATION_ERROR`, 401 `UNAUTHORIZED`, 404 `NOT_FOUND`.
- Matéria é opcional na tarefa ("Sem matéria"): TAR-05 só exige título e prazo, e o cadastro de matérias (TAR-09 a TAR-12) não está neste card. O seletor lista as matérias que a API devolver.
- Prazo é obrigatório; data planejada e duração estimada são opcionais. A duração é em minutos, inteiro de 1 a 1.440.
- Prazo e data planejada usam campo de data e hora. O valor digitado vale no fuso America/Sao_Paulo e vai para a API em UTC (`paraUtc`); a lista mostra no mesmo fuso (`paraFusoDoUsuario`), ambos de `lib/datas`.
- Os filtros são aplicados no front sobre a lista já carregada. A lista de uma pessoa é pequena e isso evita outra rodada à API a cada troca.
- O formulário é um painel na própria tela, não um modal: fecha com Esc ou Cancelar e devolve o foco ao botão que o abriu.
- A lista usa a consulta do GRA-01 (`useRequisicao`, com limite de 90 segundos), agora com chave fixa para que criar, editar e mudar o status atualizem a lista pelo cache do TanStack Query, sem recarregar a página.
- O mock guarda matérias e tarefas no `localStorage`, separadas pela pessoa da sessão do mock, e responde 401 sem sessão. Marcado `TODO(GRA-03)`; sai junto com o `handlersDeAuth`, quando os e2e rodarem contra a API real (ver F5 em `specs/GRA-03-api-tarefas.md`).

## 7. Fora de escopo

- Excluir tarefa (rota existe no contrato, mas o card não pede; ação destrutiva exige confirmação).
- Cadastro e lista de matérias: TAR-09 a TAR-13.
- API real e autorização no back: GRA-03 (TAR-02, TAR-04, gravação em UTC no banco).
- Filtros na URL e ordenação escolhida pela pessoa.
