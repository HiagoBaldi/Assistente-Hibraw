// Regras do bot, separadas da conexão com o WhatsApp para poderem ser testadas sozinhas.
// O bot SÓ olha a conversa "Você" (mensagens que você manda para você mesmo). Qualquer outra conversa é ignorada
// e nunca sai do servidor.

export const MARCA = "🤖 "; // toda resposta do bot começa assim, para ele não responder a si mesmo

const soDigitos = (jid) => String(jid || "").split("@")[0].split(":")[0].replace(/\D/g, "");
// "5511999998888:12@s.whatsapp.net" -> "5511999998888@s.whatsapp.net"
export const normalizar = (jid) => {
  const [usuario, dominio] = String(jid || "").split("@");
  return usuario && dominio ? usuario.split(":")[0] + "@" + dominio : "";
};

export function textoDe(msg) {
  const m = msg?.message || {};
  return m.conversation || m.extendedTextMessage?.text || m.ephemeralMessage?.message?.extendedTextMessage?.text || "";
}

// eu = { id: "5511...:12@s.whatsapp.net", lid?: "123...:12@lid" } (sock.user)
// enviadas = Set com os ids das respostas que o próprio bot mandou
export function deveResponder(msg, eu, enviadas, agoraSeg = Date.now() / 1000) {
  if (!msg?.key || !eu?.id) return false;
  const chat = normalizar(msg.key.remoteJid);
  const minhaConversa = chat && (chat === normalizar(eu.id) || (eu.lid && chat === normalizar(eu.lid)));
  if (!minhaConversa || !msg.key.fromMe) return false; // só a conversa "Você", só o que você escreveu
  if (enviadas.has(msg.key.id)) return false; // resposta do próprio bot
  const texto = textoDe(msg).trim();
  if (!texto || texto.startsWith(MARCA.trim())) return false;
  const quando = Number(msg.messageTimestamp?.low ?? msg.messageTimestamp ?? 0);
  if (quando && agoraSeg - quando > 120) return false; // mensagem antiga (histórico ao reconectar)
  return true;
}

export const meuNumero = (eu) => soDigitos(eu?.id);

// Manda o texto para o Hibraw e devolve a resposta (ou null se for repetida).
export async function perguntarHibraw(msg, eu, { url, token, fetchFn = fetch }) {
  const r = await fetchFn(url.replace(/\/$/, "") + "/api/bot", {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ id: msg.key.id, de: meuNumero(eu), texto: textoDe(msg).trim() }),
  });
  if (r.status === 401) throw new Error("HIBRAW_BOT_TOKEN diferente do configurado no Netlify");
  if (r.status === 403) throw new Error("seu número não está em WHATSAPP_NUMEROS no Netlify");
  if (!r.ok) throw new Error("Hibraw respondeu " + r.status);
  const d = await r.json();
  return d.repetida ? null : String(d.resposta || "");
}
