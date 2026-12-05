---
sidebar_position: 1
---

# Specs

Critérios de aceite em EARS (Easy Approach to Requirements Syntax). Padrões usados:
- Sempre: "O sistema deve ..."
- Evento: "Quando <gatilho>, o sistema deve ..."
- Estado: "Enquanto <estado>, o sistema deve ..."
- Indesejado: "Se <condição>, então o sistema deve ..."

Cada critério tem um ID (ex.: TAR-04). Todo teste que valida um critério começa o nome com esse ID, e a coluna "Verificado por" aponta o teste. Todo PR cita os IDs que implementa.

| Arquivo | Funcionalidade | Prefixo |
|---|---|---|
| ANI-01-base-api.md | Base da API (tarefa ANI-01): config, erro padrão, requireAuth, health e registro de módulos | API |
| ANI-02-schema-prisma.md | Banco de dados (tarefa ANI-02): schema Prisma, migration inicial, busca em português e seed | DB |
| tarefas.md | Login e tarefas | TAR |
| foco.md | Timer de foco | FOC |
| agente-planejador.md | Agente Planejador | AGE |
| materiais.md | Envio de texto, PDF e áudio; transcrição; ditado | MAT |
| agente-conteudos.md | Agente de Conteúdos | CON |
| audio-e-video.md | Ouvir, voz natural e vídeo ilustrativo | AV |
