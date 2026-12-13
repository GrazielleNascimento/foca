import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIMITE_DE_PAGINAS_DO_PDF, LIMITE_DO_PDF_BYTES } from '../../lib/pdf.js';
import type { PrismaClient } from '../../lib/prisma.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { buildTestApp, como, request } from '../../test/helpers.js';
import { montarPdf } from '../../test/pdf.js';
import { TAMANHO_DO_TRECHO } from './trechos.js';

const BASE = '/api/v1/materials';

let banco: BancoDeTeste;

beforeAll(async () => {
  banco = await criarBancoDeTeste();
}, 60_000);

beforeEach(async () => {
  await banco.limpar();
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await banco.fechar();
});

/** O PDF não usa provedor de IA nem limite diário: basta o app com o banco de teste. */
const montar = () => buildTestApp({}, banco.prisma).app;

const enviar = (a: ReturnType<typeof montar>, userId: string) => como(a, userId).post(`${BASE}/pdf`);

const contarMateriais = () => banco.prisma.material.count();
const contarTrechos = () => banco.prisma.materialChunk.count();
const nadaSalvo = async () => {
  expect(await contarMateriais()).toBe(0);
  expect(await contarTrechos()).toBe(0);
};

describe('POST /materials/pdf: sucesso', () => {
  it('MAT-02: extrai o texto, salva como material pdf e responde 201 sem repetir o texto', async () => {
    const a = montar();
    const res = await enviar(a, 'u1')
      .field('titulo', 'Apostila de Redes')
      .attach('arquivo', montarPdf(['Camada de transporte', 'Camada de rede']), { filename: 'apostila.pdf' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ tipo: 'pdf', titulo: 'Apostila de Redes', subjectId: null, paginas: 2 });
    expect(res.body.caracteres).toBe('Camada de transporte\n\nCamada de rede'.length);
    expect(Object.keys(res.body).sort()).toEqual(
      ['caracteres', 'criadoEm', 'id', 'paginas', 'subjectId', 'tipo', 'titulo'].sort(),
    );

    const salvo = await banco.prisma.material.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(salvo).toMatchObject({
      userId: 'u1',
      tipo: 'pdf',
      textoCompleto: 'Camada de transporte\n\nCamada de rede',
      paginas: 2,
      duracaoSeg: null,
      nomeArquivoOriginal: 'apostila.pdf',
    });
  });

  it('MAT-02: o texto extraído sai em GET /materials/:id e aparece na lista como pdf', async () => {
    const a = montar();
    const criado = await enviar(a, 'u1').attach('arquivo', montarPdf(['Conteudo do PDF']), { filename: 'a.pdf' });
    const lido = await como(a, 'u1').get(`${BASE}/${criado.body.id}`);
    expect(lido.status).toBe(200);
    expect(lido.body).toMatchObject({ tipo: 'pdf', textoCompleto: 'Conteudo do PDF' });
    const lista = await como(a, 'u1').get(BASE);
    expect(lista.body).toHaveLength(1);
    expect(lista.body[0]).toMatchObject({ id: criado.body.id, tipo: 'pdf' });
  });

  it('MAT-02: aceita um PDF de exatamente 30 páginas', async () => {
    const a = montar();
    const pdf = montarPdf(Array.from({ length: LIMITE_DE_PAGINAS_DO_PDF }, (_, i) => `Pagina ${i + 1}`));
    const res = await enviar(a, 'u1').attach('arquivo', pdf, { filename: 'trinta.pdf' });
    expect(res.status).toBe(201);
    expect(res.body.paginas).toBe(LIMITE_DE_PAGINAS_DO_PDF);
  });

  it('MAT-02: sem título usa o nome do arquivo sem extensão (aceita acentos)', async () => {
    const a = montar();
    const res = await enviar(a, 'u1').attach('arquivo', montarPdf(['Oi']), { filename: 'Resumo de Cálculo 1.pdf' });
    expect(res.status).toBe(201);
    expect(res.body.titulo).toBe('Resumo de Cálculo 1');
  });

  it('MAT-02: sem título e com nome só de extensão usa "PDF de DD/MM/AAAA"', async () => {
    const a = montar();
    const res = await enviar(a, 'u1').attach('arquivo', montarPdf(['Oi']), { filename: '.pdf' });
    expect(res.status).toBe(201);
    expect(res.body.titulo).toMatch(/^PDF de \d{2}\/\d{2}\/\d{4}$/);
  });

  it('MAT-02: vincula a matéria da própria pessoa', async () => {
    const a = montar();
    const materia = await banco.prisma.subject.create({ data: { userId: 'u1', nome: 'Redes', cor: '#112233' } });
    const res = await enviar(a, 'u1')
      .field('subjectId', materia.id)
      .attach('arquivo', montarPdf(['Oi']), { filename: 'a.pdf' });
    expect(res.status).toBe(201);
    expect(res.body.subjectId).toBe(materia.id);
  });

  it('MAT-12: divide o texto extraído em trechos gravados com o material', async () => {
    const a = montar();
    // Cada página tem uma linha longa; juntas passam do tamanho de um trecho.
    const linha = 'Frase de exemplo sobre bancos de dados relacionais e normalizacao. '.repeat(20).trim();
    const res = await enviar(a, 'u1').attach('arquivo', montarPdf([linha, linha, linha]), { filename: 'longo.pdf' });
    expect(res.status).toBe(201);
    const trechos = await banco.prisma.materialChunk.findMany({
      where: { materialId: res.body.id },
      orderBy: { ordem: 'asc' },
    });
    expect(trechos.length).toBeGreaterThan(1);
    expect(trechos.every((t) => t.userId === 'u1' && t.texto.length <= TAMANHO_DO_TRECHO)).toBe(true);
    expect(trechos.map((t) => t.ordem)).toEqual(trechos.map((_, i) => i));
  });

  it('MPD-04: o texto extraído é gravado como texto puro: HTML fica literal e não sobra caractere NUL', async () => {
    const a = montar();
    const res = await enviar(a, 'u1').attach('arquivo', montarPdf(['<script>alert(1)</script> a\u0000b']), {
      filename: 'a.pdf',
    });
    expect(res.status).toBe(201);
    const salvo = await banco.prisma.material.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(salvo.textoCompleto).toBe('<script>alert(1)</script> a b');
    expect(salvo.textoCompleto).not.toContain('\u0000');
  });

  it('MPD-05: o arquivo não é guardado: o material só tem o texto e o nome informado', async () => {
    const a = montar();
    const res = await enviar(a, 'u1').attach('arquivo', montarPdf(['Oi']), { filename: 'a.pdf' });
    const salvo = (await banco.prisma.material.findUniqueOrThrow({ where: { id: res.body.id } })) as Record<
      string,
      unknown
    >;
    const colunasBinarias = Object.values(salvo).filter((v) => Buffer.isBuffer(v) || v instanceof Uint8Array);
    expect(colunasBinarias).toHaveLength(0);
  });
});

