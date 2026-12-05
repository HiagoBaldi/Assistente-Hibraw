// Confirmação do WhatsApp por código: com o bot configurado, ninguém usa o painel antes de provar
// que o número é dele. Um "bot" falso (servidor HTTP local) recebe as mensagens no lugar do WhatsApp.
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { NetlifyDB } from "@netlify/database-dev";
import { fileURLToPath } from "node:url";

const MIGRACOES = fileURLToPath(new URL("../netlify/database/migrations", import.meta.url));
let banco, api, auth, dados, senhas, botFalso;
const recebidas = []; // mensagens que o "bot" mandaria
let respostaBot = 200;

before(async () => {
  botFalso = http.createServer((req, res) => {
    let corpo = "";
    req.on("data", (c) => (corpo += c));
    req.on("end", () => {
      recebidas.push({ auth: req.headers.authorization, ...JSON.parse(corpo) });
      res.writeHead(respostaBot, { "content-type": "application/json" }); res.end("{}");
    });
  });
  await new Promise((ok) => botFalso.listen(0, "127.0.0.1", ok));
  banco = new NetlifyDB();
  process.env.NETLIFY_DB_URL = await banco.start();
  await banco.applyMigrations(MIGRACOES);
  process.env.HIBRAW_BOT_ENVIO_URL = `http://127.0.0.1:${botFalso.address().port}`;
  process.env.HIBRAW_BOT_TOKEN = "token-do-bot-teste";
  delete process.env.WHATSAPP_NUMEROS;
  api = (await import("../netlify/functions/api.mjs")).default;
  auth = await import("../netlify/lib/auth.mjs");
  dados = await import("../netlify/lib/dados.mjs");
  senhas = await import("../netlify/lib/senhas.mjs");
});
after(async () => { botFalso.close(); await dados.db().pool.end?.().catch(() => {}); await banco.stop(); });
beforeEach(() => { recebidas.length = 0; respostaBot = 200; });

const ORIGEM = "http://localhost";
async function pedir(metodo, caminho, { corpo, cookie, csrf } = {}) {
  const headers = { "content-type": "application/json", origin: ORIGEM };
  if (cookie) headers.cookie = cookie;
  if (csrf) headers["x-csrf-token"] = csrf;
  const r = await api(new Request(ORIGEM + caminho, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) }), { ip: "10.7.7.7" });
  const t = await r.text();
  let json = null; try { json = JSON.parse(t); } catch {}
  return { status: r.status, json, texto: t };
}
let seq = 0;
async function novoUsuario(papel = "usuario") {
  const email = `v${++seq}@teste.dev`, senha = "Abacate-Roxo-Gigante-" + seq;
  const id = await auth.criarUsuario({ nome: "Pessoa " + seq, email, papel, senhaHash: await senhas.gerarHash(senha) });
  const r = await api(new Request(ORIGEM + "/api/entrar", { method: "POST", headers: { "content-type": "application/json", origin: ORIGEM }, body: JSON.stringify({ email, senha }) }), { ip: "10.8.0." + seq });
  const j = await r.json();
  return { id, cookie: r.headers.get("set-cookie").split(";")[0], csrf: j.csrf };
}
const como = (u) => ({ cookie: u.cookie, csrf: u.csrf });
const codigoRecebido = () => recebidas.at(-1).texto.match(/\*(\d{6})\*/)[1];
const liberarNovoCodigo = (u) => dados.db().sql`UPDATE codigos_whatsapp SET criado = NOW() - INTERVAL '2 minutes' WHERE usuario_id = ${u.id}`;
async function confirmar(u, numero) {
  await liberarNovoCodigo(u);
  assert.equal((await pedir("POST", "/api/whatsapp/codigo", { ...como(u), corpo: { numero } })).status, 200);
  return pedir("POST", "/api/whatsapp/confirmar", { ...como(u), corpo: { codigo: codigoRecebido() } });
}

test("sem WhatsApp confirmado: a sessão avisa e nenhum dado é lido ou gravado", async () => {
  const u = await novoUsuario("admin");
  const s = await pedir("GET", "/api/sessao", como(u));
  assert.equal(s.json.exigeWhatsapp, true);
  assert.equal(s.json.usuario.whatsappVerificado, false);
  assert.equal((await pedir("GET", "/api/dados", como(u))).status, 403);
  assert.equal((await pedir("GET", "/api/fatias/contas", como(u))).status, 403);
  assert.equal((await pedir("PUT", "/api/fatias/tarefas", { ...como(u), corpo: { v: [], versao: 0 } })).status, 403);
  assert.equal((await pedir("GET", "/api/admin/usuarios", como(u))).status, 403, "nem o admin passa");
  assert.equal((await pedir("POST", "/api/whatsapp/codigo", { corpo: { numero: "5511999990000" } })).status, 401, "sem login");
});

