---
sidebar_position: 3
---

# Spec ANI-02: banco de dados

## 1. Problema

Os módulos de tarefas, foco, materiais e agentes precisam de tabelas para persistir dados. Se cada pessoa alterar o esquema por conta própria, as migrations conflitam e as regras de segurança (userId em toda tabela) deixam de ser garantidas.

## 2. Solução

Um único `schema.prisma` (Prisma 7) com todas as tabelas previstas em `docs/arquitetura.md` e uma migration inicial, mantidos pela dona da fundação. A coluna `tsvector` da busca nos materiais é uma coluna gerada pelo banco, criada por SQL na migration, com índice GIN. Há um seed de demonstração (`npm run db:seed`) para ensaio e e2e.

Fora desta base: as tabelas do Better Auth (user, session, account, verification) entram na ANI-05; até lá `userId` é um texto sem chave estrangeira. O PostgreSQL gerenciado (Neon) é criado à parte e informado em `DATABASE_URL`.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| DB-01 | O sistema deve ter uma migration inicial que cria as tabelas Subject, Task, FocusSession, Material, MaterialChunk, Summary, AudioScript, VideoScript, AiUsage, AgentRun, ToolCall e PlanProposal. | unitário (migration) |
| DB-02 | O sistema deve ter, em toda tabela de dados do usuário, a coluna userId e um índice por userId. | unitário (migration) |
| DB-03 | O sistema deve ter na tabela Task índices por data planejada e por prazo, ambos junto com userId. | unitário (migration) |
| DB-04 | O sistema deve guardar todas as datas e horas em timestamptz (UTC); a única exceção é o dia de AiUsage, do tipo date. | unitário (migration) |
| DB-05 | Quando um trecho de material for salvo, o sistema deve indexá-lo para busca de texto completo em português, de modo que a busca por "normalizar tabela" encontre "normalização de tabelas". | unitário (migration) |
| DB-06 | Quando um material for excluído, o sistema deve excluir junto os seus trechos e resumos. | unitário (migration) |
| DB-07 | O sistema deve permitir uma única linha de AiUsage por usuário, tipo e dia. | unitário (migration) |
| DB-08 | O sistema não deve ter nenhuma coluna binária: PDFs e áudios nunca vão para o banco. | unitário (migration) |
| DB-09 | O sistema deve manter o Prisma e o @prisma/client na versão 7. | unitário |

## 4. Cenários BDD

```
Cenário: busca em português (DB-05)
  Dado que existe um trecho "A normalização de tabelas evita redundância"
  Quando a busca de texto completo procura "normalizar tabela"
  Então o trecho é encontrado, e um trecho sobre redes não

Cenário: exclusão em cascata (DB-06)
  Dado um material com trechos e um resumo
  Quando o material é excluído
  Então os trechos e o resumo também deixam de existir

Cenário: limite diário sem duplicata (DB-07)
  Dado que já existe um registro de uso do usuário u1 para "resumo" no dia de hoje
  Quando outro registro igual é inserido
  Então o banco recusa, e o consumo deve ser feito por upsert
```
