---
name: corrigir-testes-do-ci
description: Investiga e corrige testes que passam na máquina local e quebram no CI (pipeline de qualidade do GitHub Actions). Reproduz a falha na mesma versão de Node do CI antes de corrigir e confirma a correção nela. Use quando a pessoa colar um log de falha do CI, disser que a pipeline quebrou ou que "aqui passa e lá não".
---

# Skill: Corrigir testes que quebram no CI

## Objetivo
Fazer a pipeline voltar a passar corrigindo a causa, não o sintoma. Só dizer que está resolvido depois de ver a falha antiga e a correção rodando **na mesma versão de Node do CI**.

## Regras
- Nunca mudar uma asserção, apagar um teste, usar `.skip` ou aumentar timeout para "fazer passar". Se o teste estiver errado, explicar e pedir decisão.
- Não fazer commit, push nem criar branch. No fim, sugerir a mensagem de commit no padrão do AGENTS.md.
- Arquivos temporários (cópias de teste, binários de Node) ficam no scratchpad ou são apagados no fim.
- Não executar binário baixado sem a pessoa autorizar. Se a execução for negada, parar e pedir autorização, sem contornar.

## Passos

### 1. Ler o log do jeito certo
- Pegar o **primeiro** erro do log, não o último. Falhas em cascata (vários testes com a mesma mensagem) costumam ter uma causa só.
- Anotar: arquivo, nome do teste, mensagem e o que o DOM mostrava. Ex.: tela presa em "Não foi possível verificar sua sessão" quer dizer que a requisição falhou antes de chegar ao mock.

### 2. Descobrir a versão do CI
- Ler `.nvmrc` e `.github/workflows/ci.yml` (`node-version-file` ou `node-version`).
- Comparar com `node -v` local. Se forem diferentes, a validação local **não vale** até rodar na versão do CI.

### 3. Rodar na versão do CI
Em ordem de preferência:
1. `nvm use` ou `fnm use` (leem o `.nvmrc`).
2. Node oficial em zip de https://nodejs.org/dist/ extraído no scratchpad, rodando o vitest direto: `& "<pasta>\node.exe" ..\..\node_modules\vitest\vitest.mjs run` dentro de `apps/web`. Pedir autorização antes de executar.

### 4. Reproduzir antes de corrigir
- Copiar a versão commitada do teste para um arquivo temporário e rodar na versão do CI:
  `git show HEAD:<caminho>.test.tsx | Out-File -Encoding utf8 <pasta>/Antigo.tmp.test.tsx`
- Ver a mesma falha do log. Se não reproduzir, a causa é outra (ambiente do CI, variável, ordem dos testes): voltar ao passo 1. Apagar o arquivo temporário no fim.

### 5. Conferir as causas já conhecidas neste projeto
| Sintoma | Causa | Correção que funcionou |
|---|---|---|
| `Cannot read properties of undefined (reading 'clear')` em `localStorage` | Node 25 ou mais novo define um `localStorage` global `undefined` sem `--localstorage-file`, que esconde o do jsdom | Polyfill em memória em `apps/web/src/test/setup.ts`, aplicado só se `localStorage.clear` não for função |
| Requisição falha só no CI, tela cai no estado de erro, MSW não responde | Interceptação de rede do `msw/node` sobre o `fetch` nativo muda entre versões do Node | Não usar `msw/node` em teste unitário. Trocar o `fetch` com `vi.stubGlobal('fetch', vi.fn(fetchFalso))` e resolver os mesmos handlers com `getResponse` do `msw`, sem passar o `signal` do jsdom para o `Request`. Exemplo: `apps/web/src/features/auth/components/PortaoDeSessao.test.tsx` |
| Teste passa sozinho e falha junto com os outros, ou muda com a ordem | Estado em singleton entre testes (ex.: cliente do Better Auth guarda a sessão) | `vi.resetModules()` e `await import(...)` do componente dentro do `renderizar()` de cada teste; limpar `localStorage` e handlers no `afterEach` |
| `TypeError: target.removeEventListener is not a function` em `better-auth/dist/client/broadcast-channel.mjs`, como "Unhandled Error" com todos os testes passando | Ao desmontar, o nanostores espera 1 s para limpar o cliente do Better Auth. No CI (2 núcleos), o mesmo worker roda o arquivo seguinte e o temporizador dispara com o jsdom anterior já desmontado. Não reproduz em máquina com muitos núcleos | No `afterEach` do teste que monta o cliente: `vi.useFakeTimers(); cleanup(); vi.runOnlyPendingTimers(); vi.useRealTimers()`, antes de `vi.unstubAllGlobals()`. Exemplo: `apps/web/src/features/auth/components/PortaoDeSessao.test.tsx` |
| Erro de API de navegador (`matchMedia`, `speechSynthesis`, Page Visibility) | jsdom não implementa | Simular no `setup.ts` ou no próprio teste, nunca depender do global do Node |

Se a causa for nova, investigar a requisição ou API que falha (logar o erro real no ponto onde a aplicação troca por mensagem genérica) e acrescentar a linha nesta tabela no mesmo PR.

### 6. Validar
Na versão do CI:
- `npm test` completo, mais uma vez com `--sequence.shuffle`.
- A versão antiga do teste falha e a nova passa (prova de que a correção explica a falha).

Na raiz: `npm run lint && npm run typecheck`. Se mexeu em fluxo coberto por e2e, `npm run test:e2e`.

### 7. Relatório
- Causa em uma frase e como foi provada (falha reproduzida na versão X).
- Arquivos alterados.
- Resultado de cada comando, com números (ex.: 29 de 29).
- O que não foi validado e por quê.
- Mensagem de commit sugerida, ex.: `🐛 fix(test): ...`, com o corpo explicando a causa.
