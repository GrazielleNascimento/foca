export {
  defineTool,
  executeTool,
  serializarResultado,
  toDeclaration,
  truncarResultado,
  TOOL_RESULT_MAX_CHARS,
  type Tool,
  type ToolContext,
  type ToolResult,
  type ToolServices,
} from './define-tool.js';
export { ABRE_CONTEUDO, FECHA_CONTEUDO, conteudoDoUsuario } from './conteudo-do-usuario.js';

// Cada tool nova é exportada daqui e entra na definição do agente certo (agent/definitions/).
