/**
 * Textos de privacidade do FOCA (ANI-09). O texto completo da política fica em docs/privacidade.md
 * e é publicado no site da documentação; o front só aponta para ele e mostra o aviso curto de envio.
 */

// Endereço da política no site da documentação (GitHub Pages). Pode ser trocado por VITE_URL_PRIVACIDADE.
export const URL_DA_POLITICA =
  (import.meta.env.VITE_URL_PRIVACIDADE as string | undefined) ||
  'https://graziellenascimento.github.io/foca/privacidade';

// Google (Gemini): texto e voz natural. Groq: transcrição de áudio (e texto, se AI_PROVIDER=groq).
export const URL_PRIVACIDADE_GOOGLE = 'https://ai.google.dev/gemini-api/terms';
export const URL_PRIVACIDADE_GROQ = 'https://groq.com/privacy-policy';

/** Aviso mostrado antes do primeiro envio de material (MAT-09). */
export const TITULO_DO_AVISO = 'Antes de enviar seu material';

export const TEXTO_DO_AVISO =
  'Os textos dos materiais, os PDFs e as mensagens aos agentes passam pela IA do Google (Gemini), e o texto usado na voz natural também. No plano gratuito, o Google pode usar os dados enviados, incluindo o texto dos seus materiais, para melhorar seus produtos. Os áudios passam pela Groq para virar texto. Os arquivos de PDF e de áudio não são guardados: só o texto. Não envie dados sensíveis ou de outras pessoas. Gravar uma aula pode exigir autorização de quem fala.';
