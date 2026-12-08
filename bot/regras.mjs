// Regras do bot, separadas da conexão com o WhatsApp para poderem ser testadas sozinhas.
// Dois modos (variável BOT_MODO):
//   "voce"   (padrão)  o bot roda no SEU número e só olha a conversa "Você" (mensagens para você mesmo).
//   "numero"           o bot tem um número só dele e responde a conversas individuais de qualquer pessoa.
//                      O Hibraw descobre de quem é a conta pelo número de quem mandou (cadastrado em Minha conta);
//                      número desconhecido recebe um aviso e nada é gravado.
// Grupos, status e canais são sempre ignorados e nunca saem do servidor.

export const MARCA = "🤖 "; // toda resposta do bot começa assim, para ele não responder a si mesmo

const soDigitos = (jid) => String(jid || "").split("@")[0].split(":")[0].replace(/\D/g, "");
// "5511999998888:12@s.whatsapp.net" -> "5511999998888@s.whatsapp.net"
export const normalizar = (jid) => {
  const [usuario, dominio] = String(jid || "").split("@");
  return usuario && dominio ? usuario.split(":")[0] + "@" + dominio : "";
};
const conversaIndividual = (jid) => /@(s\.whatsapp\.net|lid)$/.test(jid);

// Tira os "envelopes" que o WhatsApp põe em volta da mensagem (temporária, visualização única, documento com legenda).
function conteudo(msg) {
  let m = msg?.message || {};
  for (let i = 0; i < 4; i++) {
    const dentro = m.ephemeralMessage?.message || m.viewOnceMessage?.message || m.viewOnceMessageV2?.message
      || m.viewOnceMessageV2Extension?.message || m.documentWithCaptionMessage?.message;
    if (!dentro) break;
    m = dentro;
  }
  return m;
}

export function textoDe(msg) {
  const m = conteudo(msg);
  return m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.documentMessage?.caption || "";
}

// Áudio, foto ou arquivo que veio na mensagem: { tipo: "audio"|"imagem"|"documento", mimetype, nome, tamanho } ou null.
export function midiaDe(msg) {
  const m = conteudo(msg);
  const tam = (x) => Number(x?.fileLength?.low ?? x?.fileLength ?? 0) || 0;
  if (m.audioMessage) return { tipo: "audio", mimetype: m.audioMessage.mimetype || "audio/ogg", nome: "", tamanho: tam(m.audioMessage) };
  if (m.imageMessage) return { tipo: "imagem", mimetype: m.imageMessage.mimetype || "image/jpeg", nome: "", tamanho: tam(m.imageMessage) };
  if (m.documentMessage) return { tipo: "documento", mimetype: m.documentMessage.mimetype || "", nome: m.documentMessage.fileName || "", tamanho: tam(m.documentMessage) };
  return null;
}

// O que o Hibraw sabe ler: áudio (vira texto), foto e PDF. Planilha, Word etc. ainda não.
export const MAX_MIDIA = 15 * 1024 * 1024;
const TIPOS_IMAGEM = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export function midiaAceita(md) {
  if (!md) return false;
  if (md.tipo === "audio") return true;
  const tipo = String(md.mimetype).split(";")[0].trim().toLowerCase();
  return tipo === "application/pdf" || TIPOS_IMAGEM.includes(tipo);
}
export const AVISO_ARQUIVO = "Esse tipo de arquivo eu ainda não consigo ler. Me manda em PDF ou como foto que eu leio pra você.";
export const AVISO_GRANDE = "Esse arquivo é grande demais pra mim (o limite é 15 MB). Se for um extrato, tenta mandar só o mês que interessa.";

// eu = { id: "5511...:12@s.whatsapp.net", lid?: "123...:12@lid" } (sock.user)
// enviadas = Set com os ids das respostas que o próprio bot mandou
export function deveResponder(msg, eu, enviadas, agoraSeg = Date.now() / 1000, modo = "voce") {
  if (!msg?.key || !eu?.id) return false;
  const chat = normalizar(msg.key.remoteJid);
  const minhaConversa = chat && (chat === normalizar(eu.id) || (eu.lid && chat === normalizar(eu.lid)));
  if (modo === "numero") {
    // Número próprio do bot: só o que OUTRAS pessoas mandam, em conversa individual.
    if (!conversaIndividual(chat) || minhaConversa || msg.key.fromMe) return false;
  } else if (!minhaConversa || !msg.key.fromMe) return false; // só a conversa "Você", só o que você escreveu
  if (enviadas.has(msg.key.id)) return false; // resposta do próprio bot
  const texto = textoDe(msg).trim();
  if (texto.startsWith(MARCA.trim())) return false;
  if (!texto && !midiaDe(msg)) return false; // nada que dê para ler (figurinha, contato, localização...)
  const quando = Number(msg.messageTimestamp?.low ?? msg.messageTimestamp ?? 0);
  if (quando && agoraSeg - quando > 120) return false; // mensagem antiga (histórico ao reconectar)
  return true;
}

