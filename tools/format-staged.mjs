// Pre-commit: confere o Prettier só nos arquivos que entram no commit (os antigos ficam como estão
// até alguém mexer neles). Uso: `node tools/format-staged.mjs` (sem argumentos).
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const EXTENSOES = /\.(ts|tsx|js|mjs|cjs|json|css)$/;

/** Filtra os caminhos que o Prettier cuida (ignora o resto, como .md e o lockfile). */
export function selecionarArquivos(caminhos) {
  return caminhos.filter((caminho) => EXTENSOES.test(caminho) && !caminho.endsWith('package-lock.json'));
}

function arquivosEmStage() {
  const saida = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'], {
    encoding: 'utf8',
  });
  return saida.split('\0').filter(Boolean);
}

// Só roda como script (o teste importa este arquivo apenas para usar selecionarArquivos).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // Num commit de merge entram arquivos de outros commits (do Git, não desta pessoa): não há o que formatar aqui.
  const emMerge = spawnSync('git', ['rev-parse', '-q', '--verify', 'MERGE_HEAD'], { stdio: 'ignore' }).status === 0;
  const arquivos = emMerge ? [] : selecionarArquivos(arquivosEmStage());
  if (arquivos.length > 0) {
    // Chama o binário do Prettier direto com o Node, sem shell: funciona igual no Windows, no Linux e no CI.
    const prettier = createRequire(import.meta.url).resolve('prettier/bin/prettier.cjs');
    const resultado = spawnSync(process.execPath, [prettier, '--check', '--ignore-unknown', ...arquivos], {
      stdio: 'inherit',
    });
    if (resultado.status !== 0) {
      process.stderr.write(
        '\nArquivos sem formatação do Prettier. Rode `npm run format` e adicione-os de novo (git add).\n',
      );
      process.exit(1);
    }
  }
}
