import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import type { PrismaClient } from '../../lib/prisma.js';
import { buildTestApp, como, request } from '../../test/helpers.js';
import { TAMANHO_DO_TRECHO } from './trechos.js';

const BASE = '/api/v1/materials';

let banco: BancoDeTeste;
let app: ReturnType<typeof buildTestApp>['app'];

beforeAll(async () => {
  banco = await criarBancoDeTeste();
  app = buildTestApp({}, banco.prisma).app;
}, 60_000);

beforeEach(async () => {
  await banco.limpar();
});

afterAll(async () => {
  await banco.fechar();
});

/** Texto com exatamente `n` caracteres, sem espaço nas pontas (o servidor apara antes de contar). */
const textoCom = (n: number) => 'lorem ipsum '.repeat(Math.ceil(n / 12)).slice(0, n);

const enviarTexto = (userId: string, corpo: Record<string, unknown>) =>
  como(app, userId).post(`${BASE}/text`).send(corpo);

const criarMaterial = async (userId: string, texto = 'Conteúdo da aula.', titulo = 'Aula') =>
  (await enviarTexto(userId, { titulo, texto })).body as { id: string };

const contarTrechos = (materialId: string) => banco.prisma.materialChunk.count({ where: { materialId } });

describe('materiais: autenticação e dono', () => {
  it('MMT-01: sem sessão, as quatro rotas respondem 401 UNAUTHORIZED', async () => {
    const id = '0b0e0f6e-3b7c-4f0a-9d0a-111111111111';
    const respostas = await Promise.all([
      request(app).post(`${BASE}/text`).send({ titulo: 'T', texto: 'x' }),
      request(app).get(BASE),
      request(app).get(`${BASE}/${id}`),
      request(app).delete(`${BASE}/${id}`),
    ]);
    for (const res of respostas) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('MMT-07: userId enviado no corpo é ignorado; o dono vem da sessão', async () => {
    const res = await como(app, 'u1')
      .post(`${BASE}/text`)
      .send({ titulo: 'Redes', texto: 'Conteúdo da aula.', userId: 'u-falso' });
    expect(res.status).toBe(201);

    const doFalso = await banco.prisma.material.count({ where: { userId: 'u-falso' } });
    const doU1 = await banco.prisma.material.count({ where: { userId: 'u1' } });
    expect(doFalso).toBe(0);
    expect(doU1).toBe(1);
    const trechos = await banco.prisma.materialChunk.findMany({ where: { materialId: res.body.id } });
    expect(trechos.every((t) => t.userId === 'u1')).toBe(true);
  });
});

describe('materiais: criação (MAT-01)', () => {
  it('MAT-01: texto de exatamente 20.000 caracteres é aceito e fica vinculado a quem enviou', async () => {
    const res = await enviarTexto('u1', { titulo: 'Apostila', texto: textoCom(20_000) });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ tipo: 'texto', titulo: 'Apostila', subjectId: null, caracteres: 20_000 });
    expect(res.body).not.toHaveProperty('userId');
    expect(res.body).not.toHaveProperty('textoCompleto');
    expect(res.body.criadoEm).toMatch(/Z$/);

    const salvo = await banco.prisma.material.findUnique({ where: { id: res.body.id } });
    expect(salvo?.userId).toBe('u1');
    expect(salvo?.tipo).toBe('texto');
    expect(salvo?.textoCompleto).toHaveLength(20_000);
  });

  it('MAT-01: texto de 20.001 caracteres responde 400 no formato padrão e não cria nada', async () => {
    const res = await enviarTexto('u1', { titulo: 'Grande', texto: textoCom(20_001) });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'VALIDATION_ERROR', message: 'Dados inválidos: texto.' } });
    expect(await banco.prisma.material.count()).toBe(0);
    expect(await banco.prisma.materialChunk.count()).toBe(0);
  });

  it.each([
    ['texto vazio', { titulo: 'T', texto: '' }, 'Dados inválidos: texto.'],
    ['texto só com espaços e quebras de linha', { titulo: 'T', texto: '  \n\t  ' }, 'Dados inválidos: texto.'],
    ['texto ausente', { titulo: 'T' }, 'Dados inválidos: texto.'],
    ['texto que não é string', { titulo: 'T', texto: 123 }, 'Dados inválidos: texto.'],
    ['título vazio (MMT-02)', { titulo: '   ', texto: 'abc' }, 'Dados inválidos: titulo.'],
    ['título acima de 200 caracteres (MMT-02)', { titulo: 'a'.repeat(201), texto: 'abc' }, 'Dados inválidos: titulo.'],
    ['subjectId que não é UUID', { titulo: 'T', texto: 'abc', subjectId: 'abc' }, 'Dados inválidos: subjectId.'],
  ])('MAT-01: %s responde 400 com o nome do campo e não cria nada', async (_caso, corpo, mensagem) => {
    const res = await enviarTexto('u1', corpo);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'VALIDATION_ERROR', message: mensagem } });
    expect(await banco.prisma.material.count()).toBe(0);
  });

  it('MAT-01: a resposta de erro não repete o texto enviado', async () => {
    const res = await enviarTexto('u1', { titulo: '', texto: 'conteudo-secreto-123' });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain('conteudo-secreto-123');
  });

  it('MAT-01: espaços nas pontas do texto e do título são aparados antes de salvar e de contar', async () => {
    const res = await enviarTexto('u1', { titulo: '  Redes  ', texto: '  abc  ' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ titulo: 'Redes', caracteres: 3 });
  });
});

