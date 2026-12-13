---
sidebar_position: 4
---

# Spec GRA-01: base do front

## 1. Problema

O time precisa de uma aplicação web onde cada pessoa plugue as suas telas. Hoje não existe front: quem for construir Tarefas, Foco, Materiais, Planejar ou Conteúdos não tem onde encaixar a tela, não tem um jeito único de falar com a API e não tem tratamento padrão para carregamento e erro.

## 2. Solução

Uma casca navegável com as cinco abas do produto, cada uma com a sua área reservada. Um cliente único para a API, que lê o formato de erro padrão. Estados de carregamento e de erro que todas as telas reaproveitam. O texto da interface é em português do Brasil.

Esta base não tem tela de negócio. As abas Materiais, Planejar e Conteúdos ficam como páginas vazias até os donos delas preencherem.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| FRO-01 | O sistema deve mostrar um layout com as abas Tarefas, Foco, Materiais, Planejar e Conteúdos, nesta ordem. | componente |
| FRO-02 | Quando a pessoa selecionar uma aba, o sistema deve mostrar o conteúdo dessa aba e marcá-la como selecionada. | componente |
| FRO-03 | Quando a pessoa abrir uma aba ainda sem tela (hoje Planejar e Conteúdos; Materiais ganhou tela no MAR-06), o sistema deve mostrar uma página vazia com o nome da aba e a indicação de que a funcionalidade chega em breve. | componente |
| FRO-04 | O sistema deve enviar as requisições à API com cookies, no prefixo `/api/v1`. | unitário |
| FRO-05 | Se a API responder com erro no formato `{ "error": { "code", "message" } }`, então o sistema deve mostrar a mensagem recebida. | unitário |
| FRO-06 | Se a API responder com erro fora desse formato, ou se a requisição falhar sem resposta, então o sistema deve mostrar uma mensagem genérica, sem detalhes técnicos. | unitário |
| FRO-07 | Enquanto uma requisição à API estiver em andamento, o sistema deve mostrar um indicador de carregamento. | componente |
| FRO-08 | Quando a pessoa usar a tecla Tab, o sistema deve levar o foco por todas as abas e pelos controles da página na ordem visual. | componente (ordem das abas), e2e (Tab no desktop) |
| FRO-09 | Onde a tela tiver largura de 360 pixels, o sistema deve recolher as abas em um botão de menu e mostrar o conteúdo sem rolagem horizontal. | e2e |
| FRO-10 | Quando a pessoa selecionar o botão de tema, o sistema deve alternar entre o tema claro e o escuro e informar no botão se o escuro está ligado. | componente |
| FRO-11 | Quando a aplicação abrir, o sistema deve usar o tema que o sistema operacional indicar. | componente |

Critérios herdados de `specs/tarefas.md`, cumpridos por esta base. Os testes deles começam com o ID do critério original:

| ID | Critério | Verificado por |
|---|---|---|
| TAR-07 | Enquanto a API não responder, o front deve mostrar carregamento e, após 90 segundos, erro com opção de tentar de novo. | unitário (front) |
| TAR-08 | O sistema deve salvar datas em UTC e exibi-las no fuso do usuário. | unitário |

## 4. Cenários BDD

```
Cenário: abas na ordem definida (FRO-01)
  Dado que a pessoa abriu a aplicação
  Quando a página carrega
  Então as abas aparecem na ordem Tarefas, Foco, Materiais, Planejar, Conteúdos

Cenário: aba vazia informa que chega em breve (FRO-03)
  Dado que a pessoa está na aplicação
  Quando ela seleciona a aba Planejar
  Então o conteúdo mostra "Planejar" e a indicação de que a funcionalidade chega em breve

Cenário: erro padrão da API vira mensagem (FRO-05)
  Dado que a API responde 400 com código e mensagem no formato padrão
  Quando o cliente recebe a resposta
  Então a mensagem recebida é devolvida à tela

Cenário: erro sem formato conhecido vira mensagem genérica (FRO-06)
  Dado que a API responde 502 com corpo HTML
  Quando o cliente recebe a resposta
  Então a tela mostra uma mensagem genérica e nenhum trecho do corpo

Cenário: API sem resposta mostra carregamento e depois erro (TAR-07)
  Dado que a API não responde
  Quando passam 90 segundos
  Então a tela mostra erro com a opção de tentar de novo

Cenário: navegação por teclado (FRO-08)
  Dado que a pessoa está na aplicação
  Quando ela pressiona Tab repetidamente
  Então o foco passa pelas abas e pelos controles na ordem visual, sem pular nenhum
```

## 5. Fatias verticais

Esta base é fundação, então a regra de fatia vertical se aplica com uma exceção: não há dado de negócio ainda, e a fatia cruza tela, cliente e teste.

