---
sidebar_position: 7
---

# Spec: áudio e vídeo

Detalhes em docs/agentes/conteudos.md, seções 4 e 5, e no ADR 0006.

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| AV-01 | Quando a pessoa clicar em Ouvir, o sistema deve ler o texto em voz alta em português pelo navegador, com pausar, retomar e parar. | unitário (front) |
| AV-02 | Quando a pessoa pedir voz natural de um áudio preparado, o sistema deve gerar um WAV sob demanda, tocá-lo e permitir baixá-lo, sem guardar o arquivo. | rota (fake), e2e (fake) |
| AV-03 | Se a voz natural estiver indisponível ou sem cota, então o sistema deve avisar e oferecer a leitura pelo navegador. | rota (fake), unitário (front) |
| AV-04 | Se a pessoa atingir o limite diário de caracteres de voz natural, então o sistema deve responder 429. | rota |
| AV-05 | Se uma pessoa tentar gerar o áudio de outra, então o sistema deve responder 404. | rota (autorização) |
| AV-06 | Enquanto a funcionalidade de vídeo estiver ativa, quando a pessoa clicar em Apresentar, o sistema deve mostrar as cenas do roteiro em sequência, sincronizadas com a narração, com play e pause. | e2e (fake) |
| AV-07 | Enquanto a funcionalidade de vídeo estiver ativa, quando a pessoa clicar em Exportar, o sistema deve gerar um arquivo WebM no navegador com as cenas e a narração. | unitário (front) |
| AV-08 | Se o navegador não suportar MediaRecorder ou captureStream, então o botão Exportar não deve aparecer e deve haver uma explicação. | unitário (front) |
| AV-09 | Se a narração não puder ser gerada, então o sistema deve permitir exportar o vídeo sem áudio, com a narração como legenda. | unitário (front) |
| AV-10 | Os botões de voz só devem aparecer quando o navegador suportar a API correspondente. | unitário (front) |
