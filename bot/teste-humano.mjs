// Testes do jeito "humano" de responder (sem WhatsApp): node --test teste-humano.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { lerConfig, dividir, tempoDigitando, Limites, criarHumano, semEmoji } from "./humano.mjs";

test("tira emojis, inclusive com tom de pele e bandeiras", () => {
  assert.equal(semEmoji("✅ Gasto anotado 👍🏽 🇧🇷"), "Gasto anotado");
  assert.equal(semEmoji("linha 1 📊\n⚠️ linha 2"), "linha 1\nlinha 2");
  assert.equal(semEmoji("R$ 50,00 · ok"), "R$ 50,00 · ok", "não mexe em texto normal");
});
test("texto com emoji sai limpo, mas a marca do modo 'voce' continua", async () => {
  const enviados = [];
  const h = criarHumano({ obterSock: () => ({ sendPresenceUpdate: async () => {}, readMessages: async () => {} }),
    enviarTexto: async (_s, _j, t) => { enviados.push(t); return {}; }, cfg: lerConfig({ BOT_HUMANO: "0" }), esperar: async () => {} });
  await h.responder({ key: { id: "X", remoteJid: "1@s.whatsapp.net" } }, "✅ Pronto 👍", "🤖 ");
  await h.responder({ key: { id: "Y", remoteJid: "2@s.whatsapp.net" } }, "✅ Pronto 👍", "");
  assert.deepEqual(enviados, ["🤖 Pronto", "Pronto"]);
});

test("config padrão: humano ligado, online só atendendo", () => {
  const c = lerConfig({});
  assert.equal(c.humano, true); assert.equal(c.digitando, true); assert.equal(c.online, "atendendo");
  assert.deepEqual(c.leitura, [800, 2500]); assert.equal(c.parteMax, 800); assert.equal(c.limiteContato, 10);
});
test("BOT_HUMANO=0 desliga leitura, digitando, online e intervalo", () => {
  const c = lerConfig({ BOT_HUMANO: "0" });
  assert.equal(c.digitando, false); assert.equal(c.ler, false); assert.equal(c.online, "nunca");
  assert.deepEqual(c.leitura, [0, 0]); assert.equal(c.intervaloMs, 0);
});
test("lê faixas e números do .env, ignorando valores inválidos", () => {
  const c = lerConfig({ BOT_LEITURA_MS: "500-900", BOT_DIGITANDO_MS: "1000", BOT_VELOCIDADE: "abc", BOT_ONLINE: "sempre" });
  assert.deepEqual(c.leitura, [500, 900]); assert.deepEqual(c.digitandoMs, [1000, 1000]); assert.equal(c.velocidade, 30); assert.equal(c.online, "sempre");
});

test("texto curto não é dividido", () => assert.deepEqual(dividir("oi", 800), ["oi"]));
test("texto grande é dividido por parágrafos, sem passar do limite", () => {
  const p = "a".repeat(300);
  const partes = dividir([p, p, p, p].join("\n\n"), 700);
  assert.equal(partes.length, 2);
  for (const x of partes) assert.ok(x.length <= 700);
  assert.equal(partes.join("\n\n"), [p, p, p, p].join("\n\n"));
});
test("parágrafo enorme é dividido por frases e palavras", () => {
  const frase = "Esta é uma frase de teste com várias palavras. ";
  const partes = dividir(frase.repeat(60), 200);
  assert.ok(partes.length > 1);
  for (const x of partes) assert.ok(x.length <= 200 && x.length > 0);
});
test("palavra sem espaço maior que o limite é cortada", () => {
  const partes = dividir("x".repeat(250), 100);
  assert.deepEqual(partes.map((p) => p.length), [100, 100, 50]);
});

test("tempo digitando cresce com o tamanho e respeita mínimo e máximo", () => {
  const cfg = lerConfig({});
  const meio = () => 0.5;
  assert.equal(tempoDigitando("ok", cfg, meio), 1200);
  assert.equal(tempoDigitando("x".repeat(5000), cfg, meio), 8000);
  const t = tempoDigitando("x".repeat(90), cfg, meio); // 90 letras / 30 por segundo = 3 s
  assert.equal(t, 3000);
});

test("limite por pessoa por minuto e total por hora", () => {
  const l = new Limites({ limiteContato: 2, limiteHora: 3 });
  const t = 1_000_000;
  assert.equal(l.pode("A", t), "ok"); l.registrar("A", t);
  assert.equal(l.pode("A", t), "ok"); l.registrar("A", t);
  assert.equal(l.pode("A", t + 1000), "contato");
  assert.equal(l.pode("A", t + 61_000), "ok", "passado 1 minuto, libera");
  assert.equal(l.pode("B", t), "ok"); l.registrar("B", t);
  assert.equal(l.pode("C", t), "hora");
  assert.equal(l.pode("C", t + 3_601_000), "ok", "passada 1 hora, libera");
});

