---
sidebar_position: 8
---

# Registro de decisões

Formato: decisão, motivo e data. Ao mudar uma decisão, não apagar: registrar a nova e indicar qual substituiu. Decisões maiores também ganham um ADR em docs/adr/.

## Decisões tomadas (13/11/2026)

1. **Aplicação web, não aplicativo instalado.** Roda em qualquer computador pelo navegador, hospedagem gratuita e pode virar PWA depois sem reescrever.

2. **Back-end próprio (API) em vez de o front acessar o banco diretamente.** Mais controle, segurança centralizada, uso de Prisma e mais valor de portfólio full stack. Custo: uma a duas semanas a mais no MVP. Substitui a ideia inicial de usar Supabase com acesso direto do front e RLS.

3. **PostgreSQL como banco.** Conhecimento de MySQL transfere quase todo; há opções gratuitas e é muito pedido em vagas. MySQL e SQLite foram descartados pela falta de hospedagem gratuita adequada.

4. **Prisma como ORM.** Tipagem, migrations versionadas e transações; consultas parametrizadas protegem contra SQL injection.

5. **Autenticação com solução pronta.** Criar sistema de senhas próprio é onde mais aparecem falhas graves. A API valida a sessão em middleware. (Reinterpretada pela decisão 14.)

6. **Separação de responsabilidades inspirada no MVC, adaptada.** Back-end em routes, controller, service e repository; front em componentes, hooks e services.

7. **Gemini (plano gratuito) para resumos, sempre via API.** Gratuito e de boa qualidade; a chave fica protegida no servidor. Groq como alternativa. (Complementada pelas decisões 22 e 29.)

8. **Web Speech API para áudio.** Gratuita, ilimitada e roda no navegador, sem servidor.

9. **Bloqueio de abas: detecção no MVP, bloqueio real na fase 2.** Uma aplicação web não pode bloquear outras abas; a Page Visibility API detecta a saída da aba.

10. **Hospedagem: Vercel (front) e Render (API).** Planos gratuitos. Limitação aceita: a API dorme sem uso.

11. **Datas em UTC no banco, exibição no fuso do usuário.** Evita bugs clássicos em calendário e prazos.

12. **Documentação dividida em instruções enxutas + arquivos de referência.** Os arquivos vão para docs/ do repositório, que passa a ser a fonte da verdade.

## Pendências fechadas (01/12/2026)

13. **Banco: Neon.** Descartado: Supabase, que pausa o projeto após 1 semana sem uso e só volta por ação manual. O Neon acorda em milissegundos, oferece 1 GB por projeto e restauração das últimas 6 horas. ADR 0003.

14. **Autenticação: Better Auth.** Descartado: Supabase Auth. Roda dentro da API e guarda usuários no mesmo banco das tarefas, sem fornecedor extra. Reinterpreta a decisão 5: é uma biblioteca pronta, não um serviço.

15. **Framework da API: Express 5.** Descartado: Fastify. Mais material de estudo e comunidade maior; o ganho de desempenho do Fastify pesa pouco porque o gargalo é o Render acordando.

16. **Gerenciador de pacotes: npm (workspaces).** Descartado: pnpm. Já vem com o Node e funciona sem configuração na Vercel e no Render.

17. **Componentes: Tailwind + shadcn/ui.** Descartados: Mantine e MUI. Já conhecido, o código fica no projeto e a base (Radix) é acessível.

18. **Animações: Three.js em TypeScript, só quando necessário e fora do MVP.** Carregar sob demanda, respeitar prefers-reduced-motion e pausar com a aba oculta.

Prisma fica fixado na versão 7: o adaptador do Better Auth ainda não suporta o Prisma 8.

## Decisões para o Projeto Final (01/12/2026)

19. **MVP reorientado pela rubrica do Projeto Final, com entrega em 17/12/2026.** Substitui o escopo e a ordem de prioridade de 13/11. Entram: agente com tools, resumo de PDF, ditado por voz e o harness completo (specs, e2e, evals, revisão por agente). Saem para a fase 2: calendário mensal e exportação .ics. Motivo: a rubrica exige agente, evals e harness, e não exige calendário; PDF e ditado fazem parte da dor descrita (problema.md). O agente e o harness não entram na lista de cortes caso o prazo aperte.

