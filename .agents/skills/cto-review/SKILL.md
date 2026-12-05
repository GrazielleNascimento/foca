---
name: cto-review
description: Quality gate somente leitura para o diff atual. Confere aderência à spec em specs/, cobertura de testes por ID de critério, sinais de código inchado (abstração sem decisão, erro mascarado, any, teste alterado) e KISS, YAGNI, DRY e SOLID. Use depois de implementar uma fatia e antes de abrir o PR. Para comentar convenções do AGENTS.md num PR, use revisar-pr-pda.
allowed-tools: [Read, Grep, Glob, Bash]
---

# Skill: Quality Gate do diff (cto-review)

## Objetivo
Auditar o diff da branch atual com olhar de engenharia: a fatia cumpre a spec, os testes provam os critérios e o código ficou simples. A saída é um veredito, não uma correção.

## Como esta skill difere de revisar-pr-pda
| | revisar-pr-pda | cto-review |
|---|---|---|
| Pergunta | O código segue as regras do AGENTS.md? | A fatia está pronta para o PR e o código está enxuto? |
| Foco | Convenções e autorização | Spec, cobertura por ID, qualidade do design e tamanho do diff |
| Quando | Revisar um PR existente | Antes de abrir o PR, depois do `implement-slice` |

Não repita aqui as convenções do AGENTS.md. Se achar uma violação de convenção, aponte e recomende usar `revisar-pr-pda`.

---

## Restrição de segurança
- **Somente leitura.** Não edite, crie nem apague arquivos. Não corrija bugs nem altere testes para fazê-los passar.
- **Não altere o estado do git.** Use só comandos de leitura (`git diff`, `git log`, `git status`, `git show`). Proibido: `commit`, `add`, `checkout`, `stash`, `reset`, `push`.
- Se um teste parecer errado, aponte no parecer. Não mexa nele.

---

## Passos

1. **Obter o escopo.** Rode `git diff main...HEAD --stat` e `git diff main...HEAD` (ou o intervalo que o usuário indicar). Se o diff estiver vazio, diga isso e pare.
2. **Localizar a spec.** Leia a spec em `specs/` que cobre a fatia (ex.: `specs/tarefas.md`). Liste os IDs de critério que o diff toca.
3. **Rodar o checklist abaixo.**
4. **Formatar o parecer** no formato da seção final.

---

## Checklist

### 1. Aderência à spec e cobertura por ID
- [ ] Cada critério EARS da fatia tem comportamento no código?
- [ ] Cada critério tem pelo menos um teste cujo nome começa com o ID (ex.: `TAR-04: ...`)?
- [ ] Algum critério foi implementado sem teste, ou com teste que não o exercita de fato?
- [ ] Há comportamento novo sem critério na spec (escopo extra)?

### 2. Sinais de código inchado
- [ ] **Abstração sem decisão:** existe camada (factory, manager, service) que só repassa chamadas?
- [ ] **Erro mascarado:** `try/catch` vazio, retorno silencioso de `undefined` ou erro engolido sem tratamento?
- [ ] **Tipo corrompido:** `any`, `as unknown as ...` ou `@ts-ignore` / `eslint-disable` sem justificativa?
- [ ] **Teste alterado para passar:** alguma asserção preexistente foi mudada? Compare com `git diff main...HEAD -- '*.test.*' '*.spec.*'`.

### 3. Princípios de design
- [ ] **KISS:** a solução é a mais simples que resolve o problema atual?
- [ ] **YAGNI:** há parâmetro, flag ou branch de código sem consumidor nesta fatia?
- [ ] **DRY:** uma regra de negócio foi duplicada em vez de reutilizada?
- [ ] **SOLID:** cada função ou componente tem uma responsabilidade? Componente de tela não faz chamada HTTP direta fora do cliente da API?

### 4. Segurança e dados
- [ ] Algum log ou resposta expõe senha, token, chave ou conteúdo de material do usuário?
- [ ] Algum segredo ou `.env` entrou no diff?
- [ ] Toda consulta a dados do usuário filtra por `userId` (checagem rápida; a análise profunda de autorização é do `revisor-de-autorizacao`)?

### 5. Tamanho
- [ ] O diff cabe no limite do DoD (ideal até 400 linhas)? Se passar, sugira dividir em PRs.
- [ ] A fatia tocou só as camadas listadas no `implement-slice`?

---

## Formato do parecer

```markdown
### Parecer do Quality Gate

**Escopo:** branch, número de arquivos e linhas alteradas, spec analisada.

**Cobertura por ID**
| ID | Teste | Status |
|---|---|---|
| TAR-04 | `TAR-04: bloqueia tarefa de outro usuário` (`apps/api/...:linha`) | OK / Faltando / Fraco |

**Críticos (bloqueiam o PR)**
- `caminho:linha`: problema em uma frase. Critério afetado: ID.

**Aceitáveis (melhorar antes ou depois)**
- `caminho:linha`: sugestão em uma frase.

**Fora de escopo (usar outra skill)**
- Convenções do AGENTS.md: usar `revisar-pr-pda`.

**Veredito:** APROVADO ou BLOQUEADO, com o motivo principal.
```

Se não houver achados em uma categoria, escreva "Nenhum". Não invente achados para parecer completo.
