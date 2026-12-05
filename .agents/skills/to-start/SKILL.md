---
name: to-start
description: Transforma a conversa e o entendimento do código em uma especificação enxuta com requisitos EARS com IDs, cenários BDD e fatias verticais. Use quando o usuário pedir uma spec, critérios de aceite ou o plano de fatias de uma funcionalidade. Não faz entrevista: sintetiza o que já foi discutido.
disable-model-invocation: true
---

# Especificação enxuta (to-start)

Esta skill pega o contexto da conversa e o que você já sabe do repositório e produz uma spec. **Não entreviste o usuário**: sintetize. Só pergunte quando faltar algo que muda o escopo.

Antes de escrever, leia `AGENTS.md`, `docs/escopo.md` e `docs/decisoes.md`. Use o vocabulário desses documentos e respeite os ADRs em `docs/adr/` da área tocada.

## Processo

1. **Explore o repositório** se ainda não tiver feito. Entenda o estado atual antes de propor mudanças.
2. **Defina os seams de teste**: pontos onde a funcionalidade será testada. Prefira seams existentes e o mais alto possível. Quanto menos seams novos, melhor. Confirme com o usuário se batem com o que ele espera.
3. **Escreva a spec** no formato abaixo e salve em `specs/<funcionalidade>.md`. Não publique em nenhum issue tracker.
   - **Se a spec nasce de uma tarefa do plano** (ex.: GRA-01 no `minhas-tarefas.md`), o nome do arquivo começa com o ID da tarefa: `specs/GRA-01-base-front.md`. Isso permite rastrear a spec até o card. O título do arquivo também leva o ID: `# Spec GRA-01: base do front`.
   - Se a funcionalidade não vem de uma tarefa, use só `specs/<funcionalidade>.md`.
   - Ao atualizar a tabela de `specs/README.md`, use o mesmo nome do arquivo.

## Formato da spec

### 1. Problema
O problema que o usuário enfrenta, do ponto de vista dele.

### 2. Solução
A solução, do ponto de vista do usuário.

### 3. Requisitos (EARS)
Cada requisito tem ID e segue um dos padrões EARS:

- Ubíquo: `ID - O sistema deve <resposta>.`
- Evento: `ID - Quando <gatilho>, o sistema deve <resposta>.`
- Estado: `ID - Enquanto <estado>, o sistema deve <resposta>.`
- Opcional: `ID - Onde <funcionalidade existe>, o sistema deve <resposta>.`
- Indesejado: `ID - Se <condição indesejada>, então o sistema deve <resposta>.`

Use IDs com prefixo da área e número, ex.: `TAR-01`, `TAR-02`. Os IDs são citados nos nomes dos testes e no PR.

### 4. Cenários BDD
Para cada requisito relevante, um cenário:

```
Cenário: <nome> (TAR-01)
  Dado <contexto>
  Quando <ação>
  Então <resultado observável>
```

Inclua casos de erro e de acesso indevido (outro usuário deve receber 404).

### 5. Fatias verticais
Divida a entrega em fatias finas que cruzam todas as camadas (dados, API, UI e teste) e entregam valor sozinhas. Cada fatia lista:
- Os IDs de requisito que cobre.
- As camadas tocadas.
- A ordem em relação às outras fatias e o que depende de quê.

Não divida por camada (ex.: "todo o banco primeiro"). Isso não gera valor testável.

### 6. Decisões de implementação
Módulos afetados, contratos de API, mudanças de schema e decisões de arquitetura. **Não inclua caminhos de arquivo nem trechos de código**, porque ficam desatualizados rápido. Exceção: um tipo ou máquina de estados que só fica claro em código pode entrar, com nota de que é uma referência.

### 7. Decisões de teste
- O que faz um bom teste aqui: só comportamento externo, sem detalhes de implementação.
- Quais módulos serão testados e em qual seam.
- Exemplos parecidos que já existem no repositório.

### 8. Fora de escopo
O que não entra nesta spec.

### 9. Notas
Qualquer outra observação relevante.

## Regras
- Use português do Brasil, sem travessão.
- Cada requisito tem um ID único e é testável. Se não dá para testar, reescreva.
- Não invente requisitos que não foram discutidos. Se achar lacuna, liste em "Notas" como pergunta em aberto.
- Ao final, mostre ao usuário o caminho do arquivo criado e as fatias na ordem sugerida.
