---
sidebar_position: 11
---

# Spec GRA-08: botões de voz no navegador (Ouvir e ditado)

## 1. Problema

O escopo promete ouvir os textos e ditar nos campos e nos chats (decisão 30), mas não existe componente de voz no front. Sem ele, Materiais (MAR-04), Planejar (HOM-08) e Conteúdos (MAR-09) teriam de implementar a voz cada um do seu jeito. O contrato C8 combina que a Grazi entrega os botões prontos.

## 2. Solução

Dois componentes e dois hooks em `apps/web/src/features/voice`, sem custo e sem chamada à API, usando só as APIs do navegador:

| Peça | API do navegador | O que faz |
|---|---|---|
| `useSpeech` e `ListenButton` | `speechSynthesis` | Lê um texto em voz alta em português, com Pausar, Retomar e Parar |
| `useDictation` e `MicButton` | `SpeechRecognition` (ou `webkitSpeechRecognition`) | Transcreve a fala em português e entrega o texto a quem usa o botão |

Cada botão só aparece quando o navegador suporta a API dele. O `MicButton` já fica ligado ao campo Título do formulário de tarefas.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| AV-01 | Quando a pessoa clicar em Ouvir, o sistema deve ler o texto em voz alta em português pelo navegador, com pausar, retomar e parar. | unitário (front) |
| AV-10 | Os botões de voz só devem aparecer quando o navegador suportar a API correspondente. | unitário (front) |
| MAT-11 | Quando a pessoa usar o ditado, o sistema deve transcrever a fala para o campo de texto; se o navegador não suportar, o botão não deve aparecer. | unitário (front) |
| VOZ-01 | Os botões de voz devem ter nome acessível e informar o estado (lendo, pausado, ouvindo) a leitores de tela. | unitário (front) |
| VOZ-02 | Se o ditado falhar (microfone negado, nenhuma fala ou sem rede), então o sistema deve mostrar a mensagem em português e voltar o botão ao estado inicial. | unitário (front) |
| VOZ-03 | Quando a pessoa começar a ouvir outro texto, sair da tela ou o texto acabar, o sistema deve parar a leitura anterior e voltar o botão a Ouvir. | unitário (front) |

AV-01 e AV-10 vêm de `specs/audio-e-video.md`; MAT-11, de `specs/materiais.md` (a parte do botão; ligar o ditado em cada tela é de quem faz a tela). VOZ-01 a VOZ-03 cobrem o que o card pede além deles: texto alternativo, erros e troca de leitura.

Verificado por (testes):

| ID | Teste |
|---|---|
| AV-01, AV-10, VOZ-01, VOZ-03 | `apps/web/src/features/voice/components/ListenButton.test.tsx` |
| AV-10, MAT-11, VOZ-01, VOZ-02 | `apps/web/src/features/voice/components/MicButton.test.tsx` |
| MAT-11 | `apps/web/src/features/tasks/components/FormularioDeTarefa.test.tsx` (ditado no título) |

## 4. Cenários BDD

```
Cenário: ouvir um texto (AV-01)
  Dado que o navegador tem speechSynthesis
  Quando a pessoa clica em Ouvir
  Então o texto é lido em português e aparecem Pausar e Parar

Cenário: navegador sem ditado (AV-10, MAT-11)
  Dado que o navegador não tem SpeechRecognition
  Quando a pessoa abre o formulário
  Então o botão de ditado não aparece

Cenário: microfone negado (VOZ-02)
  Dado que a pessoa negou o microfone
  Quando ela clica em ditar
  Então vê "Permita o uso do microfone para ditar." e o botão volta a ditar
```

## 5. Como usar (para Materiais, Planejar e Conteúdos)

```tsx
import { ListenButton } from '@/features/voice/components/ListenButton';
import { MicButton } from '@/features/voice/components/MicButton';
import { acrescentarDitado } from '@/features/voice/services/texto';

// Ouvir: passe o texto inteiro; o componente divide em trechos e some se o navegador não suportar.
<ListenButton texto={material.texto} />

// Ditado: o botão entrega cada frase reconhecida; quem usa decide onde colocar.
<textarea id="mensagem" value={mensagem} onChange={(e) => setMensagem(e.target.value)} />
<MicButton campo="Mensagem" aoTranscrever={(fala) => setMensagem((atual) => acrescentarDitado(atual, fala))} />
```

- `ListenButton`: `texto` (obrigatório) e `rotulo` (opcional, completa o nome acessível: "Ouvir resumo").
- `MicButton`: `aoTranscrever(fala)` (obrigatório) e `campo` (nome do campo, para o nome acessível "Ditar no campo Mensagem").
- Precisa de outro visual? Use os hooks `useSpeech()` e `useDictation({ aoTranscrever })`, que devolvem `suportado` e o estado.

## 6. Fatias verticais

| Fatia | Conteúdo | Critérios |
|---|---|---|
| F1 | `useSpeech` e `ListenButton` com `speechSynthesis` simulado nos testes | AV-01, AV-10, VOZ-01, VOZ-03 |
| F2 | `useDictation` e `MicButton` com `SpeechRecognition` simulado, ligado ao título da tarefa | AV-10, MAT-11, VOZ-01, VOZ-02 |

## 7. Decisões de implementação

- O texto é dividido em trechos de até 200 caracteres, quebrando nas frases: o Chrome interrompe falas longas depois de uns 15 segundos.
- A voz é a primeira `pt-BR` que o navegador oferecer; sem ela, vale o `lang = 'pt-BR'` da fala.
- Uma leitura por vez: `speechSynthesis` é um só para a página, então começar outra leitura cancela a anterior, e o botão anterior volta a Ouvir.
- O ditado usa `continuous` (a pessoa para quando quiser) e entrega só os resultados finais, sem texto provisório.
- No Chrome, o ditado envia o áudio para o serviço de voz do Google; no Safari, para o da Apple. O FOCA não recebe nem guarda o áudio. O botão avisa isso no `title`, e a política de privacidade precisa citar (pendência para a Anica, ANI-09).
- Os componentes têm nomes em inglês porque são o contrato C8 combinado com a equipe; o resto segue o português do projeto.

## 8. Fora de escopo

- Voz natural com Gemini TTS e o aviso de indisponível (AV-02, AV-03): GRA-09.
- Ligar Ouvir e ditado nas telas de Materiais, Planejar e Conteúdos: MAR-04, HOM-08 e MAR-09.
- Escolher a voz ou a velocidade.
