---
sidebar_position: 2
---

# Agente Planejador

Organiza o tempo de estudo. Critérios de aceite em specs/agente-planejador.md (IDs AGE).

## O que faz
A pessoa conversa por texto ou voz. Exemplos:
- "O que eu tenho pra estudar essa semana?"
- "Cancelaram minha aula de quinta à noite, reorganiza minha semana."
- "Tenho prova de Banco de Dados na sexta, monta um plano de revisão com o resumo da aula 5."
- "Por que estou rendendo pouco?"

O agente consulta os dados por tools, explica o diagnóstico e, quando faz sentido, cria uma proposta. A proposta aparece como um cartão com Confirmar e Rejeitar. Nada muda sem confirmação (decisão 21).

## Tools

| Tool | Tipo | Parâmetros | Retorno |
|---|---|---|---|
| listar_tarefas | leitura | de?, ate? (data AAAA-MM-DD), status?, materia? (nome) | Até 50 tarefas com id, título, matéria, prazo, data planejada, duração e status, mais o `total` que casa com o filtro (e um `aviso` quando há mais que 50) |
| consultar_foco | leitura | de, ate (data AAAA-MM-DD, no máximo 92 dias) | Minutos focados, distrações e sessões por dia, mais os totais do período |
| ler_material | leitura (compartilhada) | materialId, parte? | Título, tipo e um trecho do texto do material, entre delimitadores |
| propor_plano | escrita indireta | explicacao; itens (até 20): acao criar ou reagendar, tarefaId?, titulo?, materia?, dataPlanejada, duracaoMin | Id da proposta pendente |

Regras específicas:
- `de` e `ate` são dias inclusivos no horário de Brasília. Em `listar_tarefas`, a tarefa entra se a data planejada **ou** o prazo cair no período; só `de` ou só `ate` deixa o outro lado aberto. As tarefas vêm com o prazo mais próximo primeiro, e `materia` casa pelo nome, sem diferenciar maiúsculas, só entre as matérias da própria pessoa.
- O título e a matéria voltam entre `<conteudo_do_usuario>`: são texto escrito pela pessoa e o modelo os trata como dado.
- As duas tools chamam services, nunca o Prisma: `TasksService.buscar` e o serviço de foco (`FocoParaTools.resumoPorDia`, em `agent/tools/servicos.ts`).
- propor_plano recusa datas no passado, mais de 20 itens, reagendamento de tarefa concluída e mais horas por dia do que o limite configurado.
- propor_plano salva uma PlanProposal pendente. Quem aplica é a rota POST /agent/proposals/:id/confirm, chamada pelo botão Confirmar, dentro de uma transação. POST /agent/proposals/:id/reject só marca como rejeitada. Proposta de outra pessoa responde 404; proposta já decidida, ou com tarefa que mudou desde então (concluída), responde 409 e nada é gravado.
- O limite de horas por dia é PLANNER_MAX_HOURS_PER_DAY (padrão 4) e soma os itens da própria proposta que caem no mesmo dia. As datas são dias (AAAA-MM-DD) em Brasília; hoje ainda vale.
- Ao confirmar, `criar` gera uma tarefa sem prazo, com a data planejada e a duração do item; `reagendar` muda só a data planejada e a duração.

## Definição

```ts
export const planejador: AgentDefinition = {
  name: 'planejador',
  prompt: prompts.planejador,
  tools: [listarTarefas, consultarFoco, lerMaterial, proporPlano],
  maxIterations: config.PLANNER_MAX_ITERATIONS,
  stopOn: [{ tool: 'propor_plano', status: 'awaiting_confirmation' }], // checkpoint humano
}
```

## Paradas
1. Resposta final sem pedido de tool (ex.: só consulta)
2. propor_plano com sucesso: status awaiting_confirmation e cartão na tela
3. Três erros de tool seguidos
4. PLANNER_MAX_ITERATIONS

## Interface
- Aba Planejar com o chat
- Cartão de proposta com a lista de mudanças (o que entra, o que muda de data), Confirmar e Rejeitar
- Depois de confirmar, a lista de tarefas atualiza sem recarregar a página