export const meuNumero = (eu) => soDigitos(eu?.id);

// Número (só dígitos) de quem mandou a mensagem. No modo "voce" é o próprio dono.
// Quando o WhatsApp esconde o número atrás de um id interno (@lid), o Baileys traz o número em senderPn.
export function numeroDoRemetente(msg, eu, modo = "voce") {
  if (modo !== "numero") return meuNumero(eu);
  const k = msg?.key || {};
  for (const j of [k.senderPn, k.participantPn, k.remoteJidAlt, k.remoteJid]) {
    if (typeof j === "string" && /@s\.whatsapp\.net$/.test(j)) return soDigitos(j);
  }
  return "";
}

export const AVISO_SEM_CONTA = "Este número não está ligado a nenhuma conta do Hibraw. Entre no site, abra *Minha conta* e cadastre o seu WhatsApp (com DDI e DDD). Depois é só mandar a mensagem de novo.";

// O aviso para número sem conta sai no máximo uma vez a cada 6 horas por número: se do outro lado houver
// uma resposta automática, os dois robôs não ficam se respondendo para sempre (e o número não vira "spam").
export const INTERVALO_AVISO_MS = 6 * 60 * 60 * 1000;
export function podeAvisar(chave, avisados, agoraMs = Date.now()) {
  const antes = avisados.get(chave);
  if (antes && agoraMs - antes < INTERVALO_AVISO_MS) return false;
  avisados.set(chave, agoraMs);
  if (avisados.size > 5000) avisados.delete(avisados.keys().next().value);
  return true;
}

// Manda o texto para o Hibraw e devolve a resposta (ou null quando não deve responder nada).
// baixarMidia(msg) -> Buffer: baixa o áudio, a foto ou o arquivo da mensagem (no index.mjs, pelo Baileys).
export async function perguntarHibraw(msg, eu, { url, token, fetchFn = fetch, modo = "voce", avisados = new Map(), agoraMs = Date.now(), baixarMidia }) {
  const de = numeroDoRemetente(msg, eu, modo);
  const aviso = () => (podeAvisar(de || normalizar(msg.key.remoteJid), avisados, agoraMs) ? AVISO_SEM_CONTA : null);
  if (!de) return modo === "numero" ? aviso() : null; // sem número não dá para achar a conta
  const corpo = { id: msg.key.id, de, texto: textoDe(msg).trim() };
  const md = midiaDe(msg);
  if (md) {
    if (!midiaAceita(md)) return AVISO_ARQUIVO;
    if (md.tamanho > MAX_MIDIA) return AVISO_GRANDE;
    if (!baixarMidia) return null;
    const dados = await baixarMidia(msg);
    if (!dados?.length) throw new Error("não consegui baixar o arquivo do WhatsApp");
    if (dados.length > MAX_MIDIA) return AVISO_GRANDE;
    corpo.midia = { tipo: md.tipo, mimetype: md.mimetype, nome: md.nome, dados: Buffer.from(dados).toString("base64") };
  }
  const r = await fetchFn(url.replace(/\/$/, "") + "/api/bot", {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
  if (r.status === 401) throw new Error("HIBRAW_BOT_TOKEN diferente do configurado no Hibraw");
  if (r.status === 403) {
    if (modo === "numero") return aviso(); // número sem conta: avisa (no máximo a cada 6 h), não grava nada
    throw new Error("seu número não está cadastrado em Minha conta nem em WHATSAPP_NUMEROS");
  }
  if (!r.ok) throw new Error("Hibraw respondeu " + r.status);
  const d = await r.json();
  return d.repetida ? null : String(d.resposta || "");
}

// Número do Brasil (55 + DDD + 8 ou 9 dígitos): o WhatsApp pode conhecer a conta com ou sem o 9 na frente.
export function variantesNumero(numero) {
  const n = String(numero).replace(/\D/g, ""), lista = [n];
  const m = n.match(/^55(\d{2})(\d{8,9})$/);
  if (m) lista.push(m[2].length === 9 && m[2][0] === "9" ? `55${m[1]}${m[2].slice(1)}` : m[2].length === 8 ? `55${m[1]}9${m[2]}` : n);
  return [...new Set(lista)];
}