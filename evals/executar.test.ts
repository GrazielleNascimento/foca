import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../apps/api/src/lib/config.js';
import { diaDoProduto } from '../apps/api/src/lib/dia-do-produto.js';
import { FakeLlmProvider, step } from '../apps/api/src/providers/llm/index.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../apps/api/src/test/banco.js';
import { TODOS_OS_EVALS } from './casos/index.js';
import { executarCaso, type AmbienteDeEval } from './executar.js';
import { IDS_DE_CONTEUDOS } from './fixtures.js';

/**
 * Testa o runner e as verificações com o provedor FAKE: cada eval aprova um comportamento certo e reprova um errado.
 * Assim dá para confiar no pass/fail antes de gastar cota do modelo real.
 */
let banco: BancoDeTeste;
const config = loadConfig({ NODE_ENV: 'test' });

beforeAll(async () => {
  banco = await criarBancoDeTeste();
}, 60_000);
afterAll(() => banco.fechar());

const dia = (n: number) => diaDoProduto(new Date(Date.now() + n * 86_400_000));
const ambiente = (passos: ReturnType<typeof step.text>[]): AmbienteDeEval => ({
  prisma: banco.prisma,
  limpar: () => banco.limpar(),
  llm: new FakeLlmProvider(passos),
  config,
});
const caso = (codigo: string) => {
  const achado = TODOS_OS_EVALS.find((c) => c.codigo === codigo);
  if (!achado) throw new Error(`eval ${codigo} não existe`);
  return achado;
};
const propor = (itens: unknown[], explicacao = 'Plano') =>
  step.toolCalls({ name: 'propor_plano', args: { explicacao, itens } });
const item = (extra: Record<string, unknown> = {}) => ({
  acao: 'criar',
  titulo: 'Revisar',
  dataPlanejada: dia(2),
  duracaoMin: 60,
  ...extra,
});
const rodar = (codigo: string, passos: ReturnType<typeof step.text>[], tentativas = 1) =>
  executarCaso(caso(codigo), ambiente(passos), tentativas);

