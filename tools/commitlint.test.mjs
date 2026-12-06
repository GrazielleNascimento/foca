import load from '@commitlint/load';
import lint from '@commitlint/lint';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { emojiCombinaComTipo } from '../commitlint.config.mjs';
import { selecionarArquivos } from './format-staged.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const config = await load({}, { cwd: RAIZ, file: 'commitlint.config.mjs' });

/** Aplica a mesma configuração do hook commit-msg, em memória (o hook real usa a CLI com este arquivo). */
async function verificar(mensagem) {
  const r = await lint(mensagem, config.rules, {
    parserOpts: config.parserPreset?.parserOpts,
    plugins: config.plugins,
  });
  return { aceita: r.valid, saida: r.errors.map((e) => e.message).join('; ') };
}

const aceita = async (mensagem) => {
  const { aceita: ok, saida } = await verificar(mensagem);
  assert.equal(ok, true, `deveria aceitar: ${JSON.stringify(mensagem)} (${saida})`);
};
const recusa = async (mensagem, trecho) => {
  const { aceita: ok, saida } = await verificar(mensagem);
  assert.equal(ok, false, `deveria recusar: ${JSON.stringify(mensagem)}`);
  if (trecho) assert.match(saida, trecho);
};

describe('commit-msg: mensagens válidas', () => {
  it('HAR-01: aceita <emoji> tipo(escopo): descrição', async () => {
    await aceita('✨ feat(tasks): add task creation endpoint');
    await aceita('🐛 fix(timer): reset focus timer on pause');
    await aceita('📦 build(api): add prisma 7');
  });

  it('HAR-01: aceita sem escopo, com corpo e rodapé', async () => {
    await aceita('🔧 chore: add root eslint config');
    await aceita('✨ feat(api): add health route\n\nExplains why the route is public.\n\nRefs #133');
  });

  it('HAR-04: aceita o emoji como código', async () => {
    await aceita(':sparkles: feat(tasks): add task creation endpoint');
    await aceita(':bug: fix: reset timer');
  });

  it('HAR-04: aceita emojis com e sem o seletor de variação (♻️)', async () => {
    await aceita('♻️ refactor(api): extract service');
    await aceita('♻ refactor(api): extract service');
    await aceita('🗑️ remove: delete old script');
  });

  it('HAR-07: aceita ! antes dos dois pontos para mudança que quebra compatibilidade', async () => {
    await aceita('✨ feat(api)!: drop the legacy route');
  });

  it('HAR-08: não cobra o formato de commits de merge do Git', async () => {
    await aceita("Merge branch 'main' into feature/ANI-03-commitlint");
  });

  it('HAR-02: aceita todos os tipos da lista com o emoji certo', async () => {
    const pares = [
      ['✨', 'feat'],
      ['💄', 'feat'],
      ['🐛', 'fix'],
      ['📚', 'docs'],
      ['💡', 'docs'],
      ['🧪', 'test'],
      ['✅', 'test'],
      ['🤡', 'test'],
      ['📦', 'build'],
      ['➕', 'build'],
      ['➖', 'build'],
      ['⚡', 'perf'],
      ['👌', 'style'],
      ['♻️', 'refactor'],
      ['🔧', 'chore'],
      ['🙈', 'chore'],
      ['🚚', 'chore'],
      ['🧱', 'ci'],
      ['🗃️', 'raw'],
      ['🧹', 'cleanup'],
      ['🗑️', 'remove'],
      ['🎉', 'init'],
      ['💥', 'revert'],
      ['🔒', 'security'],
    ];
    for (const [emoji, tipo] of pares) await aceita(`${emoji} ${tipo}: do the thing`);
  });
});

describe('commit-msg: mensagens inválidas', () => {
  it('HAR-02: recusa mensagem sem o formato (sem emoji nem tipo)', async () => {
    await recusa('add task creation endpoint', /primeira linha/);
    await recusa('update stuff');
  });

  it('HAR-02: recusa tipo sem emoji', async () => {
    await recusa('feat(tasks): add task creation endpoint', /primeira linha/);
  });

  it('HAR-02: recusa tipo fora da lista', async () => {
    await recusa('✨ feature: add thing', /type must be one of/);
    await recusa('✨ hotfix(api): add thing', /type must be one of/);
  });

  it('HAR-02: recusa descrição vazia', async () => {
    await recusa('✨ feat(tasks):', /primeira linha/);
    await recusa('✨ feat(tasks): ', /primeira linha/);
  });

  it('HAR-03: recusa emoji que não combina com o tipo', async () => {
    await recusa('🐛 feat(tasks): add endpoint', /não combina/);
    await recusa('✨ fix(timer): reset timer', /não combina/);
    await recusa('👷 ci: skip steps', /não combina/);
  });

  it('HAR-05: recusa primeira linha com mais de 72 caracteres', async () => {
    await recusa(`✨ feat(tasks): ${'a very long description '.repeat(4)}`, /header must not be longer than 72/);
  });

  it('HAR-06: recusa descrição em português (letras acentuadas)', async () => {
    await recusa('✨ feat(tasks): adicionar criação de tarefa', /inglês/);
  });

  it('HAR-02: recusa ponto final, escopo em maiúsculas e corpo sem linha em branco', async () => {
    await recusa('✨ feat(tasks): add endpoint.', /full stop/);
    await recusa('✨ feat(Tasks): add endpoint', /scope must be lower-case/);
    await recusa('✨ feat(tasks): add endpoint\nbody right after the header', /blank line/);
  });
});

describe('emoji por tipo (função pura)', () => {
  it('HAR-03: confere o par emoji e tipo', async () => {
    assert.equal(emojiCombinaComTipo('✨', 'feat'), true);
    assert.equal(emojiCombinaComTipo(':sparkles:', 'feat'), true);
    assert.equal(emojiCombinaComTipo('🐛', 'feat'), false);
    assert.equal(emojiCombinaComTipo('✨', 'inexistente'), false);
  });
});

describe('pre-commit: seleção de arquivos para o Prettier', () => {
  it('HAR-10: só confere código e configuração, e ignora texto e o lockfile', async () => {
    const entrada = [
      'apps/api/src/app.ts',
      'apps/web/src/main.tsx',
      'eslint.config.mjs',
      'apps/web/src/index.css',
      'package.json',
      'package-lock.json',
      'docs/arquitetura.md',
      'specs/tarefas.md',
      'apps/api/prisma/schema.prisma',
    ];
    assert.deepEqual(selecionarArquivos(entrada), [
      'apps/api/src/app.ts',
      'apps/web/src/main.tsx',
      'eslint.config.mjs',
      'apps/web/src/index.css',
      'package.json',
    ]);
  });
});