test("código: vai pelo bot com o token, nunca volta na resposta e o banco guarda só o hash", async () => {
  const u = await novoUsuario();
  const r = await pedir("POST", "/api/whatsapp/codigo", { ...como(u), corpo: { numero: "+55 (11) 98888-1111" } });
  assert.equal(r.status, 200);
  assert.equal(recebidas.length, 1);
  assert.equal(recebidas[0].auth, "Bearer token-do-bot-teste");
  assert.equal(recebidas[0].numero, "5511988881111");
  const codigo = codigoRecebido();
  assert.ok(!r.texto.includes(codigo), "o código não aparece na resposta do site");
  const [linha] = await dados.db().sql`SELECT hash FROM codigos_whatsapp WHERE usuario_id = ${u.id}`;
  assert.ok(!linha.hash.includes(codigo));
  assert.match(linha.hash, /^[0-9a-f]{64}$/);
});

test("código: número inválido, pedido seguido (espera 60 s) e limite por hora", async () => {
  const u = await novoUsuario();
  for (const numero of ["123", "abc", "5511988881111999999", ""])
    assert.equal((await pedir("POST", "/api/whatsapp/codigo", { ...como(u), corpo: { numero } })).status, 400, numero);
  assert.equal((await pedir("POST", "/api/whatsapp/codigo", { ...como(u), corpo: { numero: "5511977772222" } })).status, 200);
  const de_novo = await pedir("POST", "/api/whatsapp/codigo", { ...como(u), corpo: { numero: "5511977772222" } });
  assert.equal(de_novo.status, 429);
  assert.match(de_novo.json.mensagem, /Espere \d+ segundos/);
  for (let i = 2; i <= 5; i++) { await liberarNovoCodigo(u); assert.equal((await pedir("POST", "/api/whatsapp/codigo", { ...como(u), corpo: { numero: "5511977772222" } })).status, 200, `código ${i}`); }
  await liberarNovoCodigo(u);
  const sexto = await pedir("POST", "/api/whatsapp/codigo", { ...como(u), corpo: { numero: "5511977772222" } });
  assert.equal(sexto.status, 429);
  assert.match(sexto.json.mensagem, /uma hora/);
});

test("confirmar: código errado conta tentativas; na 5ª o código morre, até o certo", async () => {
  const u = await novoUsuario();
  await pedir("POST", "/api/whatsapp/codigo", { ...como(u), corpo: { numero: "5511966663333" } });
  const certo = codigoRecebido(), errado = certo === "000000" ? "111111" : "000000";
  const r1 = await pedir("POST", "/api/whatsapp/confirmar", { ...como(u), corpo: { codigo: errado } });
  assert.equal(r1.status, 400);
  assert.match(r1.json.mensagem, /Restam 4 tentativas/);
  for (let i = 0; i < 4; i++) await pedir("POST", "/api/whatsapp/confirmar", { ...como(u), corpo: { codigo: errado } });
  const r6 = await pedir("POST", "/api/whatsapp/confirmar", { ...como(u), corpo: { codigo: certo } });
  assert.equal(r6.status, 400);
  assert.match(r6.json.mensagem, /venceu|Peça um novo/);
  assert.equal((await pedir("GET", "/api/dados", como(u))).status, 403, "continua bloqueado");
});

test("confirmar: código vencido (10 min) não vale", async () => {
  const u = await novoUsuario();
  await pedir("POST", "/api/whatsapp/codigo", { ...como(u), corpo: { numero: "5511955554444" } });
  const codigo = codigoRecebido();
  await dados.db().sql`UPDATE codigos_whatsapp SET expira = NOW() - INTERVAL '1 second' WHERE usuario_id = ${u.id}`;
  assert.equal((await pedir("POST", "/api/whatsapp/confirmar", { ...como(u), corpo: { codigo } })).status, 400);
});

test("confirmar: código certo libera o painel e o número passa a falar pela conta no WhatsApp", async () => {
  const u = await novoUsuario();
  const r = await confirmar(u, "5511944445555");
  assert.equal(r.status, 200);
  assert.equal(r.json.usuario.whatsappVerificado, true);
  assert.equal(r.json.usuario.whatsapp, "5511944445555");
  assert.equal((await pedir("GET", "/api/dados", como(u))).status, 200);
  assert.equal(await auth.usuarioDoWhatsapp("5511944445555", () => false), u.id);
  assert.equal(await auth.usuarioDoWhatsapp("551144445555", () => false), u.id, "sem o 9 também");
  assert.equal((await dados.db().sql`SELECT COUNT(*)::int AS n FROM codigos_whatsapp WHERE usuario_id = ${u.id}`)[0].n, 0, "código apagado");
  // O código usado não serve de novo.
  assert.equal((await pedir("POST", "/api/whatsapp/confirmar", { ...como(u), corpo: { codigo: codigoRecebido() } })).status, 400);
});

test("número já confirmado por outra conta não pode ser pego", async () => {
  const a = await novoUsuario(), b = await novoUsuario();
  assert.equal((await confirmar(a, "5511933336666")).status, 200);
  recebidas.length = 0;
  const r = await pedir("POST", "/api/whatsapp/codigo", { ...como(b), corpo: { numero: "5511933336666" } });
  assert.equal(r.status, 409);
  assert.equal(recebidas.length, 0, "nem manda mensagem para o dono");
});

