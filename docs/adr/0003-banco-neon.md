# ADR 0003: PostgreSQL no Neon

- Status: aceita
- Data: 01/12/2026
- Decisões relacionadas: 3 e 13 (decisoes.md)

## Contexto
O projeto precisa de PostgreSQL gratuito. Projetos de portfólio passam semanas sem acesso e precisam estar no ar quando alguém abrir, inclusive no Demo Day.

## Decisão
Usar o plano gratuito do Neon, com um único projeto.

## Alternativas consideradas
- Supabase: pausa o projeto após 1 semana sem uso e só volta por ação manual; 500 MB.
- Postgres gratuito do Render: expira 30 dias após a criação.

## Consequências
- Positivas: o processamento desliga após 5 minutos ocioso e volta em poucas centenas de milissegundos; 1 GB por projeto; restauração das últimas 6 horas.
- Negativas: limite de 100 CU-hours por projeto por mês. Valores conferidos em 01/12/2026; revisar antes de depender deles.
- Testes no CI usam um Postgres em container do GitHub Actions, sem gastar a cota do Neon.
