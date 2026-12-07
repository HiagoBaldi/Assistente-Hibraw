// Testes do servidor com vários usuários: login, sessão, CSRF, bloqueio, isolamento dos dados,
// vínculos entre fatias, administração e WhatsApp. Rodam num Postgres local em memória
// (@netlify/database-dev), com as migrações reais. Rodar: npm test
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { NetlifyDB } from "@netlify/database-dev";
import { fileURLToPath } from "node:url";

const MIGRACOES = fileURLToPath(new URL("../netlify/database/migrations", import.meta.url));
let banco, api, auth, dados, senhas, assistente;

before(async () => {
  banco = new NetlifyDB();
  process.env.NETLIFY_DB_URL = await banco.start();
  await banco.applyMigrations(MIGRACOES);
  process.env.HIBRAW_SENHA = "senha-da-instalacao-de-teste";
  delete process.env.WHATSAPP_NUMEROS;
  api = (await import("../netlify/functions/api.mjs")).default;
  auth = await import("../netlify/lib/auth.mjs");
  dados = await import("../netlify/lib/dados.mjs");
  senhas = await import("../netlify/lib/senhas.mjs");
  assistente = await import("../netlify/lib/assistente.mjs");
});
after(async () => { await dados.db().pool.end?.().catch(() => {}); await banco.stop(); });
beforeEach(async () => { await dados.db().sql`DELETE FROM login_falhas`; });

