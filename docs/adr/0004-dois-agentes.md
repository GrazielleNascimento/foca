# ADR 0004: Dois agentes especializados sobre um loop genérico

- Status: aceita
- Data: 02/12/2026
- Decisões relacionadas: 20, 21 e 28 (decisoes.md). Complementa o ADR 0002.

## Contexto
O produto passou a ter dois tipos de trabalho para a IA: organizar o tempo (tarefas, prazos, sessões de foco) e trabalhar o conteúdo das matérias (resumir, buscar, transformar em áudio e em vídeo). Juntos, seriam 9 tools num prompt só. A rubrica exige loop visível, limite de iterações e evals; o prazo é 14/12.

## Decisão
- Um loop genérico em apps/api/src/agent/loop.ts, que recebe uma AgentDefinition: nome, prompt, lista de tools, limite de iterações e regras de parada.
- Agente Planejador: listar_tarefas, consultar_foco, ler_material e propor_plano. Só altera dados por proposta confirmada.
- Agente de Conteúdos: listar_materiais, ler_material, buscar_nos_materiais, gerar_resumo, preparar_audio e gerar_roteiro_video. Só cria conteúdo novo; nunca altera nem exclui.
- Tools compartilhadas (ler_material) ficam num único arquivo e entram nas duas definições.
- Sem orquestrador: a pessoa escolhe a aba Planejar ou Conteúdos.

## Alternativas consideradas
- Um agente com todas as tools: menos código de interface, mas prompt maior, mais confusão na escolha de tool e evals mais difíceis de interpretar.
- Orquestrador que encaminha para subagentes: mais próximo de produto final, mas acrescenta uma camada de erro e de testes que não cabe no prazo. Fica como possível fase 2.

## Consequências
- Positivas: prompts curtos e focados; cada agente tem seus evals; regras de segurança diferentes por agente (proposta confirmada no Planejador, só criação no de Conteúdos).
- Negativas: a pessoa precisa escolher o agente; pedidos que misturam os dois ("resume a aula e encaixa a revisão na semana") exigem duas conversas no MVP.
