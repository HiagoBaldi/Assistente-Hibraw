// Ponte para o bot do WhatsApp (Baileys), que roda num servidor à parte.
//   POST /api/bot   Authorization: Bearer <HIBRAW_BOT_TOKEN>
//   corpo { id, de, texto, midia? }  ->  { resposta }  (ou { repetida: true } se a mesma mensagem chegar de novo)
//   midia: { tipo: "audio"|"imagem"|"documento", mimetype, nome, dados (base64) } — áudio, foto ou PDF, até 15 MB.
// O bot só repassa; quem entende, grava e monta a resposta é o Hibraw (mesma lógica do webhook da Meta).
import { createHash, timingSafeEqual } from "node:crypto";
import { db } from "../lib/dados.mjs";
import { processarMensagem } from "../lib/assistente.mjs";
import { numeroPermitido } from "../lib/numeros.mjs";
import { usuarioDoWhatsapp } from "../lib/auth.mjs";
import { lerMidia } from "../lib/midia.mjs";

const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const sha = (s) => createHash("sha256").update(String(s)).digest();

export default async (req) => {
  if (req.method !== "POST") return json({ erro: "método não permitido" }, 405);
  const certo = process.env.HIBRAW_BOT_TOKEN;
  if (!certo) return json({ erro: "HIBRAW_BOT_TOKEN não configurado" }, 503);
  const enviado = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!timingSafeEqual(sha(enviado), sha(certo))) return json({ erro: "token" }, 401);

  const corpo = await req.json().catch(() => null);
  const id = typeof corpo?.id === "string" ? corpo.id.slice(0, 120) : "";
  const texto = typeof corpo?.texto === "string" ? corpo.texto.slice(0, 2000) : "";
  const midia = corpo?.midia ? lerMidia(corpo.midia) : null;
  if (!id || (!texto.trim() && !midia)) return json({ erro: "corpo inválido" }, 400);
  if (midia?.erro === "grande") return json({ resposta: "Esse arquivo é grande demais pra mim (o limite é 15 MB). Se for um extrato, tenta mandar só o mês que interessa." });
  if (midia?.erro) return json({ resposta: "Esse tipo de arquivo eu ainda não consigo ler. Me manda em PDF ou como foto que eu leio pra você." });
  const usuarioId = await usuarioDoWhatsapp(corpo.de, numeroPermitido);
  if (!usuarioId) return json({ erro: "número não autorizado" }, 403);

  // Ignora a mesma mensagem repetida (o bot pode reenviar se a conexão cair).
  const nova = await db().sql`INSERT INTO mensagens_whatsapp (id) VALUES (${"bl:" + id}) ON CONFLICT (id) DO NOTHING RETURNING id`;
  if (!nova.length) return json({ repetida: true });

  try {
    return json({ resposta: await processarMensagem(texto, usuarioId, { midia }) });
  } catch (e) {
    console.error("bot: erro ao processar", e?.message || "erro"); // só a mensagem: o objeto pode trazer o texto do usuário
    try { await db().sql`DELETE FROM mensagens_whatsapp WHERE id = ${"bl:" + id}`; } catch {}
    return json({ resposta: "Não consegui registrar agora. Pode tentar de novo daqui a pouco?" });
  }
};

export const config = { path: "/api/bot" };
