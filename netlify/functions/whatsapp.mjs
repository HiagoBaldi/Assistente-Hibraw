// Webhook do WhatsApp (API oficial da Meta).
//   GET  /whatsapp  verificação do webhook (hub.challenge)
//   POST /whatsapp  mensagens recebidas: confere a assinatura, aceita só os números autorizados,
//                   registra no Hibraw e responde no WhatsApp.
// Variáveis de ambiente: WHATSAPP_VERIFY_TOKEN, WHATSAPP_APP_SECRET, WHATSAPP_TOKEN,
// WHATSAPP_PHONE_ID, WHATSAPP_NUMEROS (seus números, separados por vírgula, ex. 5511999998888).
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "../lib/dados.mjs";
import { processarMensagem } from "../lib/assistente.mjs";

// No Brasil o WhatsApp às vezes entrega o número sem o 9 do celular. Aceita as duas formas.
function variantes(n) {
  const d = String(n || "").replace(/\D/g, "");
  const out = new Set([d]);
  if (d.startsWith("55") && d.length === 13 && d[4] === "9") out.add(d.slice(0, 4) + d.slice(5));
  if (d.startsWith("55") && d.length === 12) out.add(d.slice(0, 4) + "9" + d.slice(4));
  return out;
}
function numeroPermitido(de) {
  const lista = String(process.env.WHATSAPP_NUMEROS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const meus = new Set(lista.flatMap((n) => [...variantes(n)]));
  return [...variantes(de)].some((v) => meus.has(v));
}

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
  if (!r.ok) console.error("whatsapp: falha ao enviar", r.status, await r.text());
  return r.ok;
}

async function tratar(m, phoneIdMeta) {
  if (!numeroPermitido(m.from)) {
    console.warn("whatsapp: mensagem de número não autorizado ignorada");
    return null;
  }
  // Ignora reenvios da mesma mensagem.
  const nova = await db().sql`INSERT INTO mensagens_whatsapp (id) VALUES (${m.id}) ON CONFLICT (id) DO NOTHING RETURNING id`;
  if (!nova.length) return null;

  let resposta;
  if (m.type !== "text" || !m.text?.body) {
    resposta = "Por enquanto eu só entendo mensagens de texto. Mande \"ajuda\" para ver exemplos.";
  } else {
    try {
      resposta = await processarMensagem(m.text.body);
    } catch (e) {
      console.error("whatsapp: erro ao processar", e);
      resposta = "⚠️ Não consegui registrar agora. Tente de novo em instantes.";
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
  if (!assinaturaOk(corpo, req.headers.get("x-hub-signature-256"))) return new Response("assinatura inválida", { status: 401 });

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
