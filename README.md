# Plataforma de Organização de Estudos

> Rascunho do README. Completar cada [preencher] antes de 13/12/2026.

**Produto no ar:** [link da Vercel]
**Vídeo de pitch:** [link]
**Documentação:** [link do GitHub Pages]

![Demonstração](docs/demo.gif)

## O problema
[Resumo de docs/problema.md: quem tem a dor (grupo nomeado), evidências e custo em minutos por semana.]

## A solução
Uma aplicação web que junta, num só lugar:
- To-do de estudos com matéria, prazo e data planejada
- Timer de foco que percebe quando você sai da aba
- Materiais em texto, PDF ou áudio: aulas gravadas viram texto automaticamente
- **Agente Planejador**, que monta e replaneja a semana; nenhuma mudança acontece sem a sua confirmação
- **Agente de Conteúdos**, que resume, busca nos seus materiais e transforma o conteúdo em áudio (e em vídeo ilustrativo, se entrar a tempo)
- Leitura em voz alta, voz natural para baixar e ditado por voz

## Feedback de quem usou
[Depoimento de quem tem a dor, com autorização.]

## Arquitetura

```mermaid
flowchart LR
  W["Front-end<br/>React na Vercel"] -- "/api/v1" --> A["API Express no Render"]
  A --> L["loop.ts"]
  L --> P["Agente Planejador"]
  L --> C["Agente de Conteúdos"]
  P -- tools --> A
  C -- tools --> A
  A --> G["Gemini<br/>texto e voz"]
  A --> Q["Groq<br/>Whisper"]
  A -- Prisma --> DB[("PostgreSQL no Neon")]
```

O front nunca acessa o banco nem a IA. Detalhes em docs/arquitetura.md e docs/agentes/.

## Stack
React, Vite, TypeScript, Tailwind, shadcn/ui, TanStack Query, Node, Express 5, Prisma 7, Zod, Better Auth, PostgreSQL (Neon), Google Gemini (texto e TTS), Groq Whisper, Web Speech API, MediaRecorder, Docusaurus, Vitest, Supertest, Playwright, GitHub Actions.

## Como rodar localmente
1. Pré-requisitos: Node LTS e um banco PostgreSQL (Neon gratuito ou local)
2. `npm install`
3. Copie `.env.example` para `.env` e preencha
4. `npm run db:migrate`
5. `npm run dev`

Testes: `npm test`, `npm run test:e2e` e `npm run evals`. Documentação local: `npm run docs:dev`. Lista completa de comandos em AGENTS.md.

## Custo estimado por mês

| Serviço | Plano | Custo |
|---|---|---|
| Vercel (front) | Gratuito | R$ 0 |
| Render (API) | Gratuito | R$ 0 |
| Neon (banco) | Gratuito | R$ 0 |
| Google Gemini (texto e TTS) | Gratuito (AI Studio) | R$ 0 |
| Groq (Whisper) | Gratuito | R$ 0 |
| GitHub Pages (documentação) | Gratuito | R$ 0 |
| Sentry | Gratuito | R$ 0 |
| **Total** | | **R$ 0** |

Limitações do plano gratuito: a API dorme sem uso e leva cerca de 1 minuto para voltar; no plano gratuito do Gemini o Google pode usar os dados enviados; a voz natural está em preview e pode mudar. O log do agente registra quanto cada execução custaria num plano pago: [preencher com a média].

## Aviso para a demonstração
A API roda no plano gratuito do Render, que dorme após 15 minutos sem uso e leva cerca de 1 minuto para acordar. Abra o produto alguns minutos antes de apresentar e espere a primeira resposta. Publicação, variáveis e backup: docs/deploy.md.

## Documentação
Site publicado: [link do GitHub Pages]. No repositório:
- docs/problema.md, docs/escopo.md, docs/decisoes.md, docs/arquitetura.md, docs/agentes/, docs/seguranca-e-qualidade.md
- specs/ (critérios de aceite) e docs/adr/ (decisões de arquitetura)

## Quem fez o quê
Projeto individual: Maria Alice ([@usuario-github]) fez produto, front-end, back-end, agentes, testes, documentação e deploy.
