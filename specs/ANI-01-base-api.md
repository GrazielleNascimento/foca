---
sidebar_position: 3
---

# Spec ANI-01: base da API

## 1. Problema

O time precisa de uma API onde cada pessoa plugue o seu módulo. Hoje não existe back-end: quem for construir tarefas, foco, materiais ou agentes não tem onde registrar rotas, não tem um formato único de erro, não tem como proteger uma rota privada e não consegue testar rotas sem login real.

## 2. Solução

Um app Express 5 em `apps/api`, com configuração validada na subida, erro padrão `{ "error": { "code", "message" } }`, middleware `requireAuth` com a interface final (`req.user.id`), bypass de teste restrito a `NODE_ENV=test`, logger, prefixo `/api/v1`, rota `/api/v1/health` e um registro único de módulos (`modules/index.ts`). O padrão routes, controller, service e repository nasceu num módulo de exemplo (`modules/exemplo`), removido na GRA-03; hoje o modelo é `modules/tasks`.

Esta base não tem banco nem autenticação real: o schema do Prisma vem na ANI-02 e o Better Auth na ANI-05.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| API-01 | Quando alguém chamar `GET /api/v1/health`, o sistema deve responder 200 com `{ "status": "ok" }`, sem exigir sessão. | rota |
| API-02 | Se uma rota falhar com erro esperado (validação, não autorizado, proibido ou não encontrado), então o sistema deve responder com o status correspondente e o corpo `{ "error": { "code", "message" } }`. | rota |
| API-03 | Se a rota chamada não existir, então o sistema deve responder 404 no formato de erro padrão. | rota |
| API-04 | Se ocorrer um erro inesperado, então o sistema deve responder 500 com mensagem genérica, sem expor detalhes internos. | rota |
| API-05 | Se o corpo da requisição for um JSON malformado, então o sistema deve responder 400 com o código `INVALID_JSON`. | rota |
| API-06 | Se uma requisição a rota privada chegar sem sessão válida, então o sistema deve responder 401. | rota |
| API-07 | Onde `NODE_ENV` for `test`, o sistema deve autenticar a requisição que enviar o cabeçalho `x-test-user-id` como esse usuário. | rota |
| API-08 | Se `NODE_ENV` não for `test`, então o sistema deve ignorar o cabeçalho `x-test-user-id` e responder 401. | rota |
| API-09 | Se uma variável de ambiente estiver inválida, então o sistema deve recusar a subida e listar o nome das variáveis problemáticas, sem mostrar seus valores. | unitário |
| API-10 | Onde `NODE_ENV` for `production`, o sistema deve exigir `DATABASE_URL`, `BETTER_AUTH_SECRET` (com ao menos 32 caracteres) e `BETTER_AUTH_URL`. | unitário |
| API-11 | Se um usuário tentar ler um recurso de outro usuário, então o sistema deve responder 404 sem revelar que ele existe. | rota (autorização) |
| API-12 | Se o corpo da requisição não passar na validação com Zod, então o sistema deve responder 400 com os nomes dos campos inválidos e sem repetir os valores enviados. | rota |

Os critérios API-11 e API-12 eram verificados no módulo de exemplo; desde a GRA-03 são exercitados nos módulos reais (`tasks.test.ts` e `subjects.test.ts`: TAP-07, TAP-14, TAP-15 e TAP-04). Os testes de `requireAuth` e do corpo JSON usam a rota `/api/v1/subjects`.

## 4. Cenários BDD

```
Cenário: rota privada sem sessão (API-06)
  Dado que a pessoa não está autenticada
  Quando ela chama GET /api/v1/subjects
  Então a resposta é 401 com { "error": { "code": "UNAUTHORIZED", "message": "..." } }

Cenário: bypass de teste só existe em teste (API-07, API-08)
  Dado que NODE_ENV é test
  Quando a requisição envia x-test-user-id: u1
  Então a rota privada responde como o usuário u1
  Mas se NODE_ENV for development ou production
  Então o cabeçalho é ignorado e a resposta é 401

Cenário: recurso de outro usuário (API-11)
  Dado que o usuário u1 criou uma tarefa
  Quando o usuário u2 tenta alterar essa tarefa pelo id
  Então a resposta é 404 e a tarefa continua intacta para u1

Cenário: configuração inválida (API-09)
  Dado que PORT=abc
  Quando a API tenta subir
  Então a subida falha listando PORT, sem imprimir o valor
```
