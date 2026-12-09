// Porta local do bot para o Hibraw mandar mensagens (ex.: o código de verificação do WhatsApp).
//   POST http://127.0.0.1:8081/enviar   Authorization: Bearer <HIBRAW_BOT_TOKEN>   { numero, texto }
//   200 enviado | 404 o número não tem WhatsApp | 503 bot desconectado | 401 token errado | 400 pedido inválido
// Escuta só no próprio computador: ninguém da internet chega aqui. Separado do Baileys para ser testado sozinho.
import http from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";

const sha = (s) => createHash("sha256").update(String(s)).digest();
const MAX = 4096;

// enviar(numero, texto) -> "ok" | "sem_whatsapp" | "desconectado"
export function criarServidorEnvio({ token, enviar, log = console }) {
  if (!token) throw new Error("HIBRAW_BOT_TOKEN é obrigatório para a porta de envio");
  const responder = (res, status, corpo) => { res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(corpo)); };
  return http.createServer((req, res) => {
    if (req.method !== "POST" || req.url !== "/enviar") return responder(res, 404, { erro: "não encontrado" });
    const enviado = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!timingSafeEqual(sha(enviado), sha(token))) return responder(res, 401, { erro: "token" });
    const partes = []; let total = 0;
    req.on("data", (c) => { total += c.length; if (total <= MAX) partes.push(c); });
    req.on("end", async () => {
      if (total > MAX) return responder(res, 413, { erro: "grande demais" });
      let c; try { c = JSON.parse(Buffer.concat(partes).toString("utf8")); } catch { c = null; }
      const numero = typeof c?.numero === "string" ? c.numero : "";
      const texto = typeof c?.texto === "string" ? c.texto.trim() : "";
      if (!/^\d{10,15}$/.test(numero) || !texto || texto.length > 1000) return responder(res, 400, { erro: "pedido inválido" });
      try {
        const r = await enviar(numero, texto);
        if (r === "ok") return responder(res, 200, { ok: true });
        if (r === "sem_whatsapp") return responder(res, 404, { erro: "sem_whatsapp" });
        return responder(res, 503, { erro: "desconectado" });
      } catch (e) {
        log.error("envio: falhou", e?.message || "erro"); // nunca registra o texto (pode ter código)
        return responder(res, 503, { erro: "falhou" });
      }
    });
  });
}
