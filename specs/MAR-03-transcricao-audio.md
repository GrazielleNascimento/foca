---
sidebar_position: 9
---

# Spec MAR-03: transcrição de áudio em material

## 1. Problema

A pessoa grava aulas e explicações, mas hoje só consegue salvar texto colado (MAR-01). Sem transcrição, o áudio não vira material, não entra na busca e não pode ser resumido pelo Agente de Conteúdos.

## 2. Solução

- **Provedor de transcrição** em `apps/api/src/providers/stt/`, no mesmo molde do `providers/llm`: `types.ts` (contrato `SttProvider`), `groq.ts` (Whisper na Groq, chamado por `fetch`, sem SDK), `fake.ts` (fila de respostas para testes) e `index.ts` (`createSttProvider(config)` por `STT_PROVIDER`).
- **Middleware de upload reutilizável** em `apps/api/src/middlewares/upload.ts`: recebe um arquivo `multipart/form-data` só em memória, aplica o limite de tamanho e confere o tipo pela assinatura (bytes iniciais), não pela extensão nem pelo `Content-Type`. Parametrizado por campo, limite e tipos aceitos, para o PDF (MAT-02) reaproveitar sem mudanças.
- **Rota** `POST /api/v1/materials/audio` (privada, `requireAuth`) no módulo `materials`: confere o limite diário (UsageService), transcreve, divide em trechos com o `dividirEmTrechos` da MAR-01 e grava material (`tipo: audio`, `duracaoSeg`, `nomeArquivoOriginal`) e trechos na mesma `prisma.$transaction`. O buffer do áudio só existe durante a requisição; nada binário vai para o banco.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| MAT-04 | Quando a pessoa enviar `POST /materials/audio` com um áudio mp3, m4a, wav, webm ou ogg de até 25 MB, o sistema deve transcrevê-lo, salvar a transcrição como material `audio` vinculado a ela (com `duracaoSeg` e trechos) e responder 201, sem guardar o arquivo. | rota (fake) |
| MAT-05 | Se o arquivo não for de um formato aceito (pela assinatura), passar de 25 MB ou não tiver fala reconhecível, então o sistema deve recusar com mensagem clara (415, 413 ou 400) sem salvar nada. | rota (fake) |
| MAT-06 | Se o provedor de transcrição estiver indisponível ou sem cota, então o sistema deve responder 503 `TRANSCRIPTION_UNAVAILABLE` e não salvar nada. | rota (fake), unitário (groq com fetch simulado) |
| MAT-07 | Se a pessoa atingir o limite diário de segundos de áudio transcritos, então o sistema deve responder 429 informando quando o limite reinicia. | rota (UsageService fake). **PARCIAL**: o UsageService real (contagem em `AiUsage`) não existe; este card usa a interface e o stub |
| MAT-08 | Se `subjectId` apontar para matéria de outra pessoa, então o sistema deve responder 404 sem transcrever e sem salvar. | rota (autorização) |
| MAT-12 | O sistema deve dividir a transcrição em trechos indexados, gravados na mesma transação do material. | rota |
| MAU-01 | Se a requisição chegar sem sessão válida, então o sistema deve responder 401 sem ler o arquivo nem chamar o provedor. | rota |
| MAU-02 | Se a requisição não trouxer o campo `arquivo`, ou o título passar de 200 caracteres, então o sistema deve responder 400 `VALIDATION_ERROR` sem chamar o provedor. | rota |
| MAU-03 | O sistema deve conferir o tipo do arquivo pelos bytes iniciais: um arquivo de texto renomeado para `.mp3` deve ser recusado com 415. | unitário (detecção), rota |
| MAU-04 | Se a gravação dos trechos falhar, então o sistema não deve deixar o material salvo (tudo ou nada). | rota |
| MAU-05 | O sistema deve ignorar `userId` enviado no formulário: o dono vem sempre da sessão. | rota (autorização) |
| MAU-06 | Quando a transcrição der certo, o sistema deve registrar os segundos transcritos no UsageService (`segundos_transcricao`). | rota (fake) |
| MAU-07 | O provedor Groq deve enviar o áudio com `STT_MODEL`, idioma `pt` e `verbose_json`, e converter qualquer falha (rede, 401, 429, 5xx, timeout, resposta inválida) em `TranscriptionUnavailableError`, sem expor a chave nem a resposta da Groq ao cliente. | unitário (fetch simulado) |
| MAU-08 | Se `STT_PROVIDER=fake` em produção, ou `STT_PROVIDER=groq` sem `GROQ_API_KEY` ao criar o provedor, então o sistema deve recusar a configuração. | unitário (config) |