test("número antigo NÃO confirmado não vale no WhatsApp e não trava quem confirmar", async () => {
  const velho = await novoUsuario(), novo = await novoUsuario();
  await dados.db().sql`UPDATE usuarios SET whatsapp = '5511922227777' WHERE id = ${velho.id}`; // cadastro de antes da confirmação
  assert.equal(await auth.usuarioDoWhatsapp("5511922227777", () => false), null, "sem confirmação, o número não manda em nada");
  assert.equal((await confirmar(novo, "5511922227777")).status, 200);
  assert.equal(await auth.usuarioDoWhatsapp("5511922227777", () => false), novo.id);
  assert.equal((await dados.db().sql`SELECT whatsapp FROM usuarios WHERE id = ${velho.id}`)[0].whatsapp, null);
});

test("bot fora do ar ou número sem WhatsApp: avisa e o código não vale", async () => {
  const u = await novoUsuario();
  respostaBot = 503;
  const r = await pedir("POST", "/api/whatsapp/codigo", { ...como(u), corpo: { numero: "5511911118888" } });
  assert.equal(r.status, 503);
  assert.match(r.json.mensagem, /fora do ar/);
  const codigo = codigoRecebido();
  assert.equal((await pedir("POST", "/api/whatsapp/confirmar", { ...como(u), corpo: { codigo } })).status, 400, "código que não chegou não vale");
  respostaBot = 404; await liberarNovoCodigo(u);
  const r2 = await pedir("POST", "/api/whatsapp/codigo", { ...como(u), corpo: { numero: "5511911118888" } });
  assert.equal(r2.status, 400);
  assert.match(r2.json.mensagem, /não tem WhatsApp/);
});

test("perfil não troca o número por fora do código; trocar de número exige novo código", async () => {
  const u = await novoUsuario();
  assert.equal((await confirmar(u, "5511900009999")).status, 200);
  const p = await pedir("PUT", "/api/perfil", { ...como(u), corpo: { nome: "Nome Novo", whatsapp: "5511900001111" } });
  assert.equal(p.status, 200);
  assert.equal(p.json.usuario.whatsapp, "5511900009999");
  assert.equal(await auth.usuarioDoWhatsapp("5511900001111", () => false), null);
  // Pedir código para um número novo não derruba o atual até confirmar.
  await liberarNovoCodigo(u);
  assert.equal((await pedir("POST", "/api/whatsapp/codigo", { ...como(u), corpo: { numero: "5511900001111" } })).status, 200);
  assert.equal(await auth.usuarioDoWhatsapp("5511900009999", () => false), u.id);
  assert.equal((await pedir("POST", "/api/whatsapp/confirmar", { ...como(u), corpo: { codigo: codigoRecebido() } })).status, 200);
  assert.equal(await auth.usuarioDoWhatsapp("5511900001111", () => false), u.id);
  assert.equal(await auth.usuarioDoWhatsapp("5511900009999", () => false), null);
});

test("sessão e auditoria registram envio e confirmação (sem o código)", async () => {
  const u = await novoUsuario();
  await confirmar(u, "5511988776655");
  const ev = await dados.db().sql`SELECT acao, detalhe FROM auditoria WHERE ator_id = ${u.id} ORDER BY id`;
  const acoes = ev.map((e) => e.acao);
  assert.ok(acoes.includes("whatsapp_codigo_enviado") && acoes.includes("whatsapp_confirmado"));
  assert.ok(!JSON.stringify(ev).includes(codigoRecebido()));
  assert.equal((await pedir("GET", "/api/sessao", como(u))).json.usuario.whatsappVerificado, true);
});

test("ataque em paralelo: 40 chutes ao mesmo tempo só gastam as 5 tentativas", async () => {
  const u = await novoUsuario();
  await pedir("POST", "/api/whatsapp/codigo", { ...como(u), corpo: { numero: "5511987650001" } });
  const certo = codigoRecebido();
  const chutes = Array.from({ length: 40 }, (_, i) => String((Number(certo) + 1 + i) % 1_000_000).padStart(6, "0"));
  const rs = await Promise.all(chutes.map((codigo) => pedir("POST", "/api/whatsapp/confirmar", { ...como(u), corpo: { codigo } })));
  const comparados = rs.filter((r) => /Código errado/.test(r.json?.mensagem || "")).length;
  assert.ok(comparados <= 5, `só 5 chutes podem ser comparados (foram ${comparados})`);
  assert.equal((await pedir("POST", "/api/whatsapp/confirmar", { ...como(u), corpo: { codigo: certo } })).status, 400, "código morto depois das 5");
});

test("pedidos de código em paralelo: só um passa pela espera de 60 s", async () => {
  const u = await novoUsuario();
  const rs = await Promise.all(Array.from({ length: 10 }, () => pedir("POST", "/api/whatsapp/codigo", { ...como(u), corpo: { numero: "5511987650002" } })));
  assert.equal(rs.filter((r) => r.status === 200).length, 1);
  assert.equal(recebidas.length, 1, "só uma mensagem para o número");
});
