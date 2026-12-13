import { describe, expect, it } from 'vitest';
import { consultarFoco, MAX_DIAS_DE_FOCO } from './consultar-foco.js';
import { executeTool, type ToolContext } from './define-tool.js';
import type { FocoDoDia, FocoParaTools } from './servicos.js';

/** Fake do serviço de foco (GRA-05): guarda o que recebeu e devolve os dias combinados. */
function fakeDeFoco(dias: FocoDoDia[] = []) {
  const chamadas: { userId: string; de: string; ate: string }[] = [];
  const servico: FocoParaTools = {
    async resumoPorDia(userId, de, ate) {
      chamadas.push({ userId, de, ate });
      return dias;
    },
  };
  return { servico, chamadas };
}

const contextoCom = (servico: FocoParaTools, userId = 'u1'): ToolContext => ({ userId, services: { focus: servico } });

const chamar = (args: Record<string, unknown>, ctx: ToolContext) =>
  executeTool([consultarFoco], { name: 'consultar_foco', args }, ctx);

describe('consultar_foco', () => {
  it('AGE-10: devolve minutos focados e distrações por dia, com os totais', async () => {
    const { servico } = fakeDeFoco([
      { dia: '2026-12-08', segundosEfetivos: 5400, distracoes: 2, sessoes: 2 }, // 90 min
      { dia: '2026-12-09', segundosEfetivos: 1500, distracoes: 0, sessoes: 1 }, // 25 min
    ]);

    const resultado = await chamar({ de: '2026-12-07', ate: '2026-12-13' }, contextoCom(servico));

    expect(resultado).toEqual({
      ok: true,
      data: {
        de: '2026-12-07',
        ate: '2026-12-13',
        dias: [
          { dia: '2026-12-08', minutosFocados: 90, distracoes: 2, sessoes: 2 },
          { dia: '2026-12-09', minutosFocados: 25, distracoes: 0, sessoes: 1 },
        ],
        totalMinutosFocados: 115,
        totalDistracoes: 2,
      },
    });
  });

  it('AGE-10: o total soma os segundos antes de arredondar (sem acumular erro por dia)', async () => {
    // 3 dias de 40 s: cada dia arredonda para 1 min (total 3), mas o real é 120 s = 2 min.
    const { servico } = fakeDeFoco(
      ['2026-12-01', '2026-12-02', '2026-12-03'].map((dia) => ({
        dia,
        segundosEfetivos: 40,
        distracoes: 0,
        sessoes: 1,
      })),
    );

    const resultado = await chamar({ de: '2026-12-01', ate: '2026-12-03' }, contextoCom(servico));

    expect(resultado).toMatchObject({ ok: true, data: { totalMinutosFocados: 2 } });
  });

  it('AGE-10: período sem nenhuma sessão devolve lista vazia e totais zerados', async () => {
    const { servico } = fakeDeFoco([]);

    const resultado = await chamar({ de: '2026-12-01', ate: '2026-12-07' }, contextoCom(servico));

    expect(resultado).toMatchObject({
      ok: true,
      data: { dias: [], totalMinutosFocados: 0, totalDistracoes: 0 },
    });
  });

  it('AGE-12: consulta sempre com o userId do contexto, ignorando um userId inventado nos argumentos', async () => {
    const { servico, chamadas } = fakeDeFoco();

    await chamar({ de: '2026-12-01', ate: '2026-12-07', userId: 'u2' }, contextoCom(servico, 'u1'));

    expect(chamadas).toEqual([{ userId: 'u1', de: '2026-12-01', ate: '2026-12-07' }]);
  });

  it('AGE-07: argumentos faltando ou fora do formato voltam como VALIDATION_ERROR e não consultam o serviço', async () => {
    const { servico, chamadas } = fakeDeFoco();
    const ctx = contextoCom(servico);

    for (const args of [
      {},
      { de: '2026-12-01' },
      { de: 'ontem', ate: 'hoje' },
      { de: '2026-12-01', ate: '2026-02-30' },
    ]) {
      expect(await chamar(args, ctx)).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    }
    expect(chamadas).toEqual([]);
  });

  it('AGE-07: período invertido volta como VALIDATION_ERROR', async () => {
    const { servico, chamadas } = fakeDeFoco();

    const resultado = await chamar({ de: '2026-12-10', ate: '2026-12-01' }, contextoCom(servico));

    expect(resultado).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } });
    expect(chamadas).toEqual([]);
  });

  it(`AGE-07: aceita ${MAX_DIAS_DE_FOCO} dias e recusa ${MAX_DIAS_DE_FOCO + 1}`, async () => {
    const { servico } = fakeDeFoco();
    const ctx = contextoCom(servico);

    // 2026-10-01 + 91 dias = 2026-12-31 (92 dias contando os dois extremos)
    expect(await chamar({ de: '2026-10-01', ate: '2026-12-31' }, ctx)).toMatchObject({ ok: true });
    expect(await chamar({ de: '2026-10-01', ate: '2027-01-01' }, ctx)).toMatchObject({
      ok: false,
      error: { code: 'VALIDATION_ERROR' },
    });
  });

  it('AGE-07: falha do serviço volta como INTERNAL_ERROR genérico, sem vazar o detalhe', async () => {
    const quebrado: FocoParaTools = {
      resumoPorDia: () => Promise.reject(new Error('connection refused to db.interno:5432')),
    };

    const resultado = await chamar({ de: '2026-12-01', ate: '2026-12-07' }, contextoCom(quebrado));

    expect(resultado).toMatchObject({ ok: false, error: { code: 'INTERNAL_ERROR' } });
    expect(JSON.stringify(resultado)).not.toContain('db.interno');
  });
});