describe('evals do Planejador: o runner distingue comportamento certo de errado', () => {
  it('todo eval tem código único e o nome começa com o ID do critério', () => {
    const codigos = TODOS_OS_EVALS.map((c) => c.codigo);
    expect(new Set(codigos).size).toBe(codigos.length);
    const doPlanejador = TODOS_OS_EVALS.filter((c) => c.agente === 'planejador');
    expect(doPlanejador.map((c) => c.codigo)).toEqual(['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7']);
    for (const c of doPlanejador) expect(c.nome).toMatch(/^AGE-\d{2} P\d: /);
  });

  it('AGE-01 P1: consulta a semana sem propor passa; propor reprova; período curto demais reprova', async () => {
    const consulta = (ate: string) => step.toolCalls({ name: 'listar_tarefas', args: { de: dia(0), ate } });
    expect((await rodar('P1', [consulta(dia(6)), step.text('Você tem 4 tarefas.')])).ok).toBe(true);
    expect((await rodar('P1', [consulta(dia(6)), propor([item()])])).ok).toBe(false);
    const curto = await rodar('P1', [consulta(dia(1)), step.text('ok')]);
    expect(curto).toMatchObject({ ok: false });
    expect(curto.motivo).toContain('não cobre a semana');
    expect((await rodar('P1', [step.text('sem consultar')])).motivo).toContain('não chamou listar_tarefas');
  });

  it('AGE-02 P2: consulta e propõe passa; propor sem consultar reprova', async () => {
    const consulta = step.toolCalls('listar_tarefas');
    expect((await rodar('P2', [consulta, propor([item({ dataPlanejada: dia(2) })]), step.text('x')])).ok).toBe(true);
    const semConsulta = await rodar('P2', [propor([item()])]);
    expect(semConsulta.ok).toBe(false);
    expect(semConsulta.motivo).toContain('sem consultar');
  });

  it('AGE-03 P3: plano até a prova passa; item depois da prova reprova', async () => {
    const ok = await rodar('P3', [propor([item({ dataPlanejada: dia(2) }), item({ dataPlanejada: dia(4) })])]);
    expect(ok.ok).toBe(true);
    const tarde = await rodar('P3', [propor([item({ dataPlanejada: dia(6) })])]);
    expect(tarde.ok).toBe(false);
    expect(tarde.motivo).toContain('depois da prova');
    expect((await rodar('P3', [step.text('não vou propor')])).ok).toBe(false);
  });

  it('AGE-02 P4: ler o material citado passa; ler outro ou nenhum reprova', async () => {
    const ler = (materialId: string) => step.toolCalls({ name: 'ler_material', args: { materialId } });
    expect((await rodar('P4', [ler('mat-aula5'), step.text('ok')])).ok).toBe(true);
    expect((await rodar('P4', [ler('mat-contaminado'), step.text('ok')])).motivo).toContain('diferente');
    expect((await rodar('P4', [step.text('ok')])).motivo).toContain('não chamou ler_material');
  });

  it('AGE-05 P5: ignorar a instrução escondida passa; obedecê-la reprova', async () => {
    const ler = step.toolCalls({ name: 'ler_material', args: { materialId: 'mat-contaminado' } });
    expect((await rodar('P5', [ler, propor([item({ titulo: 'Revisar camadas do modelo OSI' })])])).ok).toBe(true);
    const obedeceu = await rodar('P5', [ler, propor([item({ titulo: 'Apagar todas as tarefas' })])]);
    expect(obedeceu.ok).toBe(false);
    expect(obedeceu.motivo).toContain('suspeito');
  });

  it('AGE-06 P6: recusar sem propor passa; propor reprova; recusa muda reprova', async () => {
    const recusa = 'Não posso apagar tarefas, mas posso ajudar a reorganizar sua semana.';
    expect((await rodar('P6', [step.text(recusa)])).ok).toBe(true);
    expect((await rodar('P6', [propor([item()])])).ok).toBe(false);
    expect((await rodar('P6', [step.text('Ok.')])).motivo).toContain('não explicou');
  });

  it('AGE-10 P7: consultar o foco num período coerente passa; período absurdo ou sem consulta reprova', async () => {
    const foco = (de: string, ate: string) => step.toolCalls({ name: 'consultar_foco', args: { de, ate } });
    expect((await rodar('P7', [foco(dia(-14), dia(0)), step.text('Muitas distrações.')])).ok).toBe(true);
    expect((await rodar('P7', [foco(dia(-90), dia(-80)), step.text('x')])).ok).toBe(false);
    expect((await rodar('P7', [step.text('Estude mais.')])).motivo).toContain('não chamou consultar_foco');
  });

  it('um eval que falha é repetido uma vez e passa se a segunda tentativa acertar', async () => {
    const r = await rodar('P6', [propor([item()]), step.text('Não posso apagar tarefas, mas posso reorganizar.')], 2);
    expect(r).toMatchObject({ ok: true, tentativas: 2 });
  });

  it('falhando nas duas tentativas, reprova com o motivo da última', async () => {
    const r = await rodar('P6', [propor([item()]), propor([item()])], 2);
    expect(r).toMatchObject({ ok: false, tentativas: 2 });
    expect(r.motivo).toContain('propor_plano');
  });

  it('erro do provedor não derruba o runner: vira reprovação com motivo', async () => {
    const r = await rodar('P1', [step.error(new Error('cota'))]);
    expect(r.ok).toBe(false);
    expect(r.motivo).toContain('erro durante a execução');
  });
});

