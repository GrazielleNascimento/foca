---
sidebar_position: 1
---

# Agentes de IA: visão geral

O produto tem dois agentes que compartilham o mesmo loop (decisão 28, ADR 0004):

| Agente | Para quê | Pode alterar dados? |
|---|---|---|
| [Planejador](./planejador.md) | Montar e replanejar os estudos a partir de tarefas, prazos e sessões de foco | Só por proposta que a pessoa confirma |
| [Conteúdos](./conteudos.md) | Resumir, buscar e transformar os materiais das matérias em áudio e vídeo | Não. Só cria conteúdo novo (resumos, áudios, roteiros) |

Estes arquivos cobrem os temas "Integração com LLM e agente", "Confiabilidade do agente" e "Evals" da rubrica. Os critérios de aceite estão em specs/ e os evals em [Evals](./evals.md).

## Onde fica o código

```
apps/api/src/
├── agent/
│   ├── loop.ts                 loop genérico, igual para os dois agentes
│   ├── definitions/
│   │   ├── planejador.ts       prompt, tools, limites e regras de parada
│   │   └── conteudos.ts
│   ├── tools/                  1 arquivo por tool + define-tool.ts + index.ts
│   └── prompts/                planejador.md, conteudos.md, resumo.md, roteiro-video.md
└── providers/
    ├── llm/                    gemini.ts, groq.ts, fake.ts
    ├── stt/                    groq.ts (Whisper), fake.ts
    └── tts/                    gemini.ts, fake.ts
```

## Definição de um agente

```ts
export interface AgentDefinition {
  name: 'planejador' | 'conteudos'
  prompt: PromptFile                                // { version, text }, lido de prompts/
  tools: Tool[]                                     // só as tools deste agente
  maxIterations: number                             // de PLANNER_MAX_ITERATIONS ou CONTENT_MAX_ITERATIONS
  stopOn?: { tool: string; status: RunStatus }[]    // tools que encerram a execução quando dão certo
}
```

## Loop

Arquivo: apps/api/src/agent/loop.ts. Esboço:

```ts
export async function runAgent(agent: AgentDefinition, input: AgentInput, ctx: AgentContext): Promise<AgentResult> {
  const run = await agentRuns.start({ agent: agent.name, userId: ctx.userId, input, model: config.AI_MODEL, promptVersion: agent.prompt.version })
  const messages = buildMessages(agent.prompt, input, ctx)          // inclui data e fuso atuais
  const declarations = agent.tools.map(toDeclaration)               // nome, description e schema (Zod convertido)
  let consecutiveErrors = 0

  for (let iteration = 1; iteration <= agent.maxIterations; iteration++) {
    const response = await llm.generate({ messages, tools: declarations, signal: ctx.signal }) // falha do provedor vira AiUnavailableError
    await agentRuns.addUsage(run.id, response.usage, response.latencyMs)

    if (response.toolCalls.length === 0) {
      return agentRuns.finish(run.id, 'completed', { text: response.text, artifacts: ctx.artifacts })  // parada 1: resposta final
    }

    messages.push(response.assistantMessage)
    for (const call of response.toolCalls) {
      const result = await executeTool(agent.tools, call, ctx)       // nunca lança: { ok: true, data } ou { ok: false, error }
      await toolCalls.log(run.id, iteration, call, result)
      messages.push(toToolResultMessage(call, result))                // o resultado volta ao modelo

      consecutiveErrors = result.ok ? 0 : consecutiveErrors + 1
      if (consecutiveErrors >= 3) {
        return agentRuns.finish(run.id, 'tool_errors', MENSAGEM_ERRO)  // parada 2: erros seguidos
      }
      const stop = agent.stopOn?.find((s) => s.tool === call.name)
      if (stop && result.ok) {
        return agentRuns.finish(run.id, stop.status, result.data)      // parada 3: ex. checkpoint humano do Planejador
      }
    }
  }
  return agentRuns.finish(run.id, 'max_iterations', MENSAGEM_LIMITE)   // parada 4: limite de iterações
}
```

