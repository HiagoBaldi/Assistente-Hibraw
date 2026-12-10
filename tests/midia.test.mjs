// Áudios, fotos e PDFs pelo WhatsApp: conferência da mídia, transcrição, extrato que espera "sim" e repetidos.
// A IA não é chamada aqui (custa crédito): os testes usam as partes que não dependem dela.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { NetlifyDB } from "@netlify/database-dev";
import { fileURLToPath } from "node:url";

const MIGRACOES = fileURLToPath(new URL("../netlify/database/migrations", import.meta.url));
let banco, auth, dados, senhas, assistente, midia, bot;

before(async () => {
  banco = new NetlifyDB();
  process.env.NETLIFY_DB_URL = await banco.start();
  await banco.applyMigrations(MIGRACOES);
  process.env.HIBRAW_BOT_TOKEN = "token-de-teste";
  for (const k of ["GROQ_API_KEY", "OPENAI_API_KEY", "TRANSCRICAO_URL", "TRANSCRICAO_CHAVE", "WHATSAPP_NUMEROS"]) delete process.env[k];
  auth = await import("../netlify/lib/auth.mjs");
  dados = await import("../netlify/lib/dados.mjs");
  senhas = await import("../netlify/lib/senhas.mjs");
  assistente = await import("../netlify/lib/assistente.mjs");
  midia = await import("../netlify/lib/midia.mjs");
  bot = (await import("../netlify/functions/bot.mjs")).default;
});
after(async () => { await dados.db().pool.end?.().catch(() => {}); await banco.stop(); });

let seq = 0;
async function novoUsuario(whatsapp) {
  const id = await auth.criarUsuario({ nome: "Ana Souza", email: `m${++seq}-${Date.now()}@teste.dev`, papel: "usuario", senhaHash: await senhas.gerarHash("Cavalo-Bateria-Grampo-1") });
  await dados.dadosDo(id).iniciar();
  if (whatsapp) await dados.db().sql`UPDATE usuarios SET whatsapp = ${whatsapp}, whatsapp_verificado = NOW() WHERE id = ${id}`;
  return id;
}
const lancamentos = async (u, mes) => (await dados.dadosDo(u).lerFatias(["tx-" + mes]))["tx-" + mes] || [];
const pedirBot = (corpo) => bot(new Request("http://localhost/api/bot", { method: "POST", headers: { authorization: "Bearer token-de-teste", "content-type": "application/json" }, body: JSON.stringify(corpo) }));

test("confere a mídia: PDF, foto, formato estranho e tamanho", () => {
  const b64 = (s) => Buffer.from(s).toString("base64");
  assert.equal(midia.lerMidia({ tipo: "documento", mimetype: "application/pdf", dados: b64("%PDF-1.7 ...") }).tipo, "pdf");
  assert.equal(midia.lerMidia({ tipo: "documento", mimetype: "application/octet-stream", dados: b64("%PDF-1.4 ...") }).tipo, "pdf", "reconhece PDF pelo começo do arquivo");
  assert.equal(midia.lerMidia({ tipo: "imagem", mimetype: "image/jpeg", dados: b64("jpg") }).tipo, "imagem");
  assert.equal(midia.lerMidia({ tipo: "documento", mimetype: "application/zip", dados: b64("PK") }).erro, "formato");
  assert.equal(midia.lerMidia({ tipo: "audio", mimetype: "audio/ogg; codecs=opus", dados: b64("som") }).mimetype, "audio/ogg");
  assert.equal(midia.lerMidia({ tipo: "audio", dados: "A".repeat(21 * 1024 * 1024) }).erro, "grande");
  assert.equal(midia.lerMidia({ tipo: "video", dados: b64("x") }).erro, "midia inválida");
  const bloco = midia.blocoParaIA(midia.lerMidia({ tipo: "documento", mimetype: "application/pdf", dados: b64("%PDF-1.7") }));
  assert.equal(bloco.type, "document");
  assert.equal(bloco.source.media_type, "application/pdf");
});

test("transcrição: usa a Groq quando tem a chave, em português, e devolve o texto", async () => {
  assert.equal(midia.servicoTranscricao({}), null);
  assert.match(midia.servicoTranscricao({ OPENAI_API_KEY: "o" }).url, /openai\.com/);
  let pedido;
  const fetchFn = async (url, init) => { pedido = { url, init }; return { ok: true, json: async () => ({ text: " gastei cinquenta reais no mercado " }) }; };
  const md = midia.lerMidia({ tipo: "audio", mimetype: "audio/ogg", dados: Buffer.from("som").toString("base64") });
  const texto = await midia.transcrever(md, { fetchFn, env: { GROQ_API_KEY: "g", OPENAI_API_KEY: "o" } });
  assert.equal(texto, "gastei cinquenta reais no mercado");
  assert.match(pedido.url, /api\.groq\.com\/openai\/v1\/audio\/transcriptions$/);
  assert.equal(pedido.init.headers.authorization, "Bearer g");
  assert.equal(pedido.init.body.get("language"), "pt");
  assert.equal(pedido.init.body.get("model"), "whisper-large-v3-turbo");
  await assert.rejects(midia.transcrever(md, { fetchFn, env: {} }), midia.SemTranscricao);
  // Serviço próprio no mesmo formato (ex. 9Router no servidor), sem chave.
  await midia.transcrever(md, { fetchFn, env: { TRANSCRICAO_URL: "http://localhost:20128/v1/audio/transcriptions", TRANSCRICAO_MODELO: "groq/whisper-large-v3-turbo", GROQ_API_KEY: "g" } });
  assert.equal(pedido.url, "http://localhost:20128/v1/audio/transcriptions");
  assert.equal(pedido.init.headers.authorization, undefined);
  assert.equal(pedido.init.body.get("model"), "groq/whisper-large-v3-turbo");
  // No mesmo 9Router da IA, usa a chave da IA.
  await midia.transcrever(md, { fetchFn, env: { TRANSCRICAO_URL: "http://localhost:20128/v1/audio/transcriptions", ANTHROPIC_BASE_URL: "http://localhost:20128", ANTHROPIC_API_KEY: "k9" } });
  assert.equal(pedido.init.headers.authorization, "Bearer k9");
});

