// Auditoria de dependencias que bloqueia o CI (ANI-04, CI-03).
// Falha se houver aviso de gravidade alta ou critica que nao esteja em
// tools/audit-allowlist.json, ou se um item da lista passou da validade.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const GRAVIDADES_BLOQUEANTES = new Set(["high", "critical"]);

/** Junta os avisos do `npm audit --json` em uma lista sem repeticao. */
export function extrairAvisos(relatorio) {
  const avisos = new Map();
  for (const vuln of Object.values(relatorio.vulnerabilities ?? {})) {
    for (const via of vuln.via ?? []) {
      if (typeof via !== "object" || via === null || !via.url) continue;
      const id = via.url.split("/").pop();
      avisos.set(id, {
        id,
        pacote: via.name,
        gravidade: via.severity,
        titulo: via.title,
      });
    }
  }
  return [...avisos.values()];
}

/** Decide o que bloqueia. `hoje` e uma string AAAA-MM-DD. */
export function avaliar(avisos, lista, hoje) {
  const porId = new Map(lista.map((item) => [item.id, item]));
  const bloqueantes = avisos.filter((a) =>
    GRAVIDADES_BLOQUEANTES.has(a.gravidade),
  );
  const novos = bloqueantes.filter((a) => !porId.has(a.id));
  const vencidos = bloqueantes
    .filter((a) => porId.has(a.id) && porId.get(a.id).expira < hoje)
    .map((a) => porId.get(a.id));
  const tolerados = bloqueantes.filter(
    (a) => porId.has(a.id) && porId.get(a.id).expira >= hoje,
  );
  return {
    novos,
    vencidos,
    tolerados,
    ok: novos.length === 0 && vencidos.length === 0,
  };
}

function principal() {
  const raiz = fileURLToPath(new URL("..", import.meta.url));
  const lista = JSON.parse(
    readFileSync(new URL("./audit-allowlist.json", import.meta.url), "utf8"),
  ).itens;
  const args = ["audit", "--json", "-w", "apps/api", "-w", "apps/web"];
  // Dentro de `npm run`, npm_execpath aponta para o npm-cli.js e evita o shell no Windows.
  const execpath = process.env.npm_execpath;
  const [cmd, cmdArgs, shell] = execpath?.endsWith(".js")
    ? [process.execPath, [execpath, ...args], false]
    : [
        process.platform === "win32" ? "npm.cmd" : "npm",
        args,
        process.platform === "win32",
      ];
  const r = spawnSync(cmd, cmdArgs, {
    cwd: raiz,
    encoding: "utf8",
    shell,
    maxBuffer: 64 * 1024 * 1024,
  });
  let relatorio;
  try {
    relatorio = JSON.parse(r.stdout);
  } catch {
    console.error("Nao consegui ler a saida do npm audit (sem rede?).");
    console.error(r.stderr);
    process.exit(2);
  }
  if (relatorio.error) {
    console.error(
      `npm audit falhou: ${relatorio.error.summary ?? relatorio.error.code}`,
    );
    process.exit(2);
  }
  const hoje = new Date().toISOString().slice(0, 10);
  const { novos, vencidos, tolerados, ok } = avaliar(
    extrairAvisos(relatorio),
    lista,
    hoje,
  );
  for (const a of tolerados)
    console.log(`tolerado  ${a.gravidade.padEnd(8)} ${a.id} (${a.pacote})`);
  for (const a of novos)
    console.error(
      `NOVO      ${a.gravidade.padEnd(8)} ${a.id} (${a.pacote}): ${a.titulo}`,
    );
  for (const i of vencidos)
    console.error(`VENCIDO   ${i.id} (${i.pacote}) expirou em ${i.expira}`);
  if (!ok) {
    console.error(
      "Corrija a dependencia ou, com justificativa, acrescente o aviso em tools/audit-allowlist.json.",
    );
    process.exit(1);
  }
  console.log("Auditoria ok: nenhum aviso alto ou critico fora da lista.");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  principal();
