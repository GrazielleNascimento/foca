---
sidebar_position: 8
---

# Spec ANI-08: infraestrutura de e2e

## 1. Problema

Os testes e2e do front rodam só com o mock da API, então nada prova que cadastro, sessão e telas funcionam juntos com a API e o banco de verdade. Sem uma base comum, cada pessoa montaria a sua, e um teste mal configurado poderia apagar dados do banco de desenvolvimento ou da produção.

## 2. Solução

Uma suíte Playwright em `e2e/`, na raiz, que sobe a API e o front reais contra um Postgres só de testes, com `AI_PROVIDER`, `STT_PROVIDER` e `TTS_PROVIDER` iguais a `fake` (determinística e sem gastar cota). Um helper `loginAs` e fixtures reaproveitáveis deixam cada dono escrever os e2e dos seus fluxos. As migrations são aplicadas na subida e as contas de teste (e-mail `e2e-*@exemplo.test`) são apagadas antes e depois da suíte, com cascata para os dados delas.

O banco vem de `E2E_DATABASE_URL`, nunca de `DATABASE_URL`, e uma trava recusa bancos que não pareçam de teste. A API sobe com `NODE_ENV=development`, então o cabeçalho de bypass dos testes de rota não existe: a sessão é a real do Better Auth.

Os e2e do front com o mock (`apps/web/e2e`, porta 5174) continuam como estão. `npm run test:e2e` roda os dois conjuntos.

Fora desta base: os e2e dos fluxos de cada pessoa (tarefas, foco, materiais, agentes), que entram nos cards delas usando estas fixtures; e os provedores `fake` em si, que pertencem à entrega do núcleo dos agentes (até lá as variáveis ficam definidas e nada as lê).

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| E2E-01 | Quando `npm run test:e2e:real` rodar, o sistema deve aplicar as migrations no banco de teste, subir a API e o front reais, com os provedores de IA, voz e transcrição no fake, e rodar os testes de `e2e/tests`. | e2e (`auth.spec.ts`) |
| E2E-02 | Quando um teste chamar `loginAs`, o sistema deve deixar a página logada pela API real, criando uma conta nova ou entrando com uma conta existente, sem passar pela tela de login. | e2e (`auth.spec.ts`) |
| E2E-03 | Se `E2E_DATABASE_URL` faltar, não for uma URL, apontar para um banco remoto sem "test" ou "e2e" no nome, ou for igual à `DATABASE_URL` de um banco remoto, então o sistema deve recusar rodar antes de subir qualquer servidor, sem imprimir a URL. | e2e (`trava-do-banco.spec.ts`) |
| E2E-04 | Quando a suíte começar e terminar, o sistema deve apagar só as contas com e-mail `e2e-*@exemplo.test` e os dados delas, e nenhuma outra. | revisão (`limpeza.ts`) e execução manual |
| TAR-01 | Quando alguém se cadastrar com e-mail e senha válidos, o sistema deve criar a conta e abrir a lista de tarefas (critério da spec de tarefas, agora verificado com a API real). | e2e (`auth.spec.ts`) |

## 4. Rastreabilidade

| ID | Teste ou arquivo |
|---|---|
| E2E-01, E2E-02, TAR-01 | `e2e/tests/auth.spec.ts`, `e2e/playwright.config.ts`, `e2e/support/fixtures.ts` |
| E2E-03 | `e2e/tests/trava-do-banco.spec.ts`, `e2e/support/ambiente.ts` |
| E2E-04 | `e2e/support/limpeza.ts`, `global-setup.ts`, `global-teardown.ts` |

## 5. Como usar

Banco de teste, uma vez (Docker). Sem Docker, use um banco local seu ou um Postgres descartável de teste.

```
docker run --name estudos-pg-e2e -e POSTGRES_PASSWORD=postgres -p 5433:5432 -d postgres:17
```

Defina `E2E_DATABASE_URL=postgresql://postgres:postgres@localhost:5433/postgres` no `.env` (ou no terminal) e rode `npm run test:e2e:real`. Para rodar um arquivo só: `npm run test:e2e:real -- e2e/tests/auth.spec.ts`.

Escrevendo um e2e novo:

- Crie `e2e/tests/<fluxo>.spec.ts` e importe `test` e `expect` de `../support/fixtures` (não direto do Playwright).
- O nome do teste começa com o ID do critério: `TAR-04: bloqueia tarefa de outro usuário`.
- Use `logar()` para entrar sem passar pela tela, ou `usuario` para os dados de uma conta nova. Cada teste cria a sua conta, então não dependem uns dos outros.
- Todo e-mail precisa seguir `e2e-*@exemplo.test` (o `novoUsuario()` já faz isso); é só ele que a limpeza apaga.
- Dado de seed (`npm run db:seed`) não entra aqui: o e2e cria o que precisa pela API.

## 6. Limites conhecidos

- A API e o front sobem em portas próprias (3100 e 5175) e o Playwright não reaproveita servidores abertos: se a porta estiver ocupada, a suíte falha em vez de testar o servidor errado.
- A limitação de tentativas de login (ANI-07) é elevada só neste ambiente (`AUTH_RATE_LIMIT_MAX`), porque cada teste cria uma conta.
