import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MaterialsRepository } from '../../modules/materials/materials.repository.js';
import { MaterialsService } from '../../modules/materials/materials.service.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { buscarNosMateriais, LIMITE_DE_TRECHOS } from './buscar-nos-materiais.js';
import { ABRE_CONTEUDO, FECHA_CONTEUDO } from './conteudo-do-usuario.js';
import { executeTool, type Tool, type ToolContext } from './define-tool.js';
import { lerMaterial, TAMANHO_DA_PARTE } from './ler-material.js';
import { LIMITE_DE_MATERIAIS, listarMateriais } from './listar-materiais.js';

let banco: BancoDeTeste;
let service: MaterialsService;
let ctxU1: ToolContext;

beforeAll(async () => {
  banco = await criarBancoDeTeste();
  service = new MaterialsService(new MaterialsRepository(banco.prisma));
  ctxU1 = { userId: 'u1', services: { materials: service } };
}, 60_000);
beforeEach(() => banco.limpar());
afterAll(() => banco.fechar());

const semMarcas = (t: unknown) => String(t).replace(ABRE_CONTEUDO, '').replace(FECHA_CONTEUDO, '').trim();
const chamar = (tool: Tool, args: Record<string, unknown>, ctx = ctxU1) =>
  executeTool([tool], { name: tool.name, args }, ctx);

async function criar(userId: string, titulo: string, texto: string, extra: Record<string, unknown> = {}) {
  const material = await banco.prisma.material.create({
    data: { userId, tipo: 'texto', titulo, textoCompleto: texto, ...extra } as never,
    select: { id: true },
  });
  await banco.prisma.materialChunk.create({ data: { userId, materialId: material.id, ordem: 0, texto } });
  return material.id;
}

describe('listar_materiais', () => {
  it('CON-01: lista só os materiais da pessoa, com tamanho, e sem o texto completo', async () => {
    await criar('u1', 'Redes', 'abcdef');
    await criar('u2', 'Alheio', 'xyz');
    const r = await chamar(listarMateriais, {});
    if (!r.ok) throw new Error(r.error.message);
    const d = r.data as { total: number; materiais: Array<Record<string, unknown>> };
    expect(d.total).toBe(1);
    expect(semMarcas(d.materiais[0]!.titulo)).toBe('Redes');
    expect(d.materiais[0]!.caracteres).toBe(6);
    expect(JSON.stringify(d)).not.toContain('abcdef');
  });

  it('CON-01: filtra por tipo e por matéria e avisa quando passa do limite', async () => {
    const materia = await banco.prisma.subject.create({ data: { userId: 'u1', nome: 'Redes' }, select: { id: true } });
    await criar('u1', 'A', 'a', { subjectId: materia.id });
    await criar('u1', 'B', 'b', { tipo: 'audio' });
    const porMateria = await chamar(listarMateriais, { materia: 'redes' });
    expect((porMateria as { data: { total: number } }).data.total).toBe(1);
    const porTipo = await chamar(listarMateriais, { tipo: 'audio' });
    expect((porTipo as { data: { total: number } }).data.total).toBe(1);

    for (let i = 0; i < LIMITE_DE_MATERIAIS; i++) await criar('u1', `M${i}`, 'x');
    const todos = (await chamar(listarMateriais, {})) as { data: { materiais: unknown[]; aviso?: string } };
    expect(todos.data.materiais).toHaveLength(LIMITE_DE_MATERIAIS);
    expect(todos.data.aviso).toBeDefined();
  });

  it('CON-01: período invertido devolve VALIDATION_ERROR', async () => {
    const r = await chamar(listarMateriais, { de: '2026-12-10', ate: '2026-12-01' });
    expect(r.ok).toBe(false);
  });
});

describe('ler_material', () => {
  it('CON-01: devolve a parte pedida entre as marcas de conteúdo do usuário', async () => {
    const id = await criar('u1', 'Longo', 'a'.repeat(TAMANHO_DA_PARTE) + 'b'.repeat(10));
    const p1 = (await chamar(lerMaterial, { materialId: id })) as { data: Record<string, unknown> };
    expect(p1.data.totalDePartes).toBe(2);
    expect(semMarcas(p1.data.texto)).toBe('a'.repeat(TAMANHO_DA_PARTE));
    expect(String(p1.data.texto).startsWith(ABRE_CONTEUDO)).toBe(true);
    const p2 = (await chamar(lerMaterial, { materialId: id, parte: 2 })) as { data: Record<string, unknown> };
    expect(semMarcas(p2.data.texto)).toBe('b'.repeat(10));
  });

  it('CON-10: material de outra pessoa responde NOT_FOUND', async () => {
    const id = await criar('u2', 'Alheio', 'segredo');
    const r = await chamar(lerMaterial, { materialId: id });
    expect(r).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    expect(JSON.stringify(r)).not.toContain('segredo');
  });

  it('CON-01: parte inexistente devolve erro de validação', async () => {
    const id = await criar('u1', 'Curto', 'oi');
    expect(await chamar(lerMaterial, { materialId: id, parte: 3 })).toMatchObject({ ok: false });
  });

  it('CON-01: o schema não aceita userId nos argumentos', async () => {
    const id = await criar('u2', 'Alheio', 'segredo');
    const r = await chamar(lerMaterial, { materialId: id, userId: 'u2' });
    expect(r.ok).toBe(false);
  });
});

describe('buscar_nos_materiais', () => {
  it('CON-01: acha trechos relevantes com materialId e título, só da pessoa', async () => {
    const meu = await criar('u1', 'Banco de dados', 'Índices aceleram consultas em bancos de dados relacionais.');
    await criar('u1', 'Culinária', 'Receita de bolo de cenoura com cobertura.');
    await criar('u2', 'Alheio', 'Índices também aparecem aqui, mas são de outra pessoa.');
    const r = (await chamar(buscarNosMateriais, { consulta: 'índices' })) as {
      data: { trechos: Array<{ materialId: string; titulo: string }> };
    };
    expect(r.data.trechos).toHaveLength(1);
    expect(r.data.trechos[0]!.materialId).toBe(meu);
    expect(semMarcas(r.data.trechos[0]!.titulo)).toBe('Banco de dados');
  });

  it('CON-01: limita a 5 trechos e devolve lista vazia sem resultado', async () => {
    for (let i = 0; i < LIMITE_DE_TRECHOS + 2; i++) await criar('u1', `M${i}`, 'transistor transistor');
    const muitos = (await chamar(buscarNosMateriais, { consulta: 'transistor' })) as { data: { total: number } };
    expect(muitos.data.total).toBe(LIMITE_DE_TRECHOS);
    const nada = (await chamar(buscarNosMateriais, { consulta: 'inexistente' })) as { data: { trechos: unknown[] } };
    expect(nada.data.trechos).toEqual([]);
  });

  it('CON-10: materialId de outra pessoa responde NOT_FOUND', async () => {
    const id = await criar('u2', 'Alheio', 'transistor');
    expect(await chamar(buscarNosMateriais, { consulta: 'transistor', materialId: id })).toMatchObject({
      ok: false,
      error: { code: 'NOT_FOUND' },
    });
  });

  it('CON-01: consulta com aspas e operadores não quebra o SQL', async () => {
    await criar('u1', 'M', 'texto qualquer');
    const r = await chamar(buscarNosMateriais, { consulta: `'; drop table "Material"; -- "a & | !` });
    expect(r.ok).toBe(true);
    expect(await banco.prisma.material.count()).toBe(1);
  });
});