20. **Agente Planejador de Estudos com loop próprio e tools escritas no projeto.** Descartados: function calling automático do SDK e agentes gerenciados do provedor, porque escondem o loop que a rubrica pede visível no código. Atualiza a ideia do "Agente Replanejador por Voz", que citava Supabase e RLS, superados pelas decisões 2, 13 e 14. ADR 0002.

21. **O agente só altera dados por proposta e confirmação humana.** A tool propor_plano salva uma proposta pendente; quem aplica é uma rota chamada pelo botão Confirmar. O agente não tem tool de exclusão. Motivo: limita o estrago de erros do modelo e de prompt injection, e atende ao item Majestoso "checkpoint humano antes de ação irreversível".

22. **Provedor e modelo de IA por variável de ambiente, atrás de uma camada de adaptação (LlmProvider), com um provedor fake para testes.** Padrão inicial: AI_PROVIDER=gemini e AI_MODEL=gemini-3.5-flash, no plano gratuito do Google AI Studio. Groq continua como alternativa. Complementa a decisão 7. Motivo: a rubrica exige modelo e provedor configuráveis; o provedor fake deixa testes e e2e determinísticos sem gastar cota. Os limites gratuitos são por projeto e por modelo e aparecem no painel do AI Studio: confirmar antes da etapa 4. ADR 0001.

23. **AGENTS.md como fonte de contexto para agentes de código; CLAUDE.md só importa o AGENTS.md (@AGENTS.md); pasta .agents com skills e subagents, ligada a .claude por symlink.** Substitui o plano de usar as instruções do projeto como CLAUDE.md. Motivo: exigência da rubrica e um único arquivo para manter.

24. **Harness: Husky (lint e type check no pre-commit), Playwright (e2e), evals em evals/ rodando no CI, Gemini Code Assist como agente de revisão de PR e main protegida com CI verde obrigatório.** Gemini Code Assist no GitHub: versão consumer gratuita, instalada como app do GitHub, com cota de 33 PRs por dia (conferido em 01/12/2026). Descartados: Claude Code Action (exige chave da API da Anthropic, que é paga, ou plano pago) e CodeRabbit (conferir as condições do plano gratuito antes de considerar). Motivo: rubrica e custo zero.

25. **Specs em EARS, com IDs (ex.: TAR-01), e ADRs em docs/adr/.** Cada teste e2e, teste de rota e eval cita no nome o ID do critério que valida, e o template de PR liga cada PR à spec. Motivo: rubrica e rastreabilidade.

26. **Prazo antecipado: entrega e Demo Day em 14/12/2026.** Substitui a data de 17/12 da decisão 19. O escopo do MVP continua o mesmo; o cronograma perdeu 3 dias e ganhou pontos de controle em 06/12 e 09/12 para acionar os cortes (escopo.md). Data registrada em 01/12/2026.

## Decisões de 02/12/2026

27. **Documentação publicada com Docusaurus 3.10, em apps/docs, no GitHub Pages.** O site lê docs/ e specs/ diretamente (path relativo), sem copiar arquivos: o repositório continua sendo a única fonte da verdade (decisão 12). Arquivos .md são lidos como CommonMark (markdown.format: 'detect'), para que textos como `<conteudo_do_usuario>` e chaves de JSON não quebrem o build. Diagramas em Mermaid pelo tema oficial. Descartados: MkDocs (Python, fora da stack) e só deixar os .md no GitHub (sem navegação nem página pública). A 3.10 é a última da linha 3 e prepara a migração para a 4; Node 20 ou superior. ADR 0005.

28. **Dois agentes com o mesmo loop: Agente Planejador e Agente de Conteúdos.** O loop.ts passa a ser genérico e recebe a definição do agente (prompt, tools, limites e condições de parada). No MVP não há orquestrador: a pessoa escolhe o agente na interface (abas Planejar e Conteúdos). Descartados: um agente único com todas as tools (prompt maior, mais chance de escolher a tool errada, evals menos focados) e um agente orquestrador que distribui pedidos (mais complexidade do que o prazo permite). Complementa as decisões 20 e 21. ADR 0004.