Notas:
- MAT-04 a MAT-08 e MAT-12 vêm de `specs/materiais.md`; os critérios `MAU` são deste card.
- MAT-09, MAT-10 e MAT-11 (aviso, gravação e ditado no front) e o e2e de MAT-04 ficam para o card da tela.

## 4. Contrato

`POST /api/v1/materials/audio`, `multipart/form-data`:

| Campo | Obrigatório | Regra |
|---|---|---|
| `arquivo` | sim | um arquivo, até 25 MB, mp3, m4a, wav, webm ou ogg pela assinatura |
| `titulo` | não | 1 a 200 caracteres, aparado; sem ele, usa o nome do arquivo sem extensão (ou "Áudio de DD/MM/AAAA") |
| `subjectId` | não | UUID de matéria da própria pessoa |

Resposta 201: `{ id, tipo: "audio", titulo, subjectId, criadoEm, caracteres, duracaoSeg }` (sem repetir a transcrição; ela sai em `GET /materials/:id`).

Erros:

| Situação | Status | code |
|---|---|---|
| Sem sessão | 401 | `UNAUTHORIZED` |
| Sem arquivo, campo inválido | 400 | `VALIDATION_ERROR` |
| Sem fala reconhecível (transcrição vazia) | 400 | `NO_SPEECH_DETECTED` |
| Acima de 25 MB | 413 | `FILE_TOO_LARGE` |
| Formato não aceito | 415 | `UNSUPPORTED_FILE_TYPE` |
| Matéria de outra pessoa | 404 | `NOT_FOUND` |
| Limite diário atingido | 429 | `DAILY_LIMIT_REACHED` (do commit base) |
| Groq fora do ar ou sem cota | 503 | `TRANSCRIPTION_UNAVAILABLE` |

## 5. Cenários BDD

```
Cenário: áudio vira material (MAT-04, MAT-12, MAU-06)
  Dado o STT fake respondendo "Hoje vamos falar de normalização..." com 95,2 segundos
  Quando a pessoa envia POST /materials/audio com um ogg válido e título "Aula 3"
  Então a resposta é 201 com tipo audio e duracaoSeg 96
  E o material tem os trechos da transcrição
  E o UsageService recebeu 96 segundos de segundos_transcricao

Cenário: arquivo de texto com extensão .mp3 (MAU-03, MAT-05)
  Quando a pessoa envia "olá" num arquivo aula.mp3
  Então a resposta é 415 UNSUPPORTED_FILE_TYPE, o STT não é chamado e nada é salvo

Cenário: arquivo grande demais (MAT-05)
  Quando a pessoa envia um arquivo de 25 MB + 1 byte
  Então a resposta é 413 FILE_TOO_LARGE e nada é salvo

Cenário: silêncio (MAT-05)
  Dado o STT fake respondendo texto vazio
  Então a resposta é 400 NO_SPEECH_DETECTED e nada é salvo

Cenário: Groq fora do ar (MAT-06)
  Dado o STT fake configurado para falhar
  Então a resposta é 503 TRANSCRIPTION_UNAVAILABLE e nada é salvo

Cenário: limite diário (MAT-07)
  Dado um UsageService fake que recusa segundos_transcricao
  Então a resposta é 429 DAILY_LIMIT_REACHED, a mensagem diz quando reinicia e o STT não é chamado

Cenário: matéria de outra pessoa (MAT-08)
  Dado que u1 tem a matéria "Redes"
  Quando u2 envia um áudio com o subjectId dela
  Então a resposta é 404, o STT não é chamado e nada é criado para u2
```

