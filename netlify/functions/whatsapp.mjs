// Webhook do WhatsApp (API oficial da Meta).
//   GET  /whatsapp  verificação do webhook (hub.challenge)
//   POST /whatsapp  mensagens recebidas: confere a assinatura, aceita só os números autorizados,
//                   registra no Hibraw e responde no WhatsApp.
// Variáveis de ambiente: WHATSAPP_VERIFY_TOKEN, WHATSAPP_APP_SECRET, WHATSAPP_TOKEN,
// WHATSAPP_PHONE_ID, WHATSAPP_NUMEROS (opcional: números do admin inicial, ex. 5511999998888).
// Cada usuário liga o próprio número em "Minha conta"; a mensagem vai só para os dados dele.
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "../lib/dados.mjs";
import { processarMensagem } from "../lib/assistente.mjs";
import { numeroPermitido } from "../lib/numeros.mjs";
import { usuarioDoWhatsapp } from "../lib/auth.mjs";
import { lerMidia, MAX_MIDIA } from "../lib/midia.mjs";

function assinaturaOk(corpo, cabecalho) {
  const segredo = process.env.WHATSAPP_APP_SECRET;
  if (!segredo || !cabecalho) return false;
  const esperado = Buffer.from("sha256=" + createHmac("sha256", segredo).update(corpo, "utf8").digest("hex"));
  const recebido = Buffer.from(cabecalho);
  return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
}

async function enviar(para, texto, phoneIdMeta) {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) return false; // modo de teste: sem token, não envia nada
  const phoneId = process.env.WHATSAPP_PHONE_ID || phoneIdMeta;
  const versao = process.env.WHATSAPP_API_VERSAO || "v23.0";
  const r = await fetch(`https://graph.facebook.com/${versao}/${phoneId}/messages`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: para, type: "text", text: { body: texto.slice(0, 4000) } }),
  });
  if (!r.ok) console.error("whatsapp: falha ao enviar (se for 401/190, o token venceu)", r.status, await r.text());
  else console.log("whatsapp: resposta enviada");
  return r.ok;
}

// Baixa da Meta o áudio, a foto ou o PDF da mensagem. Devolve a mídia conferida por lerMidia(), ou { erro }.
async function baixarMidia(m) {
  const token = process.env.WHATSAPP_TOKEN;
  const item = m[m.type];
  if (!token || !item?.id) return { erro: "sem_token" };
  const versao = process.env.WHATSAPP_API_VERSAO || "v23.0";
  const info = await fetch(`https://graph.facebook.com/${versao}/${encodeURIComponent(item.id)}`, { headers: { authorization: `Bearer ${token}` } });
  if (!info.ok) return { erro: "download" };
  const { url, mime_type, file_size } = await info.json();
  if (Number(file_size) > MAX_MIDIA) return { erro: "grande" };
  if (!/^https:\/\/[^/]+\.(fbsbx\.com|fbcdn\.net|whatsapp\.net|facebook\.com)\//.test(url || "")) return { erro: "download" };
  const r = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (!r.ok) return { erro: "download" };
  const dados = Buffer.from(await r.arrayBuffer());
  const tipo = m.type === "audio" ? "audio" : m.type === "image" ? "imagem" : "documento";
  return lerMidia({ tipo, mimetype: mime_type || item.mime_type, nome: item.filename || "", dados: dados.toString("base64") });
}

async function tratar(m, phoneIdMeta) {
  const final = String(m.from || "").slice(-4); // só os 4 últimos dígitos no registro
  const usuarioId = await usuarioDoWhatsapp(m.from, numeroPermitido);
  if (!usuarioId) {
    console.warn(`whatsapp: número final ${final} não está ligado a nenhuma conta, mensagem ignorada`);
    return null;
  }
  console.log(`whatsapp: mensagem recebida do número final ${final} (tipo ${m.type})`);
  // Ignora reenvios da mesma mensagem.
  const nova = await db().sql`INSERT INTO mensagens_whatsapp (id) VALUES (${m.id}) ON CONFLICT (id) DO NOTHING RETURNING id`;
  if (!nova.length) return null;

  let resposta;
  const comMidia = ["audio", "image", "document"].includes(m.type);
  if (!comMidia && (m.type !== "text" || !m.text?.body)) {
    resposta = "Por enquanto eu entendo texto, áudio, foto e PDF. Mande \"ajuda\" para ver exemplos.";
  } else {
    try {
      const midia = comMidia ? await baixarMidia(m) : null;
      if (midia?.erro === "grande") resposta = "Esse arquivo é grande demais pra mim (o limite é 15 MB).";
      else if (midia?.erro === "formato") resposta = "Esse tipo de arquivo eu ainda não consigo ler. Me manda em PDF ou como foto que eu leio pra você.";
      else if (midia?.erro) throw new Error("não consegui baixar a mídia");
      else resposta = await processarMensagem(comMidia ? m[m.type].caption || "" : m.text.body, usuarioId, { midia });
    } catch (e) {
      console.error("whatsapp: erro ao processar", e?.message || "erro"); // só a mensagem: o objeto pode trazer o texto do usuário
      // Libera a mensagem: se a Meta reenviar, ela é processada de novo em vez de ser descartada como repetida.
      try { await db().sql`DELETE FROM mensagens_whatsapp WHERE id = ${m.id}`; } catch {}
      resposta = "Não consegui registrar agora. Pode tentar de novo daqui a pouco?";
    }
  }
  const enviada = await enviar(m.from, resposta, phoneIdMeta);
  return { resposta, enviada };
}

export default async (req) => {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const tokenCerto = process.env.WHATSAPP_VERIFY_TOKEN;
    const ok = tokenCerto && url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === tokenCerto;
    return ok ? new Response(url.searchParams.get("hub.challenge") || "") : new Response("proibido", { status: 403 });
  }
  if (req.method !== "POST") return new Response("método não permitido", { status: 405 });

  const corpo = await req.text();
  if (!assinaturaOk(corpo, req.headers.get("x-hub-signature-256"))) {
    // Se aparecer muito: o App secret no Netlify não é o do app da Meta.
    console.warn("whatsapp: assinatura inválida (confira WHATSAPP_APP_SECRET)", req.headers.get("x-hub-signature-256") ? "" : "- sem cabeçalho de assinatura");
    return new Response("assinatura inválida", { status: 401 });
  }

  let dados;
  try { dados = JSON.parse(corpo); } catch { return new Response("ok"); }

  const resultados = [];
  for (const entry of dados.entry || [])
    for (const ch of entry.changes || []) {
      const v = ch.value || {};
      for (const m of v.messages || []) {
        const r = await tratar(m, v.metadata?.phone_number_id);
        if (r) resultados.push(r);
      }
    }
  // Sem WHATSAPP_TOKEN (teste local), devolve as respostas no corpo para conferência.
  return Response.json(process.env.WHATSAPP_TOKEN ? { ok: true } : { ok: true, resultados });
};

export const config = { path: "/whatsapp" };
