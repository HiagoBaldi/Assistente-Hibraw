// Migração para vários usuários, num banco que tem dados no formato antigo (senha única):
// aplica, confere que tudo virou do admin inicial, faz o primeiro acesso e depois desfaz.
// Se existir o backup local do banco (backups/, fora do git), roda também numa cópia dele.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { NetlifyDB } from "@netlify/database-dev";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const MIGRACOES = fileURLToPath(new URL("../netlify/database/migrations", import.meta.url));
const REVERSAO = fileURLToPath(new URL("../netlify/database/reversao/20261204120000_multiusuario.down.sql", import.meta.url));
const REVERSAO_PEND = fileURLToPath(new URL("../netlify/database/reversao/20261208120000_pendentes_whatsapp.down.sql", import.meta.url));
const REVERSAO_RECONF = fileURLToPath(new URL("../netlify/database/reversao/20261207120000_reconfirmar_whatsapp.down.sql", import.meta.url));
const REVERSAO_WHATS = fileURLToPath(new URL("../netlify/database/reversao/20261206120000_whatsapp_verificado.down.sql", import.meta.url));
const ANTES = "20261202120000_sessoes_e_bloqueio";
const BACKUP = fileURLToPath(new URL("../backups/antes-multiusuario-2026-12-04-fatias.json", import.meta.url));

// Dados no formato antigo, como o banco estava antes da migração.
const FIXTURE = [
  ["cfg", { nome: "Hibraw", antec: 3, exemplo: false }],
  ["contas", [{ id: "c1", nome: "Conta corrente", tipo: "Conta corrente", saldo: 150000 }, { id: "k1", nome: "Visa", tipo: "Cartão de crédito", venc: 10 }]],
  ["cats", [{ id: "m", nome: "Moradia", tipo: "desp" }]],
  ["tx-2026-11", [{ id: "t1", desc: "Aluguel", valor: 180000, tipo: "desp", data: "2026-11-05", contaId: "c1", catId: "m", pago: true }]],
  ["tarefas", [{ id: "a", titulo: "Pagar IPTU", feito: false }]],
];

let banco, api;
const q = async (sql, params) => (await banco.query(sql, params)).rows;

before(async () => {
  banco = new NetlifyDB();
  process.env.NETLIFY_DB_URL = await banco.start();
  process.env.HIBRAW_SENHA = "senha-antiga-da-instalacao";
  await banco.applyMigrations(MIGRACOES, ANTES);
  for (const [id, v] of FIXTURE) await q("INSERT INTO fatias (id, v, versao) VALUES ($1, $2::jsonb, 3)", [id, JSON.stringify(v)]);
  await q("INSERT INTO sessoes (hash, papel, expira) VALUES ('sessao-velha', 'total', NOW() + INTERVAL '1 day')");
  await q("INSERT INTO login_falhas (ip) VALUES ('1.2.3.4')");
  api = (await import("../netlify/functions/api.mjs")).default;
});
after(async () => { const { db } = await import("../netlify/lib/dados.mjs"); await db().pool.end?.().catch(() => {}); await banco.stop(); });

const pedir = async (metodo, caminho, corpo, cookie) => {
  const headers = { "content-type": "application/json", origin: "http://localhost" };
  if (cookie) headers.cookie = cookie;
  const r = await api(new Request("http://localhost" + caminho, { method: metodo, headers, body: corpo ? JSON.stringify(corpo) : undefined }), { ip: "10.1.1.1" });
  return { status: r.status, json: await r.json().catch(() => null), setCookie: r.headers.get("set-cookie") || "" };
};

test("migração: todos os dados antigos passam a ser do admin inicial, sem perder nada", async () => {
  const aplicadas = await banco.applyMigrations(MIGRACOES);
  assert.deepEqual(aplicadas, ["20261204120000_multiusuario", "20261206120000_whatsapp_verificado", "20261207120000_reconfirmar_whatsapp", "20261208120000_pendentes_whatsapp"]);
  const linhas = await q("SELECT usuario_id, id, v, versao FROM fatias ORDER BY id");
  assert.equal(linhas.length, FIXTURE.length);
  assert.ok(linhas.every((l) => l.usuario_id === "u-admin" && l.versao === 3));
  for (const [id, v] of FIXTURE) assert.deepEqual(linhas.find((l) => l.id === id).v, v, id);
  const pk = await q(`SELECT a.attname FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
    WHERE i.indrelid = 'fatias'::regclass AND i.indisprimary ORDER BY a.attname`);
  assert.deepEqual(pk.map((x) => x.attname), ["id", "usuario_id"]);
  const [admin] = await q("SELECT * FROM usuarios WHERE id = 'u-admin'");
  assert.equal(admin.papel, "admin"); assert.equal(admin.senha_hash, null); assert.equal(admin.ativo, true);
  assert.equal((await q("SELECT COUNT(*)::int AS n FROM sessoes"))[0].n, 0, "sessões da senha única foram encerradas");
  assert.equal((await q("SELECT valor FROM ajustes_sistema WHERE chave = 'cadastro_aberto'"))[0].valor, false);
  // A coluna de dono é obrigatória: não dá para gravar fatia sem usuário.
  await assert.rejects(() => q("INSERT INTO fatias (id, v) VALUES ('x', '[]'::jsonb)"));
});