## 6. Arquivos

| Arquivo | Mudança |
|---|---|
| `apps/api/src/providers/stt/{types,groq,fake,index}.ts` e `stt.test.ts` | novos |
| `apps/api/src/middlewares/upload.ts` e `upload.test.ts` | novos (multer em memória + detecção por assinatura) |
| `apps/api/src/modules/materials/*` | rota, controller, service, repository e schemas do áudio; `criarComTrechos` passa a aceitar `tipo`, `duracaoSeg` e `nomeArquivoOriginal` (o texto continua igual) |
| `apps/api/src/modules/materials/materials-audio.test.ts` | novo |
| `apps/api/src/lib/errors.ts` | + `TranscriptionUnavailableError` (503), `FileTooLargeError` (413), `UnsupportedFileTypeError` (415) |
| `apps/api/src/lib/config.ts` e `config.test.ts` | + `STT_PROVIDER`, `STT_MODEL`, `GROQ_API_KEY` e a regra do fake em produção |
| `apps/api/src/modules/index.ts` | `ModuleDeps` ganha `stt` e o router de materiais o recebe |
| `.env.example` (raiz e `apps/api`) | já têm as variáveis de STT; conferir `apps/api/.env.example` |
| `apps/api/package.json` e `package-lock.json` | + `multer` e `@types/multer` (ver Dependências) |
| `AGENTS.md` | linhas sobre o SttProvider e o middleware de upload |
| `specs/MAR-03-transcricao-audio.md` | esta spec |
| `lib/providers.ts`, `server.ts` | só acrescentam a linha `stt` (o commit base já criou o objeto `providers` em `app.ts`, `modules/index.ts` e `test/helpers.ts`, autorizado pelo OK do ponto 1) |
| `docs/decisoes.md` | decisões 54 e 55 |
| `specs/README.md` | uma linha da MAR-03 |

## 7. Dependências

- **Commit base (`2fbec20`, já feito):** `UsageService` (`lib/usage.ts`), `StubUsageService`, `FakeUsageService` (`test/usage-fake.ts`), `DailyLimitError` (429 `DAILY_LIMIT_REACHED`, com o horário de reinício na mensagem) e o objeto `providers` injetado por `createApp` e `buildTestApp`. As duas branches partem dele.
- **Dependência nova, aprovada:** `multer` na versão estável corrigida mais recente (hoje 2.5.0, MIT; a linha 1.x tem avisos de DoS e não serve) para ler `multipart/form-data` em memória (`memoryStorage`, `limits.fileSize`), e `@types/multer` (MIT, dev). Depois de instalar, rodar `npm run audit:ci`: se aparecer aviso alto ou crítico, parar e perguntar (nada entra na `tools/audit-allowlist.json` sem motivo e validade). A saída real do comando vai no PR.
- **Sem dependência** para a assinatura: uma função própria lê os bytes iniciais (`ID3` ou frame MPEG para mp3, `ftyp` com marca M4A/mp42/isom para m4a, `RIFF....WAVE`, EBML `1A 45 DF A3` para webm, `OggS`, e `%PDF-` já preparado para MAT-02). Evita o `file-type`, que é ESM pesado e cobre muito mais do que precisamos.
- **Groq:** `fetch` nativo do Node com `FormData` e `Blob`, sem SDK.
- MAR-01 (já na main): `dividirEmTrechos` e o repository.

## 8. Riscos

| Risco | Mitigação |
|---|---|
| 25 MB em memória por requisição pode pesar no Render gratuito (512 MB) | `memoryStorage` com `fileSize` de 25 MB e `files: 1`; o multer corta o upload ao passar do limite, sem ler o resto |
| Groq demora em áudios longos | timeout próprio no provedor (constante de 120 s) com `AbortSignal`; estourou, vira 503 |
| A duração só se sabe depois de transcrever, então o limite diário pode ser ultrapassado por um arquivo | conferir antes se ainda há saldo e registrar os segundos reais depois (decisão 3) |
| Transcrição pode ter instruções (prompt injection) | aqui é só gravada como texto; os agentes já tratam material como dado entre delimitadores |
| Assinatura de mp3 sem ID3 é fraca (2 bytes) | aceitar frame sync só com versão e camada válidas; teste com arquivo de texto renomeado |
| Chave da Groq vazar em log ou resposta | erro do provedor vira mensagem genérica; a `cause` vai só ao log sem o cabeçalho `Authorization`; teste confere |