test("áudio sem serviço de transcrição configurado: avisa com jeito, sem erro", async () => {
  await novoUsuario("5511955554444");
  const r = await pedirBot({ id: "aud1", de: "5511955554444", texto: "", midia: { tipo: "audio", mimetype: "audio/ogg", dados: Buffer.from("som").toString("base64") } });
  assert.equal(r.status, 200);
  assert.match((await r.json()).resposta, /ainda não consigo ouvir áudio/i);
});

test("arquivo que não dá para ler recebe aviso; mensagem vazia sem mídia continua inválida", async () => {
  await novoUsuario("5511944443333");
  const r = await pedirBot({ id: "doc1", de: "5511944443333", midia: { tipo: "documento", mimetype: "application/zip", dados: Buffer.from("PK").toString("base64") } });
  assert.match((await r.json()).resposta, /PDF ou como foto/);
  assert.equal((await pedirBot({ id: "doc2", de: "5511944443333", texto: "" })).status, 400);
});

test("reconhece sim e não do jeito que a gente fala", () => {
  for (const t of ["sim", "Sim, pode lançar!", "pode", "ok", "isso", "manda ver", "Beleza"]) assert.equal(assistente.respostaSimNao(t), "sim", t);
  for (const t of ["não", "Nao, cancela", "esquece", "deixa pra lá"]) assert.equal(assistente.respostaSimNao(t), "nao", t);
  for (const t of ["gastei 50 no mercado", "resumo", "", "sim mas antes me diz quanto gastei com mercado esse mes inteiro"]) assert.equal(assistente.respostaSimNao(t), "", t);
});

test("extrato: pula o que já está no Hibraw, pergunta antes e só lança depois do sim", async () => {
  const u = await novoUsuario();
  const hoje = assistente.hojeBR(), mes = hoje.slice(0, 7), d = (dia) => `${mes}-${String(dia).padStart(2, "0")}`;
  await assistente.aplicarAcoes([{ tipo: "gasto", descricao: "Mercado", valor: 50, data: d(1), pago: true }], hoje, u);
  const lote = [
    { tipo: "gasto", descricao: "Mercado", valor: 50, data: d(1), pago: true }, // já estava
    { tipo: "gasto", descricao: "Farmácia", valor: 32.9, data: d(2), pago: true },
    { tipo: "gasto", descricao: "Pix para Maria", valor: 100, data: d(2), pago: true },
    { tipo: "receita", descricao: "Salário", valor: 3500, data: d(3), pago: true },
    { tipo: "gasto", descricao: "Uber", valor: 18.5, data: d(3), pago: true },
  ];
  const { novas, repetidas } = await assistente.semRepetidos(lote, hoje, u);
  assert.equal(repetidas, 1);
  assert.equal(novas.length, 4);
  const pergunta = assistente.perguntaDoLote(novas, repetidas, "extrato", hoje);
  assert.match(pergunta, /^Li o extrato e achei 4 lançamentos, de \d\d\/\d\d a \d\d\/\d\d: 3 gastos somando R\$\s?151,40 e 1 entrada somando R\$\s?3\.500,00\./);
  assert.match(pergunta, /Deixei de fora 1 que já estava no Hibraw\./);
  assert.match(pergunta, /Posso lançar todos\? Me responde sim ou não\.$/);
  assert.ok(!/\p{Extended_Pictographic}/u.test(pergunta));

  // "não" descarta; nada é lançado.
  await assistente.pendentes.guardar(u, novas);
  assert.match(await assistente.processarMensagem("não", u), /não lancei nada/);
  assert.equal((await lancamentos(u, mes)).length, 1);
  assert.equal(await assistente.pendentes.ler(u), null);

  // "sim" lança tudo de uma vez e responde com um resumo curto.
  await assistente.pendentes.guardar(u, novas);
  const r = await assistente.processarMensagem("Sim, pode lançar", u);
  assert.match(r, /lancei tudo: 3 gastos somando R\$\s?151,40 e 1 entrada somando R\$\s?3\.500,00\./);
  const tx = await lancamentos(u, mes);
  assert.equal(tx.length, 5);
  assert.ok(tx.filter((t) => t.desc !== "Mercado").every((t) => t.pago && t.origem === "whatsapp"));
  assert.equal(await assistente.pendentes.ler(u), null);

  // Mandar o mesmo extrato de novo: tudo repetido.
  await assistente.pendentes.guardar(u, novas);
  assert.match(await assistente.processarMensagem("sim", u), /já estavam todos no Hibraw/);
  assert.equal((await lancamentos(u, mes)).length, 5);
});

test("pendência vencida (mais de 24 h) é ignorada", async () => {
  const u = await novoUsuario();
  await assistente.pendentes.guardar(u, [{ tipo: "gasto", descricao: "X", valor: 10, data: assistente.hojeBR(), pago: true }]);
  await dados.db().sql`UPDATE pendentes_whatsapp SET criado = NOW() - INTERVAL '25 hours' WHERE usuario_id = ${u}`;
  assert.equal(await assistente.pendentes.ler(u), null);
});
