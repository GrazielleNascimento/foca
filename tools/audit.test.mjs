import { test } from "node:test";
import assert from "node:assert/strict";
import { avaliar, extrairAvisos } from "./audit.mjs";

const relatorio = {
  vulnerabilities: {
    zod: {
      via: [
        {
          name: "zod",
          severity: "high",
          title: "x",
          url: "https://github.com/advisories/GHSA-aaaa",
        },
      ],
    },
    vitest: {
      via: [
        {
          name: "vitest",
          severity: "moderate",
          title: "y",
          url: "https://github.com/advisories/GHSA-bbbb",
        },
        "tinypool",
      ],
    },
  },
};

test("CI-03: extrai avisos e ignora vias que sao so nomes de pacote", () => {
  const avisos = extrairAvisos(relatorio);
  assert.deepEqual(avisos.map((a) => a.id).sort(), ["GHSA-aaaa", "GHSA-bbbb"]);
});

test("CI-03: aviso alto fora da lista bloqueia", () => {
  const r = avaliar(extrairAvisos(relatorio), [], "2026-12-05");
  assert.equal(r.ok, false);
  assert.deepEqual(
    r.novos.map((a) => a.id),
    ["GHSA-aaaa"],
  );
});

test("CI-03: aviso alto na lista e dentro da validade e tolerado", () => {
  const lista = [{ id: "GHSA-aaaa", expira: "2027-01-31" }];
  const r = avaliar(extrairAvisos(relatorio), lista, "2026-12-05");
  assert.equal(r.ok, true);
  assert.equal(r.tolerados.length, 1);
});

test("CI-03: item da lista vencido volta a bloquear", () => {
  const lista = [{ id: "GHSA-aaaa", expira: "2026-12-01" }];
  const r = avaliar(extrairAvisos(relatorio), lista, "2026-12-05");
  assert.equal(r.ok, false);
  assert.equal(r.vencidos.length, 1);
});

test("CI-03: gravidade moderada nao bloqueia", () => {
  const r = avaliar(
    extrairAvisos(relatorio),
    [{ id: "GHSA-aaaa", expira: "2027-01-31" }],
    "2026-12-05",
  );
  assert.equal(r.novos.length, 0);
});
