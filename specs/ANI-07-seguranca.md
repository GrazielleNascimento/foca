---
sidebar_position: 7
---

# Spec ANI-07: segurança transversal

## 1. Problema

Cada módulo novo (materiais, resumo, áudio, agentes) gasta cota de IA ou processa arquivos. Sem limite de requisições, cabeçalhos de segurança e um padrão único de teste de autorização, cada pessoa resolve do seu jeito (ou esquece), e a documentação da API se afasta do código.

## 2. Solução

Itens que valem para todos os módulos, prontos para reaproveitar:

- **helmet** em toda a API (cabeçalhos de segurança) e CORS só para o `WEB_ORIGIN`.
- **Rate limit** em `middlewares/rate-limit.ts`: limite geral por IP, limite bem menor para cadastro e login (força bruta) e o `criarLimiteDeUsoPesado()` (10 por minuto por pessoa) para materiais, resumo, áudio e agentes. Ao estourar: 429 no formato padrão, com `Retry-After`.
- **OpenAPI** em `/api/v1/docs` (interface) e `/api/v1/openapi.json`. Cada módulo registra as rotas em `docs` (`lib/openapi.ts`) com os mesmos schemas Zod da validação.
- **Modelo de teste de autorização** em `test/autorizacao.ts`: `testarIsolamentoEntreUsuarios` cria duas pessoas e confere 401, 200 para a dona e 404 cruzado.
- Revisão pelo subagent `revisor-de-autorizacao`, registrada no PR.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| SEG-01 | O sistema deve responder com os cabeçalhos de segurança do helmet e sem o cabeçalho `X-Powered-By`. | rota |
| SEG-02 | Se uma pessoa ou IP passar do limite de requisições, então o sistema deve responder 429 no formato padrão de erro com `Retry-After`, sem contar o `/health`. | rota |
| SEG-03 | Se um IP passar do limite de tentativas de cadastro ou login, então o sistema deve bloquear as tentativas seguintes, mesmo com a senha certa. | rota |
| SEG-04 | O sistema deve publicar a documentação OpenAPI das rotas registradas em `/api/v1/openapi.json` e a interface em `/api/v1/docs`, marcando as rotas privadas. | rota |
| SEG-05 | O sistema deve oferecer uma função de teste que, para um recurso, confere 401 sem sessão, 404 idêntico ao de id inexistente para outra pessoa e lista sem vazamento. | rota (módulo de exemplo) |

## 4. Variáveis

| Variável | Padrão | Uso |
|---|---|---|
| `TRUST_PROXY` | `0` (obrigatória em produção) | Quantos proxies ficam na frente da API. Em produção (Vercel e Render): `2`, a confirmar com o primeiro deploy. Menor que o real: o rate limit conta o IP do proxy e bloqueia todo mundo junto. Maior: o cliente forja `X-Forwarded-For` e escapa do limite |
| `API_RATE_LIMIT_MAX` | `120` | Requisições por minuto por IP em toda a API |
| `AUTH_RATE_LIMIT_MAX` | `20` | Tentativas de cadastro e login por IP em 15 minutos |

## 5. Como o time usa

- **Rota que gasta IA ou processa arquivo:** `router.use('/materials', requireAuth, criarLimiteDeUsoPesado())`.
- **Documentar rota:** `docs.registrar({ metodo, caminho, resumo, tag, privada, parametros, corpo, respostas })` no arquivo de rotas do módulo (veja `exemplo.routes.ts`).
- **Teste de autorização do módulo:** chame `testarIsolamentoEntreUsuarios({ id, recurso, criar, caminhoDoRecurso, caminhoDaLista })` no teste do módulo (veja `exemplo.test.ts`).

## 6. Limites conhecidos

Os contadores do rate limit ficam em memória: valem por instância e zeram quando o Render reinicia ou acorda. Basta para o plano gratuito (um serviço); com mais instâncias seria preciso um armazenamento compartilhado.
