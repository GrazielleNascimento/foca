---
sidebar_position: 5
---

# Spec ANI-05: autenticação com Better Auth

## 1. Problema

O front já tem cadastro, login e portão de sessão rodando sobre um mock. A API ainda só autentica pelo cabeçalho de teste, então nenhuma rota privada real é segura e os dados não são separados por pessoa.

## 2. Solução

O Better Auth roda dentro da API (`apps/api/src/lib/auth.ts`), com o adaptador do Prisma, cadastro e login por e-mail e senha e sessão em cookie. As rotas ficam em `/api/v1/auth/*` e o `requireAuth` passa a ler a sessão real; o bypass de teste continua só com `NODE_ENV=test`. As tabelas `User`, `Session`, `Account` e `Verification` entram por uma nova migration, e o `userId` de todas as tabelas de dados ganha chave estrangeira para `User` com exclusão em cascata. O CORS libera só o `WEB_ORIGIN`, com cookies.

Fora desta base: limite de tentativas de login (rate limit), cabeçalhos de segurança e verificação de e-mail ficam na ANI-07 e depois; o login social não faz parte do escopo.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| SES-01 | Quando alguém se cadastrar com nome, e-mail e senha válidos, o sistema deve criar a conta e abrir a sessão em um cookie httpOnly com SameSite=Lax, sem devolver a senha. | rota |
| TAR-02 | Se uma requisição a rotas privadas chegar sem sessão válida, então o sistema deve responder 401 no formato padrão de erro. | rota |
| SES-02 | Quando a requisição a uma rota privada trouxer o cookie de uma sessão válida, o sistema deve atender como aquela pessoa e mostrar só os dados dela. | rota |
| SES-03 | Se a senha estiver errada ou a conta não existir, então o sistema deve recusar o login com 401 e o mesmo código de erro nos dois casos. | rota |
| SES-04 | Se o e-mail já estiver cadastrado, ou a senha tiver menos de 8 caracteres, então o sistema deve recusar o cadastro. | rota |
| SES-05 | Quando a pessoa sair, o sistema deve encerrar a sessão, de modo que o mesmo cookie deixe de valer. | rota |
| SES-06 | O sistema deve liberar CORS apenas para o `WEB_ORIGIN`, com credenciais. | rota |
| SES-07 | Enquanto estiver em produção, o sistema deve marcar o cookie de sessão como Secure. | rota |
| DB-10 | O sistema deve ter, em toda tabela de dados do usuário, chave estrangeira de `userId` para `User`, e recusar dados de um usuário que não existe. | unitário (migration) |
| DB-11 | Quando um usuário for excluído, o sistema deve excluir junto suas sessões, contas e dados, e só os dele. | unitário (migration) |
| DB-12 | O sistema deve permitir um único usuário por e-mail. | unitário (migration) |
| DB-13 | Quando a migration rodar em um banco que já tem dados, o sistema deve criar um usuário para cada `userId` existente e não perder nenhum dado. | unitário (migration) |

## 4. Cenários BDD

```
Cenário: dados separados por pessoa (SES-02)
  Dado que Ana e Beto têm conta e sessão
  Quando Ana cria uma nota e Beto lista as notas
  Então Beto não vê a nota da Ana, e abrir a nota da Ana pelo id responde 404

Cenário: sair (SES-05)
  Dado uma pessoa com sessão aberta
  Quando ela aciona sair
  Então o mesmo cookie passa a receber 401 nas rotas privadas
```

## 5. Rastreabilidade

| ID | Teste |
|---|---|
| SES-01 a SES-07, TAR-02 | `apps/api/src/modules/auth/auth.test.ts` (Better Auth de verdade, banco em memória) |
| DB-10 a DB-13 | `apps/api/src/db/migration.test.ts` (PGlite, aplica as duas migrations) |

Verificado também à mão, com o cliente Prisma real sobre um Postgres em memória: cadastro, rota privada com e sem cookie, login, `get-session` e sair.

## 6. Como o time usa

- Rota privada nova: `router.use('/recurso', requireAuth)` e `currentUser(req).id`, como no módulo `exemplo`.
- Teste com sessão real: `buildAuthTestApp()` de `src/test/helpers.ts`. Para o resto, `buildTestApp()` e `como(app, 'u1')`.
- O front não muda: `clienteDeAuth` já aponta para `/api/v1/auth`. Sem o mock, `npm run dev` repassa `/api` para a API local (proxy do Vite); suba a API com `npm run dev:api`.
- A migration chega ao Neon pelo deploy (ANI-06). Em bancos que já têm dados (a branch `dev` semeada), ela cria um usuário sem senha para cada `userId` existente antes de ligar as chaves estrangeiras (DB-13), então não precisa zerar o banco: `npm run db:migrate:deploy`.
