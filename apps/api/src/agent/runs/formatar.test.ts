import { describe, expect, it } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import type { ExecucaoCompleta } from './agent-runs.repository.js';
import { formatarExecucao } from './formatar.js';

const base = {
  id: 'run-1',
  userId: 'u1',
  agente: 'planejador',
  mensagem: 'monte meu plano',
  status: 'completed',
  iteracoes: 2,
  tokensEntrada: 120,
  tokensSaida: 30,
  latenciaMs: 800,
  custoEstimadoUsd: new Prisma.Decimal('0.000123'),
  modelo: 'gemini-3.5-flash',
  versaoPrompt: 'v1',
  resposta: 'Pronto',
  criadoEm: new Date('2026-12-11T12:00:00Z'),
  finalizadoEm: new Date('2026-12-11T12:00:02Z'),
  toolCalls: [
    {
      id: 't1',
      userId: 'u1',
      runId: 'run-1',
      iteracao: 1,
      tool: 'listar_tarefas',
      argumentos: { dias: 7 },
      resultado: [{ id: 'a' }],
      erro: null,
      duracaoMs: 12,
      criadoEm: new Date('2026-12-11T12:00:01Z'),
    },
    {
      id: 't2',
      userId: 'u1',
      runId: 'run-1',
      iteracao: 1,
      tool: 'consultar_foco',
      argumentos: {},
      resultado: null,
      erro: { code: 'NOT_FOUND', message: 'Não encontrado.' },
      duracaoMs: 3,
      criadoEm: new Date('2026-12-11T12:00:01Z'),
    },
  ],
} as unknown as ExecucaoCompleta;

describe('formatarExecucao', () => {
  it('AGE-09: mostra cabeçalho, iterações, resultado ou erro e duração de cada tool', () => {
    const texto = formatarExecucao(base);
    expect(texto).toContain('Execução run-1');
    expect(texto).toContain('Modelo: gemini-3.5-flash | Prompt: v1');
    expect(texto).toContain('Tokens: 120 entrada, 30 saída');
    expect(texto).toContain('US$ 0.000123');
    expect(texto).toContain('--- Iteração 1 ---');
    expect(texto).toContain('tool listar_tarefas (12 ms)');
    expect(texto).toContain('resultado: [{"id":"a"}]');
    expect(texto).toContain('ERRO: {"code":"NOT_FOUND"');
    expect(texto).toContain('--- Iteração 2 ---\n  (o modelo não pediu tools)');
    expect(texto).toContain('Resposta: Pronto');
  });

  it('AGE-09: corta resultados enormes para o log caber na tela', () => {
    const grande = { ...base, resposta: 'x'.repeat(1000) } as ExecucaoCompleta;
    expect(formatarExecucao(grande)).toContain('… [+600 caracteres]');
  });
});
