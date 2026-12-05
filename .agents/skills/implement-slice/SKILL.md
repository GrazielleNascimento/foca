---
name: implement-slice
description: Implementa UMA fatia vertical específica da spec aplicando TDD e boas práticas de engenharia (SOLID, KISS, DRY, YAGNI). Use quando o usuário pedir para implementar uma fatia (ex.: F1, Fatia 1), iniciar o código de uma tarefa ou executar um plano de fatias.
allowed-tools: [Read, Grep, Glob, Write, Edit, Bash, Skill]
---

# Skill: Implementar Fatia Vertical (implement-slice)

## Objetivo
Construir o código e os testes de **apenas uma fatia vertical por vez**, definida na spec em `specs/` (critérios EARS com IDs), cruzando as camadas necessárias (módulo, API, UI e testes) com o mínimo de código indispensável.

Antes de começar, leia `AGENTS.md` na raiz. Ele define a estrutura do monorepo, as convenções e o que nunca fazer.

---

## Regras de proteção contra código inchado
1. **Sem abstração inchada:** não crie camadas (factories, managers, services extras) que só repassam chamadas sem decisão de negócio. Respeite a arquitetura do `AGENTS.md`: controller fino, regra no service, Prisma só no repository.
2. **TypeScript estrito, sem `any`:** é proibido `any`, `as unknown as any` ou suprimir avisos do compilador. Modele tipos com Zod ou interfaces.
3. **Erros tratados:** proibido `try/catch` vazio ou que devolve `undefined` em silêncio. Todo erro é propagado com o formato `{ "error": { "code", "message" } }` e o status HTTP adequado (400, 404, 503 etc.), sem detalhes internos.
4. **Dados sensíveis:** nunca imprima senhas, tokens, chaves ou conteúdo de materiais do usuário em logs ou respostas.
5. **Testes são intocáveis:** é proibido alterar asserções de testes existentes só para fazê-los passar. O código de produção se adapta ao teste, não o contrário. Se um teste parecer errado, pare e pergunte ao usuário.
6. **Filtro por usuário:** toda consulta a dados do usuário filtra por `userId`.

## Princípios
- **KISS:** resolva o problema atual sem abstrações desnecessárias.
- **YAGNI:** não adicione parâmetros, flags ou comportamentos "para o futuro" sem um consumidor real nesta fatia.
- **DRY:** reutilize funções e componentes existentes antes de criar novos, sem exagero.
- **SOLID:** funções e componentes com responsabilidade única.

---

## Passo a passo

### 1. Mapear a fatia na spec
1. Leia a spec em `specs/` e identifique a fatia pedida (ex.: F1).
2. Liste os IDs de critério (EARS) que a fatia cobre. Se a fatia não tiver IDs, pare e pergunte.
3. Liste as camadas tocadas: módulo, rota, service, repository, schema, tela, teste.

### 2. Confirmar o escopo
Mostre ao usuário a lista de critérios e as camadas e espere confirmação antes de codar, a menos que ele já tenha pedido para seguir direto.

### 2.1 Carregar skills de front-end (só se a fatia tocar `apps/web`)
Antes de codar telas, carregue com a ferramenta Skill:
- `frontend-design`: direção visual, tipografia e escolhas de layout que não pareçam template padrão.
- `shadcn`: escolha e composição de componentes shadcn/ui.
- `vercel-react-best-practices`: padrões de performance em componentes React.

Se a fatia for só API, banco ou agente, não carregue nenhuma delas.

### 3. Branch
Não crie branch. Trabalhe na branch atual, que o usuário já preparou. Se estiver na `main`, pare e avise.

### 4. TDD por critério
Para cada ID de critério, na ordem:
1. Escreva o teste que falha, com o nome começando pelo ID (ex.: `TAR-04: ...`).
2. Rode o teste e confirme que ele falha pelo motivo certo.
3. Escreva o menor código que faz passar.
4. Rode o teste de novo e refatore se preciso, mantendo o teste verde.

### 5. Verificar antes de entregar
Rode, na raiz:
```
npm run lint && npm run typecheck && npm test
```
Se algo falhar, corrija a causa. Não desative regra de lint nem pule teste.

Se a fatia tocou `apps/web`, antes de entregar carregue `web-design-guidelines` e revise a UI contra ela (acessibilidade, estados, responsividade). Corrija o que encontrar antes do resumo.

Se a fatia tem interface, teste o fluxo no navegador com `agent-browser` depois que os testes passarem: suba o projeto com `npm run dev`, percorra o caminho feliz e um caminho de erro, e tire screenshot do resultado. Se o teste visual revelar um problema que os testes automatizados não pegam, corrija e adicione um teste automatizado para ele. Esta etapa é só da implementação. 

### 6. Resumo final
Informe:
- Quais IDs de critério foram implementados e quais testes cobrem cada um.
- Quais arquivos mudaram.
- Resultado de lint, typecheck e testes, com a saída real.
- Quais skills de front-end foram carregadas, se alguma (ex.: `frontend-design`, `shadcn`).
- Se o teste no navegador foi feito, quais fluxos foram percorridos e o resultado.
- O que ficou de fora da fatia e por quê.

Não faça commit nem abra PR sem o usuário pedir.