29. **Materiais viram texto na entrada: PDF extraído no servidor, áudio transcrito pelo Whisper da Groq (whisper-large-v3-turbo) no upload.** O arquivo original é processado em memória e descartado; só o texto fica no banco (tabela Material). Motivo: não há armazenamento de arquivos gratuito e confiável na stack, guardar menos é melhor para a privacidade, e transcrever não exige decisão do modelo, então não precisa ser tool do agente. Plano gratuito da Groq para Whisper, conferido em 02/12/2026: 20 requisições por minuto, 2.000 por dia, 7.200 segundos de áudio por hora, 28.800 por dia e arquivos de até 25 MB. Groq deixa de ser só alternativa e vira dependência (GROQ_API_KEY obrigatória).

30. **Texto para áudio em dois níveis.** Leitura imediata no navegador com Web Speech API (sem custo, sem arquivo) e voz natural com Gemini TTS (TTS_MODEL=gemini-3.1-flash-tts-preview), gerada sob demanda como WAV para ouvir e baixar, sem guardar o arquivo. O modelo de TTS está em preview e tem plano gratuito, mas pode mudar: se falhar, a interface oferece a leitura do navegador. Limite diário de caracteres por usuário.

31. **Vídeo ilustrativo montado no navegador, sem IA de vídeo ou de imagem.** O Agente de Conteúdos gera um roteiro estruturado (3 a 8 cenas com título, tópicos, ícone de uma lista fechada e narração). O front desenha as cenas em canvas, sincroniza com a narração do Gemini TTS e exporta um arquivo WebM com MediaRecorder. Descartados: Veo e geração de imagem pela API do Gemini, porque não estão disponíveis no plano gratuito da API (conferido em 02/12/2026), e renderização com ffmpeg no Render, que no plano gratuito tem pouca memória e CPU. **Funcionalidade condicional:** só entra se em 11/12 o resto do MVP estiver no ar; caso contrário, vai para a fase 2. ADR 0006.

32. **Busca nos materiais com full-text search do PostgreSQL (RAG sobre base própria).** Tool buscar_nos_materiais, com coluna tsvector no idioma portuguese e índice GIN. Atende ao item Majestoso "RAG sobre base própria" sem custo e sem serviço extra. Embeddings (pgvector, que o Neon suporta, e um modelo de embeddings gratuito) ficam para a fase 2.

33. **Escopo ampliado com o prazo mantido em 14/12; nova ordem de corte.** Entram: Agente de Conteúdos, transcrição de áudio, voz natural, busca nos materiais e vídeo (condicional). Se o prazo apertar, cortar nesta ordem: vídeo, voz natural (fica só a do navegador), ditado, PDF. Não são cortados: os dois agentes, a transcrição de áudio e o harness. Substitui a ordem de corte da decisão 19. Cronograma em escopo.md.

## Decisões de 04/12/2026

34. **Lint, typecheck e CI enquanto o código dos apps não existe.** Os scripts `lint` e `typecheck` da raiz delegam aos workspaces (`--workspaces --if-present`), então cada app passa a participar ao ganhar o seu script. Os passos do CI que dependem de código ainda ausente (migrations, testes, Playwright e evals) são condicionados por `hashFiles` e rodam sozinhos quando os arquivos aparecem; lint, typecheck e docs nunca são pulados. O `npm audit` fica não bloqueante (`continue-on-error`), porque as vulnerabilidades high e critical já existiam na main e vêm do Docusaurus, não do ESLint. Tudo isso era temporário e foi substituído na decisão 47 (ANI-04).

35. **O tsconfig do apps/docs não herda de @docusaurus/tsconfig por causa do TypeScript 7.** O TypeScript 7 removeu a opção `baseUrl` (erro TS5102), e o @docusaurus/tsconfig ainda a define. Por isso o apps/docs/tsconfig.json repete as mesmas opções do pacote, sem `extends` e sem `baseUrl`, com `paths` para `@site/*`. Revisar quando o Docusaurus suportar o TypeScript 7, para voltar a herdar do pacote.

36. **Nome do produto: FOCA.** Fecha a pendência de nome (Study Flow Hub saiu de avaliação). Motivo: nome curto, ligado ao timer de foco, que é o diferencial de uso.

