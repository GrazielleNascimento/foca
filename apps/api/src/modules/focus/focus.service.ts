import { NotFoundError, ValidationError } from '../../lib/errors.js';
import type { FocusRepository } from './focus.repository.js';
import { periodoDoResumoSchema } from './focus.schemas.js';
import type { DiaDeFoco, EncerrarSessaoInput, PeriodoDoResumo, SessaoDeFoco } from './focus.schemas.js';

/** Folga para a latência entre o timer do navegador e o relógio do servidor. */
const FOLGA_EM_SEGUNDOS = 5;

/**
 * São Paulo está em UTC-3 o ano todo desde 2019 (sem horário de verão). O mesmo deslocamento fixo vale
 * para os limites do período e para o dia de cada sessão, para os dois nunca discordarem.
 */
const FUSO_DE_SAO_PAULO = '-03:00';
const DESLOCAMENTO_MS = -3 * 3_600_000;
const UM_DIA_MS = 86_400_000;
const diaEmSaoPaulo = (data: Date) => new Date(data.getTime() + DESLOCAMENTO_MS).toISOString().slice(0, 10);

const naoEncontrada = () => new NotFoundError('Sessão de foco não encontrada.');
const jaEncerrada = () => new ValidationError('Esta sessão de foco já foi encerrada.');

/** Regras das sessões de foco. Não conhece Express nem Prisma. */
export class FocusService {
  constructor(private readonly repository: FocusRepository) {}

  /** Início e encerramento usam o relógio da API (um só relógio para o tempo decorrido). */
  iniciar(userId: string): Promise<SessaoDeFoco> {
    return this.repository.iniciar(userId, new Date());
  }

  async buscar(userId: string, id: string): Promise<SessaoDeFoco> {
    const sessao = await this.repository.buscar(userId, id);
    // Sessão de outra pessoa também cai aqui: 404, para não revelar que ela existe.
    if (!sessao) throw naoEncontrada();
    return sessao;
  }

  /**
   * Minutos focados, distrações e sessões por dia de São Paulo, só das sessões encerradas.
   * Também é o que a tool consultar_foco do Planejador usa (HOM-05).
   */
  async resumirPorDia(userId: string, periodo: PeriodoDoResumo): Promise<DiaDeFoco[]> {
    // Validado aqui também: a tool chama o service direto e precisa dos mesmos limites da rota.
    const { de, ate } = periodoDoResumoSchema.parse(periodo);
    const inicio = new Date(`${de}T00:00:00${FUSO_DE_SAO_PAULO}`);
    const fim = new Date(new Date(`${ate}T00:00:00${FUSO_DE_SAO_PAULO}`).getTime() + UM_DIA_MS);
    const porDia = new Map<string, { segundos: number; distracoes: number; sessoes: number }>();
    for (const sessao of await this.repository.listarEncerradas(userId, inicio, fim)) {
      const dia = diaEmSaoPaulo(sessao.iniciadaEm);
      const total = porDia.get(dia) ?? { segundos: 0, distracoes: 0, sessoes: 0 };
      total.segundos += sessao.segundosEfetivos;
      total.distracoes += sessao.distracoes;
      total.sessoes += 1;
      porDia.set(dia, total);
    }
    // As sessões vêm em ordem de início, então os dias já saem em ordem.
    return [...porDia].map(([dia, t]) => ({
      dia,
      minutosFocados: Math.floor(t.segundos / 60),
      distracoes: t.distracoes,
      sessoes: t.sessoes,
    }));
  }

  async encerrar(userId: string, id: string, input: EncerrarSessaoInput): Promise<SessaoDeFoco> {
    const agora = new Date();
    const validar = (sessao: SessaoDeFoco) => {
      if (sessao.encerradaEm) throw jaEncerrada();
      // O timer pausa com a aba oculta, então o tempo efetivo nunca passa do decorrido.
      const decorridos = Math.floor((agora.getTime() - sessao.iniciadaEm.getTime()) / 1000);
      if (input.segundosEfetivos > decorridos + FOLGA_EM_SEGUNDOS) {
        throw new ValidationError('Dados inválidos: segundosEfetivos passa do tempo desde o início da sessão.');
      }
    };
    const sessao = await this.repository.encerrar(userId, id, agora, input, validar, jaEncerrada);
    if (!sessao) throw naoEncontrada();
    return sessao;
  }
}