describe('materiais: leitura e lista (MMT-03, MMT-04, MMT-06)', () => {
  it('MMT-03: a lista traz só os resumos do usuário, do mais recente para o mais antigo, sem o texto', async () => {
    const a = await criarMaterial('u1', 'primeiro', 'A');
    const b = await criarMaterial('u1', 'segundo', 'B');
    await banco.prisma.material.update({ where: { id: a.id }, data: { criadoEm: new Date('2026-01-01T00:00:00Z') } });
    await banco.prisma.material.update({ where: { id: b.id }, data: { criadoEm: new Date('2026-02-01T00:00:00Z') } });

    const res = await como(app, 'u1').get(BASE);
    expect(res.status).toBe(200);
    expect(res.body.map((m: { id: string }) => m.id)).toEqual([b.id, a.id]);
    expect(Object.keys(res.body[0]).sort()).toEqual(['criadoEm', 'id', 'subjectId', 'tipo', 'titulo']);
  });

  it('MMT-04: GET /materials/:id devolve o material com caracteres e textoCompleto', async () => {
    const { id } = await criarMaterial('u1', 'Texto completo da aula.', 'Aula 1');
    const res = await como(app, 'u1').get(`${BASE}/${id}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id,
      tipo: 'texto',
      titulo: 'Aula 1',
      subjectId: null,
      caracteres: 23,
      textoCompleto: 'Texto completo da aula.',
    });
    expect(res.body).not.toHaveProperty('userId');
  });

  it.each(['get', 'delete'] as const)('MMT-06: %s com id que não é UUID responde 400', async (metodo) => {
    const res = await como(app, 'u1')[metodo](`${BASE}/nao-e-uuid`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('materiais: autorização (MAT-08)', () => {
  it('MAT-08: GET do material de outro usuário responde 404 no formato padrão', async () => {
    const { id } = await criarMaterial('u1', 'segredo do u1');
    const res = await como(app, 'u2').get(`${BASE}/${id}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Material não encontrado.' } });
    expect(JSON.stringify(res.body)).not.toContain('segredo');
  });

  it('MAT-08: GET de material inexistente responde igual ao de outro usuário', async () => {
    const dele = await como(app, 'u2').get(`${BASE}/0b0e0f6e-3b7c-4f0a-9d0a-222222222222`);
    const { id } = await criarMaterial('u1');
    const alheio = await como(app, 'u2').get(`${BASE}/${id}`);
    expect(dele.status).toBe(404);
    expect(dele.body).toEqual(alheio.body);
  });

  it('MAT-08: DELETE do material de outro usuário responde 404 e o material e os trechos continuam do dono', async () => {
    const { id } = await criarMaterial('u1', textoCom(4000));
    const trechosAntes = await contarTrechos(id);
    expect(trechosAntes).toBeGreaterThan(1);

    const res = await como(app, 'u2').delete(`${BASE}/${id}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Material não encontrado.' } });

    const doDono = await como(app, 'u1').get(`${BASE}/${id}`);
    expect(doDono.status).toBe(200);
    expect(await contarTrechos(id)).toBe(trechosAntes);
  });

  it('MAT-08: a lista de cada pessoa mostra só os próprios materiais', async () => {
    const m1 = await criarMaterial('u1', 'do u1', 'U1');
    const m2 = await criarMaterial('u2', 'do u2', 'U2');

    const lista1 = await como(app, 'u1').get(BASE);
    const lista2 = await como(app, 'u2').get(BASE);
    expect(lista1.body.map((m: { id: string }) => m.id)).toEqual([m1.id]);
    expect(lista2.body.map((m: { id: string }) => m.id)).toEqual([m2.id]);
    expect((await como(app, 'u3').get(BASE)).body).toEqual([]);
  });

  it('MAT-08 (MMT-09): subjectId de matéria de outro usuário responde 404 e não cria material nem trechos', async () => {
    const materia = await como(app, 'u1').post('/api/v1/subjects').send({ nome: 'Redes', cor: '#0EA5E9' });
    expect(materia.status).toBe(201);

    const res = await enviarTexto('u2', { titulo: 'T', texto: 'abc', subjectId: materia.body.id });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Matéria não encontrada.' } });
    expect(await banco.prisma.material.count()).toBe(0);
    expect(await banco.prisma.materialChunk.count()).toBe(0);
  });

  it('MAT-08 (MMT-09): subjectId inexistente também responde 404', async () => {
    const res = await enviarTexto('u1', {
      titulo: 'T',
      texto: 'abc',
      subjectId: '0b0e0f6e-3b7c-4f0a-9d0a-333333333333',
    });
    expect(res.status).toBe(404);
    expect(await banco.prisma.material.count()).toBe(0);
  });

  it('MAT-08 (MMT-09): subjectId de matéria do próprio usuário é aceito e aparece no material', async () => {
    const materia = await como(app, 'u1').post('/api/v1/subjects').send({ nome: 'Redes', cor: '#0EA5E9' });
    const res = await enviarTexto('u1', { titulo: 'T', texto: 'abc', subjectId: materia.body.id });
    expect(res.status).toBe(201);
    expect(res.body.subjectId).toBe(materia.body.id);
  });
});

describe('materiais: trechos (MAT-12)', () => {
  it('MAT-12: o POST cria os trechos em ordem, nenhum acima de 1.500 caracteres, e eles do usuário', async () => {
    const { id } = await criarMaterial('u1', textoCom(4000));
    const trechos = await banco.prisma.materialChunk.findMany({ where: { materialId: id }, orderBy: { ordem: 'asc' } });

    expect(trechos.length).toBeGreaterThanOrEqual(3);
    expect(trechos.map((t) => t.ordem)).toEqual(trechos.map((_, i) => i));
    for (const t of trechos) {
      expect(t.texto.length).toBeGreaterThan(0);
      expect(t.texto.length).toBeLessThanOrEqual(TAMANHO_DO_TRECHO);
      expect(t.userId).toBe('u1');
    }
    // Nenhuma palavra se perdeu na divisão.
    const palavras = (x: string) => x.split(/\s+/).filter(Boolean);
    expect(palavras(trechos.map((t) => t.texto).join(' '))).toEqual(palavras(textoCom(4000)));
  });

  it('MAT-12: texto curto gera um único trecho', async () => {
    const { id } = await criarMaterial('u1', 'Só uma frase.');
    expect(await contarTrechos(id)).toBe(1);
  });

  it('MAT-12: o banco preenche a coluna tsv sozinha e a busca em português acha o material', async () => {
    const { id } = await criarMaterial(
      'u1',
      'A normalização reduz a redundância nos bancos de dados relacionais.',
      'Banco de dados',
    );
    const outro = await criarMaterial('u1', 'Roteamento e camadas de rede.', 'Redes');

    const preenchidos = await banco.prisma.$queryRaw<{ total: bigint }[]>`
      select count(*) as total from "MaterialChunk" where "materialId" = ${id} and tsv is not null`;
    expect(Number(preenchidos[0]!.total)).toBe(await contarTrechos(id));

    // "normalizar" não aparece no texto: só acha porque o tsv usa o dicionário português (radical).
    const achados = await banco.prisma.$queryRaw<{ materialId: string }[]>`
      select "materialId" from "MaterialChunk"
      where "userId" = ${'u1'} and tsv @@ websearch_to_tsquery('portuguese', ${'normalizar'})`;
    expect(achados.map((a) => a.materialId)).toEqual([id]);
    expect(achados.map((a) => a.materialId)).not.toContain(outro.id);
  });

  it('MAT-12: o DELETE do dono responde 204, apaga o material e deixa zero trechos', async () => {
    const { id } = await criarMaterial('u1', textoCom(4000));
    const outro = await criarMaterial('u1', textoCom(3100), 'Outro');
    expect(await contarTrechos(id)).toBeGreaterThan(1);
    const trechosDoOutro = await contarTrechos(outro.id);

    const res = await como(app, 'u1').delete(`${BASE}/${id}`);
    expect(res.status).toBe(204);
    expect(res.body).toEqual({});

    expect(await contarTrechos(id)).toBe(0);
    expect(await banco.prisma.material.count({ where: { id } })).toBe(0);
    expect((await como(app, 'u1').get(`${BASE}/${id}`)).status).toBe(404);
    // O material vizinho não é afetado.
    expect(await contarTrechos(outro.id)).toBe(trechosDoOutro);
  });

  it('MAT-12: apagar duas vezes responde 404 na segunda', async () => {
    const { id } = await criarMaterial('u1');
    expect((await como(app, 'u1').delete(`${BASE}/${id}`)).status).toBe(204);
    expect((await como(app, 'u1').delete(`${BASE}/${id}`)).status).toBe(404);
  });
});

describe('materiais: tudo ou nada (MMT-08)', () => {
  /** Quantos materiais existiam DENTRO da transação quando a gravação dos trechos falhou. */
  let materiaisVistosNaFalha: number | undefined;

  /** Cliente que deixa o material ser criado dentro da transação, mas faz a gravação dos trechos falhar. */
  function clienteComFalhaNosTrechos(): PrismaClient {
    const comFalha = (tx: PrismaClient) =>
      new Proxy(tx, {
        get: (alvo, prop) =>
          prop === 'materialChunk'
            ? {
                createMany: async () => {
                  materiaisVistosNaFalha = await alvo.material.count();
                  throw new Error('falha simulada ao gravar os trechos');
                },
              }
            : Reflect.get(alvo, prop),
      });
    return new Proxy(banco.prisma, {
      get(alvo, prop) {
        if (prop === '$transaction') {
          return (funcao: (tx: PrismaClient) => Promise<unknown>) =>
            alvo.$transaction((tx) => funcao(comFalha(tx as unknown as PrismaClient)));
        }
        const valor = Reflect.get(alvo, prop);
        return typeof valor === 'function' ? valor.bind(alvo) : valor;
      },
    });
  }

  it('MMT-08: se a gravação dos trechos falhar, a resposta é 500 genérico e nenhum material fica salvo', async () => {
    materiaisVistosNaFalha = undefined;
    const { app: appComFalha } = buildTestApp({}, clienteComFalhaNosTrechos());
    const res = await como(appComFalha, 'u1')
      .post(`${BASE}/text`)
      .send({ titulo: 'T', texto: textoCom(4000) });

    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('falha simulada');
    // O material já existia dentro da transação quando os trechos falharam; depois da falha, sumiu.
    expect(materiaisVistosNaFalha).toBe(1);
    expect(await banco.prisma.material.count()).toBe(0);
    expect(await banco.prisma.materialChunk.count()).toBe(0);
  });

  it('MMT-08: o mesmo app, sem a falha, grava material e trechos normalmente', async () => {
    const { id } = await criarMaterial('u1', textoCom(4000));
    expect(await banco.prisma.material.count({ where: { id } })).toBe(1);
    expect(await contarTrechos(id)).toBeGreaterThan(1);
  });
});
