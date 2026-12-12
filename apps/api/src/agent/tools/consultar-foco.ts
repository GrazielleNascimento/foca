import { z } from 'zod';
import { ValidationError } from '../../lib/errors.js';
import { diasNoPeriodo } from '../../lib/periodo.js';
import { defineTool } from './define-tool.js';
import { obterServico, type FocoParaTools } from './servicos.js';

/** Maior período que a tool aceita: limita o tamanho da resposta e o custo da consulta. */
export const MAX_DIAS_DE_FOCO = 92;

/** Planejador, leitura. Mostra quanto a pessoa estudou em foco e quantas vezes se distraiu, dia a dia. */
export const consultarFoco = defineTool({
  name: 'consultar_foco',
  description:
    'Consulta o rendimento da pessoa nas sessões de foco (timer): minutos focados e distrações por dia num ' +
    'período. Use quando ela perguntar sobre o próprio rendimento, ou para calibrar um plano com o ritmo real ' +
    `dela. Período de no máximo ${MAX_DIAS_DE_FOCO} dias (dias inclusivos, horário de Brasília). Dias sem ` +
    'nenhuma sessão não aparecem. Não altera nada.',
  parameters: z.object({
    de: z.iso.date().describe('Primeiro dia do período, formato AAAA-MM-DD.'),
    ate: z.iso.date().describe('Último dia do período, formato AAAA-MM-DD.'),
  }),
  async execute({ de, ate }, ctx) {
    if (de > ate) throw new ValidationError('`de` não pode ser depois de `ate`.');
    if (diasNoPeriodo(de, ate) > MAX_DIAS_DE_FOCO) {
      throw new ValidationError(`O período pode ter no máximo ${MAX_DIAS_DE_FOCO} dias.`);
    }

    const foco = obterServico<FocoParaTools>(ctx, 'focus');
    const dias = await foco.resumoPorDia(ctx.userId, de, ate); // userId SEMPRE do ctx

    const totalSegundos = dias.reduce((soma, d) => soma + d.segundosEfetivos, 0);
    return {
      de,
      ate,
      dias: dias.map((d) => ({
        dia: d.dia,
        minutosFocados: Math.round(d.segundosEfetivos / 60),
        distracoes: d.distracoes,
        sessoes: d.sessoes,
      })),
      // Somado em segundos e arredondado no fim, para o total não acumular erro de arredondamento por dia.
      totalMinutosFocados: Math.round(totalSegundos / 60),
      totalDistracoes: dias.reduce((soma, d) => soma + d.distracoes, 0),
    };
  },
});
