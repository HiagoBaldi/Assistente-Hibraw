// Testes das regras do bot (não precisam do WhatsApp nem do Baileys instalado): node --test teste.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { MARCA, deveResponder, perguntarHibraw, normalizar } from "./regras.mjs";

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
test("ignora mensagem sem texto (foto, áudio)", () => assert.equal(deveResponder({ ...msg(), message: { imageMessage: {} } }, eu, new Set(), agora), false));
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
