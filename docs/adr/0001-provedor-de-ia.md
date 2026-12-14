# ADR 0001: Provedor de IA atrás de uma camada de adaptação (Groq por padrão, Gemini como alternativa)

- Status: aceita
- Data: 01/12/2026
- Decisões relacionadas: 7, 22, 29 e 30 (decisoes.md)

## Contexto
O produto precisa de um LLM para resumos e para o Agente Planejador, com custo zero. A rubrica exige function calling (tools), structured output, modelo e provedor configuráveis por variável de ambiente, e evals rodando no CI. Testes automatizados não podem depender de cota de API nem dar resultados diferentes a cada execução.

## Decisão
- **Atualização de 14/12/2026 (decisão 64):** o padrão voltou a ser o Gemini, agora com `gemini-3.5-flash-lite` (`AI_PROVIDER=gemini`). A Groq segue como alternativa de texto (`AI_PROVIDER=groq`) e como a transcrição de áudio.
- **Atualização de 13/12/2026 (decisão 63):** o provedor padrão de texto passou a ser a Groq (`AI_PROVIDER=groq`, modelo `openai/gpt-oss-120b`), chamada por `fetch`. O Gemini continua disponível por `AI_PROVIDER=gemini` e segue como a voz natural. O texto original abaixo registra a escolha inicial.
- Usar o Google Gemini no plano gratuito do AI Studio, pelo SDK oficial, com AI_MODEL=gemini-3.5-flash como padrão inicial.
- Toda chamada passa pela interface LlmProvider (apps/api/src/providers/llm/), com as implementações gemini, groq e fake (a groq entrou em 13/12/2026, ver decisão 63).
- O provedor é escolhido por AI_PROVIDER. Testes unitários e e2e usam fake; os evals usam o provedor real.
- A mesma ideia vale para voz (atualização de 02/12/2026): SttProvider para transcrição (groq ou fake, escolhido por STT_PROVIDER) e TtsProvider para síntese (gemini ou fake, por TTS_PROVIDER).

## Alternativas consideradas
- Groq como principal: gratuito e rápido, mas menos adequado para PDF e textos longos. Fica como alternativa.
- Chamar o SDK do Gemini direto nos services: mais simples, mas prende o código ao provedor e impede testes determinísticos.

## Consequências
- Positivas: trocar de modelo ou provedor é mudar variáveis de ambiente; testes rápidos e sem custo.
- Negativas: a camada de adaptação é código a mais para manter. No plano gratuito o Google pode usar os dados enviados, o que exige aviso ao usuário (seguranca-e-qualidade.md).
- Os limites gratuitos mudam e são por projeto: confirmar no painel do AI Studio antes de depender deles.
