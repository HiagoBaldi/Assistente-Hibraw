// Bot do Hibraw no WhatsApp (Baileys, conexão não oficial — o número pode ser banido pelo WhatsApp).
// Variáveis de ambiente:
//   HIBRAW_URL        endereço do site. No mesmo servidor do Hibraw: http://localhost:8080
//   HIBRAW_BOT_TOKEN  o mesmo valor configurado no Hibraw (.env ou Netlify)
//   BOT_MODO          "voce" (padrão: seu número, conversa "Você") ou "numero" (número só do bot, atende todo mundo)
//   BOT_NUMERO        seu número com país e DDD, só dígitos (para gerar o código de pareamento)
//   AUTH_DIR          pasta onde a sessão do WhatsApp fica salva (num volume persistente). Padrão: ./auth
import * as B from "baileys";
import pino from "pino";
// O Baileys 6 é CommonJS: dependendo do Node, as funções vêm direto ou dentro de "default".
const L = B.makeWASocket ? B : B.default;
const makeWASocket = L.makeWASocket || L.default;
const { DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion } = L;
import { MARCA, deveResponder, perguntarHibraw } from "./regras.mjs";

const { HIBRAW_URL, HIBRAW_BOT_TOKEN, BOT_NUMERO } = process.env;
const MODO = process.env.BOT_MODO === "numero" ? "numero" : "voce";
const AUTH_DIR = process.env.AUTH_DIR || "./auth";
for (const [k, v] of Object.entries({ HIBRAW_URL, HIBRAW_BOT_TOKEN })) if (!v) { console.error(`Falta a variável ${k}.`); process.exit(1); }

const enviadas = new Set(); // ids das respostas do bot (para não responder a si mesmo)
const lembrar = (id) => { enviadas.add(id); if (enviadas.size > 500) enviadas.delete(enviadas.values().next().value); };

async function iniciar() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
  const sock = makeWASocket({ auth: state, version, logger: pino({ level: "warn" }), markOnlineOnConnect: false, syncFullHistory: false });
  sock.ev.on("creds.update", saveCreds);

  // Primeira vez: gera um código de 8 letras para digitar no celular (Dispositivos conectados > Conectar com número).
  if (!sock.authState.creds.registered) {
    if (!BOT_NUMERO) { console.error("Falta BOT_NUMERO para gerar o código de pareamento."); process.exit(1); }
    setTimeout(async () => {
      try {
        const codigo = await sock.requestPairingCode(BOT_NUMERO.replace(/\D/g, ""));
        console.log(`\n=== CÓDIGO DE PAREAMENTO: ${codigo} ===\nNo celular: WhatsApp > Dispositivos conectados > Conectar dispositivo > Conectar com número de telefone.\n`);
      } catch (e) { console.error("Não consegui gerar o código de pareamento:", e.message); }
    }, 3000);
  }

  sock.ev.on("connection.update", ({ connection, lastDisconnect }) => {
    if (connection === "open") console.log(MODO === "numero" ? "Conectado ao WhatsApp. Atendendo as conversas individuais deste número." : "Conectado ao WhatsApp. Mande mensagens na conversa \"Você\".");
    if (connection === "close") {
      const codigo = lastDisconnect?.error?.output?.statusCode;
      if (codigo === DisconnectReason.loggedOut) { console.error("A sessão foi desconectada no celular. Apague a pasta de sessão e pareie de novo."); process.exit(1); }
      console.warn("Conexão caiu, reconectando em 5 s…", codigo || "");
      setTimeout(iniciar, 5000);
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return; // ignora histórico
    for (const msg of messages) {
      if (!deveResponder(msg, sock.user, enviadas, Date.now() / 1000, MODO)) continue;
      try {
        const resposta = await perguntarHibraw(msg, sock.user, { url: HIBRAW_URL, token: HIBRAW_BOT_TOKEN, modo: MODO });
        if (!resposta) continue;
        const enviada = await sock.sendMessage(msg.key.remoteJid, { text: MARCA + resposta });
        if (enviada?.key?.id) lembrar(enviada.key.id);
      } catch (e) {
        console.error("Erro:", e.message);
        const aviso = await sock.sendMessage(msg.key.remoteJid, { text: MARCA + "⚠️ Não consegui falar com o Hibraw agora. Tente de novo em instantes." }).catch(() => null);
        if (aviso?.key?.id) lembrar(aviso.key.id);
      }
    }
  });
}

iniciar();
