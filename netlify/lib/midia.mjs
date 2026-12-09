// Áudios, fotos e PDFs que chegam pelo WhatsApp.
// - Áudio: vira texto por um serviço de transcrição (Whisper). O Claude não ouve áudio, então isso fica à parte.
//   Variáveis (no .env do servidor):
//     GROQ_API_KEY        chave da Groq (tem plano gratuito): usa o Whisper deles. É o padrão quando existe.
//     OPENAI_API_KEY      ou a chave da OpenAI, se preferir.
//     TRANSCRICAO_URL     opcional: outro serviço no mesmo formato (endpoint /audio/transcriptions),
//                         por exemplo o 9Router no próprio servidor: http://localhost:20128/v1/audio/transcriptions
//     TRANSCRICAO_CHAVE   chave desse outro serviço (pode ficar vazia se ele não pede).
//     TRANSCRICAO_MODELO  modelo (padrão conforme o serviço; no 9Router, ex. groq/whisper-large-v3-turbo).
// - Foto e PDF: vão direto para o Claude, que lê imagem e PDF sozinho. Não precisa de nada a mais.

export const MAX_MIDIA = 15 * 1024 * 1024; // 15 MB depois de decodificado
const IMAGENS = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const tipoBase = (m) => String(m || "").split(";")[0].trim().toLowerCase();

// Confere o que o bot mandou. Devolve { tipo, mimetype, nome, dados: Buffer } ou { erro }.
export function lerMidia(m) {
  if (!m || typeof m !== "object") return { erro: "midia inválida" };
  const tipo = ["audio", "imagem", "documento"].includes(m.tipo) ? m.tipo : "";
  const mimetype = tipoBase(m.mimetype);
  if (!tipo || typeof m.dados !== "string" || !m.dados) return { erro: "midia inválida" };
  if (m.dados.length > Math.ceil(MAX_MIDIA / 3) * 4 + 8) return { erro: "grande" };
  const dados = Buffer.from(m.dados, "base64");
  if (!dados.length) return { erro: "midia inválida" };
  if (dados.length > MAX_MIDIA) return { erro: "grande" };
  let qual = tipo;
  if (tipo !== "audio") {
    if (mimetype === "application/pdf" || dados.subarray(0, 5).toString("latin1") === "%PDF-") qual = "pdf";
    else if (IMAGENS.includes(mimetype)) qual = "imagem";
    else return { erro: "formato" };
  }
  return { tipo: qual, mimetype: qual === "pdf" ? "application/pdf" : mimetype || "audio/ogg", nome: String(m.nome || "").slice(0, 120), dados };
}

// Bloco de conteúdo para o Claude (imagem ou PDF).
export function blocoParaIA(md) {
  const data = md.dados.toString("base64");
  if (md.tipo === "pdf") return { type: "document", source: { type: "base64", media_type: "application/pdf", data } };
  return { type: "image", source: { type: "base64", media_type: md.mimetype, data } };
}

// Qual serviço de transcrição está configurado (ou null).
export function servicoTranscricao(env = process.env) {
  if (env.TRANSCRICAO_URL) {
    // Mesmo roteador da IA (ex. 9Router, que já atende o ANTHROPIC_BASE_URL): sem chave própria, usa a mesma da IA.
    const host = (u) => { try { return new URL(u).host; } catch { return ""; } };
    const mesmo = env.ANTHROPIC_BASE_URL && host(env.ANTHROPIC_BASE_URL) === host(env.TRANSCRICAO_URL);
    return { url: env.TRANSCRICAO_URL, chave: env.TRANSCRICAO_CHAVE || (mesmo ? env.ANTHROPIC_API_KEY || "" : ""), modelo: env.TRANSCRICAO_MODELO || "whisper-1" };
  }
  if (env.GROQ_API_KEY)
    return { url: "https://api.groq.com/openai/v1/audio/transcriptions", chave: env.GROQ_API_KEY, modelo: env.TRANSCRICAO_MODELO || "whisper-large-v3-turbo" };
  if (env.OPENAI_API_KEY)
    return { url: "https://api.openai.com/v1/audio/transcriptions", chave: env.OPENAI_API_KEY, modelo: env.TRANSCRICAO_MODELO || "whisper-1" };
  return null;
}

export class SemTranscricao extends Error {}

const EXTENSOES = { "audio/ogg": "ogg", "audio/opus": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/aac": "m4a", "audio/wav": "wav", "audio/webm": "webm", "audio/amr": "amr" };

// Transcreve o áudio em português. Devolve o texto (pode ser "" se não deu para ouvir nada).
export async function transcrever(md, { fetchFn = fetch, env = process.env } = {}) {
  const s = servicoTranscricao(env);
  if (!s) throw new SemTranscricao("nenhum serviço de transcrição configurado");
  const form = new FormData();
  form.append("file", new Blob([md.dados], { type: md.mimetype }), "audio." + (EXTENSOES[md.mimetype] || "ogg"));
  form.append("model", s.modelo);
  form.append("language", "pt");
  form.append("response_format", "json");
  const r = await fetchFn(s.url, { method: "POST", headers: s.chave ? { authorization: "Bearer " + s.chave } : {}, body: form });
  if (!r.ok) throw new Error("transcrição respondeu " + r.status);
  const d = await r.json();
  return String(d?.text || "").trim();
}
