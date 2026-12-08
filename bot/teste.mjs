// Testes das regras do bot (não precisam do WhatsApp nem do Baileys instalado): node --test teste.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { MARCA, deveResponder, perguntarHibraw, normalizar, numeroDoRemetente, AVISO_SEM_CONTA, INTERVALO_AVISO_MS, midiaDe, textoDe, AVISO_ARQUIVO, AVISO_GRANDE, MAX_MIDIA } from "./regras.mjs";

const eu = { id: "5511999998888:12@s.whatsapp.net", lid: "123456789:12@lid" };
const agora = 1_800_000_000;
const msg = (o = {}) => ({ key: { id: o.id || "A1", remoteJid: o.chat || "5511999998888@s.whatsapp.net", fromMe: o.fromMe ?? true },
  message: { conversation: o.texto ?? "gastei 50 no mercado" }, messageTimestamp: o.quando ?? agora });

test("responde na conversa 'Você'", () => assert.equal(deveResponder(msg(), eu, new Set(), agora), true));
test("responde na conversa 'Você' pelo LID", () => assert.equal(deveResponder(msg({ chat: "123456789@lid" }), eu, new Set(), agora), true));
test("ignora conversa com outra pessoa (mesmo mensagem sua)", () => assert.equal(deveResponder(msg({ chat: "5521988887777@s.whatsapp.net" }), eu, new Set(), agora), false));
test("ignora mensagem que outra pessoa mandou", () => assert.equal(deveResponder(msg({ chat: "5521988887777@s.whatsapp.net", fromMe: false }), eu, new Set(), agora), false));
test("ignora grupos", () => assert.equal(deveResponder(msg({ chat: "120363000000000000@g.us" }), eu, new Set(), agora), false));
test("ignora a própria resposta do bot (pelo id)", () => assert.equal(deveResponder(msg({ id: "R1" }), eu, new Set(["R1"]), agora), false));
test("ignora a própria resposta do bot (pela marca)", () => assert.equal(deveResponder(msg({ texto: MARCA + "✅ Gasto: Mercado" }), eu, new Set(), agora), false));
test("ignora mensagem antiga (histórico)", () => assert.equal(deveResponder(msg({ quando: agora - 600 }), eu, new Set(), agora), false));
test("responde a foto e áudio (sem texto)", () => {
  assert.equal(deveResponder({ ...msg(), message: { imageMessage: {} } }, eu, new Set(), agora), true);
  assert.equal(deveResponder({ ...msg(), message: { audioMessage: {} } }, eu, new Set(), agora), true);
});
test("ignora figurinha, contato e outras mensagens sem nada para ler", () => assert.equal(deveResponder({ ...msg(), message: { stickerMessage: {} } }, eu, new Set(), agora), false));
test("normaliza o id do aparelho", () => assert.equal(normalizar("5511999998888:12@s.whatsapp.net"), "5511999998888@s.whatsapp.net"));

test("manda id, número e texto para o Hibraw com o token", async () => {
  let pedido;
  const fetchFn = async (url, init) => { pedido = { url, init }; return { ok: true, status: 200, json: async () => ({ resposta: "ok" }) }; };
  const r = await perguntarHibraw(msg(), eu, { url: "https://hibraw.netlify.app/", token: "T", fetchFn });
  assert.equal(r, "ok");
  assert.equal(pedido.url, "https://hibraw.netlify.app/api/bot");
  assert.equal(pedido.init.headers.authorization, "Bearer T");
  assert.deepEqual(JSON.parse(pedido.init.body), { id: "A1", de: "5511999998888", texto: "gastei 50 no mercado" });
});
test("mensagem repetida não gera resposta", async () => {
  const fetchFn = async () => ({ ok: true, status: 200, json: async () => ({ repetida: true }) });
  assert.equal(await perguntarHibraw(msg(), eu, { url: "x", token: "T", fetchFn }), null);
});

