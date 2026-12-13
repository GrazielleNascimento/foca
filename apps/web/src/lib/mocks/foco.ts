import { http, HttpResponse, type HttpHandler } from 'msw';
import { z } from 'zod';
import { sessaoDeFocoSchema, type DiaDeFoco, type SessaoDeFoco } from '@/features/focus/types/foco';
import { diaNoFuso, FUSO_DO_USUARIO } from '@/lib/datas/datas';
import { idDaPessoaNaSessao } from './auth';

/**
 * Mock das rotas de foco, no contrato de specs/GRA-05-api-foco.md. Guarda as sessões no
 * localStorage, separadas pela pessoa da sessão do mock. Sai junto com `handlersDeAuth`,
 * quando os e2e do front rodarem contra a API real.
 */
const BASE = '*/api/v1';
const FOLGA_EM_SEGUNDOS = 5;

const sessoesSchema = z.array(sessaoDeFocoSchema);

function chaveDaPessoa(idPessoa: string): string {
  return `foca-mock-foco:${idPessoa}`;
}

export function lerSessoesDoMock(idPessoa: string): SessaoDeFoco[] {
  const bruto = localStorage.getItem(chaveDaPessoa(idPessoa));
  if (!bruto) return [];
  try {
    return sessoesSchema.parse(JSON.parse(bruto));
  } catch {
    // Mock só de desenvolvimento: dado corrompido vira "sem sessões".
    return [];
  }
}

/** Grava as sessões de uma pessoa. Usado pelo próprio mock e pelos testes. */
export function salvarSessoesDoMock(idPessoa: string, sessoes: SessaoDeFoco[]): void {
  localStorage.setItem(chaveDaPessoa(idPessoa), JSON.stringify(sessoes));
}

function erro(status: number, code: string, message: string) {
  return HttpResponse.json({ error: { code, message } }, { status });
}

const semSessao = () => erro(401, 'UNAUTHORIZED', 'Sua sessão expirou. Entre de novo.');
const naoEncontrada = () => erro(404, 'NOT_FOUND', 'Sessão de foco não encontrada.');

const encerramentoSchema = z.object({
  segundosEfetivos: z.number().int().min(0),
  distracoes: z.number().int().min(0).max(10_000),
});

const DIA = /^\d{4}-\d{2}-\d{2}$/;

export const handlersDeFoco: HttpHandler[] = [
  http.post(`${BASE}/focus-sessions`, () => {
    const idPessoa = idDaPessoaNaSessao();
    if (!idPessoa) return semSessao();

    const agora = new Date().toISOString();
    // Como a API (FAP-10): uma sessão aberta por vez; a anterior fecha com 0.
    const sessoes = lerSessoesDoMock(idPessoa).map((s) => (s.encerradaEm ? s : { ...s, encerradaEm: agora }));
    const nova: SessaoDeFoco = {
      id: crypto.randomUUID(),
      iniciadaEm: agora,
      encerradaEm: null,
      segundosEfetivos: 0,
      distracoes: 0,
    };
    salvarSessoesDoMock(idPessoa, [...sessoes, nova]);
    return HttpResponse.json(nova, { status: 201 });
  }),

  http.get(`${BASE}/focus-sessions/resumo`, ({ request }) => {
    const idPessoa = idDaPessoaNaSessao();
    if (!idPessoa) return semSessao();

    const url = new URL(request.url);
    const de = url.searchParams.get('de') ?? '';
    const ate = url.searchParams.get('ate') ?? '';
    if (!DIA.test(de) || !DIA.test(ate) || de > ate) {
      return erro(400, 'VALIDATION_ERROR', 'Dados inválidos: período.');
    }

    const porDia = new Map<string, DiaDeFoco & { segundos: number }>();
    for (const s of lerSessoesDoMock(idPessoa)) {
      if (!s.encerradaEm) continue;
      const dia = diaNoFuso(new Date(s.iniciadaEm), FUSO_DO_USUARIO);
      if (dia < de || dia > ate) continue;
      const atual = porDia.get(dia) ?? { dia, minutosFocados: 0, distracoes: 0, sessoes: 0, segundos: 0 };
      atual.segundos += s.segundosEfetivos;
      atual.distracoes += s.distracoes;
      atual.sessoes += 1;
      porDia.set(dia, atual);
    }
    const dias = [...porDia.values()]
      .sort((a, b) => a.dia.localeCompare(b.dia))
      .map(({ segundos, ...dia }) => ({ ...dia, minutosFocados: Math.floor(segundos / 60) }));
    return HttpResponse.json(dias);
  }),

  http.patch(`${BASE}/focus-sessions/:id`, async ({ params, request }) => {
    const idPessoa = idDaPessoaNaSessao();
    if (!idPessoa) return semSessao();

    const sessoes = lerSessoesDoMock(idPessoa);
    const sessao = sessoes.find((s) => s.id === params.id);
    if (!sessao) return naoEncontrada();
    if (sessao.encerradaEm) return erro(400, 'VALIDATION_ERROR', 'Esta sessão de foco já foi encerrada.');

    const corpo = encerramentoSchema.safeParse(await request.json());
    if (!corpo.success) return erro(400, 'VALIDATION_ERROR', 'Dados inválidos.');

    const decorrido = (Date.now() - Date.parse(sessao.iniciadaEm)) / 1000;
    if (corpo.data.segundosEfetivos > decorrido + FOLGA_EM_SEGUNDOS) {
      return erro(
        400,
        'VALIDATION_ERROR',
        'Dados inválidos: segundosEfetivos passa do tempo desde o início da sessão.',
      );
    }

    const encerrada: SessaoDeFoco = { ...sessao, ...corpo.data, encerradaEm: new Date().toISOString() };
    salvarSessoesDoMock(
      idPessoa,
      sessoes.map((s) => (s.id === encerrada.id ? encerrada : s)),
    );
    return HttpResponse.json(encerrada);
  }),
];