/* ---------- ajudantes ---------- */
const ORIGEM = "http://localhost";
let ipSeq = 0;
const novoIp = () => `10.0.0.${++ipSeq}`;
async function pedir(metodo, caminho, { corpo, cookie, csrf, origem = ORIGEM, ip = "10.9.9.9", tipo = "application/json" } = {}) {
  const headers = { "content-type": tipo };
  if (origem) headers.origin = origem;
  if (cookie) headers.cookie = cookie;
  if (csrf) headers["x-csrf-token"] = csrf;
  const req = new Request(ORIGEM + caminho, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  const r = await api(req, { ip });
  const texto = await r.text();
  let json = null; try { json = JSON.parse(texto); } catch {}
  return { status: r.status, json, cookieDefinido: r.headers.get("set-cookie") || "" };
}
const cookieDe = (setCookie) => setCookie.split(";")[0];

// Cria um usuário com senha direto no banco e já entra. Devolve { id, email, senha, cookie, csrf }.
let userSeq = 0;
async function novoUsuario(papel = "usuario", nome = "Pessoa") {
  const email = `p${++userSeq}-${Date.now()}@teste.dev`, senha = "Cavalo-Bateria-Grampo-" + userSeq;
  const id = await auth.criarUsuario({ nome, email, papel, senhaHash: await senhas.gerarHash(senha) });
  const r = await pedir("POST", "/api/entrar", { corpo: { email, senha }, ip: novoIp() });
  assert.equal(r.status, 200, "login do usuário de teste");
  return { id, email, senha, nome, cookie: cookieDe(r.cookieDefinido), csrf: r.json.csrf };
}
const como = (u) => ({ cookie: u.cookie, csrf: u.csrf });
async function gravar(u, id, v) {
  const atual = await pedir("GET", "/api/fatias/" + id, como(u));
  const versao = atual.status === 200 ? atual.json.versao : 0;
  return pedir("PUT", "/api/fatias/" + id, { ...como(u), corpo: { v, versao } });
}

/* ---------- senhas ---------- */
test("senha: Argon2id gera hash, confere a certa e recusa a errada", async () => {
  const h = await senhas.gerarHash("uma frase longa e minha");
  assert.match(h, /^\$argon2id\$/);
  assert.ok(!h.includes("uma frase"));
  assert.equal(await senhas.conferirSenha("uma frase longa e minha", h), true);
  assert.equal(await senhas.conferirSenha("uma frase longa e sua", h), false);
  assert.equal(await senhas.conferirSenha("x", "texto-que-nao-e-hash"), false);
});
test("senha fraca é recusada: curta, comum, só o e-mail ou repetida", () => {
  assert.match(senhas.problemaDaSenha("curta1"), /10 caracteres/);
  assert.match(senhas.problemaDaSenha("1234567890"), /comum/);
  assert.match(senhas.problemaDaSenha("password123"), /comum/);
  assert.match(senhas.problemaDaSenha("flamengo123"), /comum/);
  assert.match(senhas.problemaDaSenha("aaaaaaaaaaaa"), /repetido/);
  assert.match(senhas.problemaDaSenha("joaosilva2026!", { email: "joaosilva@x.com" }), /e-mail/);
  assert.equal(senhas.problemaDaSenha("Cavalo-Bateria-Grampo"), "");
});

/* ---------- login ---------- */
test("login certo cria sessão em cookie HttpOnly, Secure e SameSite=Strict", async () => {
  const email = `login-${Date.now()}@teste.dev`, senha = "Pato-Azul-Nadando-77";
  await auth.criarUsuario({ nome: "Login", email, senhaHash: await senhas.gerarHash(senha) });
  const r = await pedir("POST", "/api/entrar", { corpo: { email: email.toUpperCase(), senha }, ip: novoIp() });
  assert.equal(r.status, 200);
  assert.match(r.cookieDefinido, /^__Host-hibraw=[\w-]+;/);
  for (const k of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/"]) assert.ok(r.cookieDefinido.includes(k), k);
  assert.equal(r.json.usuario.email, email);
  assert.ok(!("senha_hash" in r.json.usuario));
  const s = await pedir("GET", "/api/sessao", { cookie: cookieDe(r.cookieDefinido) });
  assert.equal(s.status, 200);
  assert.equal(s.json.csrf, r.json.csrf);
});
test("senha errada e e-mail desconhecido dão a mesma resposta", async () => {
  const u = await novoUsuario();
  const a = await pedir("POST", "/api/entrar", { corpo: { email: u.email, senha: "errada-errada-errada" }, ip: novoIp() });
  const b = await pedir("POST", "/api/entrar", { corpo: { email: "ninguem-aqui@teste.dev", senha: "errada-errada-errada" }, ip: novoIp() });
  assert.equal(a.status, 401); assert.equal(b.status, 401);
  assert.deepEqual(a.json, b.json);
  assert.equal(a.json.mensagem, "E-mail ou senha incorretos.");
  assert.equal(a.cookieDefinido, "");
});
test("depois de 5 erros no mesmo e-mail, bloqueia por 15 min (até com a senha certa)", async () => {
  const u = await novoUsuario();
  for (let i = 0; i < 5; i++) {
    const r = await pedir("POST", "/api/entrar", { corpo: { email: u.email, senha: "chute-" + i + "-errado" }, ip: novoIp() });
    assert.equal(r.status, 401);
  }
  const r = await pedir("POST", "/api/entrar", { corpo: { email: u.email, senha: u.senha }, ip: novoIp() });
  assert.equal(r.status, 429);
  // E-mail desconhecido também bloqueia (não revela quem tem conta).
  for (let i = 0; i < 5; i++) await pedir("POST", "/api/entrar", { corpo: { email: "fantasma@teste.dev", senha: "x".repeat(12) }, ip: novoIp() });
  assert.equal((await pedir("POST", "/api/entrar", { corpo: { email: "fantasma@teste.dev", senha: "x".repeat(12) }, ip: novoIp() })).status, 429);
});
test("rajada de 30 tentativas em paralelo no mesmo e-mail: no máximo 5 chegam a conferir a senha", async () => {
  const u = await novoUsuario();
  const rs = await Promise.all(Array.from({ length: 30 }, (_, i) =>
    pedir("POST", "/api/entrar", { corpo: { email: u.email, senha: "chute-paralelo-" + i }, ip: novoIp() })));
  const conferidas = rs.filter((r) => r.status === 401).length;
  assert.ok(conferidas <= 5, `no máximo 5 senhas conferidas (foram ${conferidas})`);
  assert.equal(rs.filter((r) => r.status === 429).length, 30 - conferidas, "o resto é bloqueado");
});
test("10 erros do mesmo IP bloqueiam esse IP", async () => {
  const ip = novoIp();
  for (let i = 0; i < 10; i++) await pedir("POST", "/api/entrar", { corpo: { email: `x${i}@teste.dev`, senha: "y".repeat(12) }, ip });
  const u = await novoUsuario();
  assert.equal((await pedir("POST", "/api/entrar", { corpo: { email: u.email, senha: u.senha }, ip })).status, 429);
});

/* ---------- sessão e CSRF ---------- */
test("sessão vencida (prazo ou parada) não vale mais", async () => {
  const u = await novoUsuario();
  assert.equal((await pedir("GET", "/api/dados", como(u))).status, 200);
  await dados.db().sql`UPDATE sessoes SET expira = NOW() - INTERVAL '1 second' WHERE usuario_id = ${u.id}`;
  assert.equal((await pedir("GET", "/api/dados", como(u))).status, 401);
  const v = await novoUsuario();
  await dados.db().sql`UPDATE sessoes SET visto = NOW() - INTERVAL '8 days' WHERE usuario_id = ${v.id}`;
  assert.equal((await pedir("GET", "/api/dados", como(v))).status, 401);
});
test("sair invalida a sessão no servidor (o cookie antigo não serve mais)", async () => {
  const u = await novoUsuario();
  const r = await pedir("POST", "/api/sair", { ...como(u), corpo: {} });
  assert.equal(r.status, 200);
  assert.match(r.cookieDefinido, /Max-Age=0/);
  assert.equal((await pedir("GET", "/api/dados", como(u))).status, 401);
});
test("CSRF: sem token, token errado, outra origem ou sem JSON = 403", async () => {
  const u = await novoUsuario();
  const corpo = { v: [], versao: 0 };
  assert.equal((await pedir("PUT", "/api/fatias/tarefas", { cookie: u.cookie, corpo })).status, 403);
  assert.equal((await pedir("PUT", "/api/fatias/tarefas", { cookie: u.cookie, csrf: "falso", corpo })).status, 403);
  assert.equal((await pedir("PUT", "/api/fatias/tarefas", { ...como(u), origem: "https://site-malicioso.example", corpo })).status, 403);
  assert.equal((await pedir("PUT", "/api/fatias/tarefas", { ...como(u), tipo: "text/plain", corpo })).status, 403);
  assert.equal((await pedir("PUT", "/api/fatias/tarefas", { ...como(u), corpo })).status, 200);
  // O token de uma sessão não serve em outra.
  const v = await novoUsuario();
  assert.equal((await pedir("PUT", "/api/fatias/tarefas", { cookie: v.cookie, csrf: u.csrf, corpo })).status, 403);
});

/* ---------- isolamento entre usuários ---------- */
const TODAS = ["cfg", "contas", "cats", "rec", "eventos", "tarefas", "pessoas", "inv", "invlog", "tx-2026-12"];
const marcaDe = (id, quem) => (id === "cfg" ? { nome: "Painel de " + quem, antec: 3, exemplo: false } : null);

test("cada tipo de dado: listar, ver, alterar e apagar só alcança os dados do próprio usuário", async () => {
  const a = await novoUsuario("usuario", "Ana"), b = await novoUsuario("usuario", "Bruno");
  // Ana grava um item com marca própria em cada fatia (tudo com vínculos válidos dela).
  const contaA = { id: "contaA1", nome: "Conta da Ana", tipo: "Conta corrente", saldo: 777700 };
  const cartaoA = { id: "cartaoA1", nome: "Cartão da Ana", tipo: "Cartão de crédito", saldo: 0, venc: 10 };
  const fatiasA = {
    contas: [contaA, cartaoA],
    pessoas: [{ id: "pesA", nome: "Pessoa da Ana" }],
    cats: [{ id: "catA", nome: "Categoria da Ana", tipo: "desp" }],
    rec: [{ id: "recA", desc: "Recorrência da Ana", valor: 100, tipo: "desp", contaId: "contaA1", catId: "catA" }],
    eventos: [{ id: "evA", titulo: "Evento da Ana", data: "2026-12-10" }],
    tarefas: [{ id: "tarA", titulo: "Tarefa da Ana", feito: false }],
    inv: [{ id: "invA", tipo: "cdb", nome: "CDB da Ana", inicio: "2026-01-02", contaId: "contaA1", valorInicial: 100000 }],
    invlog: [{ quando: "2026-12-04T10:00:00Z", acao: "criou", nome: "CDB da Ana" }],
    "tx-2026-12": [{ id: "txA", desc: "Lançamento da Ana", valor: 4242, tipo: "desp", data: "2026-12-05", contaId: "cartaoA1", catId: "catA", pago: true }],
    cfg: marcaDe("cfg", "Ana"),
  };
  for (const id of ["contas", "pessoas", "cats", ...TODAS.filter((x) => !["contas", "pessoas", "cats"].includes(x))]) {
    const r = await gravar(a, id, fatiasA[id]);
    assert.equal(r.status, 200, `Ana grava ${id}: ${JSON.stringify(r.json)}`);
  }
  const textoA = JSON.stringify(fatiasA);

  // Listar: os dados do Bruno não trazem nada da Ana.
  const listaB = await pedir("GET", "/api/dados", como(b));
  assert.equal(listaB.status, 200);
  for (const marca of ["da Ana", "contaA1", "txA", "invA", "Painel de Ana"]) assert.ok(!JSON.stringify(listaB.json).includes(marca), marca);

  for (const id of TODAS) {
    // Ver: a fatia do Bruno nunca é a da Ana; se o Bruno não tem a fatia, 404 (não 403).
    const vb = await pedir("GET", "/api/fatias/" + id, como(b));
    if (id === "cfg" || id === "cats") { assert.equal(vb.status, 200); assert.ok(!JSON.stringify(vb.json).includes("Ana"), id); }
    else assert.equal(vb.status, 404, `Bruno vê ${id}`);
    // Alterar e apagar: o Bruno grava a fatia dele (até vazia); a da Ana continua igual.
    const vazio = id === "cfg" ? { nome: "Painel do Bruno", antec: 3 } : [];
    assert.equal((await gravar(b, id, vazio)).status, 200, `Bruno grava ${id}`);
    const va = await pedir("GET", "/api/fatias/" + id, como(a));
    assert.equal(va.status, 200);
    assert.deepEqual(va.json.v, fatiasA[id], `a fatia ${id} da Ana não mudou`);
  }
  // Versão da Ana não serve para gravar por cima de nada do Bruno, e vice-versa: cada um tem a sua.
  const da = await pedir("GET", "/api/dados", como(a));
  assert.ok(JSON.stringify(da.json).includes("Lançamento da Ana"));
  assert.ok(!JSON.stringify(da.json).includes("Bruno"));
  assert.ok(textoA.length > 0);
});

test("ids de fatia inválidos ou forjados dão 404", async () => {
  const u = await novoUsuario();
  for (const id of ["usuarios", "tx-2026-13x", "../cfg", "contas;DROP TABLE fatias", "tx-' OR '1'='1"]) {
    assert.equal((await pedir("GET", "/api/fatias/" + encodeURIComponent(id), como(u))).status, 404, id);
    assert.equal((await pedir("PUT", "/api/fatias/" + encodeURIComponent(id), { ...como(u), corpo: { v: [], versao: 0 } })).status, 404, id);
  }
  assert.equal((await dados.db().sql`SELECT COUNT(*) AS n FROM fatias WHERE id NOT LIKE 'tx-%' AND id <> ALL(${dados.FATIAS})`)[0].n, "0");
});

/* ---------- vínculos (chaves estrangeiras) ---------- */
test("não dá para ligar um lançamento à conta ou ao cartão de outra pessoa", async () => {
  const a = await novoUsuario(), b = await novoUsuario();
  await gravar(a, "contas", [{ id: "contaDaA", nome: "Conta A", tipo: "Conta corrente" }, { id: "cartaoDaA", nome: "Cartão A", tipo: "Cartão de crédito", venc: 5 }]);
  await gravar(b, "contas", [{ id: "contaDoB", nome: "Conta B", tipo: "Conta corrente" }]);
  const tx = (contaId) => [{ id: "t1", desc: "x", valor: 100, tipo: "desp", data: "2026-12-01", contaId }];
  let r = await gravar(b, "tx-2026-12", tx("contaDaA"));
  assert.equal(r.status, 400); assert.match(r.json.erro, /vínculo/);
  r = await gravar(b, "tx-2026-12", tx("cartaoDaA"));
  assert.equal(r.status, 400);
  assert.equal((await gravar(b, "tx-2026-12", tx("contaDoB"))).status, 200);
  // Recorrência e patrimônio também.
  assert.equal((await gravar(b, "rec", [{ id: "r1", desc: "x", valor: 1, contaId: "contaDaA" }])).status, 400);
  assert.equal((await gravar(b, "inv", [{ id: "i1", tipo: "cdb", nome: "CDB", inicio: "2026-01-01", contaId: "cartaoDaA" }])).status, 400);
  assert.equal((await gravar(b, "inv", [{ id: "i1", tipo: "cdb", nome: "CDB", inicio: "2026-01-01", contaId: "contaDoB" }])).status, 200);
  // Categoria e pessoa de outra pessoa também não.
  const catsA = (await pedir("GET", "/api/fatias/cats", como(a))).json.v;
  assert.equal((await gravar(b, "tx-2026-12", [{ id: "t2", desc: "x", valor: 1, data: "2026-12-02", catId: catsA[0].id }])).status, 400);
});
test("vínculo que já estava gravado continua aceito depois que a conta é apagada", async () => {
  const u = await novoUsuario();
  await gravar(u, "contas", [{ id: "velha", nome: "Velha", tipo: "Conta corrente" }]);
  await gravar(u, "tx-2026-11", [{ id: "t1", desc: "antigo", valor: 5, data: "2026-11-02", contaId: "velha" }]);
  await gravar(u, "contas", []);
  const r = await gravar(u, "tx-2026-11", [{ id: "t1", desc: "antigo editado", valor: 6, data: "2026-11-02", contaId: "velha" }]);
  assert.equal(r.status, 200);
});

/* ---------- totais e relatórios ---------- */
test("totais do painel e o resumo do assistente contam só os dados de quem está logado", async () => {
  const a = await novoUsuario(), b = await novoUsuario();
  const mes = new Date().toISOString().slice(0, 7);
  for (const [u, valores] of [[a, [111100, 22200]], [b, [5000]]]) {
    await gravar(u, "contas", [{ id: "c", nome: "Conta", tipo: "Conta corrente" }]);
    await gravar(u, "tx-" + mes, valores.map((valor, i) => ({ id: "t" + i, desc: "gasto", valor, tipo: "desp", data: mes + "-01", contaId: "c", pago: true })));
  }
  const soma = (d) => Object.entries(d.json.fatias).filter(([k]) => k.startsWith("tx-")).flatMap(([, f]) => f.v).reduce((s, t) => s + t.valor, 0);
  assert.equal(soma(await pedir("GET", "/api/dados", como(a))), 133300);
  assert.equal(soma(await pedir("GET", "/api/dados", como(b))), 5000);
  const resumoB = await assistente.aplicarAcoes([{ tipo: "resumo" }], mes + "-15", b.id);
  assert.match(resumoB, /50,00/);
  assert.ok(!/1\.111|1\.333|222,00/.test(resumoB), resumoB);
  await assert.rejects(() => assistente.aplicarAcoes([{ tipo: "resumo" }], mes + "-15", undefined), /usuário obrigatório/);
});

test("respostas do assistente soam naturais e não têm emojis", async () => {
  const u = await novoUsuario();
  const hoje = "2026-12-07";
  const r = await assistente.aplicarAcoes([
    { tipo: "gasto", descricao: "Mercado", valor: 50, data: hoje, pago: true },
    { tipo: "tarefa", titulo: "Ligar para o contador", prazo: "2026-12-08", prioridade: "Urgente" },
    { tipo: "compromisso", titulo: "Reunião com João", data: "2026-12-10", inicio: "15:00" },
    { tipo: "resumo", mes: "2026-12" },
    { tipo: "nao_entendi", pergunta: "Qual foi o valor? 🤔" },
  ], hoje, u.id);
  assert.ok(!/\p{Extended_Pictographic}/u.test(r), r);
  assert.match(r, /anotei o gasto de R\$\s?50,00 com Mercado hoje\. Já está como pago\./);
  assert.match(r, /anotei a tarefa "Ligar para o contador", para amanhã, com prioridade urgente\./);
  assert.match(r, /coloquei na agenda: Reunião com João, quinta-feira, dia 10\/12 às 15:00\./);
  assert.match(r, /Qual foi o valor\?$/);
  assert.equal(assistente.semEmoji("Oi 👋🏽 tudo bem? ✅"), "Oi tudo bem?");
});

test("WhatsApp: a mensagem vai só para os dados do dono do número confirmado", async () => {
  const a = await novoUsuario(), b = await novoUsuario();
  // Número confirmado (por código, ver verificacao.test.mjs): só ele manda na conta.
  await dados.db().sql`UPDATE usuarios SET whatsapp = '5511988887777', whatsapp_verificado = NOW() WHERE id = ${a.id}`;
  assert.equal(await auth.usuarioDoWhatsapp("5511988887777", () => false), a.id);
  assert.equal(await auth.usuarioDoWhatsapp("551188887777", () => false), a.id, "aceita o número sem o 9");
  assert.equal(await auth.usuarioDoWhatsapp("5511900000000", () => false), null);
  // Sem a confirmação ligada, o perfil NÃO cadastra número (ninguém pega o número de outra pessoa digitando).
  const r = await pedir("PUT", "/api/perfil", { ...como(b), corpo: { nome: "B", whatsapp: "5511977776666" } });
  assert.equal(r.status, 200);
  assert.equal(r.json.usuario.whatsapp, "");
  assert.equal(await auth.usuarioDoWhatsapp("5511977776666", () => false), null);
  // Número gravado sem confirmação (cadastro antigo) também não vale.
  await dados.db().sql`UPDATE usuarios SET whatsapp = '5511966665555' WHERE id = ${b.id}`;
  assert.equal(await auth.usuarioDoWhatsapp("5511966665555", () => false), null);
});

/* ---------- administração ---------- */
test("admin: cria usuário com link de convite que vale uma vez; não-admin nem enxerga a área", async () => {
  const adm = await novoUsuario("admin", "Admin"), comum = await novoUsuario();
  assert.equal((await pedir("GET", "/api/admin/usuarios", como(comum))).status, 404);
  assert.equal((await pedir("POST", "/api/admin/usuarios", { ...como(comum), corpo: { nome: "X", email: "x@y.dev" } })).status, 404);

  const email = `convidado-${Date.now()}@teste.dev`;
  const c = await pedir("POST", "/api/admin/usuarios", { ...como(adm), corpo: { nome: "Convidado", email, papel: "usuario", id: "forjado", senha_hash: "x" } });
  assert.equal(c.status, 201);
  assert.notEqual(c.json.usuario.id, "forjado");
  assert.equal(c.json.usuario.senhaDefinida, false);
  const token = c.json.link.split("#senha=")[1];
  assert.ok(token.length > 30);
  assert.equal((await pedir("POST", "/api/link/ver", { corpo: { token } })).json.email, email);
  assert.equal((await pedir("POST", "/api/link/usar", { corpo: { token, senha: "123456789012" } })).status, 400, "senha fraca");
  assert.equal((await pedir("POST", "/api/link/usar", { corpo: { token, senha: "Girafa-Amarela-Pulando" } })).status, 200);
  assert.equal((await pedir("POST", "/api/link/usar", { corpo: { token, senha: "Girafa-Amarela-Pulando2" } })).status, 410, "link usado de novo");
  assert.equal((await pedir("POST", "/api/entrar", { corpo: { email, senha: "Girafa-Amarela-Pulando" }, ip: novoIp() })).status, 200);
  // Categorias do convidado são cópias próprias (ids diferentes das do admin).
  const catsAdm = await dados.dadosDo(adm.id).lerFatia("cats"), catsNovo = await dados.dadosDo(c.json.usuario.id).lerFatia("cats");
  assert.equal(catsAdm.v.length, catsNovo.v.length);
  assert.ok(catsNovo.v.every((x) => !catsAdm.v.some((y) => y.id === x.id)));
  // Ações do admin ficam na auditoria.
  const aud = await pedir("GET", "/api/admin/auditoria", como(adm));
  assert.ok(aud.json.eventos.some((e) => e.acao === "admin_criou_usuario"));
  assert.ok(!JSON.stringify(aud.json).includes("Girafa"), "auditoria sem senhas");
});
test("link de senha vencido não funciona", async () => {
  const u = await novoUsuario();
  const { token } = await auth.criarTokenSenha(u.id, "redefinir");
  await dados.db().sql`UPDATE tokens_senha SET expira = NOW() - INTERVAL '1 minute' WHERE usuario_id = ${u.id}`;
  assert.equal((await pedir("POST", "/api/link/usar", { corpo: { token, senha: "Tatu-Bola-Cantando-9" } })).status, 410);
});
test("admin não lê finanças de outra pessoa por nenhuma rota", async () => {
  const adm = await novoUsuario("admin"), u = await novoUsuario();
  await gravar(u, "tarefas", [{ id: "segredo", titulo: "Tarefa secreta do usuário" }]);
  const tentativas = [
    ["GET", "/api/fatias/tarefas"], ["GET", "/api/dados"], ["GET", "/api/admin/usuarios"], ["GET", "/api/admin/auditoria"],
    ["GET", `/api/admin/usuarios/${u.id}`], ["GET", `/api/admin/usuarios/${u.id}/fatias`], ["GET", `/api/admin/usuarios/${u.id}/dados`],
    ["GET", `/api/fatias/tarefas?usuario=${u.id}`], ["GET", `/api/dados?usuario_id=${u.id}`],
  ];
  for (const [m, c] of tentativas) {
    const r = await pedir(m, c, como(adm));
    assert.ok(!JSON.stringify(r.json || {}).includes("secreta"), `${m} ${c} vazou`);
  }
  const lista = await pedir("GET", "/api/admin/usuarios", como(adm));
  assert.ok(lista.json.usuarios.every((x) => !("senha_hash" in x) && !("v" in x)));
});
test("conta desativada não entra, perde as sessões e os dados ficam guardados", async () => {
  const adm = await novoUsuario("admin"), u = await novoUsuario();
  await gravar(u, "tarefas", [{ id: "t", titulo: "Fica guardada" }]);
  assert.equal((await pedir("PUT", `/api/admin/usuarios/${u.id}/ativo`, { ...como(adm), corpo: { ativo: false } })).status, 200);
  assert.equal((await pedir("GET", "/api/dados", como(u))).status, 401);
  const r = await pedir("POST", "/api/entrar", { corpo: { email: u.email, senha: u.senha }, ip: novoIp() });
  assert.equal(r.status, 401); assert.equal(r.json.mensagem, "E-mail ou senha incorretos.");
  assert.equal((await dados.dadosDo(u.id).lerFatia("tarefas")).v[0].titulo, "Fica guardada");
  assert.equal((await pedir("PUT", `/api/admin/usuarios/${adm.id}/ativo`, { ...como(adm), corpo: { ativo: false } })).status, 400, "não desativa a si mesmo");
  assert.equal((await pedir("PUT", `/api/admin/usuarios/nao-existe/ativo`, { ...como(adm), corpo: { ativo: false } })).status, 404);
});

/* ---------- conta do próprio usuário ---------- */
test("trocar senha: confere a atual, recusa fraca e derruba os outros aparelhos", async () => {
  const u = await novoUsuario();
  const outro = await pedir("POST", "/api/entrar", { corpo: { email: u.email, senha: u.senha }, ip: novoIp() });
  const cookieOutro = cookieDe(outro.cookieDefinido);
  assert.equal((await pedir("POST", "/api/senha", { ...como(u), corpo: { atual: "errada-errada", nova: "Nova-Senha-Forte-1" } })).status, 400);
  assert.equal((await pedir("POST", "/api/senha", { ...como(u), corpo: { atual: u.senha, nova: "1234567890" } })).status, 400);
  assert.equal((await pedir("POST", "/api/senha", { ...como(u), corpo: { atual: u.senha, nova: "Nova-Senha-Forte-1" } })).status, 200);
  assert.equal((await pedir("GET", "/api/dados", como(u))).status, 200, "este aparelho continua");
  assert.equal((await pedir("GET", "/api/dados", { cookie: cookieOutro })).status, 401, "o outro saiu");
  assert.equal((await pedir("POST", "/api/entrar", { corpo: { email: u.email, senha: "Nova-Senha-Forte-1" }, ip: novoIp() })).status, 200);
});
test("perfil e cadastro não deixam escolher papel, id ou dono (mass assignment)", async () => {
  const u = await novoUsuario();
  await pedir("PUT", "/api/perfil", { ...como(u), corpo: { nome: "Novo Nome", papel: "admin", id: "u-admin", ativo: false, email: "outro@x.dev" } });
  const eu = await auth.usuarioPorId(u.id);
  assert.equal(eu.papel, "usuario"); assert.equal(eu.nome, "Novo Nome"); assert.equal(eu.email, u.email); assert.equal(eu.ativo, true);
  // Cadastro aberto desligado por padrão: a rota nem existe.
  assert.equal((await pedir("POST", "/api/cadastro", { corpo: { nome: "X", email: "aberto@x.dev", senha: "Gato-Preto-Dormindo" }, ip: novoIp() })).status, 404);
  await auth.gravarAjuste("cadastro_aberto", true);
  const r = await pedir("POST", "/api/cadastro", { corpo: { nome: "X", email: "aberto@x.dev", senha: "Gato-Preto-Dormindo", papel: "admin", usuario_id: "u-admin" }, ip: novoIp() });
  assert.equal(r.status, 201); assert.equal(r.json.usuario.papel, "usuario");
  await auth.gravarAjuste("cadastro_aberto", false);
  // Gravar fatia não aceita usuario_id no corpo: o dono é sempre quem está logado.
  await pedir("PUT", "/api/fatias/tarefas", { ...como(u), corpo: { v: [{ id: "a", titulo: "minha" }], versao: 0, usuario_id: "u-admin" } });
  assert.equal((await dados.dadosDo("u-admin").lerFatia("tarefas"))?.v?.[0]?.titulo === "minha", false);
});
// O primeiro acesso é testado em migracao.test.mjs, num banco recém-migrado.
