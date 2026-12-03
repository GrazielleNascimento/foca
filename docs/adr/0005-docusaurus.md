# ADR 0005: Site de documentação com Docusaurus

- Status: aceita
- Data: 02/12/2026
- Decisões relacionadas: 12 e 27 (decisoes.md)

## Contexto
A documentação (docs/, specs/ e ADRs) é a fonte da verdade do projeto e precisa continuar útil sem estas conversas. Lida só pelo GitHub, ela não tem navegação, busca nem uma página pública para o portfólio e para a banca.

## Decisão
- Docusaurus 3.10 em apps/docs, como mais um workspace do monorepo.
- O site lê ../../docs e ../../specs direto; nenhum conteúdo é copiado para apps/docs.
- .md em CommonMark (markdown.format: 'detect'); Mermaid pelo @docusaurus/theme-mermaid.
- Publicação no GitHub Pages por um workflow do GitHub Actions a cada push na main que mexa em docs/, specs/ ou apps/docs/.
- O build do site roda no CI, então um link quebrado na documentação deixa o PR vermelho (onBrokenLinks: 'throw').

## Alternativas consideradas
- MkDocs com Material: ótimo, mas em Python, fora da stack.
- Publicar na Vercel como segundo projeto: possível e gratuito, mas o GitHub Pages fica junto do repositório e não ocupa a conta da Vercel.
- Só .md no GitHub: zero trabalho, mas sem navegação nem página pública.

## Consequências
- Positivas: documentação navegável e pública, diagramas renderizados, links checados no CI.
- Negativas: mais dependências no monorepo; os arquivos ganham front matter (sidebar_position), que o GitHub mostra como uma pequena tabela no topo.
- A 3.10 é a última versão da linha 3. A migração para a 4 fica para depois da entrega.
