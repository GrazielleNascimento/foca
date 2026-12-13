---
sidebar_position: 9
---

# Spec GRA-06: tela do timer de foco

## 1. Problema

A aba Foco mostra só o título. A pessoa não consegue cronometrar uma sessão de estudo, e o FOCA não sabe quando ela saiu da aba para se distrair. Sem a tela, a API do GRA-05 não recebe sessões e o Agente Planejador fica sem histórico de foco.

## 2. Solução

Uma tela na aba Foco com o cronômetro grande, os botões Iniciar, Pausar, Retomar e Encerrar, a contagem de distrações e o resumo do dia. A lógica do timer fica no hook `useFocusTimer`: o tempo efetivo é a soma dos trechos em que o timer rodou, medida pelo relógio (`Date.now()`), e não pela contagem de ticks, então não atrasa quando o navegador segura o `setInterval`. A Page Visibility API (`visibilitychange`) detecta a saída da aba. Iniciar chama `POST /focus-sessions` e Encerrar chama `PATCH /focus-sessions/:id`, no contrato do GRA-05.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| FOC-01 | Quando o usuário iniciar uma sessão de foco, o sistema deve começar a contagem e registrar o início. | hook, componente, e2e |
| FOC-02 | Quando a aba ficar oculta durante uma sessão ativa, o sistema deve pausar o timer e contar uma distração. | hook, componente, e2e |
| FOC-03 | Quando o usuário voltar à aba, o sistema deve mostrar um aviso e permitir retomar. | componente, e2e |
| TFO-01 | Quando a pessoa pausar e depois retomar, o sistema não deve contar o tempo pausado nem uma distração. | hook |
| TFO-02 | Quando a pessoa encerrar a sessão, o sistema deve enviar os segundos efetivos e as distrações, mostrar a confirmação com o tempo salvo e voltar o timer a zero. | hook, componente |
| TFO-03 | Se a API recusar ou não concluir o início ou o encerramento, então o sistema deve mostrar a mensagem em português, sem detalhes técnicos, e manter o tempo e as distrações para tentar de novo. | hook, componente |
| TFO-04 | Quando a pessoa abrir a aba Foco ou encerrar uma sessão, o sistema deve mostrar os minutos focados, as distrações e as sessões do dia, no fuso America/Sao_Paulo. | componente |
| TFO-05 | Enquanto uma sessão estiver aberta, trocar de aba dentro do FOCA não deve perder o tempo nem as distrações. | componente (casca) |

FOC-01 a FOC-03 vêm de `specs/foco.md` (parte do front; os e2e com a API real estão no GRA-07). FOC-04 e FOC-05 são da API (GRA-05). TFO-01 a TFO-05 cobrem o que o card pede além deles: pausar, encerrar, erros, resumo e navegação.

Verificado por (testes):

| ID | Teste |
|---|---|
| FOC-01, FOC-02, TFO-01, TFO-02, TFO-03 | `apps/web/src/features/focus/hooks/useFocusTimer.test.tsx` |
| FOC-01, FOC-02, FOC-03, TFO-02, TFO-03, TFO-04 | `apps/web/src/features/focus/components/TelaDeFoco.test.tsx` |
| TFO-05 | `apps/web/src/lib/layout/AppShell.test.tsx` |
| FOC-01, FOC-02, FOC-03 (e2e) | `e2e/tests/foco.spec.ts` (GRA-07) |
| diaNoFuso (TFO-04) | `apps/web/src/lib/datas/datas.test.ts` |

## 4. Cenários BDD

```
Cenário: sair da aba durante o foco (FOC-02, FOC-03)
  Dado que a pessoa iniciou uma sessão de foco
  Quando ela troca para outra aba do navegador e volta
  Então o timer está pausado, conta 1 distração e mostra o aviso com "Retomar"

Cenário: encerrar a sessão (TFO-02, TFO-04)
  Dado que a pessoa focou 25 minutos com 2 distrações
  Quando ela clica em Encerrar
  Então vê "Sessão salva: 25 min de foco e 2 distrações", o timer volta a 00:00 e o resumo de hoje soma a sessão

Cenário: falha ao salvar (TFO-03)
  Dado que a API está fora do ar
  Quando a pessoa clica em Encerrar
  Então vê a mensagem de erro e o tempo continua na tela para tentar de novo
```

## 5. Fatias verticais

| Fatia | Conteúdo | Critérios |
|---|---|---|
| F1 | Hook `useFocusTimer` com a Page Visibility API simulada nos testes, service e tipos do contrato | FOC-01, FOC-02, TFO-01, TFO-02, TFO-03 |
| F2 | Tela `TelaDeFoco` com aviso de retorno, erros, resumo do dia, mock da API e casca que mantém a aba montada | FOC-03, TFO-04, TFO-05 e a parte de tela dos demais |

## 6. Decisões de implementação

- O tempo efetivo vem do relógio (`Date.now()`) e o `setInterval` só redesenha a tela. Navegador que segura timers em segundo plano não distorce a conta.
- A contagem começa quando a API confirma o início (`POST` com resposta 201). A API usa o próprio relógio para o início e aceita 5 segundos de folga, então o efetivo enviado nunca passa do decorrido no servidor.
- Pausa feita pela pessoa não conta distração. Aba oculta com o timer pausado também não conta: a sessão não estava ativa.
- Encerrar congela o tempo antes de chamar a API. Se a API falhar, o mesmo valor é enviado ao tentar de novo. "Descartar" limpa a tela sem salvar; a sessão aberta na API é encerrada com 0 segundos quando a próxima começar (FAP-10 do GRA-05).
- A casca passa a manter montadas as telas das abas e esconde as inativas com `hidden`, para o timer continuar ao trocar de aba dentro do FOCA. Trocar de aba do FOCA não é distração: a página continua visível.
- Recarregar a página perde o timer da tela. A sessão aberta na API vira sessão abandonada com 0 segundos na próxima vez que a pessoa iniciar.
- O resumo do dia usa `GET /focus-sessions/resumo` com `de` e `ate` iguais ao dia de hoje em São Paulo (`diaNoFuso` de `lib/datas`) e é atualizado pelo cache do TanStack Query depois de encerrar.
- O mock da API (`lib/mocks/foco.ts`) guarda as sessões no `localStorage`, por pessoa da sessão do mock, como o de tarefas.

## 7. Fora de escopo

- e2e de FOC-01 a FOC-03: GRA-07 (`specs/GRA-07-e2e-tarefas-foco.md`).
- Vincular a sessão a uma matéria ou tarefa (exige mudar o schema).
- Meta de tempo, contagem regressiva e som de alerta.
- Recuperar o timer depois de recarregar a página.
- Histórico de vários dias na tela (a API já oferece; o Planejador lê pela tool `consultar_foco`).
