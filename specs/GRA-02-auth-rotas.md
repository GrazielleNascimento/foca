---
sidebar_position: 5
---

# Spec GRA-02: cadastro, login e proteção de rotas

## 1. Problema

Hoje qualquer pessoa abre a aplicação e vê a área de tarefas, sem conta. Sem tela de cadastro e login, não há como vincular os dados a uma pessoa nem testar o primeiro fluxo de ponta a ponta (TAR-01).

## 2. Solução

Duas telas, cadastro e login, com formulários acessíveis e mensagem de erro em cada campo. Sem sessão, a pessoa só vê o login. Depois do cadastro, a aplicação abre a lista de tarefas. Um botão Sair encerra a sessão. O front usa o cliente do Better Auth. Enquanto a API real (ANI-05) não chega, o mock da API responde às rotas de autenticação, e a troca para a sessão real acontece só ao desligar o mock.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| AUT-01 | Se um campo do formulário de cadastro ou de login estiver vazio ou inválido, então o sistema deve mostrar a mensagem de erro junto ao campo e ligá-la a ele para leitores de tela. | componente |
| AUT-02 | Se a pessoa não tiver sessão, então o sistema deve mostrar a tela de login em vez do conteúdo da aplicação. | componente |
| TAR-01 | Quando uma pessoa se cadastrar com e-mail e senha válidos, o sistema deve criar a conta e abrir a lista de tarefas. | componente, e2e |
| AUT-03 | Quando a pessoa entrar com e-mail e senha corretos, o sistema deve abrir a lista de tarefas. | componente |
| AUT-04 | Quando a pessoa acionar Sair, o sistema deve encerrar a sessão e mostrar a tela de login. | componente |
| AUT-05 | Se a API recusar o cadastro ou o login, então o sistema deve mostrar uma mensagem em português correspondente ao motivo, sem detalhes técnicos. | componente |
| AUT-06 | Se a verificação da sessão falhar, então o sistema deve avisar que não foi possível verificá-la e oferecer tentar de novo, sem mostrar o login. | componente |
| AUT-07 | Se o logout falhar, então o sistema deve avisar a pessoa e manter a sessão. | componente |

Verificado por (testes):

| ID | Teste |
|---|---|
| AUT-01 | `apps/web/src/features/auth/components/FormularioDeAcesso.test.tsx` |
| AUT-02 | `apps/web/src/features/auth/components/PortaoDeSessao.test.tsx` |
| TAR-01 | `PortaoDeSessao.test.tsx` e `apps/web/e2e/auth.spec.ts` |
| AUT-03 | `PortaoDeSessao.test.tsx` |
| AUT-04 | `PortaoDeSessao.test.tsx` |
| AUT-05 | `PortaoDeSessao.test.tsx` |
| AUT-06 | `PortaoDeSessao.test.tsx` |
| AUT-07 | `PortaoDeSessao.test.tsx` |

## 4. Cenários BDD

```
Cenário: sem sessão, abre o login (AUT-02)
  Dado que a pessoa não tem sessão
  Quando ela abre a aplicação
  Então vê o formulário de login e não vê as abas

Cenário: cadastro abre as tarefas (TAR-01)
  Dado que a pessoa está na tela de cadastro
  Quando ela envia e-mail e senha válidos
  Então a conta é criada e a aba Tarefas abre

Cenário: erro por campo (AUT-01)
  Dado que a pessoa deixou o e-mail vazio
  Quando ela envia o formulário
  Então a mensagem aparece junto ao campo de e-mail e o foco vai para ele

Cenário: sair (AUT-04)
  Dado que a pessoa tem sessão
  Quando ela aciona Sair
  Então a tela de login aparece
```

## 5. Fatias verticais

Registro de rastreio das fatias entregues. A fatia 3 nasceu de um pedido feito depois das duas primeiras (ajustes da revisão do card).

**Fatia 1: formulário de acesso.** Cobre AUT-01 e AUT-05.
- Camadas: componente de tela e teste de componente.
- Dependência: nenhuma.
- Entrega: formulário de cadastro e de login com mensagem de erro por campo, ligada ao campo para leitores de tela, foco no primeiro campo inválido e exibição do erro devolvido por quem envia.
- Arquivos: `apps/web/src/features/auth/components/FormularioDeAcesso.tsx` e `.test.tsx`, `apps/web/src/lib/ui/input.tsx`, `apps/web/src/lib/ui/label.tsx`.

**Fatia 2: portão de sessão, cliente e mock.** Cobre AUT-02, TAR-01, AUT-03, AUT-04 e AUT-05.
- Camadas: cliente do Better Auth, mock da API (MSW), hook de sessão, componente de portão, botão Sair na casca, teste de componente e e2e.
- Dependência: fatia 1. A API real (ANI-05) não é necessária, o mock a substitui.
- Entrega: sem sessão aparece o login, com sessão aparece a casca. Cadastro e login abrem a lista de tarefas, e Sair volta ao login.
- Arquivos: `apps/web/src/features/auth/` (`components/PortaoDeSessao.tsx`, `hooks/useSessao.ts`, `hooks/useAcaoSair.ts`, `services/clienteDeAuth.ts`, `services/acesso.ts`), `apps/web/src/lib/mocks/auth.ts` e `handlers.ts`, `apps/web/src/lib/layout/Casca.tsx`, `apps/web/src/main.tsx`, `apps/web/e2e/auth.spec.ts` e `apoio.ts`.
- Pendência: `TODO(ANI-05)`. Remover `handlersDeAuth` de `handlers.ts` quando a autenticação real entrar.

**Fatia 3: falhas de rede.** Cobre AUT-06 e AUT-07.
- Camadas: hook de sessão, componente de portão e teste de componente.
- Dependência: fatia 2.
- Entrega: se a checagem da sessão falhar, a tela avisa e oferece "Tentar de novo" em vez de mostrar o login. Se o logout falhar, a tela avisa e mantém a sessão.
- Arquivos: `apps/web/src/features/auth/hooks/useSessao.ts`, `components/PortaoDeSessao.tsx` e `.test.tsx`.

A ordem foi 1, depois 2, depois 3.

## 6. Decisões de implementação

- Cliente: `better-auth/react`, com `basePath` `/api/v1/auth` (tabela de rotas de `docs/arquitetura.md`). Um único arquivo, `features/auth/services/clienteDeAuth.ts`, cria o cliente. Telas não o importam direto, usam o hook `useSessao`.
- Mock de sessão: handlers MSW das rotas do Better Auth (`/sign-up/email`, `/sign-in/email`, `/get-session`, `/sign-out`) em `lib/mocks/auth.ts`, com a sessão guardada no `localStorage`. É o único ponto a remover quando a API real entrar (`TODO(ANI-05)`).
- Proteção de rotas: o app não tem roteador. O `PortaoDeSessao` decide entre login, cadastro e casca. Cada uma é uma tela do mesmo endereço.
- O Better Auth exige um nome: o formulário só pede e-mail e senha e usa a parte do e-mail antes do @ como nome.
- Regras de senha do formulário seguem o padrão do Better Auth: mínimo de 8 caracteres.

## 7. Fora de escopo

- Recuperar senha, verificação de e-mail e login social.
- Rotas por URL (React Router).
- API real de autenticação: ANI-05.
