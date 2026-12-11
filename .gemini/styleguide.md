# Guia de revisão do FOCA

Responda sempre em português do Brasil. Não use o caractere travessão em textos. Seja direto e comente só o que tem consequência real (bug, segurança, regra do projeto quebrada). Não comente estilo que o Prettier ou o ESLint já cobrem.

## O que verificar, em ordem de prioridade

1. **Autorização e dados do usuário.** Toda consulta a dados do usuário filtra por `userId`. O `userId` vem da sessão (`currentUser(req).id`) ou do `ctx` das tools, nunca do corpo, da URL ou dos argumentos. Recurso de outro usuário responde 404.
2. **Segredos.** Nenhuma chave de API ou `.env` no código. O front nunca chama o LLM nem guarda chaves. Groq e Gemini só são chamados dentro de `apps/api/src/providers`.
3. **SQL.** Nunca montar SQL concatenando texto. Em `$queryRaw`, só template parametrizado.
4. **Agentes.** O Planejador só altera dados por proposta confirmada. O agente de Conteúdos só cria conteúdo novo. Nenhuma tool exclui dados. Tools nunca lançam erro para o loop e têm schema Zod.
5. **Erros.** Formato `{ "error": { "code", "message" } }`, sem detalhes internos, stack ou mensagem do banco na resposta.
6. **Camadas.** Controller fino (valida com Zod e chama o service). Regras no service. Prisma só no repository.
7. **Banco.** O `schema.prisma` e as migrations só são alterados pela dona do esquema (Anica). Prisma fica na versão 7, nunca 8. Datas em UTC.
8. **Arquivos.** PDFs e áudios são processados em memória e descartados. Nenhum binário vai para o banco.
9. **Testes.** Todo teste que valida um critério começa o nome com o ID da spec (ex.: `TAR-04: ...`). Código novo de regra de negócio precisa de teste.
10. **Convenções.** TypeScript strict, sem `any` sem justificativa em comentário. Interface em português do Brasil. Commits no formato `<emoji> tipo(escopo): descrição`, em inglês. Prompts só em `apps/api/src/agent/prompts/`, com versão no topo. Nenhum serviço ou dependência paga.

## Como comentar

- Aponte o problema, o cenário que quebra e uma correção sugerida, em poucas linhas.
- Marque a gravidade: crítica (segurança, vazamento de dados), alta (bug), média (regra do projeto), baixa (melhoria).
- Não repita comentários já resolvidos no PR.