37. **Design baseado no APROVADO, com escopo de funcionalidades fechado pelo escopo.md.** Do APROVADO copiamos padrões visuais e de interação (layout, estados, componentes, tom). Não copiamos marca, logotipo, textos nem imagens. Não entram funcionalidades do APROVADO que não estão no escopo: ciclo de estudos, revisões espaçadas, registro de exercícios, gráficos de desempenho e pacotes pagos. Detalhes em docs/design.md. Motivo: a rubrica e o prazo pedem o escopo listado; design por referência evita inventar produto.
>
38. **Stack do front aplicada no GRA-01: Tailwind v4, shadcn/ui (base Radix, preset nova), Lucide e TanStack Query.** Confirma a decisão 17 e a seção de front-end da arquitetura, que estavam fora do código. Antes, a adoção tinha sido adiada sem registro; a partir daqui, qualquer adiamento de stack fica registrado aqui. Consultas de dados com TanStack Query, com repetição automática desligada: o erro precisa aparecer no tempo que a spec TAR-07 define, e quem repete é a pessoa.

39. **Estrutura do front segue docs/arquitetura.md.** Código compartilhado em src/lib (cliente da API, datas, layout da casca, componentes do shadcn em src/lib/ui e mocks). As pastas de funcionalidade (src/features/tasks, focus, materials, planner, content, audio, video, voice) existem desde a GRA-01, cada uma com components, hooks, services e types, como manda o AGENTS.md. Como o git não versiona pasta vazia, cada subpasta tem um .gitkeep até receber o código do seu card. Motivo: o arquivo de arquitetura já define esse formato; a versão anterior usava src/shared e src/features/shell, fora dele. O cliente da API valida o erro padrão com Zod.

40. **Mock da API com MSW no navegador, ligado por VITE_USAR_MOCK.** Os handlers ficam em src/lib/mocks/handlers.ts, com o mesmo formato do contrato, e começam vazios: cada tela que usa um endpoint acrescenta o seu. Os testes unitários continuam simulando o fetch. Motivo: a spec exige que o front rode sem o back, e o plano pede o mock documentado no AGENTS.md.

41. **FRO-08 verificado por componente (ordem das abas) e por e2e (Tab no desktop).** A navegação é uma lista de botões, não um tablist: no padrão tablist, o Tab para só na aba selecionada e quebra o critério. O botão de menu do mobile existe no DOM também no desktop, escondido por CSS; o jsdom não aplica CSS, por isso a ordem real do Tab fica no e2e. A coluna "Verificado por" da spec foi atualizada.

42. **Menu recolhido abaixo de 481 px.** A spec pede 360 px sem rolagem horizontal; o corte em 481 deixa o desktop em duas colunas (barra lateral fixa) a partir de uma largura que cabe a barra de 240 px com conteúdo legível.

43. **Tema claro e escuro, com paleta própria inspirada nas capturas do APROVADO.** Substitui a nota "modo escuro fica fora do MVP" do rascunho de design (`docs/design.md`). O tema segue a preferência do sistema ao abrir e pode ser trocado pelo botão "Tema escuro" (FRO-10 e FRO-11, em `specs/GRA-01-base-front.md`). Motivo: a referência escolhida pelo time é escura, e a pessoa pode preferir o claro. A paleta não copia a do APROVADO: a cor de ação é índigo e os tons são nossos, para não copiar a identidade visual. A barra lateral ocupa a altura toda no desktop. Contraste AA verificado para cada par de texto e para o anel de foco.

## Decisões de 05/12/2026

44. **Base da API (ANI-01): ESM com NodeNext, config pura e bypass de teste preso ao NODE_ENV.** `apps/api` usa módulos ESM com `module: NodeNext` (imports com `.js`), para o build com `tsc` rodar direto no Node no Render, sem bundler. A config é uma função pura `loadConfig(env)` (testável sem mexer em `process.env`); `DATABASE_URL` e `BETTER_AUTH_*` só são obrigatórias em produção até a ANI-02 e a ANI-05, para o time rodar a API sem banco. O bypass de autenticação dos testes (`x-test-user-id`) só funciona com `NODE_ENV=test`, que a config limita a development, test ou production, então não há como ligá-lo em produção. Zod 4 e pino como logger. Spec: `specs/ANI-01-base-api.md`.