// ---------- modo "numero": o bot tem um número só dele e atende várias pessoas ----------
const N = "numero";
const deOutro = (o = {}) => msg({ chat: "5521988887777@s.whatsapp.net", fromMe: false, ...o });
test("número próprio: responde a outra pessoa em conversa individual", () => assert.equal(deveResponder(deOutro(), eu, new Set(), agora, N), true));
test("número próprio: responde a conversa @lid", () => assert.equal(deveResponder(deOutro({ chat: "987654321@lid" }), eu, new Set(), agora, N), true));
test("número próprio: ignora grupos, status e canais", () => {
  for (const chat of ["120363000000000000@g.us", "status@broadcast", "120363000000000001@newsletter"])
    assert.equal(deveResponder(deOutro({ chat }), eu, new Set(), agora, N), false, chat);
});
test("número próprio: ignora o que o próprio número do bot manda", () => {
  assert.equal(deveResponder(deOutro({ fromMe: true }), eu, new Set(), agora, N), false);
  assert.equal(deveResponder(msg(), eu, new Set(), agora, N), false, "conversa 'Você' do bot");
});
test("número próprio: o número de quem mandou vai para o Hibraw", async () => {
  let corpo;
  const fetchFn = async (_u, init) => { corpo = JSON.parse(init.body); return { ok: true, status: 200, json: async () => ({ resposta: "ok" }) }; };
  await perguntarHibraw(deOutro(), eu, { url: "http://localhost:8080", token: "T", fetchFn, modo: N });
  assert.equal(corpo.de, "5521988887777");
});
test("número próprio: em conversa @lid usa o senderPn", () => {
  const m = deOutro({ chat: "987654321@lid" });
  m.key.senderPn = "5531977776666@s.whatsapp.net";
  assert.equal(numeroDoRemetente(m, eu, N), "5531977776666");
});
test("número próprio: sem número identificável avisa e não chama o Hibraw", async () => {
  let chamou = false;
  const fetchFn = async () => { chamou = true; return { ok: true, status: 200, json: async () => ({}) }; };
  assert.equal(await perguntarHibraw(deOutro({ chat: "987654321@lid" }), eu, { url: "x", token: "T", fetchFn, modo: N }), AVISO_SEM_CONTA);
  assert.equal(chamou, false);
});
test("número próprio: número sem conta no Hibraw recebe o aviso", async () => {
  const fetchFn = async () => ({ ok: false, status: 403, json: async () => ({}) });
  assert.equal(await perguntarHibraw(deOutro(), eu, { url: "x", token: "T", fetchFn, modo: N }), AVISO_SEM_CONTA);
});
test("modo 'voce' continua igual: número é o do dono", () => assert.equal(numeroDoRemetente(msg(), eu), "5511999998888"));

