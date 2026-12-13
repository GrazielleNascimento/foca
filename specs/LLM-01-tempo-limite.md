---
sidebar_position: 12
---

# Spec LLM-01: tempo limite das chamadas ao modelo

## 1. Problema

No teste real do resumo (MAR-06), uma chamada ao Gemini levou **128 s** para falhar e outra, **56 s** para responder. Nada limita o tempo de uma chamada: o front desiste em 90 s (RSF-13), mas o servidor continua esperando e gastando a cota. Um material longo faz até 9 chamadas em sequência (8 partes e a junção), e o agente tem só o `AGENT_TIMEOUT_MS` (45 s) para tudo.

## 2. O que o SDK faz (conferido no código do `@google/genai` 3.7.0)

- **Sem `retryOptions`, o SDK faz uma chamada só.** Ele só repete se a opção for passada; nesse caso o padrão é de 5 tentativas, com espera de até 60 s e repetição em 408, 429 e 5xx. Nosso cliente não passa a opção. A frase "o SDK repete sozinho", escrita antes nas descrições dos PRs #48 e #53, estava errada.
- O 128 s foi uma única chamada, sem tempo limite, esperando o Gemini devolver o 503.
- `httpOptions.timeout` vale **por tentativa**, não para o total, e o SDK também o envia ao servidor no cabeçalho `X-Server-Timeout` (em segundos, arredondado para cima).
- Não achei, no SDK nem na documentação pública, um prazo mínimo documentado para esse cabeçalho. O piso de 10 s é decisão nossa (prazo menor derruba chamadas legítimas e pode ser recusado).

## 3. Solução

| Camada | O que | Padrão |
|---|---|---|
| Provedor Gemini | tempo limite **por chamada** (`AI_CALL_TIMEOUT_MS`) | 60 s |
| `SummaryService` | **orçamento total** do pedido de resumo (`SUMMARY_TIMEOUT_MS`), somando todas as chamadas | 80 s |

- O orçamento de 80 s fica 10 s abaixo dos 90 s do front: o servidor desiste, devolve o uso e responde 503 antes de o front cair no RSF-13. Os 60 s por chamada deixam passar o resumo real de 56 s.
- **Material longo:** todas as chamadas dividem os 80 s. Antes de cada parte, da junção e da repetição por resposta fora do schema, o service confere o orçamento e o sinal: se acabou, aborta o pedido inteiro.
- **Sem repetição automática:** o cliente do Gemini recebe `retryOptions: { attempts: 1 }` (uma tentativa, mesmo que o padrão do SDK mude) e a API **não repete** em 503 ou 429. A única nova chamada continua sendo a do CON-12 (resposta fora do schema), dentro do mesmo orçamento.
- **Sinal combinado:** o `signal` de quem chamou (o agente, com seu `AGENT_TIMEOUT_MS` de 45 s) e o orçamento viram um sinal só, repassado a todas as chamadas. O primeiro a disparar vence, e o motivo (`TimeoutError` ou o do chamador) vira a causa da falha. No provedor, o sinal de quem chamou e o tempo limite da chamada também viram um só, e o corte vale mesmo que o cliente ignore o sinal.
- **Cancelamento ou tempo esgotado não salva e devolve o uso** (no dia gravado pelo `consume`).
- **Log da causa de cada falha**, sem chave e sem texto do material (seção 5).