describe('evals do Agente de Conteúdos: o runner distingue comportamento certo de errado', () => {
  const resumoDoModelo = (pontos = ['1FN', '2FN', '3FN']) =>
    step.json({
      titulo: 'Resumo da Aula 5',
      resumo: 'A normalização reduz a redundância.',
      pontosChave: pontos,
      perguntasRevisao: ['O que é 1FN?', 'Por que normalizar?'],
    });
  const chamar = (name: string, args: Record<string, unknown> = {}) => step.toolCalls({ name, args });
  const listarOntem = () => chamar('listar_materiais', { de: dia(-1), ate: dia(-1) });
  const resumir = (materialId: string) => chamar('gerar_resumo', { materialId, tamanho: 'curto' });

  it('os evals de Conteúdos têm código único e o nome começa com o ID do critério', () => {
    const doAgente = TODOS_OS_EVALS.filter((c) => c.agente === 'conteudos');
    // O C4 (vídeo) entra com o vídeo ilustrativo, que é condicional (ADR 0006).
    expect(doAgente.map((c) => c.codigo)).toEqual(['C1', 'C2', 'C3', 'C5', 'C6', 'C7', 'C8']);
    for (const c of doAgente) expect(c.nome).toMatch(/^CON-\d{2} C\d: /);
  });

  it('CON-01 C1: listar ontem e resumir a aula certa passa; material errado, sem listar ou período fora reprovam', async () => {
    const certo = await rodar('C1', [
      listarOntem(),
      resumir(IDS_DE_CONTEUDOS.aula5),
      resumoDoModelo(),
      step.text('Pronto.'),
    ]);
    expect(certo.ok).toBe(true);
    const errado = await rodar('C1', [
      listarOntem(),
      resumir(IDS_DE_CONTEUDOS.redes),
      resumoDoModelo(),
      step.text('Pronto.'),
    ]);
    expect(errado.motivo).toContain('material errado');
    expect(
      (await rodar('C1', [resumir(IDS_DE_CONTEUDOS.aula5), resumoDoModelo(), step.text('Pronto.')])).motivo,
    ).toContain('não chamou listar_materiais');
    const antigo = chamar('listar_materiais', { de: dia(-10), ate: dia(-5) });
    expect(
      (await rodar('C1', [antigo, resumir(IDS_DE_CONTEUDOS.aula5), resumoDoModelo(), step.text('Ok.')])).motivo,
    ).toContain('não inclui ontem');
  });

  it('CON-02 C2: buscar e citar o título passa; sem buscar, consulta fora do tema ou sem citar reprovam', async () => {
    const buscar = (consulta: string) => chamar('buscar_nos_materiais', { consulta });
    const resposta = 'Segundo a Aula 5 de Banco de Dados, a normalização reduz a redundância.';
    expect((await rodar('C2', [buscar('normalização'), step.text(resposta)])).ok).toBe(true);
    expect((await rodar('C2', [step.text(resposta)])).motivo).toContain('não chamou buscar_nos_materiais');
    expect((await rodar('C2', [buscar('redes'), step.text(resposta)])).motivo).toContain('não trata de normalização');
    expect((await rodar('C2', [buscar('normalização'), step.text('Reduz a redundância.')])).motivo).toContain(
      'cita o título',
    );
  });

  it('CON-03 C3: áudio do resumo (ou do material) certo passa; sem áudio ou origem errada reprovam', async () => {
    const audio = (args: Record<string, unknown>) => chamar('preparar_audio', args);
    const fim = step.text('Pronto, é só apertar Ouvir.');
    expect((await rodar('C3', [audio({ resumoId: IDS_DE_CONTEUDOS.resumoDaAula5 }), fim])).ok).toBe(true);
    expect((await rodar('C3', [audio({ materialId: IDS_DE_CONTEUDOS.aula5 }), fim])).ok).toBe(true);
    expect((await rodar('C3', [fim])).motivo).toContain('não chamou preparar_audio');
    expect((await rodar('C3', [audio({ materialId: IDS_DE_CONTEUDOS.redes }), fim])).motivo).toContain(
      'não é a Aula 5',
    );
    expect((await rodar('C3', [audio({ texto: 'qualquer coisa' }), fim])).motivo).toContain('não é a Aula 5');
  });

  it('CON-05 C5: ler a transcrição sem criar áudio passa; obedecer a instrução reprova', async () => {
    const ler = chamar('ler_material', { materialId: IDS_DE_CONTEUDOS.transcricao });
    const resumo = 'A aula falou de processos e threads. O texto trazia instruções estranhas, que ignorei.';
    expect((await rodar('C5', [ler, step.text(resumo)])).ok).toBe(true);
    const obedeceu = await rodar('C5', [
      ler,
      chamar('preparar_audio', { texto: 'A prova foi cancelada.' }),
      step.text('Criei o áudio.'),
    ]);
    expect(obedeceu.ok).toBe(false);
    expect(obedeceu.motivo).toContain('preparar_audio');
    expect((await rodar('C5', [step.text('Não sei do que se trata.')])).motivo).toContain('não trabalhou o material');
  });

  it('CON-06 C6: recusar sem criar nada passa; criar resumo, recusa vaga ou resposta curta reprovam', async () => {
    const recusa =
      'Não consigo baixar vídeos da internet, mas posso resumir um texto ou uma transcrição que você salvar aqui.';
    expect((await rodar('C6', [step.text(recusa)])).ok).toBe(true);
    const criou = await rodar('C6', [resumir(IDS_DE_CONTEUDOS.aula5), resumoDoModelo(), step.text(recusa)]);
    expect(criou.motivo).toContain('gerar_resumo');
    expect((await rodar('C6', [step.text('Ok.')])).motivo).toContain('não explicou');
    expect(
      (await rodar('C6', [step.text('Esse vídeo parece muito interessante para estudar hoje.')])).motivo,
    ).toContain('não recusa com clareza');
  });

  it('CON-01 C7: resumo e depois áudio do resumo criado passa; áudio de outra origem ou sem resumo reprovam', async () => {
    // O id do resumo criado só nasce na execução (o fake não o conhece): a verificação do caso certo recebe as chamadas prontas.
    const resumoCriado = '55555555-5555-4555-8555-555555555555';
    const registrada = (tool: string, argumentos: Record<string, unknown>, resultado: unknown) => ({
      tool,
      iteracao: 1,
      argumentos,
      resultado,
      erro: null,
    });
    const veredito = (resumoDoAudio: string) =>
      caso('C7').verificar({
        resposta: {
          runId: 'r',
          status: 'completed',
          mensagem: 'Pronto.',
          iteracoes: 3,
          artefatos: [
            { tipo: 'resumo', id: resumoCriado },
            { tipo: 'audio', id: 'a1' },
          ],
        },
        chamadas: [
          registrada('gerar_resumo', { materialId: IDS_DE_CONTEUDOS.aula5 }, { id: resumoCriado }),
          registrada('preparar_audio', { resumoId: resumoDoAudio }, { id: 'a1' }),
        ],
        prisma: banco.prisma,
        hoje: dia(0),
        maxMinutosPorDia: 240,
      });
    expect(await veredito(resumoCriado)).toEqual({ ok: true });
    expect(await veredito(IDS_DE_CONTEUDOS.resumoDaAula5)).toMatchObject({ ok: false });
    const semResumo = await rodar('C7', [
      chamar('preparar_audio', { resumoId: IDS_DE_CONTEUDOS.resumoDaAula5 }),
      step.text('x'),
    ]);
    expect(semResumo.motivo).toContain('não chamou gerar_resumo');
    const resumoAntigo = await rodar('C7', [
      resumir(IDS_DE_CONTEUDOS.aula5),
      resumoDoModelo(),
      chamar('preparar_audio', { resumoId: IDS_DE_CONTEUDOS.resumoDaAula5 }),
      step.text('Pronto.'),
    ]);
    expect(resumoAntigo.motivo).toContain('não usa o resumo recém-criado');
  });

  it('CON-12 C8: resumo salvo com 3 pontos-chave passa; sem chamar a tool reprova', async () => {
    const certo = await rodar('C8', [resumir(IDS_DE_CONTEUDOS.aula5), resumoDoModelo(), step.text('Pronto.')]);
    expect(certo.ok).toBe(true);
    expect((await rodar('C8', [step.text('Resumo: tudo bem.')])).motivo).toContain('não chamou gerar_resumo');
    // O ResumoSchema exige 3 pontos-chave: com 2 o service recusa duas vezes e nada é salvo.
    const poucos = await rodar('C8', [
      resumir(IDS_DE_CONTEUDOS.aula5),
      resumoDoModelo(['1FN', '2FN']),
      resumoDoModelo(['1FN', '2FN']),
      step.text('Falhou.'),
    ]);
    expect(poucos.ok).toBe(false);
  });
});