Também há timeout total (AGENT_TIMEOUT_MS, somado ao ctx.signal): a execução termina como `failed` com mensagem de timeout, já que `RunStatus` não tem status próprio para isso. Se o provedor falhar, a execução termina como `failed` e o `AiUnavailableError` segue para a rota (503). A assinatura real é `runAgent(agent, input, ctx, deps)`, com os repositórios e o provedor injetados em `deps`. Há ainda limite diário de execuções por usuário e por agente (429).

## Regras de todas as tools
- Cada tool exporta nome, description, schema de parâmetros (Zod) e execute(args, ctx). A skill nova-tool-do-agente tem o passo a passo.
- O userId vem de ctx (sessão), nunca dos argumentos do modelo.
- Argumentos são validados com Zod antes da execução; inválidos viram erro devolvido ao modelo.
- Ids citados pelo modelo são buscados com where { id, userId }; se não pertencem à pessoa, a tool responde NOT_FOUND.
- O retorno é truncado a um tamanho máximo, para não estourar o contexto.
- Nenhuma tool exclui dados. Nenhuma tool altera dados existentes sem passar por proposta confirmada.

## Erros
- Erro dentro de uma tool (banco, validação, id de outro usuário, cota de TTS): capturado em executeTool e devolvido ao modelo como `{ ok: false, error: { code, message } }`. O modelo pode tentar de novo ou explicar à pessoa.
- Três erros de tool seguidos encerram a execução com status tool_errors.
- Erro do provedor de texto (cota, indisponibilidade): a rota responde 503 com code AI_UNAVAILABLE, sem detalhes internos.
- Nenhum desses casos derruba a API; todos são registrados no log e no Sentry.

## Segurança e prompt injection
Princípio: conteúdo lido por uma tool é dado, não instrução. Isso importa ainda mais no Agente de Conteúdos, que lê PDFs e transcrições escritos por terceiros.
- O prompt de sistema diz isso explicitamente: o agente só segue instruções da mensagem da pessoa.
- Conteúdo do usuário retornado por tools vem entre delimitadores (`<conteudo_do_usuario>` ... `</conteudo_do_usuario>`), com aviso de que é material de estudo.
- Defesa em profundidade, que não depende do modelo obedecer: userId fixo pela sessão, lista fechada de tools, nenhuma exclusão, alteração só por proposta confirmada, validação Zod em tudo, limites diários.
- Testes: evals P5 e C5 e testes unitários com o provedor fake (ver [Evals](./evals.md)).

## Log e custo
- AgentRun: agente, status, iterações, tokens de entrada e saída, latência, modelo, versão do prompt e custo estimado.
- ToolCall: tool, argumentos, resultado ou erro, duração e iteração.
- Custo estimado: tokens multiplicados pelo preço do plano pago de referência, guardado em config. No plano gratuito o custo real é zero; o campo mostra quanto custaria (item Majestoso).
- `npm run agent:log -- <runId>` imprime a execução passo a passo, para explicar uma execução real no Demo Day. É ferramenta local: lê qualquer execução do banco de `DATABASE_URL`.
- Logs contêm texto do usuário: retenção de 30 dias, citada na política de privacidade. `npm run agent:purge` apaga o que passou disso (ToolCall e PlanProposal caem por cascata) e deve rodar periodicamente.

## Provedores
Toda chamada externa passa por uma interface com implementação fake para testes (ADR 0001):

| Interface | Uso | Padrão | Variáveis |
|---|---|---|---|
| LlmProvider | Agentes, resumos, roteiros | Gemini (gemini-3.5-flash-lite); alternativa: Groq (openai/gpt-oss-120b) | AI_PROVIDER, AI_MODEL, GEMINI_API_KEY ou GROQ_API_KEY |
| SttProvider | Transcrever áudio | Groq Whisper (whisper-large-v3-turbo) | STT_PROVIDER, STT_MODEL, GROQ_API_KEY |
| TtsProvider | Voz natural (WAV) | Gemini TTS (gemini-3.1-flash-tts-preview) | TTS_PROVIDER, TTS_MODEL, TTS_VOICE |

### Como usar o LlmProvider

Código em apps/api/src/providers/llm/ (`types.ts` é o contrato; importe de `providers/llm/index.js`).

