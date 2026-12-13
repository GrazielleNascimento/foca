---
sidebar_position: 6
---

# Spec ANI-06: publicação e monitoramento

## 1. Problema

"Produto no ar" é item eliminatório da rubrica. Sem a configuração de publicação no repositório, o deploy depende de cliques que ninguém repete, e sem monitoramento um erro em produção passa despercebido (ou, pior, vaza dado pessoal para um serviço externo).

## 2. Solução

Configuração versionada para publicar a API no Render (`render.yaml`, com migrations no start e publicação só depois do CI), o front na Vercel (`apps/web/vercel.json`, com rewrite de `/api` para a API) e a documentação no GitHub Pages (workflow já existente). O Sentry entra na API e no front com todas as categorias de dados pessoais desligadas. O passo a passo, o backup (`pg_dump`) e o aviso de que o Render dorme estão em `docs/deploy.md` e no README.

Fora desta base: criar as contas e preencher as variáveis nos painéis (feito por quem administra cada serviço) e publicar de fato; os links finais entram no README quando existirem.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| SEN-01 | Quando a API enviar um erro ao Sentry, o sistema deve remover usuário, cookies, cabeçalhos, corpo, parâmetros da URL e IP do evento. | unitário |
| SEN-02 | Se `SENTRY_DSN` não estiver definido, então a API não deve enviar nada ao Sentry. | unitário |
| SEN-03 | Quando o front enviar um erro ao Sentry, o sistema deve remover usuário, cookies, cabeçalhos e parâmetros da URL do evento. | unitário |
| SEN-04 | Se `VITE_SENTRY_DSN` não estiver definido, então o front não deve enviar nada ao Sentry. | unitário |
| DEP-01 | O sistema deve aplicar as migrations na subida da API em produção, antes de aceitar requisições, e só publicar depois do CI verde. | revisão (`render.yaml`) |
| DEP-02 | O sistema deve repassar `/api` do front para a API no mesmo domínio, e servir o `index.html` nas demais rotas. | revisão (`vercel.json`) |
| DEP-03 | O sistema deve ter o procedimento de backup e restauração e o aviso de que a API dorme após 15 minutos documentados. | revisão (`docs/deploy.md`, README) |

## 4. Rastreabilidade

| ID | Teste ou arquivo |
|---|---|
| SEN-01, SEN-02 | `apps/api/src/lib/sentry.test.ts` |
| SEN-03, SEN-04 | `apps/web/src/lib/monitoramento/sentry.test.ts` |
| DEP-01 a DEP-03 | `render.yaml`, `apps/web/vercel.json`, `docs/deploy.md`, `README.md` |

## 5. Passos de quem administra os serviços

Em `docs/deploy.md`, seção "Ordem de publicação". Em resumo: Neon (`production`, sem seed), Render (Blueprint), Vercel (Root Directory `apps/web`), Pages (Source `GitHub Actions`), Sentry (dois projetos) e anotar as URLs no README.
