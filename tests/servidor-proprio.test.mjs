// Hospedagem própria (fora do Netlify): script de migração + servidor.mjs de verdade, falando HTTP.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readdirSync } from "node:fs";
import { NetlifyDB } from "@netlify/database-dev";

let banco, base, servidor;
const HOST = "hibraw.exemplo.dev";

before(async () => {
  banco = new NetlifyDB();
  process.env.NETLIFY_DB_URL = await banco.start();
  process.env.HIBRAW_SENHA = "senha-da-instalacao-teste";
  process.env.PORTA = "0"; // porta livre qualquer
  const { migrar } = await import("../scripts/migrar.mjs");
  const aplicadas = await migrar({ log: () => {} });
  const total = readdirSync(new URL("../netlify/database/migrations", import.meta.url)).filter((f) => f.endsWith(".sql")).length;
  assert.equal(aplicadas.length, total);
  assert.deepEqual(await migrar({ log: () => {} }), [], "rodar de novo não repete nada");
  ({ servidor } = await import("../servidor.mjs"));
  if (!servidor.listening) await new Promise((ok) => servidor.once("listening", ok));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(async () => {
  servidor?.close();
  const { db } = await import("../netlify/lib/dados.mjs");
  await db().pool.end?.().catch(() => {});
  await banco.stop();
});

// Simula o pedido chegando pelo Cloudflare Tunnel: domínio público, HTTPS, IP do visitante.
// Usa node:http porque o fetch do Node não deixa trocar o cabeçalho Host.
function pedir(caminho, { metodo = "GET", corpo, cookie, origem = `https://${HOST}`, extra = {} } = {}) {
  const dados = corpo === undefined ? null : Buffer.from(typeof corpo === "string" ? corpo : JSON.stringify(corpo));
  const headers = { host: HOST, "x-forwarded-proto": "https", "cf-connecting-ip": "203.0.113.7", origin: origem,
    ...(dados ? { "content-type": "application/json", "content-length": dados.length } : {}), ...(cookie ? { cookie } : {}), ...extra };
  return new Promise((ok, erro) => {
    const r = http.request(base + caminho, { method: metodo, headers }, (res) => {
      const partes = [];
      res.on("data", (c) => partes.push(c));
      res.on("end", () => {
        const txt = Buffer.concat(partes).toString("utf8");
        const get = (k) => { const v = res.headers[k.toLowerCase()]; return Array.isArray(v) ? v.join(", ") : v ?? null; };
        ok({ status: res.statusCode, headers: { get }, text: async () => txt, json: async () => JSON.parse(txt) });
      });
    });
    r.on("error", erro);
    if (dados) r.write(dados);
    r.end();
  });
}

test("servidor próprio: http:// pelo Cloudflare vai para https://, e https leva HSTS", async () => {
  const r = await pedir("/?x=1", { extra: { "x-forwarded-proto": "http" } });
  assert.equal(r.status, 301);
  assert.equal(r.headers.get("location"), `https://${HOST}/?x=1`);
  const p = await pedir("/api/entrar", { metodo: "POST", corpo: {}, extra: { "x-forwarded-proto": "http" } });
  assert.equal(p.status, 308, "POST também é redirecionado, sem virar GET");
  assert.equal(p.headers.get("strict-transport-security"), null, "HSTS só vale em https");
  const s = await pedir("/");
  assert.equal(s.headers.get("strict-transport-security"), "max-age=31536000");
  // Pedido local, sem o cabeçalho do Cloudflare (o bot fala assim com o site): nada de redirecionar.
  const local = await fetch(base + "/");
  assert.equal(local.status, 200);
  assert.equal(local.headers.get("strict-transport-security"), null);
});

test("servidor próprio: entrega a página com os cabeçalhos de segurança", async () => {
  const r = await pedir("/");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /text\/html/);
  assert.match(r.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal(r.headers.get("x-frame-options"), "DENY");
  assert.match(await r.text(), /<title>/);
  assert.equal((await pedir("/app.js")).headers.get("content-type"), "text/javascript; charset=utf-8");
});

test("servidor próprio: não entrega nada fora da pasta public", async () => {
  for (const c of ["/../package.json", "/%2e%2e/package.json", "/..%2f.env", "/%2e%2e%2f.seed-senhas.txt", "/..%5cpackage.json", "/%E0%A4%A", "/%00.env"]) {
    assert.equal((await pedir(c)).status, 404, c);
  }
});

test("servidor próprio: primeiro acesso, sessão por cookie e dados, como no Netlify", async () => {
  const s = await pedir("/api/sessao");
  assert.equal(s.status, 401);
  assert.equal((await s.json()).primeiroAcesso, true);
  const r = await pedir("/api/primeiro-acesso", { metodo: "POST", corpo: { nome: "Dona", email: "dona@exemplo.dev", senha: "Jabuticaba-Madura-42", senhaInstalacao: process.env.HIBRAW_SENHA } });
  assert.equal(r.status, 200);
  const setCookie = r.headers.get("set-cookie");
  assert.match(setCookie, /^__Host-hibraw=/);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /Secure/i);
  const { csrf } = await r.json();
  const cookie = setCookie.split(";")[0];
  const d = await pedir("/api/dados", { cookie });
  assert.equal(d.status, 200);
  assert.ok((await d.json()).fatias.cats);
  // Gravar exige o código CSRF e a mesma origem.
  const corpo = { v: [{ id: "t1", titulo: "Testar o servidor", feito: false }], versao: 0 };
  assert.equal((await pedir("/api/fatias/tarefas", { metodo: "PUT", cookie, corpo })).status, 403, "sem CSRF");
  assert.equal((await pedir("/api/fatias/tarefas", { metodo: "PUT", cookie, corpo, extra: { "x-csrf-token": csrf }, origem: "https://site-malicioso.dev" })).status, 403, "outra origem");
  assert.equal((await pedir("/api/fatias/tarefas", { metodo: "PUT", cookie, corpo, extra: { "x-csrf-token": csrf } })).status, 200);
});

test("servidor próprio: bloqueio por IP usa o IP do visitante vindo do túnel", async () => {
  const errar = (ip, email) => pedir("/api/entrar", { metodo: "POST", corpo: { email, senha: "errada-errada" }, extra: { "cf-connecting-ip": ip } });
  for (let i = 0; i < 10; i++) await errar("198.51.100.9", `x${i}@x.dev`);
  assert.equal((await errar("198.51.100.9", "y@x.dev")).status, 429);
  assert.equal((await errar("198.51.100.10", "z@x.dev")).status, 401, "outro IP não é bloqueado");
});

test("servidor próprio: pedido grande demais e rota desconhecida", async () => {
  const grande = JSON.stringify({ v: "x".repeat(3.2 * 1024 * 1024) });
  assert.equal((await pedir("/api/fatias/tarefas", { metodo: "PUT", corpo: grande })).status, 413);
  assert.equal((await pedir("/api/nao-existe")).status, 404);
});