45. **Banco (ANI-02): esquema único com migration inicial, `tsv` gerada pelo banco e migration validada sem Docker.** Todas as tabelas da arquitetura entram de uma vez, para o time não gerar migrations concorrentes; só a dona da fundação altera o esquema. O cliente do Prisma 7 usa o adaptador `@prisma/adapter-pg` e é gerado em `src/generated/prisma`, fora do Git, pelo `postinstall`. `MaterialChunk.tsv` é uma coluna gerada (`GENERATED ALWAYS AS (to_tsvector('portuguese', texto)) STORED`) com índice GIN: a busca nunca fica desatualizada e nenhum código precisa preencher o campo. `userId` é texto sem chave estrangeira até as tabelas do Better Auth existirem (ANI-05). `AiUsage` tem chave única por usuário, tipo e dia, para o consumo ser um upsert atômico. Os testes aplicam a migration num Postgres em memória (PGlite, devDependency gratuita), então rodam sem banco e sem Docker; o CI também aplica a migration num Postgres real (`db:migrate:deploy`). Spec: `specs/ANI-02-schema-prisma.md`.

46. **Harness local (ANI-03): Husky de fato instalado, commitlint próprio e Prettier só nos arquivos do commit.** O hook pre-commit já existia, mas o Husky não estava instalado (sem dependência, sem script `prepare`, sem `core.hooksPath`), então ele nunca rodou. Agora o `prepare` liga o Husky no `npm install`. A regra de commits do AGENTS.md virou `commitlint.config.mjs` sem preset externo: formato `<emoji> tipo(escopo): descrição`, emoji que combina com o tipo (caractere ou código), primeira linha de até 72 caracteres e descrição sem acentos como sinal de inglês. Commits de merge do Git e os do Dependabot não passam por ela (o Dependabot não passa pelos hooks locais). O Prettier fica com `singleQuote`, `printWidth` 120 e `endOfLine: auto` (no Windows o Git converte para CRLF), o ESLint ganhou `eslint-config-prettier`, e o pre-commit só confere os arquivos do commit: reformatar o código inteiro agora geraria conflito com os PRs em andamento. Fica para depois do congelamento de funcionalidades um PR único com `npm run format`. Os testes da regra usam o executor nativo do Node (`tools/commitlint.test.mjs`), sem dependência nova de teste. Descartado: checar no CI todos os commits do PR (o Dependabot e os merges não seguem o formato) e `lint-staged` (um script de 30 linhas faz o mesmo). Spec: `specs/ANI-03-harness-local.md`.

## Decisões de 06/12/2026

47. **API de tarefas e matérias (GRA-03): testes de rota com Prisma real sobre PGlite, cliente Prisma injetado e conflito de nome como 400.** Os repositories usam Prisma de verdade nos testes: o PGlite é exposto por `@electric-sql/pglite-socket` (devDependency gratuita) e o `PrismaPg` conecta nele, com as migrations aplicadas (`src/test/banco.ts`). Descartados: repository em memória só para testes e mock do Prisma, que não provam o SQL nem o filtro por `userId`. `createApp` recebe o `prisma` opcional; sem `DATABASE_URL` em desenvolvimento as rotas de matérias e tarefas não são registradas e a API avisa no log. Nome de matéria repetido responde 400 `VALIDATION_ERROR` (o contrato da GRA-04 só prevê 400, 401 e 404). Datas exigem fuso (ISO 8601) e saem sempre em UTC. A migration `..._subject_cor` adiciona `Subject.cor` com padrão `#6366F1`. O módulo `exemplo` foi removido e `tasks` é o modelo de camadas. Spec: `specs/GRA-03-api-tarefas.md`.

48. **Autenticação (ANI-05): Better Auth dentro da API, sessão em cookie e `userId` com chave estrangeira.** O Better Auth (e-mail e senha, 8 a 128 caracteres) roda em `apps/api/src/lib/auth.ts` com o adaptador do Prisma, montado em `/api/v1/auth/*` antes do `express.json`. O `requireAuth` lê a sessão pelo cookie e entrega só o id; o bypass de teste continua preso a `NODE_ENV=test`. Cookie httpOnly, SameSite=Lax e Secure em produção, que funciona porque o front usa o rewrite `/api` no mesmo domínio; o CORS libera só o `WEB_ORIGIN` com credenciais. As tabelas `User`, `Session`, `Account` e `Verification` foram escritas à mão a partir do esquema do pacote (`getAuthTables`), em vez de gerar pela CLI do Better Auth, para não executar um pacote remoto sem versão fixa. Todo `userId` virou chave estrangeira para `User` com `onDelete: Cascade`: garante que nenhum dado fica sem dono e que excluir a conta exclui os dados (política de privacidade, ANI-09). Custo: testes e seed precisam criar o usuário antes. Os testes de rota com sessão real usam o Better Auth de verdade com o adaptador de memória (`buildAuthTestApp`), sem banco. Fica para a ANI-07 o limite de tentativas de login.