// Sock falso que grava a ordem do que aconteceu.
function montar(env = {}) {
  const eventos = [];
  let relogio = 0;
  const sock = {
    sendPresenceUpdate: async (tipo, jid) => eventos.push(`presenca:${tipo}${jid ? ":" + jid : ""}`),
    readMessages: async (keys) => eventos.push(`lida:${keys[0].id}`),
  };
  const agendados = [];
  const h = criarHumano({
    obterSock: () => sock,
    enviarTexto: async (_s, jid, texto) => { eventos.push(`envio:${jid}:${texto}`); return { key: { id: "M" + eventos.length } }; },
    cfg: lerConfig({ BOT_LEITURA_MS: "1000", BOT_INTERVALO_MS: "2000", ...env }),
    esperar: async (ms) => { eventos.push(`espera:${ms}`); relogio += ms; },
    agora: () => relogio,
    rnd: () => 0,
    log: { warn: (m) => eventos.push("aviso:" + m) },
    agendar: (fn, ms) => { agendados.push({ fn, ms }); return agendados.length; },
    cancelar: () => {},
  });
  return { h, eventos, agendados };
}
const msg = (id = "A1", jid = "5511@s.whatsapp.net") => ({ key: { id, remoteJid: jid } });

test("responde como gente: online, lê, espera, digita e depois envia", async () => {
  const { h, eventos, agendados } = montar();
  const r = await h.responder(msg(), "Gasto registrado", "🤖 ");
  assert.equal(r.length, 1);
  assert.deepEqual(eventos, [
    "presenca:available", "lida:A1", "espera:1000",
    "presenca:composing:5511@s.whatsapp.net", "espera:1200", "presenca:paused:5511@s.whatsapp.net",
    "envio:5511@s.whatsapp.net:🤖 Gasto registrado",
  ]);
  assert.equal(agendados.length, 1, "programa ficar offline depois");
  await agendados[0].fn();
  assert.equal(eventos.at(-1), "presenca:unavailable");
});

test("mensagem grande sai em partes, cada uma digitada e com a marca", async () => {
  const { h, eventos } = montar({ BOT_PARTE_MAX: "100" });
  const texto = "a".repeat(90) + "\n\n" + "b".repeat(90);
  const r = await h.responder(msg(), texto, "🤖 ");
  assert.equal(r.length, 2);
  const envios = eventos.filter((e) => e.startsWith("envio:"));
  assert.deepEqual(envios, ["envio:5511@s.whatsapp.net:🤖 " + "a".repeat(90), "envio:5511@s.whatsapp.net:🤖 " + "b".repeat(90)]);
  assert.equal(eventos.filter((e) => e.startsWith("presenca:composing")).length, 2);
});

test("respostas seguidas esperam o intervalo mínimo", async () => {
  const { h, eventos } = montar({ BOT_LEITURA_MS: "0", BOT_DIGITANDO: "0" });
  await Promise.all([h.responder(msg("A1"), "um"), h.responder(msg("A2", "5522@s.whatsapp.net"), "dois")]);
  const i = eventos.indexOf("envio:5511@s.whatsapp.net:um");
  const j = eventos.indexOf("envio:5522@s.whatsapp.net:dois");
  assert.ok(i >= 0 && j > i, "uma de cada vez, na ordem");
  assert.ok(eventos.slice(i, j).includes("espera:2000"), "espera 2 s entre as duas");
});

test("pessoa que manda demais fica sem resposta (limite por minuto)", async () => {
  const { h, eventos } = montar({ BOT_LIMITE_CONTATO: "1", BOT_LEITURA_MS: "0", BOT_DIGITANDO: "0" });
  assert.equal((await h.responder(msg("A1"), "um")).length, 1);
  assert.deepEqual(await h.responder(msg("A2"), "dois"), []);
  assert.ok(eventos.some((e) => e.startsWith("aviso:muitas mensagens")));
});

test("BOT_ONLINE=nunca não aparece online, mas mostra digitando", async () => {
  const { h, eventos, agendados } = montar({ BOT_ONLINE: "nunca" });
  await h.responder(msg(), "oi");
  assert.ok(!eventos.includes("presenca:available"));
  assert.ok(eventos.some((e) => e.startsWith("presenca:composing")));
  assert.equal(agendados.length, 0);
});

test("BOT_HUMANO=0 responde na hora, sem presença nem espera", async () => {
  const { h, eventos } = montar({ BOT_HUMANO: "0", BOT_LEITURA_MS: "0", BOT_INTERVALO_MS: "0" });
  await h.responder(msg(), "oi", "🤖 ");
  assert.deepEqual(eventos, ["envio:5511@s.whatsapp.net:🤖 oi"]);
});

test("envio pedido pelo Hibraw (código) usa a fila e digita, sem marcar como lida", async () => {
  const { h, eventos } = montar();
  await h.enviar("5533@s.whatsapp.net", "Seu código: 123456", "🤖 ");
  assert.ok(!eventos.some((e) => e.startsWith("lida:")));
  assert.ok(eventos.includes("presenca:composing:5533@s.whatsapp.net"));
  assert.equal(eventos.at(-1), "envio:5533@s.whatsapp.net:🤖 Seu código: 123456");
});
