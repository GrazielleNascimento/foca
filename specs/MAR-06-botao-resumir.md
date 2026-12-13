---
sidebar_position: 11
---

# Spec MAR-06 (etapa 2): botão Resumir

## 1. Problema

A API de resumos (MAR-06, etapa 1) e a tool `gerar_resumo` já existem, mas a aba Materiais ainda é uma página em branco: a pessoa não vê seus materiais nem consegue pedir um resumo.

## 2. Solução

Uma tela mínima na aba Materiais, no padrão da tela de Tarefas (`Consulta`, `useRequisicao`, mocks por MSW):

- **Lista** dos materiais da pessoa (`GET /materials`): título, tipo e data de criação.
- **Seletor Curto/Médio** (padrão Médio) e **botão Resumir** em cada material, que chama `POST /summaries` (a mesma rota e o mesmo service da tool `gerar_resumo`, CON-14).
- **Resumo exibido** no próprio item: título, resumo, pontos-chave e perguntas de revisão. **Ocultar resumo** recolhe o resumo aberto (inclusive o recém-gerado) e **Ver resumo** abre de novo, sem chamar o `POST` nem gastar cota.
- **Último resumo:** ao abrir a aba, o front faz **uma única** chamada `GET /summaries` (sem filtro), junto com `GET /materials`, e agrupa por material: o primeiro de cada um é o mais recente. O conteúdo vem de `GET /summaries/:id` só quando a pessoa aperta **Ver resumo** (a lista não traz o conteúdo). O botão passa a se chamar **Resumir de novo**, que gera outro resumo e gasta cota.
- **Erros:** carregamento, vazio, erro da lista, 429 (`DAILY_LIMIT_REACHED` e `RATE_LIMITED`) e 503, sempre com a mensagem da API.
- **Sem resposta (rede ou tempo esgotado) no `POST /summaries`:** o resumo pode ter sido salvo mesmo assim. Antes de permitir nova tentativa, a tela consulta `GET /summaries`, mostra o resumo se ele já foi salvo e avisa que ele ainda pode estar sendo gerado. O `POST` nunca é repetido sozinho.

Fora do escopo: upload, gravação, ditado, chat, excluir ou editar resumos, escolher matéria e o agente de Conteúdos (MAR-07).

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| RSF-01 | Quando a pessoa abrir a aba Materiais, o sistema deve listar os materiais dela, do mais recente ao mais antigo, com título, tipo e data. | componente |
| RSF-02 | Enquanto a lista carrega, o sistema deve mostrar o estado de carregamento; após 90 segundos sem resposta, uma mensagem de erro com "Tentar de novo". | componente |
| RSF-03 | Se a pessoa não tiver materiais, então o sistema deve mostrar uma frase curta, sem ação de criar (upload e ditado ficam para outro card). | componente |
| RSF-04 | Se a lista falhar, então o sistema deve mostrar a mensagem da API ou a genérica, com "Tentar de novo". | componente |
| RSF-05 | Quando a pessoa escolher Curto ou Médio e apertar Resumir, o sistema deve enviar `POST /summaries` com `materialId` e `tamanho` (padrão `medio`), desabilitar só o botão daquele material e mostrar "Resumindo…" até a resposta. | componente |
| RSF-06 | Quando o resumo for gerado (201), o sistema deve mostrar título, resumo, pontos-chave e perguntas de revisão, e o botão deve virar "Resumir de novo". | componente |
| RSF-07 | Quando a aba abrir, o sistema deve buscar materiais e resumos com **uma única** chamada `GET /summaries` (mais `GET /materials`), tratar o primeiro resumo de cada material como o último e buscar o conteúdo em `GET /summaries/:id` só quando a pessoa apertar "Ver resumo"; o botão deve ser "Resumir de novo" nos materiais que já têm resumo. | componente, mock |
| RSF-08 | Se a API responder 429 (`DAILY_LIMIT_REACHED` ou `RATE_LIMITED`), então o sistema deve mostrar a mensagem da API junto ao material, sem perder o resumo já exibido, e permitir tentar de novo. | componente |
| RSF-09 | Se a API responder 503 (`AI_UNAVAILABLE`), então o sistema deve mostrar a mensagem da API junto ao material, sem perder o resumo já exibido, e manter o botão ativo. | componente |
| RSF-10 | Se a API responder erro sem mensagem utilizável, então o sistema deve mostrar a mensagem genérica em português, sem detalhe técnico. | componente |
| RSF-11 | O resumo exibido deve ser texto puro (sem interpretar HTML ou Markdown), com a lista de pontos-chave e de perguntas em listas semânticas. | componente |
| RSF-12 | O front deve chamar só a API (nunca o modelo) e o resumo gerado pelo botão deve ser o mesmo registro que a tool `gerar_resumo` cria: mesma rota, mesmo corpo `{ materialId, foco?, tamanho }` e mesmo formato de resposta. | componente; CON-14 (lado da tela) |
| RSF-13 | Se o `POST /summaries` falhar sem resposta da API (rede ou 90 segundos sem resposta), então o sistema deve manter o botão daquele material desabilitado, consultar `GET /summaries` uma vez e comparar com os resumos que o material já tinha: se houver resumo novo, deve mostrá-lo e avisar que a resposta demorou mas o resumo foi salvo; se não houver, deve avisar que o resumo ainda pode estar sendo gerado e orientar a conferir antes de pedir outro. Só depois da consulta o botão volta a ficar ativo. O `POST` nunca é repetido automaticamente. | componente |
| RSF-14 | Enquanto um resumo estiver aberto no item, o sistema deve mostrar o botão "Ocultar resumo" com `aria-expanded="true"`; ao apertá-lo, deve recolher o resumo (inclusive o recém-gerado) e mostrar "Ver resumo" com `aria-expanded="false"`; ao apertar "Ver resumo" de novo, deve abrir o resumo outra vez. Ocultar e reabrir não devem chamar `POST /summaries` (nem gastar cota) e nem repetir `GET /summaries/:id` de um resumo já carregado. | componente |