test("primeiro acesso: pede a senha antiga da instalação, cria o admin e só funciona uma vez", async () => {
  const s = await pedir("GET", "/api/sessao");
  assert.equal(s.status, 401); assert.equal(s.json.primeiroAcesso, true);
  const corpo = { nome: "Dona do Hibraw", email: "Dona@Exemplo.dev", senha: "Jabuticaba-Madura-42" };
  assert.equal((await pedir("POST", "/api/primeiro-acesso", { ...corpo, senhaInstalacao: "errada" })).status, 401);
  assert.equal((await pedir("POST", "/api/primeiro-acesso", { ...corpo, senha: "123", senhaInstalacao: process.env.HIBRAW_SENHA })).status, 400);
  const r = await pedir("POST", "/api/primeiro-acesso", { ...corpo, senhaInstalacao: process.env.HIBRAW_SENHA });
  assert.equal(r.status, 200);
  assert.equal(r.json.usuario.email, "dona@exemplo.dev");
  assert.equal(r.json.usuario.papel, "admin");
  // Ela vê exatamente os dados que já existiam.
  const d = await pedir("GET", "/api/dados", null, r.setCookie.split(";")[0]);
  assert.equal(d.status, 200);
  assert.deepEqual(d.json.fatias["tx-2026-11"].v, FIXTURE[3][1]);
  assert.equal((await pedir("POST", "/api/primeiro-acesso", { ...corpo, email: "outro@x.dev", senhaInstalacao: process.env.HIBRAW_SENHA })).status, 404);
  assert.equal((await pedir("GET", "/api/sessao")).json.primeiroAcesso, false);
});

test("reversão: recusa se outra pessoa tem dados; sem isso, volta ao formato antigo com os dados intactos", async () => {
  await banco.exec(readFileSync(REVERSAO_PEND, "utf8")); // desfaz da mais nova para a mais antiga
  await banco.exec(readFileSync(REVERSAO_RECONF, "utf8"));
  await banco.exec(readFileSync(REVERSAO_WHATS, "utf8"));
  const down = readFileSync(REVERSAO, "utf8");
  await q("INSERT INTO usuarios (id, nome, email) VALUES ('outra', 'Outra', 'outra@x.dev')");
  await q("INSERT INTO fatias (usuario_id, id, v) VALUES ('outra', 'tarefas', '[]'::jsonb)");
  await assert.rejects(() => banco.exec(down), /Outros usuários têm dados/);
  await q("DELETE FROM fatias WHERE usuario_id = 'outra'");
  await banco.exec(down);
  const cols = await q("SELECT column_name FROM information_schema.columns WHERE table_name = 'fatias' ORDER BY column_name");
  assert.deepEqual(cols.map((c) => c.column_name), ["atualizado", "id", "v", "versao"]);
  const linhas = await q("SELECT id, v FROM fatias ORDER BY id");
  for (const [id, v] of FIXTURE) assert.deepEqual(linhas.find((l) => l.id === id).v, v, id);
  assert.equal((await q("SELECT to_regclass('usuarios') AS t"))[0].t, null);
  assert.ok((await q("SELECT column_name FROM information_schema.columns WHERE table_name = 'sessoes'")).some((c) => c.column_name === "papel"));
});

test("migração numa cópia do banco local de verdade (se o backup existir)", { skip: !existsSync(BACKUP) && "sem backup local" }, async () => {
  const copia = new NetlifyDB();
  await copia.start();
  try {
    await copia.applyMigrations(MIGRACOES, ANTES);
    const reais = JSON.parse(readFileSync(BACKUP, "utf8"));
    for (const l of reais) await copia.query("INSERT INTO fatias (id, v, versao) VALUES ($1, $2::jsonb, $3)", [l.id, JSON.stringify(l.v), l.versao]);
    await copia.applyMigrations(MIGRACOES);
    const depois = (await copia.query("SELECT id, v, usuario_id FROM fatias")).rows;
    assert.equal(depois.length, reais.length);
    for (const l of reais) assert.deepEqual(depois.find((x) => x.id === l.id).v, l.v, l.id);
    assert.ok(depois.every((x) => x.usuario_id === "u-admin"));
  } finally { await copia.stop(); }
});
