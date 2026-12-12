---
sidebar_position: 3
---

# Spec ANI-03: harness local e commits padronizados

## 1. Problema

A rubrica exige regra **determinística** para commits, além de Husky com lint e type check. Hoje a regra de commits só existe como texto no `AGENTS.md`, e o hook `pre-commit` existe no repositório mas nunca rodou: o Husky não estava instalado (sem dependência, sem script `prepare` e sem `core.hooksPath`), então nada impedia um commit fora do padrão.

## 2. Solução

Husky 9 instalado e ligado pelo script `prepare` (roda no `npm install`). Dois hooks:

- `pre-commit`: lint, type check e conferência do Prettier **só nos arquivos do commit**. Os arquivos antigos não são reformatados em massa, para não gerar conflito com os PRs em andamento; cada um é formatado quando alguém mexe nele.
- `commit-msg`: commitlint com configuração própria (`commitlint.config.mjs`), sem preset externo, que aplica o formato `<emoji> tipo(escopo): descrição` do `AGENTS.md`.

Os testes da regra estão em `tools/commitlint.test.mjs` e rodam no `npm test` (e, portanto, no CI).

Fora desta base: checar as mensagens de todos os commits de um PR no CI (os commits do Dependabot e de merge não seguem o formato) e reformatar o código existente com o Prettier (um PR só para isso, depois do congelamento de funcionalidades).

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| HAR-01 | Quando a mensagem de commit seguir `<emoji> tipo(escopo): descrição` com tipo e emoji da lista do `AGENTS.md`, o sistema deve aceitar o commit. O escopo, o corpo e o rodapé são opcionais. | unitário |
| HAR-02 | Se a mensagem não tiver emoji, usar um tipo fora da lista, não tiver descrição, terminar a descrição com ponto final, usar escopo em maiúsculas ou não deixar linha em branco antes do corpo, então o sistema deve recusar o commit. | unitário |
| HAR-03 | Se o emoji não combinar com o tipo (por exemplo `🐛 feat`), então o sistema deve recusar o commit e informar os emojis aceitos para aquele tipo. | unitário |
| HAR-04 | O sistema deve aceitar o emoji como caractere (`✨`) ou como código (`:sparkles:`), com ou sem o seletor de variação (`♻️`). | unitário |
| HAR-05 | Se a primeira linha tiver mais de 72 caracteres, então o sistema deve recusar o commit. | unitário |
| HAR-06 | Se a descrição tiver letras acentuadas, então o sistema deve recusar o commit e pedir a descrição em inglês. | unitário |
| HAR-07 | O sistema deve aceitar `!` antes dos dois pontos para indicar mudança que quebra compatibilidade. | unitário |
| HAR-08 | O sistema não deve cobrar o formato de commits de merge gerados pelo Git (`Merge branch ...`). | unitário |
| HAR-09 | Quando um commit for criado, o sistema deve rodar lint, type check e a conferência do Prettier antes de aceitá-lo, e recusar o commit se algum falhar. | demonstração no PR |
| HAR-10 | O sistema deve conferir o Prettier apenas nos arquivos de código e configuração do commit, ignorando texto (`.md`) e o `package-lock.json`. | unitário |
| HAR-11 | Quando o commit concluir um merge, o sistema não deve conferir o Prettier, porque os arquivos vêm de commits de outras pessoas. | demonstração no PR |

## 4. Cenários BDD

```
Cenário: commit válido (HAR-01)
  Dado que o Husky está instalado
  Quando eu faço commit com "✨ feat(tasks): add task creation endpoint"
  Então o commit é criado

Cenário: commit sem emoji (HAR-02)
  Quando eu faço commit com "feat(tasks): add task creation endpoint"
  Então o commit é recusado, com a mensagem "a primeira linha deve ser ..."

Cenário: emoji que não combina (HAR-03)
  Quando eu faço commit com "🐛 feat(tasks): add endpoint"
  Então o commit é recusado e a mensagem lista os emojis aceitos para feat

Cenário: arquivo sem formatação (HAR-09, HAR-10)
  Dado que um arquivo .ts fora do padrão do Prettier está no commit
  Quando eu faço commit
  Então o commit é recusado e a mensagem manda rodar "npm run format"
```