// ---------- porta local de envio (o Hibraw manda o código de verificação por aqui) ----------
import { criarServidorEnvio } from "./envio.mjs";
async function comServidorEnvio(resposta, fn) {
  const chamadas = [];
  const srv = criarServidorEnvio({ token: "segredo-do-bot", enviar: async (n, t) => { chamadas.push([n, t]); return resposta; }, log: { error() {} } });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const post = (corpo, token = "segredo-do-bot", caminho = "/enviar") =>
    fetch(base + caminho, { method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" }, body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) }).then((r) => r.status);
  try { await fn(post, chamadas); } finally { srv.close(); }
}
test("envio: manda a mensagem com o token certo", () => comServidorEnvio("ok", async (post, chamadas) => {
  assert.equal(await post({ numero: "5511988887777", texto: "Seu código é 123456" }), 200);
  assert.deepEqual(chamadas, [["5511988887777", "Seu código é 123456"]]);
}));
test("envio: recusa token errado sem chamar o WhatsApp", () => comServidorEnvio("ok", async (post, chamadas) => {
  assert.equal(await post({ numero: "5511988887777", texto: "x" }, "errado"), 401);
  assert.equal(await post({ numero: "5511988887777", texto: "x" }, ""), 401);
  assert.equal(chamadas.length, 0);
}));
test("envio: recusa número ou texto inválido", () => comServidorEnvio("ok", async (post, chamadas) => {
  for (const corpo of [{ numero: "123", texto: "x" }, { numero: "55119888877770000", texto: "x" }, { numero: "5511988887777", texto: "" },
    { numero: "5511988887777@s.whatsapp.net", texto: "x" }, { numero: "5511988887777", texto: "x".repeat(1001) }, "não é json"])
    assert.equal(await post(corpo), 400, JSON.stringify(corpo));
  assert.equal(chamadas.length, 0);
}));
test("envio: número sem WhatsApp dá 404 e bot desconectado dá 503", async () => {
  await comServidorEnvio("sem_whatsapp", async (post) => assert.equal(await post({ numero: "5511988887777", texto: "x" }), 404));
  await comServidorEnvio("desconectado", async (post) => assert.equal(await post({ numero: "5511988887777", texto: "x" }), 503));
});
test("envio: só existe POST /enviar", () => comServidorEnvio("ok", async (post) => assert.equal(await post({}, "segredo-do-bot", "/outra"), 404)));

test("número próprio: aviso de número sem conta sai no máximo a cada 6 h (sem loop com resposta automática)", async () => {
  const fetchFn = async () => ({ ok: false, status: 403, json: async () => ({}) });
  const avisados = new Map(), t0 = 1_800_000_000_000;
  const opc = (agoraMs) => ({ url: "x", token: "T", fetchFn, modo: N, avisados, agoraMs });
  assert.equal(await perguntarHibraw(deOutro(), eu, opc(t0)), AVISO_SEM_CONTA);
  assert.equal(await perguntarHibraw(deOutro({ id: "A2" }), eu, opc(t0 + 60_000)), null, "segunda mensagem logo depois: silêncio");
  assert.equal(await perguntarHibraw(deOutro({ chat: "5521900001111@s.whatsapp.net" }), eu, opc(t0 + 60_000)), AVISO_SEM_CONTA, "outro número recebe");
  assert.equal(await perguntarHibraw(deOutro({ id: "A3" }), eu, opc(t0 + INTERVALO_AVISO_MS + 1)), AVISO_SEM_CONTA, "depois de 6 h avisa de novo");
});

import { variantesNumero } from "./regras.mjs";
test("número do Brasil: tenta com e sem o 9", () => {
  assert.deepEqual(variantesNumero("5527999998888"), ["5527999998888", "552799998888"]);
  assert.deepEqual(variantesNumero("552799998888"), ["552799998888", "5527999998888"]);
  assert.deepEqual(variantesNumero("14155550123"), ["14155550123"], "fora do Brasil, só o número");
});

// ---------- áudio, foto e PDF ----------
const comMidia = (message) => ({ key: { id: "M1", remoteJid: "5511999998888@s.whatsapp.net", fromMe: true }, message, messageTimestamp: agora });
const respondeOk = (guardar) => async (url, init) => { guardar(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ resposta: "ok" }) }; };
test("reconhece áudio, foto, PDF e documento com legenda", () => {
  assert.deepEqual(midiaDe(comMidia({ audioMessage: { mimetype: "audio/ogg; codecs=opus", fileLength: 2000 } })), { tipo: "audio", mimetype: "audio/ogg; codecs=opus", nome: "", tamanho: 2000 });
  assert.equal(midiaDe(comMidia({ imageMessage: { mimetype: "image/jpeg", caption: "almoço" } })).tipo, "imagem");
  const doc = comMidia({ documentWithCaptionMessage: { message: { documentMessage: { mimetype: "application/pdf", fileName: "extrato.pdf", caption: "extrato de novembro" } } } });
  assert.equal(midiaDe(doc).nome, "extrato.pdf");
  assert.equal(textoDe(doc), "extrato de novembro");
  assert.equal(midiaDe(comMidia({ ephemeralMessage: { message: { audioMessage: {} } } })).tipo, "audio");
});
test("baixa o áudio e manda junto para o Hibraw, em base64", async () => {
  let corpo;
  const r = await perguntarHibraw(comMidia({ audioMessage: { mimetype: "audio/ogg" } }), eu, { url: "x", token: "T", fetchFn: respondeOk((c) => (corpo = c)), baixarMidia: async () => Buffer.from("som") });
  assert.equal(r, "ok");
  assert.deepEqual(corpo.midia, { tipo: "audio", mimetype: "audio/ogg", nome: "", dados: Buffer.from("som").toString("base64") });
  assert.equal(corpo.texto, "");
});
test("foto manda a legenda como texto", async () => {
  let corpo;
  await perguntarHibraw(comMidia({ imageMessage: { mimetype: "image/jpeg", caption: "almoço com o cliente" } }), eu, { url: "x", token: "T", fetchFn: respondeOk((c) => (corpo = c)), baixarMidia: async () => Buffer.from([1, 2]) });
  assert.equal(corpo.texto, "almoço com o cliente");
  assert.equal(corpo.midia.tipo, "imagem");
});
test("arquivo que não sabe ler ou grande demais recebe aviso, sem baixar nem chamar o Hibraw", async () => {
  const nada = async () => { throw new Error("não devia chamar"); };
  assert.equal(await perguntarHibraw(comMidia({ documentMessage: { mimetype: "application/vnd.ms-excel", fileName: "a.xls" } }), eu, { url: "x", token: "T", fetchFn: nada, baixarMidia: nada }), AVISO_ARQUIVO);
  assert.equal(await perguntarHibraw(comMidia({ documentMessage: { mimetype: "application/pdf", fileLength: MAX_MIDIA + 1 } }), eu, { url: "x", token: "T", fetchFn: nada, baixarMidia: nada }), AVISO_GRANDE);
});
