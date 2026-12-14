---
sidebar_position: 8
---

# Spec ANI-09: política de privacidade

## 1. Problema

O produto guarda e-mail, tarefas, textos de estudo e conversas com agentes, e envia partes do conteúdo ao Google (texto dos agentes e resumos e texto da voz natural, com o aviso de que no plano gratuito o Google pode usar os dados enviados) e à Groq (áudio para transcrição). A LGPD e a rubrica exigem dizer isso com clareza antes de a pessoa enviar o primeiro material.

## 2. Solução

Uma política em linguagem simples (`docs/privacidade.md`, publicada no site da documentação) e, no front, três peças em `apps/web/src/features/privacidade/`: o link da política (na tela de entrada e no rodapé da aplicação), o aviso de envio com os links dos termos do Google e da Groq (`AvisoDeEnvio`, usado pela tela de materiais no MAT-09) e os textos centralizados. O texto completo fica num só lugar (a documentação); o front só aponta para ele.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| PRI-01 | O sistema deve oferecer, na tela de entrada e dentro da aplicação, um link para a política de privacidade que abre em outra aba. | componente |
| PRI-02 | Antes do primeiro envio de material, o sistema deve avisar que textos e mensagens passam pela IA do Google (Gemini), que no plano gratuito o Google pode usar os dados enviados, incluindo o texto dos materiais, que os áudios passam pela Groq e que os arquivos não são guardados, e só seguir depois da confirmação da pessoa. | componente |
| PRI-03 | O sistema deve manter uma política de privacidade na documentação com os dados coletados, os serviços de terceiros, a retenção (logs dos agentes por 30 dias, sessão de 7 dias), os direitos da LGPD e o contato. | revisão (`docs/privacidade.md`) |

## 4. Rastreabilidade

| ID | Teste ou arquivo |
|---|---|
| PRI-01, PRI-02 | `apps/web/src/features/privacidade/AvisoDeEnvio.test.tsx` |
| PRI-03 | `docs/privacidade.md`, `npm run docs:build` |

## 5. Como a tela de materiais usa (MAT-09)

```tsx
import { AvisoDeEnvio } from '@/features/privacidade/AvisoDeEnvio';

// mostra o aviso até a pessoa confirmar; guarda a confirmação (ex.: localStorage) para não repetir
{!confirmou && <AvisoDeEnvio aoConfirmar={() => { localStorage.setItem('foca-aviso-envio', '1'); setConfirmou(true); }} />}
```

## 6. Pendências

- O endereço da política vem de `VITE_URL_PRIVACIDADE` ou, se não houver, de `https://graziellenascimento.github.io/foca/privacidade`: conferir depois que o Pages estiver no ar.
- A exclusão de conta pelo próprio produto não existe: hoje a equipe exclui a pedido (a política diz isso). Ao criar a rota, usar confirmação explícita e atualizar a política.