Notas:
- CON-14 (lado da tela) fecha aqui: o botão usa `POST /summaries`, a mesma rota e service da tool (testado na etapa 1).
- MAT-08 (material de outra pessoa dá 404) já está coberto na API; no front, 404 cai na mensagem da API (RSF-04/RSF-10).

## 4. Contrato consumido (já existe na API)

| Rota | Uso |
|---|---|
| `GET /api/v1/materials` | Lista `{ id, tipo, titulo, subjectId, criadoEm }`, mais recentes primeiro |
| `GET /api/v1/summaries?materialId=` | Lista `{ id, materialId, titulo, criadoEm }`, mais recentes primeiro |
| `GET /api/v1/summaries/:id` | Resumo completo `{ id, materialId, titulo, resumo, pontosChave, perguntasRevisao, criadoEm }` |
| `POST /api/v1/summaries` | Corpo `{ materialId, foco?, tamanho: "curto" \| "medio" }`; 201 com o resumo completo |

Erros usados: 429 `DAILY_LIMIT_REACHED` (a mensagem diz quando reinicia), 429 `RATE_LIMITED`, 503 `AI_UNAVAILABLE`, 404 `NOT_FOUND`, 401.

`ErroApi` ganha `status` e `codigo` (campos novos, sem mudar `mensagem`), para a tela distinguir 429 e 503 sem comparar texto. O `foco` não entra na tela (só o seletor de tamanho).

## 5. Cenários BDD

```
Cenário: lista vazia (RSF-03)
  Dado que a pessoa não tem materiais
  Quando ela abre a aba Materiais
  Então vê "Você ainda não tem materiais." e nenhum botão Resumir

Cenário: resumir (RSF-05, RSF-06)
  Dado um material sem resumo
  Quando ela escolhe "Curto" e aperta Resumir
  Então o botão daquele material mostra "Resumindo…" e depois aparecem título, resumo, pontos-chave e perguntas
  E o botão vira "Resumir de novo"

Cenário: ocultar e abrir de novo (RSF-14)
  Dado um resumo aberto, recém-gerado ou aberto por "Ver resumo"
  Quando a pessoa aperta "Ocultar resumo"
  Então o resumo some, o botão vira "Ver resumo" com aria-expanded false e nada é chamado na API
  E ao apertar "Ver resumo" o mesmo resumo volta, sem POST

Cenário: já tem resumo (RSF-07)
  Dado um material que já foi resumido
  Quando a pessoa abre a aba Materiais
  Então o último resumo aparece com o conteúdo de GET /summaries/:id
  E o botão é "Resumir de novo"

Cenário: limite diário (RSF-08)
  Dado que o limite diário de resumos foi atingido
  Quando ela aperta Resumir
  Então vê a mensagem da API (com a hora em que reinicia) junto ao material

Cenário: muitas requisições (RSF-08)
  Dado que a API respondeu 429 RATE_LIMITED
  Quando ela aperta Resumir
  Então vê a mensagem da API e pode tentar de novo

Cenário: sem resposta, mas o resumo foi salvo (RSF-13)
  Dado que o POST /summaries falhou por rede ou tempo esgotado
  Quando a tela consulta GET /summaries e encontra um resumo novo do material
  Então mostra esse resumo e avisa que a resposta demorou, mas o resumo foi salvo
  E o botão só volta a ficar ativo depois da consulta, sem repetir o POST

Cenário: sem resposta e nada salvo (RSF-13)
  Dado que o POST /summaries falhou por rede ou tempo esgotado
  Quando a tela consulta GET /summaries e não encontra resumo novo
  Então avisa que o resumo ainda pode estar sendo gerado e orienta a conferir antes de pedir outro

Cenário: IA fora do ar (RSF-09)
  Dado que a API respondeu 503 AI_UNAVAILABLE
  Quando ela aperta Resumir
  Então vê a mensagem da API, o resumo anterior continua na tela e o botão segue ativo
```

