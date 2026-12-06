---
sidebar_position: 8
---

# Spec MAR-01: API de materiais de texto

## 1. Problema

Os agentes e a busca dependem de materiais salvos por pessoa, mas hoje não existe API para guardar um texto colado nem para listá-lo, lê-lo ou apagá-lo. Sem os trechos indexados (MaterialChunk), a busca em português (MAT-12) também não tem o que consultar.

## 2. Solução

Um módulo novo, `apps/api/src/modules/materials/`, com routes, controller, service, repository e schemas, copiando o modelo de `modules/tasks`. Quatro rotas privadas (`requireAuth`), todas sob `/api/v1`: `POST /materials/text`, `GET /materials`, `GET /materials/:id` e `DELETE /materials/:id`. Todo acesso ao banco filtra por `userId`, que vem sempre da sessão. O material e seus trechos são gravados na mesma `prisma.$transaction`. A divisão em trechos é uma função pura, `dividirEmTrechos`, de cerca de 1.500 caracteres por trecho (`docs/agentes/conteudos.md`, seção 1). A coluna `MaterialChunk.tsv` é gerada pelo banco: o código nunca grava nela. PDF e áudio ficam fora deste card.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| MAT-01 | Quando a pessoa enviar `POST /materials/text` com título e texto de até 20.000 caracteres, o sistema deve salvar o material (tipo `texto`) vinculado a ela e responder 201 com o material criado. | rota |
| MAT-08 | Se uma pessoa tentar ler ou apagar o material de outra (ou um que não existe), então o sistema deve responder 404 `NOT_FOUND`, sem revelar que ele existe e sem alterar nada. | rota (autorização) |
| MAT-12 | O sistema deve dividir o texto de cada material em trechos de até 1.500 caracteres, numerados em ordem, e gravá-los na mesma transação do material, para a busca em português usar a coluna `tsv` gerada pelo banco. | unitário, rota |
| MMT-01 | Se uma requisição a `/materials` chegar sem sessão válida, então o sistema deve responder 401 `UNAUTHORIZED`. | rota |
| MMT-02 | Se o texto estiver vazio (ou só com espaços) ou tiver mais de 20.000 caracteres, ou se o título estiver vazio, então o sistema deve responder 400 `VALIDATION_ERROR` com o nome do campo, sem repetir o valor e sem criar nada. | rota |
| MMT-03 | Quando a pessoa pedir `GET /materials`, o sistema deve devolver só os materiais dela, do mais recente para o mais antigo, cada um com `id`, `tipo`, `titulo`, `caracteres` e `criadoEm`, sem o texto completo. | rota |
| MMT-04 | Quando a pessoa pedir `GET /materials/:id` de um material dela, o sistema deve devolver os campos da lista mais o `textoCompleto`. | rota |
| MMT-05 | Quando a pessoa pedir `DELETE /materials/:id` de um material dela, o sistema deve apagá-lo junto com seus trechos e responder 204. | rota |
| MMT-06 | Se o `id` da URL não for um UUID, então o sistema deve responder 400 `VALIDATION_ERROR`. | rota |
| MMT-07 | O sistema deve ignorar `userId` enviado no corpo: o dono vem sempre da sessão. | rota (autorização) |
| MMT-08 | Se a gravação de algum trecho falhar, então o sistema não deve deixar o material salvo sem seus trechos (tudo ou nada). | rota |

Notas:
- MAT-01, MAT-08 e MAT-12 vêm de `specs/materiais.md`; os testes começam com esses IDs. Os critérios `MMT` são deste card.
- Datas devolvidas em ISO 8601 UTC (terminadas em `Z`).

Verificado por (testes):

| ID | Teste |
|---|---|
| MAT-12 (divisão) | `apps/api/src/modules/materials/trechos.test.ts` |
| MAT-01, MAT-08, MAT-12 (gravação), MMT-01 a MMT-08 | `apps/api/src/modules/materials/materials.test.ts` |

## 4. Cenários BDD

```
Cenário: texto colado vira material com trechos (MAT-01, MAT-12)
  Dado um texto de 3.200 caracteres
  Quando a pessoa envia POST /materials/text
  Então a resposta é 201, o material é dela e existem 3 trechos com ordem 0, 1 e 2

Cenário: texto acima do limite (MMT-02)
  Dado um texto de 20.001 caracteres
  Quando a pessoa envia POST /materials/text
  Então a resposta é 400 VALIDATION_ERROR e nenhum material é criado

Cenário: material de outro usuário (MAT-08)
  Dado que u1 tem um material
  Quando u2 pede GET ou DELETE nesse material
  Então a resposta é 404 e o material de u1 continua igual
```

## 5. Fatias

1. Esta spec.
2. `dividirEmTrechos` (função pura) com teste unitário.
3. Schemas, repository e service.
4. Controller, rotas e registro em `modules/index.ts`; `delete` no helper `como()`.
5. Testes de rota e de autorização com o banco de teste.

## 6. Decisões de implementação

Pontos que pedem seu OK:

1. **Tamanho do trecho: 1.500 caracteres**, valor de `docs/agentes/conteudos.md`. É um teto: a função corta preferindo fim de parágrafo, depois fim de frase, depois espaço, e só corta no meio de uma palavra se não houver nenhum espaço. Sem sobreposição entre trechos.
2. **Corpo do POST:** `{ titulo, texto }`. `titulo` é obrigatório (1 a 200 caracteres, aparado). O texto é aparado antes de contar e de salvar. `subjectId` fica fora deste card (o campo existe no esquema e fica nulo).
3. **Limite de caracteres** conta `string.length` do texto aparado.
4. **Resposta** da criação e da leitura traz só o contrato acima (sem `userId`); a lista não traz o texto, para não pesar.
5. **Exclusão** apaga os trechos pelo `onDelete: Cascade` do esquema, sem alterar `schema.prisma`. É a única exclusão do módulo e só age sobre material do próprio usuário; não há tool de agente para ela.
6. **Id inexistente e id de outro usuário** respondem igual (404), em uma consulta só com `id` e `userId`.

## 7. Fora de escopo

- PDF e áudio (MAT-02 a MAT-07), aviso de privacidade (MAT-09) e telas (MAT-10, MAT-11).
- Busca nos trechos e matéria do material.
- Edição de material (`PATCH`) e paginação da lista.
- Mudanças em `schema.prisma` e migrations.
