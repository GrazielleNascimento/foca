/**
 * Textos de privacidade do FOCA (ANI-09). O texto completo da política fica em docs/privacidade.md
 * e é publicado no site da documentação; o front só aponta para ele e mostra o aviso curto de envio.
 */

// Endereço da política no site da documentação (GitHub Pages). Pode ser trocado por VITE_URL_PRIVACIDADE.
export const URL_DA_POLITICA =
  (import.meta.env.VITE_URL_PRIVACIDADE as string | undefined) ||
  'https://graziellenascimento.github.io/foca/privacidade';

export const URL_PRIVACIDADE_GOOGLE = 'https://ai.google.dev/gemini-api/terms';
export const URL_PRIVACIDADE_GROQ = 'https://groq.com/privacy-policy';

/** Aviso mostrado antes do primeiro envio de material (MAT-09). */
export const TITULO_DO_AVISO = 'Antes de enviar seu material';

export const TEXTO_DO_AVISO =
  'Os textos, PDFs e mensagens aos agentes passam pela IA da Groq, e os áudios passam pela Groq para virar texto. O texto usado na voz natural passa pelo Google, que no plano gratuito pode usar esses dados para melhorar seus produtos. Os arquivos de PDF e de áudio não são guardados: só o texto. Não envie dados sensíveis ou de outras pessoas. Gravar uma aula pode exigir autorização de quem fala.';
