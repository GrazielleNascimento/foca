# ADR 0002: Agente com loop próprio e confirmação humana

- Status: aceita
- Data: 01/12/2026
- Decisões relacionadas: 20 e 21 (decisoes.md). Generalizada pelo ADR 0004 para dois agentes.

## Contexto
O Agente Planejador de Estudos lê tarefas, resumos e sessões de foco e sugere mudanças no plano do usuário. Os SDKs oferecem function calling automático e agentes gerenciados, que executam o ciclo sozinhos. A rubrica exige que o loop (modelo, tool call, execução, resultado de volta ao modelo, nova decisão) esteja visível no código, com condição de parada e limite de iterações. Resumos colados pelo usuário entram no contexto do agente e podem conter instruções maliciosas.

## Decisão
- Implementar o loop em apps/api/src/agent/loop.ts, executando as tools no nosso código.
- Parar quando o modelo responder sem pedir tool, quando propor_plano for chamada com sucesso, ou ao atingir o limite de iterações do agente (hoje PLANNER_MAX_ITERATIONS, ver ADR 0004).
- O agente nunca altera dados diretamente: propor_plano salva uma proposta pendente, aplicada só quando o usuário clica em Confirmar.
- O agente não tem tool de exclusão.

## Alternativas consideradas
- Function calling automático do SDK: menos código, mas esconde o loop e o controle de parada.
- Tools que alteram dados direto: experiência mais fluida, mas um erro do modelo ou uma injection alteraria dados sem revisão.

## Consequências
- Positivas: loop testável e explicável no Demo Day pelo log; injection não consegue alterar dados sem o usuário ver.
- Negativas: um clique a mais para o usuário; mais código para manter.
