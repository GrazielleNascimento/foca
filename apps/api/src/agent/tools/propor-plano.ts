import { proporPlanoSchema } from '../../modules/proposals/proposals.schemas.js';
import { defineTool } from './define-tool.js';
import { obterServico, type PropostasParaTools } from './servicos.js';

/**
 * Planejador, escrita indireta. NÃO altera tarefas: só salva uma proposta pendente. Quem aplica é a pessoa, no botão
 * Confirmar (POST /agent/proposals/:id/confirm). Na definição do agente, `stopOn` encerra a execução quando ela dá certo.
 */
export const proporPlano = defineTool({
  name: 'propor_plano',
  description:
    'Propõe mudanças na agenda de estudos: criar tarefas novas e/ou reagendar tarefas existentes (até 20 itens). ' +
    'Não altera nada: a proposta fica pendente e só vale se a pessoa clicar em Confirmar. Consulte listar_tarefas ' +
    'antes, para usar ids reais e conhecer a carga de cada dia. Datas no passado, tarefa concluída e dias com mais ' +
    'horas que o limite diário são recusados; corrija o plano e chame de novo. Use só quando houver mudança a propor.',
  parameters: proporPlanoSchema,
  async execute(args, ctx) {
    // Falta de runId é erro de montagem do loop, não do modelo: vira INTERNAL_ERROR genérico no executeTool.
    if (!ctx.runId) throw new Error('propor_plano precisa de ctx.runId');
    const propostas = obterServico<PropostasParaTools>(ctx, 'proposals');
    const { propostaId, status } = await propostas.criar(ctx.userId, ctx.runId, args);
    return { propostaId, status, aviso: 'Proposta salva. Nada foi alterado: a pessoa ainda precisa confirmar.' };
  },
});
