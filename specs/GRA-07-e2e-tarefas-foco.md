---
sidebar_position: 10
---

# Spec GRA-07: e2e de tarefas e foco

## 1. Problema

Os critérios de tarefas e de foco marcados como "e2e" eram verificados só com o mock da API (`apps/web/e2e`) ou nem isso: o timer de foco não tinha e2e. Nada provava que a tela, a API e o banco funcionam juntos nesses fluxos.

## 2. Solução

Dois arquivos novos na suíte da pilha real (ANI-08, `e2e/tests`), com a API, o front e o Postgres de teste de verdade. Cada teste entra com `logar()` (conta nova por teste) e, além de olhar a tela, confere na API o que foi salvo.

Não há critério novo: esta spec só liga os critérios existentes aos testes.

## 3. Rastreabilidade

| ID | Origem | Teste | O que o e2e confere |
|---|---|---|---|
| TAR-03 | `specs/tarefas.md` | `e2e/tests/tarefas.spec.ts` | A tarefa criada pela tela aparece na lista com o prazo no fuso de São Paulo, continua lá depois de recarregar e a API guardou o prazo em UTC |
| TAR-05 | `specs/tarefas.md` | `e2e/tests/tarefas.spec.ts` | Título vazio mostra o erro no campo, leva o foco a ele e nada é criado na API. O 400 da API está nos testes de rota (TAP-07, GRA-03) |
| TAR-06 | `specs/tarefas.md` | `e2e/tests/tarefas.spec.ts` | Mudar o status faz o PATCH (200), atualiza sem recarregar a página e o valor persiste |
| FOC-01 | `specs/foco.md` | `e2e/tests/foco.spec.ts` | Iniciar faz o POST (201), a sessão aberta existe na API com o início no relógio do servidor e o timer anda |
| FOC-02 | `specs/foco.md` | `e2e/tests/foco.spec.ts` | Com a aba oculta o timer para, fica pausado e conta 1 distração |
| FOC-03 | `specs/foco.md` | `e2e/tests/foco.spec.ts` | Ao voltar, aparece o aviso com Retomar; retomar volta a contar, e ao encerrar a API guarda 1 distração e um tempo efetivo menor que o decorrido |

## 4. Decisões

- A saída da aba é simulada: o Chromium headless não muda `document.visibilityState` quando outra aba vem para a frente (conferido em 12/12/2026). O teste define `visibilityState` e `hidden` e dispara `visibilitychange`, como o navegador faz; tela, API e banco são reais.
- Os testes de foco esperam o timer chegar a um valor (`toHaveText('00:02')`) em vez de esperar um tempo fixo, e usam limites folgados na conta do tempo efetivo, para não falhar em máquina lenta. Rodaram 5 vezes seguidas sem falha.
- Os e2e com o mock (`apps/web/e2e/tarefas.spec.ts`) continuam até a remoção do mock, em PR separado (decisão 54).

## 5. Fora de escopo

- Remover o mock e os e2e do front com mock.
- e2e de FOC-04 e FOC-05: são critérios de rota, cobertos no GRA-05.