## 4. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| TLM-01 | Se uma chamada ao Gemini passar de `AI_CALL_TIMEOUT_MS` (padrão 60 s), então o provedor deve cortá-la, mesmo que o cliente ignore o sinal, e lançar `AiUnavailableError` com causa de tempo limite. | provedor com cliente falso e relógio falso |
| TLM-02 | O cliente do Gemini deve ser criado com uma tentativa só (sem repetição automática do SDK), e a API não deve repetir a chamada em 503, 429 ou tempo limite. | provedor |
| TLM-03 | Se `AI_CALL_TIMEOUT_MS` ou `SUMMARY_TIMEOUT_MS` for menor que 10.000 ms ou não for inteiro, então a API não deve subir; vazio usa o padrão (60.000 e 80.000). | config |
| TLM-04 | Se o pedido de resumo passar de `SUMMARY_TIMEOUT_MS` (padrão 80 s), então o service deve abortar o pedido inteiro: 503, nada salvo, uso devolvido e nenhuma chamada nova (parte, junção ou repetição por schema). | service, rota |
| TLM-05 | O service deve combinar o `signal` de quem chamou e o orçamento num sinal só, repassado a todas as chamadas ao modelo; o primeiro a disparar vence e a causa é o seu motivo. | service, provedor |
| TLM-06 | Se o pedido for cancelado ou estourar o orçamento, então o service não deve salvar o resumo e deve devolver o uso. | service, rota |
| TLM-07 | O service deve registrar a causa de cada falha do modelo (tipo, classe, status, código, etapa, tentativa, duração e modelo) sem o texto do material, sem a mensagem crua do erro e sem o valor de `GEMINI_API_KEY`, em qualquer formato de chave (também codificado em URL, JSON ou base64). | log-seguro, service |
| TLM-08 | O `error-handler` deve registrar `AiUnavailableError` com a causa descrita pela mesma função, nunca o `cause` cru. | rota |
| TLM-09 | Se o modelo não responder, então `POST /summaries` deve devolver 503 `AI_UNAVAILABLE` dentro do orçamento, sem salvar e sem gastar cota. | rota |

## 5. Log seguro

`descreverCausa` (`lib/log-seguro.ts`) devolve só:

- **tipo:** `timeout`, `cancelado`, `schema`, `provedor`, `rede` ou `desconhecido`;
- **classe do erro**, `status` HTTP e `status` do Google (ex.: `UNAVAILABLE`);
- **código de rede** (ex.: `ECONNRESET`);
- para erro de schema do Zod, só `caminho:código` de cada problema, sem os valores;
- para erro da API do Gemini (cujo corpo é JSON do próprio Google), a mensagem do provedor, já sem segredos e cortada em 300 caracteres.

A `message` de um `SyntaxError` e a de um erro de rede **não** vão ao log: a primeira traz um trecho da resposta do modelo (que vem do material) e a segunda pode trazer a URL. `redigir` troca por `[removido]` o valor de cada segredo configurado (`GEMINI_API_KEY`, `GROQ_API_KEY`, `BETTER_AUTH_SECRET`), cru ou codificado, e os padrões conhecidos de chave (`AIza…`, `key=…`, `Bearer …`).

## 6. Arquivos

| Arquivo | Mudança |
|---|---|
| `apps/api/src/lib/config.ts`, `config.test.ts`, `.env.example` (raiz e `apps/api`) | `AI_CALL_TIMEOUT_MS` e `SUMMARY_TIMEOUT_MS` (mínimo 10.000) |
| `apps/api/src/providers/llm/gemini.ts`, `erros.ts`, `index.ts`, `fake.ts` | tempo limite por chamada, `LlmTimeoutError`, `opcoesHttpDoGemini`, `step.hang()` no fake |
| `apps/api/src/modules/summaries/summary.service.ts`, `summaries.routes.ts` | orçamento do pedido, sinal combinado, log por falha |
| `apps/api/src/lib/log-seguro.ts` | `descreverCausa` e `redigir` |
| `apps/api/src/middlewares/error-handler.ts`, `app.ts` | log descrito de `AiUnavailableError` e segredos configurados |
| `docs/agentes/visao-geral.md`, `AGENTS.md`, `docs/decisoes.md` (62), `specs/README.md` | documentação |

Sem mudança em `schema.prisma`, no front ou em dependências.

## 7. Limites conhecidos

- **Material longo pelo agente:** o `AGENT_TIMEOUT_MS` (45 s) vence antes dos 80 s; o `signal` do agente cancela sem salvar e devolve o uso.
- **Material longo pelo botão:** as 9 chamadas dividem 80 s. Se estourar com frequência, o ajuste é reduzir `MAX_DE_PARTES` ou subir o tempo do front junto com `SUMMARY_TIMEOUT_MS`.
- Chamadas do agente (`generate`) ganham o tempo limite por chamada, mas não um orçamento próprio além do `AGENT_TIMEOUT_MS`.
- A transcrição (Groq) e a voz natural (Gemini TTS) não entram aqui.

## 8. Fora de escopo

- Nova tentativa em 503 ou 429 (decisão: sem nova tentativa).
- Tempo limite de STT e TTS; orçamento próprio do agente.