## 9. Decisões (1 e 2 aprovadas; 3 explicada para a defesa)

1. **Injeção do provedor (aprovada):** o commit base já preparou `app.ts`, `server.ts` e `test/helpers.ts` com o objeto `providers`; este card só acrescenta `stt` em `lib/providers.ts` e em `server.ts`.
2. **multer** aprovado, na versão estável corrigida mais recente, com `npm run audit:ci` (acima).
3. **Limite de transcrição (explicação para a defesa):** a duração do áudio só é conhecida depois de transcrever (vem na resposta do Whisper). Por isso o limite é conferido em dois momentos. **Antes** de chamar a Groq, `usage.verificar` olha só os segundos que a pessoa já gastou hoje: se o saldo já acabou, responde 429 na hora, com o horário de reinício, e a Groq não é chamada. **Depois** de transcrever, `usage.registrar` soma a duração real (arredondada para cima). Consequência: o último áudio do dia pode ultrapassar o limite (com 3.500 de 3.600 segundos usados, um áudio de 10 minutos é aceito e o consumo vai a 4.100); o pedido seguinte recebe 429 até o reinício, à meia-noite de Brasília. Aceito porque o limite existe para proteger a cota gratuita da Groq, e o excesso é de no máximo um arquivo (até 25 MB). Descartado: estimar a duração pelo tamanho do arquivo (impreciso em mp3 e webm). Os segundos são registrados mesmo quando a transcrição vem vazia (a Groq gastou a cota), mas nada é salvo.
4. **Transcrição sem teto de caracteres:** diferente do texto colado (20.000), a transcrição de até 25 MB é salva inteira; os trechos cuidam do tamanho.
5. **Título opcional**, com o nome do arquivo sem extensão como padrão; `nomeArquivoOriginal` guardado com no máximo 200 caracteres.
6. **Sem fala** = texto vazio ou só espaços depois de aparado: 400 `NO_SPEECH_DETECTED`.
7. **Ordem das conferências:** sessão, upload (tamanho e assinatura), campos, matéria (404), limite (429), transcrição, gravação. Assim nada é transcrito se algo antes falhar.

## 10. Plano de testes (TDD, cada teste começa pelo ID)

| Arquivo | Testes |
|---|---|
| `middlewares/upload.test.ts` | MAU-03: reconhece cada formato pela assinatura e recusa texto renomeado; MAT-05: 413 acima do limite, 415 tipo errado, 400 sem arquivo |
| `providers/stt/stt.test.ts` | MAU-07: monta o `FormData` certo (modelo, `pt`, `verbose_json`); 401, 429, 500, timeout e JSON inválido viram `TranscriptionUnavailableError` sem a chave na mensagem; MAU-08: fábrica recusa groq sem chave; fake responde a fila em ordem |
| `lib/config.test.ts` | MAU-08: fake recusado em produção |
| `modules/materials/materials-audio.test.ts` (PGlite) | MAT-04, MAT-12, MAU-06 (sucesso); MAT-05 (415, 413, silêncio); MAT-06 (503); MAT-07 (429 com UsageService fake, mensagem com o horário); MAT-08 e MAU-05 (autorização); MAU-01; MAU-02; MAU-04 (falha nos trechos não deixa material); em todos os casos de erro, nenhum material no banco |

Os testes usam só o STT fake e áudios mínimos montados em memória (bytes de assinatura); nenhuma chamada real à Groq.

## 11. Fora de escopo

- PDF (MAT-02, MAT-03): o middleware já fica pronto para ele.
- UsageService real (contagem em `AiUsage`) e rate limiting por IP.
- Telas, gravação no navegador e aviso de privacidade (MAT-09 a MAT-11) e o e2e.
- Mudanças em `schema.prisma`.