## 6. Arquivos

| Arquivo | Mudança |
|---|---|
| `apps/web/src/features/materials/types/material.ts` | novo: schemas Zod de material, item de lista e resumo |
| `apps/web/src/features/materials/services/materiais.ts` e `resumos.ts` | novos: `carregarMateriais` e `listarResumos` (uma única `GET /summaries`), `buscarResumo`, `gerarResumo` |
| `apps/web/src/features/materials/hooks/useMateriais.ts` | novo (a geração do resumo fica em `ItemDeMaterial.tsx`, com estado por material) |
| `apps/web/src/features/materials/components/TelaDeMateriais.tsx`, `ItemDeMaterial.tsx`, `ResumoExibido.tsx` e testes | novos |
| `apps/web/src/lib/api/cliente.ts` | `ErroApi` com `status` e `codigo` (opcionais: falta de `status` indica que não houve resposta) e novo `comLimiteDeTempo` (90 segundos, para o `POST`) e `MENSAGEM_TEMPO_ESGOTADO` exportada; `useRequisicao` só passa a importar a mensagem |
| `apps/web/src/lib/mocks/materiais.ts` e `handlers.ts` | handlers MSW de materiais e resumos (dois materiais de exemplo sem dados), com gatilhos por título: "limite" (429 `DAILY_LIMIT_REACHED`), "muitas" (429 `RATE_LIMITED`) e "fora" (503) |
| `apps/web/src/lib/layout/Casca.tsx` e `App.tsx` | o aviso "chega em breve" só aparece nas abas sem tela (Materiais passa a ter); `App.tsx` passa `TelaDeMateriais` |
| `apps/web/e2e/materiais.spec.ts` | e2e do front com mock: resumir, resumir de novo, ver o último resumo, 429, 503 e vazio |
| `apps/web/src/lib/layout/AppShell.test.tsx`, `specs/GRA-01-base-front.md`, `docs/design.md` | FRO-03 passa a valer só para Planejar e Conteúdos |
| `specs/MAR-06-botao-resumir.md`, `specs/README.md`, `docs/decisoes.md` | esta spec, uma linha na lista e decisão registrada |

Sem mudança em `schema.prisma`, na API ou em dependências.

## 7. Decisões (aprovadas)

1. **Uma única `GET /summaries`** para achar o último resumo de cada material, agrupando no front (a lista vem do mais recente ao mais antigo e traz `materialId`), em vez de uma chamada por material.
2. **Conteúdo sob demanda:** o resumo completo só é buscado ao apertar "Ver resumo". Um resumo recém-gerado já vem completo no 201.
3. **`ErroApi` com `status` e `codigo`:** mudança aditiva em `lib/api/cliente.ts`. Sem `status`, a falha foi de rede ou de tempo (RSF-13).
4. **Mensagens:** 429 e 503 mostram a mensagem da API como veio; a genérica só aparece sem mensagem utilizável.
5. **Sem resposta do POST:** tempo limite de 90 segundos no `POST /summaries` (o mesmo das consultas), recuperação por `GET /summaries` e nenhuma repetição automática (RSF-13).

## 8. Plano de testes (cada nome começa pelo ID)

- `TelaDeMateriais.test.tsx` (fetch simulado, no padrão de `TelaDeTarefas.test.tsx`): RSF-01 a RSF-14, inclusive a falha de rede e os 90 segundos sem resposta com relógio falso, conferindo que o `POST` é chamado uma vez só.
- `lib/api/erroApi.test.ts`: `ErroApi` guarda `status` e `codigo`, falha de rede não tem status, `comLimiteDeTempo`.
- Mock: handlers devolvem o mesmo contrato, inclusive o erro padrão; gatilhos "limite" (429 `DAILY_LIMIT_REACHED`), "muitas" (429 `RATE_LIMITED`) e "fora" (503) no título do material.
- `apps/web/e2e/materiais.spec.ts` (front com mock): resumir, resumir de novo, ver o último resumo depois de recarregar, limite diário, excesso de requisições, IA fora do ar e lista vazia. A falha de rede do `POST` (RSF-13) fica nos testes de componente, com o `fetch` simulado.
- Antes de commitar: `npm run lint && npm run typecheck && npm test && npm run build -w apps/web` e `npm run docs:build`.

## 9. Fora de escopo

- Upload, gravação, ditado e chat.
- Foco do resumo na tela (a API aceita, a tela não expõe).
- Excluir ou editar resumos; paginação.
