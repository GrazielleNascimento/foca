---
name: revisar-pr-pda
description: Comenta um PR no tom e nas regras do projeto PDA (Plataforma de Organização de Estudos). Use quando o usuário pedir revisão de código ou de PR do projeto.
allowed-tools: [Read, Grep, Glob, Bash]
---

# Fluxo de Revisão de PR (projeto PDA)

Antes de revisar, leia `AGENTS.md` na raiz do projeto. Ele define as regras que o código precisa seguir. Para regra de negócio, consulte `docs/escopo.md`, `docs/decisoes.md` e `docs/agentes/visao-geral.md`.

## Passos

1. Gere o diff com `git diff main...HEAD` (ou o intervalo que o usuário indicar).
2. Verifique as convenções do `AGENTS.md`:
   - Controller fino: valida com Zod e chama o service. Regra de negócio no service. Prisma só no repository.
   - Toda consulta a dados do usuário filtra por `userId`. Recurso de outro usuário responde 404.
   - Erros no formato `{ "error": { "code", "message" } }`, sem detalhes internos.
   - TypeScript estrito, sem `any` sem justificativa em comentário.
   - Tools dos agentes: `userId` vem do `ctx`, schema Zod, nunca lançam erro para o loop.
   - Agente Planejador só altera dados por proposta confirmada. Agente de Conteúdos só cria conteúdo novo.
   - Nenhum arquivo binário (PDF, áudio) vai para o banco.
   - Chamadas ao LLM e chaves ficam fora do front-end. Groq e Gemini só em `apps/api/src/providers`.
   - Nomes de teste começam com o ID da spec (ex.: `TAR-04: ...`).
   - Interface em português do Brasil e sem travessão nos textos.
3. Se houver dúvida de segurança (autorização, validação, exposição de erros), revise também como um revisor de autorização: procure falhas de acesso entre usuários, entrada sem validação e vazamento de detalhes internos.
4. Formate a saída assim:
   - Contagem de achados **críticos** e **aceitáveis**.
   - Para cada achado: arquivo, linha (`caminho:linha`) e o problema em uma frase.
   - Ao final, um resumo do que está correto, em poucas linhas.

Não altere código durante a revisão. Só aponte os problemas.