49. **Publicação (ANI-06): Render, Vercel e Pages no plano gratuito, configuração versionada e Sentry sem dados pessoais.** `render.yaml` (Blueprint) sobe a API com `db:migrate:deploy` antes do start e `autoDeployTrigger: checksPass`; `apps/web/vercel.json` repassa `/api` para a API, de modo que o cookie de sessão fique no domínio do front, e por isso `BETTER_AUTH_URL` e `WEB_ORIGIN` são a URL da Vercel. O Sentry usa o SDK 11, que coleta quase tudo por padrão, então cada categoria de `dataCollection` é desligada e um `beforeSend` remove usuário, cabeçalhos, corpo e parâmetros da URL (testado). Sem DSN, nada é enviado. O backup é um `pg_dump` manual com a conexão direta, guardado fora do repositório (público) e fora dos artefatos do GitHub, porque o dump tem dados pessoais; um backup agendado no CI ficou de fora por esse motivo. Segredos nunca entram no repositório: o Render gera o `BETTER_AUTH_SECRET` e os demais valores são preenchidos no painel. O nome `foca-api` no rewrite precisa bater com o serviço do Render. Para depois: `trust proxy` no Express e rate limit (ANI-07).

50. **Segurança transversal (ANI-07): helmet, rate limit em memória, OpenAPI gerado dos schemas Zod e modelo de teste de autorização.** O helmet vale para toda a API. O rate limit usa `express-rate-limit` com contadores em memória: serve ao plano gratuito (uma instância) e zera quando o Render reinicia; o preço é não valer entre instâncias, e trocar por um armazenamento compartilhado fica para se o serviço escalar. Há três níveis: geral por IP (120 por minuto), cadastro e login por IP (20 em 15 minutos, contra força bruta) e `criarLimiteDeUsoPesado()` por pessoa (10 por minuto) para as rotas que gastam cota de IA, somado aos limites diários de regra de negócio. `TRUST_PROXY` precisa refletir os proxies reais (2 em produção) para a chave do limite ser o IP do cliente. A documentação OpenAPI 3.1 é gerada de um registro (`lib/openapi.ts`) que cada módulo preenche com os mesmos schemas Zod da validação, via `z.toJSONSchema` do Zod 4, em vez de uma biblioteca de geração: uma dependência a menos e a documentação não se afasta do código; a interface usa `swagger-ui-express`. O teste de autorização (`testarIsolamentoEntreUsuarios`) também confere que o 404 do recurso alheio é idêntico ao de um id inexistente, para a resposta não revelar que o recurso existe. A revisão do subagent `revisor-de-autorizacao` levou a: `TRUST_PROXY` obrigatório em produção (sem padrão silencioso), limite estrito em todo POST de `/auth` (menos sair), limitador de uso pesado como função (`criarLimiteDeUsoPesado()`) e o servidor recusar `NODE_ENV=test`. Riscos aceitos: `/api/v1/docs` público (só mostra contrato, sem dado sensível) e o cadastro que responde 422 para e-mail repetido (enumeração de contas), mitigado pelo limite de 20 tentativas em 15 minutos.

51. **Privacidade (ANI-09): política única na documentação, aviso curto no front e texto sem promessa que o produto não cumpre.** O texto completo mora em `docs/privacidade.md` (publicado no Pages) e o front só aponta para ele, para não haver duas versões que se afastam. O link aparece na tela de entrada e no rodapé da aplicação; o aviso de envio (`AvisoDeEnvio`) é um componente pronto para o MAT-09, que cita o Google (que no plano gratuito pode usar os dados) e a Groq. A política só afirma o que o código faz: senha em hash, arquivos de PDF e áudio não guardados, exclusão em cascata dos dados com a conta, logs dos agentes por 30 dias, sessão de 7 dias, Sentry sem dados pessoais. Onde o produto ainda não tem o recurso (excluir a conta pela interface), a política diz que a equipe faz a pedido. O contato é uma issue no repositório, sem pedir dados pessoais nela, em vez de publicar um e-mail pessoal.

