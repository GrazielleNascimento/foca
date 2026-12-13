import type { ExecucaoCompleta } from './agent-runs.repository.js';

const MAX_TRECHO = 400;

function trecho(valor: unknown): string {
  const texto = typeof valor === 'string' ? valor : JSON.stringify(valor);
  if (texto === undefined) return 'null';
  return texto.length > MAX_TRECHO
    ? `${texto.slice(0, MAX_TRECHO)}… [+${texto.length - MAX_TRECHO} caracteres]`
    : texto;
}

/**
 * Texto do `npm run agent:log`: cabeçalho da execução e, por iteração, cada tool call com argumentos,
 * resultado ou erro e duração. Função pura, para o teste conferir a saída sem banco.
 */
export function formatarExecucao(run: ExecucaoCompleta): string {
  const linhas = [
    `Execução ${run.id}`,
    `Agente: ${run.agente} | Status: ${run.status} | Usuário: ${run.userId}`,
    `Modelo: ${run.modelo} | Prompt: ${run.versaoPrompt}`,
    `Iterações: ${run.iteracoes} | Tokens: ${run.tokensEntrada} entrada, ${run.tokensSaida} saída | Latência do modelo: ${run.latenciaMs} ms`,
    `Custo estimado (plano pago de referência): US$ ${run.custoEstimadoUsd.toString()}`,
    `Início: ${run.criadoEm.toISOString()} | Fim: ${run.finalizadoEm?.toISOString() ?? 'ainda em execução'}`,
    '',
    `Pedido: ${trecho(run.mensagem)}`,
  ];

  const porIteracao = new Map<number, typeof run.toolCalls>();
  for (const chamada of run.toolCalls) {
    porIteracao.set(chamada.iteracao, [...(porIteracao.get(chamada.iteracao) ?? []), chamada]);
  }
  for (let i = 1; i <= run.iteracoes; i++) {
    linhas.push('', `--- Iteração ${i} ---`);
    const chamadas = porIteracao.get(i) ?? [];
    if (chamadas.length === 0) linhas.push('  (o modelo não pediu tools)');
    for (const c of chamadas) {
      linhas.push(`  tool ${c.tool} (${c.duracaoMs} ms)`, `    argumentos: ${trecho(c.argumentos)}`);
      linhas.push(c.erro ? `    ERRO: ${trecho(c.erro)}` : `    resultado: ${trecho(c.resultado)}`);
    }
  }

  linhas.push('', `Resposta: ${run.resposta === null ? '(nenhuma)' : trecho(run.resposta)}`);
  return linhas.join('\n');
}
