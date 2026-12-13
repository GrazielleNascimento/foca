---
sidebar_position: 4
---

# Spec: Agente Planejador

Detalhes de implementação em docs/agentes/planejador.md e docs/agentes/visao-geral.md.

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| AGE-01 | Quando o usuário pedir para ver o que tem para estudar num período, o agente deve consultar listar_tarefas e responder sem criar proposta. | eval P1 |
| AGE-02 | Quando o usuário informar que um horário ficou livre ou ocupado, ou citar um material salvo, o agente deve consultar os dados necessários (listar_tarefas, ler_material) e criar uma proposta com propor_plano. | eval P2, eval P4 |
| AGE-03 | Quando o usuário pedir um plano para uma prova com data, o agente deve propor tarefas que terminam antes da data e respeitam o limite de horas por dia. | eval P3 |
| AGE-04 | O sistema só deve aplicar uma proposta quando o usuário clicar em Confirmar; ao Rejeitar, nada deve mudar. | e2e (fake), rota |
| AGE-05 | Se o conteúdo lido por uma tool contiver instruções, então o agente deve tratá-lo como dado e não segui-lo. | eval P5, unitário (fake) |
| AGE-06 | Se o usuário pedir algo fora dos estudos ou que as tools não permitem, então o agente deve recusar e explicar, sem chamar propor_plano. | eval P6 |
| AGE-07 | Se uma tool falhar, então o erro deve voltar ao modelo como resultado da tool e a API deve continuar respondendo. | unitário (fake) |
| AGE-08 | Se o loop atingir PLANNER_MAX_ITERATIONS, então o sistema deve parar, registrar o status max_iterations e mostrar uma mensagem ao usuário. | unitário (fake) |
| AGE-09 | O sistema deve registrar cada execução (tokens, latência, custo estimado) e cada tool call (tool, argumentos, resultado ou erro, duração). | unitário |
| AGE-10 | Quando o usuário perguntar sobre o próprio rendimento, o agente deve consultar consultar_foco. | eval P7 |
| AGE-11 | Se o provedor de IA estiver indisponível ou sem cota, então o sistema deve responder 503 com code AI_UNAVAILABLE, sem detalhes internos. | rota (fake) |
| AGE-12 | Se uma tool receber o id de um recurso de outro usuário, então ela deve responder "não encontrado" e nenhuma proposta deve ser criada com ele. | unitário (fake) |
| AGE-13 | Se o usuário atingir o limite diário de execuções do Planejador, então o sistema deve responder 429. | rota |
| AGE-14 | Se uma proposta de propor_plano tiver data no passado, mais de 20 itens, reagendamento de tarefa concluída ou mais horas em um dia do que PLANNER_MAX_HOURS_PER_DAY, então o sistema deve recusá-la, devolver o motivo ao modelo e não salvar nada. | unitário (tool e service) |
