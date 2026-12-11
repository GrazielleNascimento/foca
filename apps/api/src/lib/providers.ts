import type { LlmProvider } from '../providers/llm/index.js';
import type { SttProvider } from '../providers/stt/index.js';
import type { UsageService } from './usage.js';

/**
 * Dependências externas e de limite que as rotas recebem prontas (e os testes trocam por fakes).
 * Cada card acrescenta a sua linha aqui. `llm` é opcional: sem GEMINI_API_KEY em desenvolvimento,
 * as rotas que dependem dele não são registradas (a API avisa no log).
 */
export interface Providers {
  usage: UsageService;
  llm?: LlmProvider;
  /** Transcrição de áudio (MAR-03). Sem GROQ_API_KEY em desenvolvimento, a rota de áudio não é registrada. */
  stt?: SttProvider;
}
