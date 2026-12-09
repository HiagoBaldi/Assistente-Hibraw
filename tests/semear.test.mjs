// O script de demonstração (scripts/semear.mjs) só pode tocar no banco local.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../scripts/semear.mjs", import.meta.url));

test("semear: recusa banco que não está em localhost e não cria nada", () => {
  const r = spawnSync(process.execPath, [SCRIPT], {
    env: { ...process.env, NETLIFY_DB_URL: "postgres://usuario:segredo@banco.exemplo.com:5432/producao" },
    encoding: "utf8",
    timeout: 20000,
  });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Recusado: o banco está em "banco\.exemplo\.com"/);
  assert.doesNotMatch(r.stderr + r.stdout, /segredo/, "não mostra a senha do banco");
});