52. **e2e (ANI-08): suíte na raiz com a pilha real, banco só de testes e trava contra apagar dado de verdade.** `e2e/` sobe a API e o front reais (portas 3100 e 5175, sem reaproveitar servidor aberto) contra um Postgres informado em `E2E_DATABASE_URL`, nunca em `DATABASE_URL`, porque os testes criam e apagam contas. Uma trava recusa, antes de subir qualquer coisa, banco ausente, banco remoto sem "test" ou "e2e" no nome, ou igual ao de desenvolvimento (liberável só com `E2E_BANCO_REMOTO_CONFIRMADO=sim`). A API roda com `NODE_ENV=development`, então o bypass `x-test-user-id` não existe e a sessão é a real; os provedores ficam no `fake`. Cada teste cria a própria conta (`e2e-*@exemplo.test`) pela API com `loginAs`, e só essas contas são apagadas, antes e depois, por cascata. Os e2e com mock da Grazi continuam em `apps/web/e2e`; `npm run test:e2e` roda os dois. O rate limit de login da ANI-07 é elevado só nesse ambiente. Spec: `specs/ANI-08-e2e.md`.

53. **CI completo e bloqueante (ANI-04): audit com lista de exceções, evals só em PR e proteção da main feita pela dona do repositório.** Substitui os passos temporários da decisão 34: os condicionais por `hashFiles` saem (exceto o do `npm run evals`, que só existe na etapa dos agentes), o `npm audit` passa a bloquear por `tools/audit.mjs` e `tools/audit-allowlist.json`. O audit olha apps/api e apps/web (o Docusaurus é só a documentação e não vai para produção) e tolera apenas avisos listados, cada um com motivo e data de validade; vencida a data, o CI volta a falhar. Motivo da lista em vez de `npm audit --audit-level=high` puro: sete avisos vêm de dependências que não controlamos (tinypool e vitest em testes, effect no Prisma CLI, Zod 3 do front) e o CI ficaria vermelho para sempre, o que ensina a ignorar o vermelho. O job `e2e` usa `--retries=2` porque o primeiro carregamento do Vite no CI é lento. Os checks obrigatórios são `quality`, `e2e`, `audit` e `docs`; `evals` não é obrigatório porque não roda em PR do Dependabot nem de fork (sem secrets) e depende de cota gratuita. Proteção da main, secret scanning e secrets do GitHub exigem administração e são passos da dona do repositório (specs/ANI-04-ci-e-protecao.md, seção 5).



## Decisões de 12/12/2026

54. **Front ligado à API real de tarefas (GRA-03, F5): contrato em português no front, prazo opcional na leitura e mock mantido até os e2e reais.** O front da GRA-04 ainda usava os nomes em inglês do rascunho de contrato; passou a usar os da API (`titulo`, `prazo`, `dataPlanejada`, `duracaoEstimadaMin`, `pendente`, `nome`, `cor`), e a seção 6 da `specs/GRA-04-tela-tarefas.md` foi corrigida. O front aceita `prazo` nulo na leitura, porque o banco permite e o Planejador cria tarefas só com data planejada: sem isso, uma única tarefa assim derrubava a lista inteira. `handlersDeTarefas` continua no mock: os e2e do front sobem com o login simulado (`handlersDeAuth`); os dois saem juntos num PR próprio, que leva os e2e de tarefas para a suíte da pilha real (ANI-08, decisão 52), para este não misturar a troca de contrato com a troca dos testes. A verificação foi feita no navegador contra a API real com Postgres 17 no Docker, e não com o PGlite: o servidor de socket do PGlite derrubou conexões quando o front fez chamadas em paralelo, um limite dele que não afeta os testes da API (uma requisição por vez). Spec: `specs/GRA-03-api-tarefas.md`, F5.

## Pendências
- Validar a dor com pessoas reais e preencher problema.md (até 04/12)
- Confirmar no AI Studio a cota do modelo de texto e do modelo de TTS antes das etapas 3 e 5 e ajustar os limites diários
- Confirmar no console da Groq os limites do Whisper antes da etapa 4
- Confirmar que a voz do Gemini TTS soa bem em português do Brasil e escolher a voz padrão
- Confirmar os limites atuais da Vercel e do Sentry