**Fatia 1: casca navegável.** Cobre FRO-01, FRO-02, FRO-03, FRO-08 e FRO-09.
- Camadas: tela (layout e abas), teste de componente, teste e2e de viewport.
- Dependência: nenhuma. Pode começar agora.
- Entrega: a aplicação abre com as cinco abas. Esta fatia publica a interface do layout (contrato C3, parte 1).

**Fatia 2: cliente da API e estados.** Cobre FRO-04, FRO-05, FRO-06, FRO-07, TAR-07.
- Camadas: cliente da API, componente de carregamento e erro, teste unitário com a resposta da API simulada.
- Dependência: fatia 1, para a tela que mostra os estados.
- Entrega: o cliente e os estados que a tela de Tarefas vai usar (contrato C3, parte 2).

**Fatia 3: utilitário de datas.** Cobre TAR-08.
- Camadas: funções de conversão e exibição, teste unitário.
- Dependência: nenhuma. Pode ser feita em paralelo.
- Entrega: funções que salvam em UTC e exibem no fuso do usuário, prontas para a tela de Tarefas (GRA-04).

A ordem sugerida é 1, depois 2 e 3 em qualquer ordem.

## 6. Decisões de implementação

- Stack: React, Vite e TypeScript em modo estrito. Tailwind com shadcn/ui, ícones Lucide e TanStack Query. Decisões 17 e 2 de `docs/decisoes.md`.
- Estrutura por funcionalidade: cada área tem componentes, hooks, serviços e tipos próprios. Código compartilhado (cliente da API, utilitários de data) fica em uma pasta comum.
- Cliente da API: uma única função de entrada, que monta a URL com o prefixo, envia cookies e converte erros para um tipo comum. Telas não chamam `fetch` direto.
- Mock da API: o front deve rodar sem o back. O mock é documentado no `AGENTS.md` (regra de convenção, não critério de teste).
- Contrato C3: a interface (assinaturas e tipos) é publicada no primeiro PR, mesmo com implementação simples. Quem usa não espera a fatia 2 para começar.
- Fora das telas de negócio, nenhuma tela chama o Prisma ou a API de agentes diretamente.

## 7. Decisões de teste

- O que faz um bom teste aqui: comportamento visível e contrato da API. Nada de testar nomes de classe ou estrutura interna.
- Seams:
  - Cliente da API: fronteira com a rede. Teste com a resposta simulada (sucesso, erro padrão, erro fora do formato, sem resposta, tempo esgotado).
  - Layout e abas: testar a casca como o usuário a vê (abas, seleção, teclado).
  - Funções de data: funções puras, sem depender do relógio do computador (a data de referência é passada como argumento).
- Seams novos: todos, porque o front ainda não existe. Não há exemplo no repositório para copiar. Confirmar com o time se a escolha dos seams bate com o que espera.
- Teste de viewport (FRO-09): e2e com largura de 360 pixels, usando a infraestrutura de e2e da Anica (ANI-08).

## 8. Fora de escopo

- Telas de Tarefas, Foco, Materiais, Planejar e Conteúdos: cada uma tem o seu card.
- Tela de matérias: fica em `specs/tarefas.md` (TAR-09 a TAR-13), dentro da aba Tarefas.
- Login, cadastro e proteção de rotas: GRA-02.
- Botões de voz: GRA-08.
- Contraste de cores e leitura por leitor de tela: entram em outra revisão, ver Notas.
- Tema escuro e animações.

## 9. Notas

- **Pergunta em aberto (contraste):** o checklist original cita contraste adequado, mas nenhum critério EARS de contraste foi definido. Não foi incluído como requisito porque não há um limite combinado. Sugestão: exigir o nível AA do WCAG e verificar com uma ferramenta gratuita. Confirmar antes de fechar a spec.
- **Pergunta em aberto (leitor de tela):** o checklist cita labels, mas o critério FRO-08 cobre só o teclado. Confirmar se labels entram como critério próprio.
- **Dependência do contrato C10:** a tela de login (GRA-02) depende do cliente da API desta base, não o contrário.
- **Refinamento pela referência (matérias):** o padrão de navegação mobile da referência (botão de menu no cabeçalho, com as seções recolhidas) virou o comportamento de FRO-09. No desktop, a barra lateral continua fixa.
- **Pergunta em aberto (tempo por matéria):** a referência mostra o total de horas por matéria. Isso exige vincular a sessão de foco a uma matéria, e a GRA-05 não tem esse vínculo. Não entrou em TAR-09. Confirmar se o vínculo entra no escopo.
- **Cor da matéria:** seletor livre, decidido pela Grazi. Em vez dos três controles deslizantes da referência, o campo aceita a cor por seletor e por valor hexadecimal digitado, ambos operáveis pelo teclado (TAR-10).
- **Matérias de exemplo:** as matérias das capturas servem só de exemplo visual. O FOCA não pré-cadastra matéria nenhuma.