describe('POST /materials/pdf: recusas sem salvar nada', () => {
  it('MPD-01: sem sessão responde 401 sem ler o arquivo', async () => {
    const a = montar();
    const res = await request(a)
      .post(`${BASE}/pdf`)
      .attach('arquivo', montarPdf(['x']), { filename: 'a.pdf' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    await nadaSalvo();
  });

  it('MAT-03: texto renomeado para .pdf responde 415 UNSUPPORTED_FILE_TYPE (conferido pela assinatura)', async () => {
    const a = montar();
    const res = await enviar(a, 'u1').attach('arquivo', Buffer.from('olá, eu não sou um PDF'), {
      filename: 'a.pdf',
      contentType: 'application/pdf',
    });
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');
    await nadaSalvo();
  });

  it('MAT-03: áudio não é aceito nesta rota (415)', async () => {
    const a = montar();
    const ogg = Buffer.concat([Buffer.from('OggS\x00\x02', 'latin1'), Buffer.alloc(64, 0x20)]);
    const res = await enviar(a, 'u1').attach('arquivo', ogg, { filename: 'a.pdf' });
    expect(res.status).toBe(415);
    await nadaSalvo();
  });

  it('MAT-03: arquivo acima de 5 MB responde 413 FILE_TOO_LARGE', async () => {
    const a = montar();
    const grande = Buffer.concat([montarPdf(['x']), Buffer.alloc(LIMITE_DO_PDF_BYTES, 0x20)]);
    const res = await enviar(a, 'u1').attach('arquivo', grande, { filename: 'grande.pdf' });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
    await nadaSalvo();
  });

  it('MAT-03: mais de 30 páginas responde 413 FILE_TOO_LARGE e a mensagem diz o limite', async () => {
    const a = montar();
    const pdf = montarPdf(Array.from({ length: LIMITE_DE_PAGINAS_DO_PDF + 1 }, (_, i) => `Pagina ${i + 1}`));
    const res = await enviar(a, 'u1').attach('arquivo', pdf, { filename: 'muitas.pdf' });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
    expect(res.body.error.message).toContain(String(LIMITE_DE_PAGINAS_DO_PDF));
    await nadaSalvo();
  });

  it('MAT-03: PDF sem texto selecionável responde 400 NO_EXTRACTABLE_TEXT', async () => {
    const a = montar();
    const res = await enviar(a, 'u1').attach('arquivo', montarPdf([null, null]), { filename: 'scan.pdf' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('NO_EXTRACTABLE_TEXT');
    await nadaSalvo();
  });

  it('MAT-03: arquivo que começa com %PDF- mas está corrompido responde 400 INVALID_PDF sem detalhes internos', async () => {
    const a = montar();
    const res = await enviar(a, 'u1').attach('arquivo', Buffer.from('%PDF-1.4\nlixo qualquer'), {
      filename: 'quebrado.pdf',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_PDF');
    expect(Object.keys(res.body.error).sort()).toEqual(['code', 'message']);
    expect(res.body.error.message).not.toMatch(/pdf\.js|stack|at /i);
    await nadaSalvo();
  });

  it('MPD-02: sem o campo arquivo responde 400 VALIDATION_ERROR', async () => {
    const a = montar();
    const res = await enviar(a, 'u1').field('titulo', 'Sem arquivo');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('MPD-02: título com mais de 200 caracteres responde 400 VALIDATION_ERROR sem salvar', async () => {
    const a = montar();
    const res = await enviar(a, 'u1')
      .field('titulo', 'a'.repeat(201))
      .attach('arquivo', montarPdf(['x']), { filename: 'a.pdf' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    await nadaSalvo();
  });

  it('MAT-08: subjectId de matéria de outra pessoa responde 404 e não salva nada', async () => {
    const a = montar();
    const materia = await banco.prisma.subject.create({ data: { userId: 'u1', nome: 'Redes', cor: '#112233' } });
    const res = await enviar(a, 'u2')
      .field('subjectId', materia.id)
      .attach('arquivo', montarPdf(['x']), { filename: 'a.pdf' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    await nadaSalvo();
  });

  it('MPD-06: ignora userId enviado no formulário: o dono vem da sessão', async () => {
    const a = montar();
    const res = await enviar(a, 'u1')
      .field('userId', 'u2')
      .attach('arquivo', montarPdf(['Oi']), { filename: 'a.pdf' });
    expect(res.status).toBe(201);
    const salvo = await banco.prisma.material.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(salvo.userId).toBe('u1');
    expect((await como(a, 'u2').get(BASE)).body).toEqual([]);
  });

  it('MAT-08: o PDF de u1 não aparece nem abre para u2', async () => {
    const a = montar();
    const criado = await enviar(a, 'u1').attach('arquivo', montarPdf(['Segredo']), { filename: 'a.pdf' });
    expect((await como(a, 'u2').get(`${BASE}/${criado.body.id}`)).status).toBe(404);
    expect((await como(a, 'u2').get(BASE)).body).toEqual([]);
  });

  it('MPD-03: se a gravação dos trechos falhar, o material não fica salvo (tudo ou nada)', async () => {
    const a = montar();
    const original = banco.prisma.$transaction.bind(banco.prisma) as PrismaClient['$transaction'];
    vi.spyOn(banco.prisma, '$transaction').mockImplementation(((fn: (tx: unknown) => Promise<unknown>) =>
      original((tx: unknown) =>
        fn(
          new Proxy(tx as object, {
            get: (alvo, prop, receptor) =>
              prop === 'materialChunk'
                ? {
                    createMany: async () => {
                      throw new Error('falha simulada nos trechos');
                    },
                  }
                : Reflect.get(alvo, prop, receptor),
          }),
        ),
      )) as never);

    const res = await enviar(a, 'u1').attach('arquivo', montarPdf(['Texto da apostila.']), { filename: 'a.pdf' });
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('falha simulada');
    vi.restoreAllMocks();
    await nadaSalvo();
  });
});
