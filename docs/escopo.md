---
sidebar_position: 3
---

# Escopo

> Atualizado em 02/12/2026 pelas decisões 28 a 33: entram o Agente de Conteúdos, a transcrição de áudio, a voz natural, a busca nos materiais e o vídeo ilustrativo (condicional). O prazo continua 14/12/2026 (decisão 26). Versões anteriores do escopo estão registradas em decisoes.md.

## MVP (atualizado em 02/12/2026)
- Cadastro e login (Better Auth)
- To-do list com matéria, prazo, data planejada, duração estimada e status
- Timer de foco que detecta a saída da aba (Page Visibility API), pausa e registra a distração
- Materiais: texto colado ou ditado, PDF com texto selecionável e áudio (arquivo ou gravado no navegador) transcrito pelo Whisper da Groq; tudo vira texto e o arquivo original é descartado
- Agente Planejador: monta e replaneja os estudos consultando tarefas, sessões de foco e materiais; nada muda sem confirmação na tela (docs/agentes/planejador.md)
- Agente de Conteúdos: resume, busca nos materiais (RAG com full-text search) e prepara áudios a partir dos materiais (docs/agentes/conteudos.md)
- Resumo também por botão, fora do chat, com o mesmo schema
- Ouvir pelo navegador (speechSynthesis) e voz natural com Gemini TTS, em WAV para ouvir e baixar
- Ditado por voz nos campos de texto e nos chats (SpeechRecognition)
- **Condicional:** vídeo ilustrativo montado no navegador a partir de um roteiro do Agente de Conteúdos (ADR 0006). Só entra se em 11/12 o restante estiver no ar
- Site de documentação com Docusaurus no GitHub Pages
- Harness: specs, testes unitários e de rotas, testes de autorização, e2e, evals dos dois agentes, CI, revisão por agente, Husky e main protegida
- Política de privacidade, Sentry, Dependabot e rotina de backup documentada (exportação manual com pg_dump)

Limites iniciais (configuráveis por variável de ambiente; revisar depois de confirmar as cotas gratuitas):
- Texto: até 20.000 caracteres. PDF: até 5 MB e 30 páginas. Áudio: até 25 MB
- Resumos: 10 por pessoa por dia
- Transcrição: 3.600 segundos de áudio por pessoa por dia
- Voz natural: 15.000 caracteres por pessoa por dia
- Planejador: 20 execuções por pessoa por dia, até 6 iterações
- Agente de Conteúdos: 20 execuções por pessoa por dia, até 8 iterações

## Depois da entrega (fase 2)
- Vídeo ilustrativo, se não entrar até 11/12
- Orquestrador que encaminha pedidos mistos para os dois agentes
- Busca semântica com embeddings (pgvector no Neon)
- Calendário mensal e exportação .ics (saíram pela decisão 19)
- Sincronização com Google Calendar (OAuth, modo de teste até 100 usuários)
- Resumo de PDF digitalizado (sem texto selecionável)
- Página de estatísticas de estudo (o Planejador já consulta os dados de foco)
- Extensão de navegador para bloquear sites durante a sessão de foco (Firefox Add-ons é gratuito; a Chrome Web Store cobra taxa única de cadastro, e a alternativa é distribuir pelo GitHub)
- Busca no site de documentação
- Migração do Docusaurus para a versão 4
- Possível migração da API para NestJS
- Possível transformação em PWA
- Animações com Three.js, quando fizerem sentido
- README também em inglês (item Majestoso, se sobrar tempo antes da entrega)

## Ordem de prioridade e cronograma
Cada etapa termina com algo publicado, entregue por PR revisado pelo agente.

| Etapa | Datas | Entrega |
|---|---|---|
| 1. Monorepo, harness e documentação | 02 a 03/12 | apps/web, apps/api e apps/docs no ar (mesmo vazios), banco no Neon, CI, Husky, main protegida, revisão por agente, AGENTS.md, site da documentação no GitHub Pages |
| 2. Login, tarefas e foco | 04 a 05/12 | Better Auth, CRUD de tarefas e matérias, timer de foco, testes de autorização, primeiros e2e |
| 3. Loop e Agente Planejador | 06 a 07/12 | loop.ts genérico, tools listar_tarefas, consultar_foco e propor_plano, confirmação na tela, logs, evals e teste de prompt injection |
| 4. Materiais | 08/12 | Texto, PDF, áudio com Whisper, gravação no navegador, trechos indexados, aviso de privacidade |
| 5. Agente de Conteúdos e áudio | 09 a 10/12 | Tools listar_materiais, ler_material, buscar_nos_materiais, gerar_resumo e preparar_audio; botão Resumir; Ouvir e voz natural; evals |
| 6. Ditado e vídeo (condicional) | 11/12 | Ditado; se tudo acima estiver no ar, gerar_roteiro_video, modo apresentação e exportação WebM |
| 7. Entrega | 12 a 13/12 | README completo, GIF, feedback de usuário, vídeo de pitch, ensaio da demo |
| Entrega e Demo Day | 14/12 | Formulário enviado e apresentação |

Em paralelo, até 04/12: conversas de validação da dor (problema.md). O feedback de uso precisa do produto no ar até 11/12.

Pontos de controle:
- 05/12: se login e tarefas não estiverem publicados, o timer de foco vira só o contador (sem detecção de aba) e o agente começa em 06/12 mesmo assim.
- 07/12: se o Planejador não estiver completo, usar 08/12 para terminar e juntar materiais com o Agente de Conteúdos em 09 e 10/12, sem PDF.
- 10/12: se o Agente de Conteúdos não estiver completo, o vídeo vai para a fase 2 e 11/12 serve para terminar o agente e os evals.

Ordem de corte (decisão 33): vídeo, voz natural (fica o Ouvir do navegador), ditado, PDF. Não são cortados: os dois agentes, a transcrição de áudio e o harness.

## Definição de pronto
Uma funcionalidade só está pronta quando:
- tem spec com critérios de aceite em specs/
- funciona como esperado
- tem testes: unitários e de rotas, de autorização quando houver dados do usuário, e e2e citando o ID do critério que valida
- tem eval correspondente, quando envolver um agente
- passa no lint e no type check
- entrou por PR revisado pelo agente, com os comentários respondidos
- está documentada (e o site da documentação continua compilando)
- foi publicada
