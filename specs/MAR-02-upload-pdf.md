---
sidebar_position: 10
---

# Spec MAR-02: PDF em material

## 1. Problema

Boa parte do material de estudo está em PDF (apostilas, slides exportados, artigos). Hoje a pessoa só consegue salvar texto colado (MAR-01) ou áudio transcrito (MAR-03). Sem o PDF, ele não entra na busca nem pode ser resumido pelo Agente de Conteúdos.

## 2. Solução

- **Extrator** `apps/api/src/lib/pdf.ts` (`extrairTextoDePdf`): lê o PDF só em memória com a biblioteca `unpdf`, confere o limite de páginas antes de ler o texto, junta as páginas e limpa o resultado (sem caractere de controle, com espaços arrumados). Falha do leitor vira erro controlado, sem expor detalhes internos.
- **Rota** `POST /api/v1/materials/pdf` (privada, `requireAuth`) no módulo `materials`, reaproveitando o middleware de upload da MAR-03 (`createUpload`, campo `arquivo`, 5 MB, formato `pdf` pela assinatura `%PDF-`). Extrai, divide em trechos com o `dividirEmTrechos` da MAR-01 e grava material (`tipo: pdf`, `paginas`, `nomeArquivoOriginal`) e trechos na mesma `prisma.$transaction`. O buffer só existe durante a requisição.
- Sem cota de IA: não usa `UsageService`. Como processa arquivo, usa o limite de uso pesado (ANI-07).

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| MAT-02 | Quando a pessoa enviar `POST /materials/pdf` com um PDF de até 5 MB e 30 páginas com texto selecionável, o sistema deve extrair o texto, salvá-lo como material `pdf` vinculado a ela (com `paginas` e trechos), responder 201 e descartar o arquivo. | rota, unitário (extrator) |
| MAT-03 | Se o arquivo não for um PDF válido, passar de 5 MB ou de 30 páginas, ou não tiver texto extraível, então o sistema deve recusar com mensagem clara (400, 413 ou 415) sem salvar nada. | rota, unitário (extrator) |
| MAT-08 | Se `subjectId` apontar para matéria de outra pessoa, ou o PDF for lido por outra pessoa, então o sistema deve responder 404 sem salvar. | rota (autorização) |
| MAT-12 | O sistema deve dividir o texto extraído em trechos indexados, gravados na mesma transação do material. | rota |
| MPD-01 | Se a requisição chegar sem sessão válida, então o sistema deve responder 401 sem ler o arquivo. | rota |
| MPD-02 | Se a requisição não trouxer o campo `arquivo`, ou o título passar de 200 caracteres, então o sistema deve responder 400 `VALIDATION_ERROR`. | rota |
| MPD-03 | Se a gravação dos trechos falhar, então o sistema não deve deixar o material salvo (tudo ou nada). | rota |
| MPD-04 | O sistema deve tratar o texto extraído como entrada não confiável: sem caractere NUL (o Postgres recusa) e sem interpretar HTML (fica texto literal). | unitário, rota |
| MPD-05 | O sistema não deve guardar o arquivo: só o texto, o número de páginas e o nome informado vão para o banco. | rota |
| MPD-06 | O sistema deve ignorar `userId` enviado no formulário: o dono vem sempre da sessão. | rota (autorização) |

Notas:
- MAT-02, MAT-03, MAT-08 e MAT-12 vêm de `specs/materiais.md`; os critérios `MPD` são deste card.
- Telas, aviso de privacidade e o e2e do envio de PDF ficam para o card da tela de Materiais (MAR-04).

## 4. Contrato

`POST /api/v1/materials/pdf`, `multipart/form-data`:

| Campo | Obrigatório | Regra |
|---|---|---|
| `arquivo` | sim | um arquivo PDF (pela assinatura `%PDF-`), até 5 MB e 30 páginas |
| `titulo` | não | 1 a 200 caracteres, aparado; sem ele, usa o nome do arquivo sem extensão (ou "PDF de DD/MM/AAAA") |
| `subjectId` | não | UUID de matéria da própria pessoa |

Resposta 201: `{ id, tipo: "pdf", titulo, subjectId, criadoEm, caracteres, paginas }` (sem repetir o texto; ele sai em `GET /materials/:id`).

Erros:

| Situação | Status | code |
|---|---|---|
| Sem sessão | 401 | `UNAUTHORIZED` |
| Sem arquivo, campo inválido | 400 | `VALIDATION_ERROR` |
| PDF corrompido ou protegido por senha | 400 | `INVALID_PDF` |
| PDF sem texto selecionável (digitalizado) | 400 | `NO_EXTRACTABLE_TEXT` |
| Mais de 5 MB ou mais de 30 páginas | 413 | `FILE_TOO_LARGE` |
| Não é um PDF pela assinatura | 415 | `UNSUPPORTED_FILE_TYPE` |
| Matéria de outra pessoa | 404 | `NOT_FOUND` |
| Excesso de requisições | 429 | `RATE_LIMITED` |

## 5. Cenários BDD

```
Cenário: PDF vira material (MAT-02, MAT-12)
  Dado um PDF de 2 páginas com texto
  Quando a pessoa envia POST /materials/pdf com título "Apostila de Redes"
  Então a resposta é 201 com tipo pdf e paginas 2
  E o material tem o texto das páginas e os trechos

Cenário: texto com extensão .pdf (MAT-03)
  Quando a pessoa envia "olá" num arquivo a.pdf
  Então a resposta é 415 UNSUPPORTED_FILE_TYPE e nada é salvo

Cenário: PDF com mais de 30 páginas (MAT-03)
  Então a resposta é 413 FILE_TOO_LARGE, a mensagem cita o limite e nada é salvo

Cenário: PDF digitalizado (MAT-03)
  Dado um PDF cujas páginas não têm texto
  Então a resposta é 400 NO_EXTRACTABLE_TEXT e nada é salvo

Cenário: matéria de outra pessoa (MAT-08)
  Dado que u1 tem a matéria "Redes"
  Quando u2 envia um PDF com o subjectId dela
  Então a resposta é 404 e nada é criado para u2
```

## 6. Arquivos

| Arquivo | Mudança |
|---|---|
| `apps/api/src/lib/pdf.ts` e `pdf.test.ts` | novos (extrator e limites) |
| `apps/api/src/lib/errors.ts` | + `InvalidPdfError` (400) e `NoExtractableTextError` (400) |
| `apps/api/src/modules/materials/*` | rota, controller, service, repository e schemas do PDF; `criarComTrechos` aceita `tipo: pdf` e `paginas` |
| `apps/api/src/modules/materials/materials-pdf.test.ts` | novo |
| `apps/api/src/test/pdf.ts` | novo (monta um PDF mínimo em memória para os testes) |
| `apps/api/package.json` e `package-lock.json` | + `unpdf` |
| `AGENTS.md`, `docs/decisoes.md`, `specs/README.md`, `specs/materiais.md` | linhas do PDF |

Sem mudança em `schema.prisma`: `MaterialTipo.pdf` e `Material.paginas` já existem.

## 7. Dependências

- MAR-03 (na main): `createUpload` e a detecção de `%PDF-`. MAR-01 (na main): `dividirEmTrechos` e o repository.
- **Dependência nova:** `unpdf` 3.1.0, licença MIT, gratuita. Empacota o pdf.js (Apache-2.0) já pronto para servidor, sem binário nativo e sem `canvas` (só lemos texto). Depois de instalar, `npm run audit:ci`.

## 8. Riscos

| Risco | Mitigação |
|---|---|
| PDF malicioso ou que trava o leitor | tamanho limitado a 5 MB e páginas a 30 (conferidas antes de ler o texto); rate limit de uso pesado; erro do leitor vira 400 genérico. Limite conhecido: a leitura roda no mesmo processo e não tem timeout próprio |
| PDF digitalizado (só imagem) | recusado com mensagem que sugere colar o texto; OCR está fora do escopo (docs/escopo.md) |
| Texto extraído com instruções (prompt injection) ou HTML | só é gravado como texto; os agentes tratam material como dado entre delimitadores; o front nunca o renderiza como HTML |
| NUL no texto derruba a gravação no Postgres | o extrator remove caracteres de controle |
| Texto fora da ordem em PDFs de várias colunas | aceito no MVP; a ordem vem do leitor |

## 9. Decisões

1. **Biblioteca `unpdf`** (MIT) em vez de `pdf-parse` (sem manutenção) ou `pdfjs-dist` direto (precisa de configuração de worker e canvas no Node).
2. **Mais de 30 páginas é 413** (assim como mais de 5 MB), com a mensagem citando o limite; PDF ilegível ou sem texto é 400, com `code` próprio para o front poder explicar.
3. **Sem teto de caracteres no texto extraído** (como no áudio): 30 páginas já limitam o tamanho e os trechos cuidam da busca.
4. **Título opcional**, com o nome do arquivo sem extensão como padrão.

## 10. Fora de escopo

- OCR de PDF digitalizado, telas, aviso de privacidade (MAR-04) e o e2e.
- Mudanças em `schema.prisma`.
