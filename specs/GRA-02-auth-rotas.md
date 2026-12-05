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

## 5. Decisões de implementação

- Cliente: `better-auth/react`, com `basePath` `/api/v1/auth` (tabela de rotas de `docs/arquitetura.md`). Um único arquivo, `features/auth/services/clienteDeAuth.ts`, cria o cliente. Telas não o importam direto, usam o hook `useSessao`.
- Mock de sessão: handlers MSW das rotas do Better Auth (`/sign-up/email`, `/sign-in/email`, `/get-session`, `/sign-out`) em `lib/mocks/auth.ts`, com a sessão guardada no `localStorage`. É o único ponto a remover quando a API real entrar (`TODO(ANI-05)`).
- Proteção de rotas: o app não tem roteador. O `PortaoDeSessao` decide entre login, cadastro e casca. Cada uma é uma tela do mesmo endereço.
- O Better Auth exige um nome: o formulário só pede e-mail e senha e usa a parte do e-mail antes do @ como nome.
- Regras de senha do formulário seguem o padrão do Better Auth: mínimo de 8 caracteres.

## 6. Fora de escopo

- Recuperar senha, verificação de e-mail e login social.
- Rotas por URL (React Router).
- API real de autenticação: ANI-05.
