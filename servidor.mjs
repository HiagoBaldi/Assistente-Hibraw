// Servidor próprio do Hibraw (para rodar fora do Netlify, num computador sempre ligado).
// Entrega a pasta public/ e encaminha /api/... e /whatsapp para as MESMAS funções usadas no Netlify.
//
//   npm start            (lê o arquivo .env; veja .env.example e docs/HOSPEDAGEM-WINDOWS.md)
//
// Segurança:
// - Escuta só em 127.0.0.1 (o próprio computador). Quem publica na internet é o Cloudflare Tunnel,
//   que roda na mesma máquina. Por isso os cabeçalhos que ele manda (protocolo e IP do visitante)
//   são confiáveis: ninguém de fora fala direto com este servidor.
// - Os mesmos cabeçalhos de segurança do netlify.toml vão em todas as respostas.
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, normalize, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL(".", import.meta.url));
const PUBLICO = join(RAIZ, "public");
const PORTA = Number(process.env.PORTA || 8080);
const ENDERECO = process.env.ENDERECO || "127.0.0.1";
const MAX_CORPO = 3 * 1024 * 1024; // a maior fatia aceita tem ~2 MB
const MAX_CORPO_BOT = 22 * 1024 * 1024; // o bot manda áudio, foto ou PDF de até 15 MB (em base64 cresce 1/3)

// Só o modo demonstração (scripts/demo.mjs) liga HIBRAW_DEMO_MOLDURA, para o protótipo de celular
// (public/prototipo.html) mostrar o site dentro de uma moldura DA PRÓPRIA ORIGEM. Fora dele, nada pode emoldurar o site.
const MOLDURA = process.env.HIBRAW_DEMO_MOLDURA === "1";
const SEGURANCA = {
  "X-Frame-Options": MOLDURA ? "SAMEORIGIN" : "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors " + (MOLDURA ? "'self'" : "'none'"),
};
const TIPOS = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2",
};

// Rotas: lidas do "config.path" de cada função, igual o Netlify faz.
const FUNCOES = ["api", "bot", "whatsapp"];
const rotas = [];
for (const nome of FUNCOES) {
  const mod = await import(new URL(`./netlify/functions/${nome}.mjs`, import.meta.url));
  for (const p of [].concat(mod.config?.path || [])) {
    const re = new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]+(?:/[^/]+)*") + "$");
    rotas.push({ re, fn: mod.default, nome });
  }
}
const achaRota = (caminho) => rotas.find((r) => r.re.test(caminho));

function lerCorpo(req, MAX_CORPO) {
  return new Promise((ok, erro) => {
    const partes = []; let total = 0;
    // Passou do limite: para de guardar, mas lê até o fim para conseguir responder 413 (sem cortar a conexão).
    req.on("data", (c) => { total += c.length; if (total <= MAX_CORPO) partes.push(c); });
    req.on("end", () => (total > MAX_CORPO ? erro(Object.assign(new Error("grande"), { status: 413 })) : ok(Buffer.concat(partes))));
    req.on("error", erro);
  });
}

async function responder(res, r) {
  const h = { ...SEGURANCA };
  r.headers.forEach((v, k) => { if (k !== "set-cookie") h[k] = v; });
  const cookies = r.headers.getSetCookie?.() || [];
  if (cookies.length) h["set-cookie"] = cookies;
  res.writeHead(r.status, h);
  res.end(Buffer.from(await r.arrayBuffer()));
}

async function arquivo(res, caminho, metodo) {
  let rel;
  try { rel = decodeURIComponent(caminho); } catch { return false; } // endereço mal codificado: 404, não erro
  if (rel.endsWith("/")) rel += "index.html";
  const alvo = normalize(join(PUBLICO, rel));
  if (alvo !== PUBLICO && !alvo.startsWith(PUBLICO + sep)) return false; // nada fora de public/
  let info;
  try { info = await stat(alvo); } catch { return false; }
  if (!info.isFile()) return false;
  const corpo = await readFile(alvo);
  res.writeHead(200, { ...SEGURANCA, "content-type": TIPOS[extname(alvo).toLowerCase()] || "application/octet-stream", "cache-control": "no-cache", "last-modified": info.mtime.toUTCString() });
  res.end(metodo === "HEAD" ? undefined : corpo);
  return true;
}

const servidor = http.createServer(async (req, res) => {
  try {
    const proto = req.headers["x-forwarded-proto"] === "https" ? "https" : "http";
    const host = req.headers.host || `localhost:${PORTA}`;
    // Visitante que chegou pelo Cloudflare em http:// (sem cadeado): manda para o https://.
    // Só quando o Cloudflare diz "http"; o bot e testes locais (sem esse cabeçalho) continuam em http://127.0.0.1.
    if (req.headers["x-forwarded-proto"] === "http" && /^[a-z0-9.-]+(:\d+)?$/i.test(host)) {
      res.writeHead(req.method === "GET" || req.method === "HEAD" ? 301 : 308, { ...SEGURANCA, location: `https://${host}${req.url}` });
      return res.end();
    }
    // Em https, o navegador passa a usar só https neste endereço por 1 ano (HSTS). Sem includeSubDomains:
    // vale só para este endereço, não para os outros do domínio.
    if (proto === "https") res.setHeader("Strict-Transport-Security", "max-age=31536000");
    const url = new URL(req.url, `${proto}://${host}`);
    const rota = achaRota(url.pathname);
    if (rota) {
      const corpo = req.method === "GET" || req.method === "HEAD" ? undefined : await lerCorpo(req, rota.nome === "bot" ? MAX_CORPO_BOT : MAX_CORPO);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (v != null) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
      const pedido = new Request(url, { method: req.method, headers, body: corpo });
      const ip = req.headers["cf-connecting-ip"] || req.socket.remoteAddress || "desconhecido";
      return await responder(res, await rota.fn(pedido, { ip }));
    }
    if ((req.method === "GET" || req.method === "HEAD") && !url.pathname.startsWith("/api/")) {
      if (await arquivo(res, url.pathname, req.method)) return;
    }
    res.writeHead(404, { ...SEGURANCA, "content-type": "application/json" });
    res.end(JSON.stringify({ erro: "não encontrado" }));
  } catch (e) {
    const status = e?.status || 500;
    console.error("servidor: erro", e?.message || "erro");
    if (!res.headersSent) res.writeHead(status, { ...SEGURANCA, "content-type": "application/json" });
    res.end(JSON.stringify({ erro: status === 413 ? "pedido grande demais" : "falha no servidor" }));
  }
});

if (!process.env.NETLIFY_DB_URL) {
  console.error("Falta NETLIFY_DB_URL no arquivo .env (endereço do PostgreSQL). Veja .env.example.");
  process.exit(1);
}
servidor.listen(PORTA, ENDERECO, () => console.log(`Hibraw rodando em http://${ENDERECO}:${PORTA}`));
export { servidor };
