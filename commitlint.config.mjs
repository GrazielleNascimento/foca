// Regra determinística de commits (AGENTS.md): `<emoji> tipo(escopo): descrição`.
// Roda no hook commit-msg do Husky (e nos testes em tools/commitlint.test.mjs).
// Não herda de nenhum preset: todas as regras estão listadas aqui.

/** Tipos permitidos e os emojis de cada um (caractere ou código), como no AGENTS.md. */
export const TIPOS = {
  feat: { emojis: ['✨', '💄'], codigos: [':sparkles:', ':lipstick:'] },
  fix: { emojis: ['🐛'], codigos: [':bug:'] },
  docs: { emojis: ['📚', '💡'], codigos: [':books:', ':bulb:'] },
  test: { emojis: ['🧪', '✅', '🤡'], codigos: [':test_tube:', ':white_check_mark:', ':clown_face:'] },
  build: { emojis: ['📦', '➕', '➖'], codigos: [':package:', ':heavy_plus_sign:', ':heavy_minus_sign:'] },
  perf: { emojis: ['⚡'], codigos: [':zap:'] },
  style: { emojis: ['👌'], codigos: [':ok_hand:'] },
  refactor: { emojis: ['♻️'], codigos: [':recycle:'] },
  chore: { emojis: ['🔧', '🙈', '🚚'], codigos: [':wrench:', ':see_no_evil:', ':truck:'] },
  ci: { emojis: ['🧱'], codigos: [':bricks:'] },
  raw: { emojis: ['🗃️'], codigos: [':card_file_box:'] },
  cleanup: { emojis: ['🧹'], codigos: [':broom:'] },
  remove: { emojis: ['🗑️'], codigos: [':wastebasket:'] },
  init: { emojis: ['🎉'], codigos: [':tada:'] },
  revert: { emojis: ['💥'], codigos: [':boom:'] },
  security: { emojis: ['🔒'], codigos: [':lock:'] },
};

/** <emoji> tipo(escopo)!: descrição */
export const CABECALHO = /^(\S+) (\w+)(?:\(([^)]*)\))?(!)?: (.+)$/u;
export const EXEMPLO = '✨ feat(tasks): add task creation endpoint';

// O seletor de variação (U+FE0F) é opcional em alguns emojis (♻️, 🗃️, 🗑️).
const semVariacao = (texto) => texto.replaceAll('️', '');

export function emojiCombinaComTipo(emoji, tipo) {
  const regra = TIPOS[tipo];
  if (!regra) return false;
  const e = semVariacao(emoji);
  return regra.codigos.includes(e) || regra.emojis.some((permitido) => semVariacao(permitido) === e);
}

const plugin = {
  rules: {
    'formato-do-cabecalho': (parsed) => {
      const ok = CABECALHO.test(parsed.header ?? '');
      return [ok, `a primeira linha deve ser "<emoji> tipo(escopo): descrição", por exemplo "${EXEMPLO}"`];
    },
    'emoji-por-tipo': (parsed) => {
      const partes = CABECALHO.exec(parsed.header ?? '');
      if (!partes) return [true]; // o formato é cobrado por outra regra
      const [, emoji, tipo] = partes;
      if (!TIPOS[tipo]) return [true]; // o tipo é cobrado por type-enum
      const aceitos = [...TIPOS[tipo].emojis, ...TIPOS[tipo].codigos].join(' ');
      return [
        emojiCombinaComTipo(emoji, tipo),
        `o emoji "${emoji}" não combina com o tipo "${tipo}"; use um destes: ${aceitos}`,
      ];
    },
    'descricao-em-ingles': (parsed) => {
      const partes = CABECALHO.exec(parsed.header ?? '');
      if (!partes) return [true];
      return [!/[À-ÿ]/u.test(partes[5]), 'escreva a descrição em inglês (sem letras acentuadas)'];
    },
  },
};

export default {
  plugins: [plugin],
  parserPreset: {
    parserOpts: {
      headerPattern: CABECALHO,
      headerCorrespondence: ['emoji', 'type', 'scope', 'breaking', 'subject'],
    },
  },
  rules: {
    'formato-do-cabecalho': [2, 'always'],
    'emoji-por-tipo': [2, 'always'],
    'descricao-em-ingles': [2, 'always'],
    'type-enum': [2, 'always', Object.keys(TIPOS)],
    'scope-case': [2, 'always', 'lower-case'],
    'subject-full-stop': [2, 'never', '.'],
    'header-max-length': [2, 'always', 72],
    'body-leading-blank': [2, 'always'],
    'footer-leading-blank': [2, 'always'],
  },
};
