// Bot do Hibraw no WhatsApp (Baileys, conexão não oficial — o número pode ser banido pelo WhatsApp).
// Variáveis de ambiente:
//   HIBRAW_URL        endereço do site. No mesmo servidor do Hibraw: http://localhost:8080
//   HIBRAW_BOT_TOKEN  o mesmo valor configurado no Hibraw (.env ou Netlify)
//   BOT_MODO          "voce" (padrão: seu número, conversa "Você") ou "numero" (número só do bot, atende todo mundo)
//   BOT_NUMERO        seu número com país e DDD, só dígitos (para gerar o código de pareamento)
//   AUTH_DIR          pasta onde a sessão do WhatsApp fica salva (num volume persistente). Padrão: ./auth
//   BOT_ENVIO_PORTA   porta local (só 127.0.0.1) por onde o Hibraw manda o código de verificação. Padrão: 8081; 0 desliga
//   BOT_HUMANO, BOT_ONLINE, BOT_LIMITE_* e outras: jeito "humano" de responder (digitando, online, limites). Ver humano.mjs
import * as B from "baileys";
import pino from "pino";
// O Baileys 6 é CommonJS: dependendo do Node, as funções vêm direto ou dentro de "default".
const L = B.makeWASocket ? B : B.default;
const makeWASocket = L.makeWASocket || L.default;
const { DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion, downloadMediaMessage } = L;
import { MARCA, deveResponder, perguntarHibraw, variantesNumero } from "./regras.mjs";
import { criarServidorEnvio } from "./envio.mjs";
import { criarHumano, lerConfig } from "./humano.mjs";

const { HIBRAW_URL, HIBRAW_BOT_TOKEN, BOT_NUMERO } = process.env;
const MODO = process.env.BOT_MODO === "numero" ? "numero" : "voce";
// A marca 🤖 só é necessária no modo "voce" (para o bot não responder a si mesmo na conversa "Você").
// No número próprio do bot as respostas saem como mensagens normais, sem emoji.
const PREFIXO = MODO === "voce" ? MARCA : "";
const AUTH_DIR = process.env.AUTH_DIR || "./auth";
for (const [k, v] of Object.entries({ HIBRAW_URL, HIBRAW_BOT_TOKEN })) if (!v) { console.error(`Falta a variável ${k}.`); process.exit(1); }

const enviadas = new Set(); // ids das respostas do bot (para não responder a si mesmo)
const avisados = new Map(); // número sem conta -> quando recebeu o último aviso
const lembrar = (id) => { enviadas.add(id); if (enviadas.size > 500) enviadas.delete(enviadas.values().next().value); };

let sockAtual = null, conectado = false; // conexão atual (muda a cada reconexão)

const CFG_HUMANO = lerConfig();
const humano = criarHumano({
  obterSock: () => (conectado ? sockAtual : null),
  enviarTexto: async (sock, jid, texto) => { const m = await sock.sendMessage(jid, { text: texto }); if (m?.key?.id) lembrar(m.key.id); return m; },
  cfg: CFG_HUMANO,
});

async function iniciar() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
  const sock = makeWASocket({ auth: state, version, logger: pino({ level: "warn" }), markOnlineOnConnect: CFG_HUMANO.online === "sempre", syncFullHistory: false });
  sock.ev.on("creds.update", saveCreds);
  sockAtual = sock; conectado = false;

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
    if (connection === "open") { conectado = true; humano.aoConectar(); }
    if (connection === "close") conectado = false;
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
        // Áudio, foto ou PDF: o bot baixa e repassa para o Hibraw, que transcreve ou lê o documento.
        const baixarMidia = (m) => downloadMediaMessage(m, "buffer", {}, { logger: pino({ level: "warn" }), reuploadRequest: sock.updateMediaMessage });
        const resposta = await perguntarHibraw(msg, sock.user, { url: HIBRAW_URL, token: HIBRAW_BOT_TOKEN, modo: MODO, avisados, baixarMidia });
        if (!resposta) continue;
        // Não espera: a fila do "humano" manda uma de cada vez, com leitura, digitando e intervalo entre mensagens.
        humano.responder(msg, resposta, PREFIXO).catch((e) => console.error("Erro ao responder:", e.message));
      } catch (e) {
        console.error("Erro:", e.message);
        humano.responder(msg, "Não consegui falar com o Hibraw agora. Pode tentar de novo daqui a pouco?", PREFIXO).catch(() => null);
      }
    }
  });
}

// O Hibraw pede para mandar uma mensagem (código de verificação). Confere antes se o número tem WhatsApp.
// O WhatsApp às vezes recusa a consulta ou o envio com "bad-request" para alguns números (contas no formato novo,
// com id interno "lid", ou números do Brasil guardados com ou sem o 9). Então tenta os endereços possíveis, um por vez.
const detalheErro = (e) => [e?.message, e?.output?.statusCode, e?.data && JSON.stringify(e.data).slice(0, 200)].filter(Boolean).join(" ");
async function enviar(numero, texto) {
  if (!sockAtual || !conectado) return "desconectado";
  let achados = [];
  for (const n of variantesNumero(numero)) {
    try {
      const lista = (await sockAtual.onWhatsApp(n + "@s.whatsapp.net")) || [];
      achados.push(...lista.filter((r) => r?.exists));
    } catch (e) { console.warn(`envio: consulta do número falhou (${detalheErro(e)})`); }
    if (achados.length) break;
  }
  // Consulta falhou para todas as formas: tenta mandar direto para o número digitado.
  const destinos = achados.length ? [...new Set(achados.flatMap((r) => [r.jid, r.lid].filter(Boolean)))] : [numero + "@s.whatsapp.net"];
  let ultimo;
  for (const jid of destinos) {
    try { await humano.enviar(jid, texto, PREFIXO); return "ok"; } // mesma fila e "digitando" das respostas
    catch (e) { ultimo = e; console.warn(`envio: falhou para um dos endereços (${detalheErro(e)}), tentando o próximo`); }
  }
  if (!achados.length && ultimo) return "sem_whatsapp";
  throw ultimo || new Error("sem destino");
}
const PORTA_ENVIO = Number(process.env.BOT_ENVIO_PORTA ?? 8081);
if (PORTA_ENVIO > 0) {
  criarServidorEnvio({ token: HIBRAW_BOT_TOKEN, enviar }).listen(PORTA_ENVIO, "127.0.0.1", () => console.log(`Porta de envio pronta em http://127.0.0.1:${PORTA_ENVIO}`));
}

iniciar();