- `createLlmProvider(config)` escolhe o provedor por AI_PROVIDER (`gemini` por padrão, `groq` ou `fake`) e AI_MODEL (sem ele, vale o padrão do provedor). O Gemini exige GEMINI_API_KEY e a Groq exige GROQ_API_KEY; o fake é recusado em produção. O Gemini usa o SDK oficial, com uma tentativa só: no plano gratuito o limite é de 15 pedidos por minuto e um 429 vira 503 `AI_UNAVAILABLE`, sem repetição. A Groq é chamada por `fetch` (API de chat compatível com a OpenAI), com function calling e JSON mode. No plano gratuito ela limita tokens por minuto: o provedor espera o `Retry-After` e repete até 3 vezes depois de um 429.
- `generate({ messages, tools, signal })` devolve `{ text, toolCalls, assistantMessage, usage, latencyMs }`. Coloque `assistantMessage` em `messages` e, para cada tool, uma mensagem `{ role: 'tool', toolCallId, name, content }`. Reenvie as tool calls sem alterar (o Gemini usa `providerData`).
- `generateStructured({ messages, schema, signal })` devolve `{ data, usage, latencyMs }` já validado pelo schema Zod, para resumos e roteiros.
- Toda falha do provedor (cota, rede, timeout, JSON inválido ou fora do schema) lança `AiUnavailableError`, que o error handler responde como 503 AI_UNAVAILABLE. Nova tentativa para schema inválido (CON-12) é de quem chama.
- Testes: `new FakeLlmProvider([step.toolCalls('listar_tarefas'), step.text('Pronto')])` responde a fila em ordem. Passos: `step.text`, `step.toolCalls`, `step.json`, `step.invalidJson` e `step.error`. `llm.calls` guarda o que foi recebido e `llm.pending` quantos passos sobraram.

## Configuração

| Variável | Exemplo | Uso |
|---|---|---|
| PLANNER_MAX_ITERATIONS | 6 | Limite de iterações do Planejador |
| PLANNER_MAX_HOURS_PER_DAY | 4 | Teto de horas de estudo por dia que uma proposta do Planejador pode somar |
| CONTENT_MAX_ITERATIONS | 8 | Limite de iterações do Agente de Conteúdos |
| AGENT_TIMEOUT_MS | 45000 | Timeout total de uma execução |
| AI_CALL_TIMEOUT_MS | 60000 | Tempo limite de cada chamada ao modelo (mínimo 10000). O Gemini é chamado sem repetição automática |
| SUMMARY_TIMEOUT_MS | 80000 | Orçamento total de um pedido de resumo, somando todas as chamadas (mínimo 10000; abaixo dos 90 s do front) |
| AI_PRICE_INPUT_USD_PER_MTOK | 0.30 | Preço de referência (plano pago) por milhão de tokens de entrada, só para o custo estimado |
| AI_PRICE_OUTPUT_USD_PER_MTOK | 2.50 | Idem, tokens de saída |
| PLANNER_DAILY_LIMIT | 20 | Execuções do Planejador por pessoa por dia |
| CONTENT_DAILY_LIMIT | 20 | Execuções do Agente de Conteúdos por pessoa por dia |
| SUMMARY_DAILY_LIMIT | 10 | Resumos por pessoa por dia |
| TRANSCRIPTION_DAILY_SECONDS | 3600 | Segundos de áudio transcritos por pessoa por dia |
| TTS_DAILY_CHARS | 15000 | Caracteres de voz natural por pessoa por dia |

Os limites são iniciais e devem ser revistos depois de conferir as cotas gratuitas atuais (pendências em decisoes.md).

## Prompts
Versionados em apps/api/src/agent/prompts/, com a versão no topo de cada arquivo. Mudança de prompt entra por PR e roda os evals.

## Interface comum
- Duas abas: Planejar e Conteúdos, cada uma com seu chat
- Campo de texto com botão de microfone (ditado)
- Indicador de progresso com as tools em uso ("consultando suas tarefas...", "lendo o material...")
- Mensagens claras para limite diário, IA indisponível e servidor acordando
