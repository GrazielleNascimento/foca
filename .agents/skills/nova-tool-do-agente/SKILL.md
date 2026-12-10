---
name: nova-tool-do-agente
description: Use ao criar ou alterar uma tool do Agente Planejador ou do Agente de Conteúdos (apps/api/src/agent/tools). Garante schema Zod, userId vindo do contexto, erros devolvidos ao modelo, testes, eval e documentação.
---

# Criar ou alterar uma tool do agente

## 1. Antes de escrever
- Leia docs/agentes/visao-geral.md e o arquivo do agente (docs/agentes/planejador.md ou conteudos.md), e a spec correspondente (specs/agente-planejador.md ou specs/agente-conteudos.md).
- Decida o tipo: leitura, criação (só Agente de Conteúdos, cria registro novo) ou escrita indireta (só Planejador, por proposta).
- Se a tool alteraria ou excluiria dados existentes, pare: isso é proibido (decisões 21 e 28). No Planejador, use propor_plano.
- Se a tool chama IA (texto, TTS), a chamada fica num service que usa os providers, nunca dentro da tool.

## 2. Arquivo da tool
Crie apps/api/src/agent/tools/<nome_em_snake_case>.ts seguindo este formato:

```ts
import { z } from 'zod'
import { defineTool } from './define-tool'

export const listarTarefas = defineTool({
  name: 'listar_tarefas',
  description:
    'Lista as tarefas de estudo do usuário. Use quando precisar saber o que ele tem para estudar num período. Não altera nada.',
  parameters: z.object({
    de: z.iso.date().optional(),
    ate: z.iso.date().optional(),
    status: z.enum(['pendente', 'em_andamento', 'concluida']).optional(),
  }),
  async execute(args, ctx) {
    const tarefas = await ctx.services.tasks.list(ctx.userId, args) // userId SEMPRE do ctx
    return { tarefas: tarefas.slice(0, 50) }
  },
})
```

Regras:
- description diz o que faz, quando usar e se altera algo. Escreva para o modelo entender.
- Nunca aceite userId como parâmetro.
- Ids vindos do modelo: busque com where { id, userId }; se não achar, retorne erro NOT_FOUND.
- Não use try/catch para esconder erro: o defineTool já converte exceções em `{ ok: false, error }` para o loop.
- Conteúdo escrito pelo usuário (ex.: resumos) volta embrulhado por `conteudoDoUsuario(texto)` (`tools/conteudo-do-usuario.ts`), que o coloca entre `<conteudo_do_usuario>` e `</conteudo_do_usuario>` e neutraliza marcas iguais dentro do texto. Nunca monte as marcas à mão.
- `execute` pode lançar `AppError` (ex.: `NotFoundError`): o `code` e a message voltam ao modelo. Qualquer outro erro vira `INTERNAL_ERROR` genérico e o detalhe vai só para o log.
- O retorno é limitado a `TOOL_RESULT_MAX_CHARS` (20000 caracteres de JSON; texto do usuário vem entre marcas que o corte sempre fecha). Devolva só o necessário (ex.: `slice(0, 50)`), em vez de contar com o corte.
- Registre a tool em tools/index.ts e inclua-a na definição do agente certo (agent/definitions/).
- Tool compartilhada pelos dois agentes fica em um único arquivo.

## 3. Testes (Vitest, provedor fake)
- Argumentos inválidos retornam erro de validação ao modelo
- Id de outro usuário retorna NOT_FOUND (critérios AGE-12 e CON-10)
- Caso feliz
- Nome de cada teste começa com o ID do critério

## 4. Eval
Adicione um eval em evals/ que prove que o modelo escolhe esta tool no cenário certo, com critério de pass/fail baseado nas tool calls registradas.

## 5. Documentação
- Atualize a tabela de tools do agente em docs/agentes/ e a cobertura em docs/agentes/evals.md
- Adicione ou ajuste o critério na spec do agente
- No PR, cite os IDs e mencione que esta skill foi usada
