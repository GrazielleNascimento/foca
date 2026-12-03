---
sidebar_position: 3
---

# Spec: timer de foco

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| FOC-01 | Quando o usuário iniciar uma sessão de foco, o sistema deve começar a contagem e registrar o início. | e2e |
| FOC-02 | Quando a aba ficar oculta durante uma sessão ativa, o sistema deve pausar o timer e contar uma distração. | e2e |
| FOC-03 | Quando o usuário voltar à aba, o sistema deve mostrar um aviso e permitir retomar. | e2e |
| FOC-04 | Quando a sessão for encerrada, o sistema deve salvar a duração efetiva e as distrações numa única transação. | rota |
| FOC-05 | Se um usuário tentar alterar a sessão de outro usuário, então o sistema deve responder 404. | rota (autorização) |
