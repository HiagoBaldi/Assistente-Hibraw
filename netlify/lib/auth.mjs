// Usuários, sessões, proteção contra CSRF, bloqueio de tentativas, links de senha e auditoria.
// Nada aqui lê dados financeiros (fatias): isso fica só em dados.mjs, sempre com o dono.
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { db, dadosDo } from "./dados.mjs";
import { variantes } from "./numeros.mjs";

const sha = (s) => createHash("sha256").update(String(s)).digest("hex");
export const iguais = (a, b) => timingSafeEqual(createHash("sha256").update(String(a)).digest(), createHash("sha256").update(String(b)).digest());
export const ADMIN_INICIAL = "u-admin";

/* ---------- e-mail ---------- */
export function normEmail(e) {
  const s = typeof e === "string" ? e.trim().toLowerCase() : "";
  return s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : "";
}
export const nomeValido = (n) => (typeof n === "string" ? n.trim().replace(/\s+/g, " ").slice(0, 80) : "");

/* ---------- cookie de sessão ---------- */
// __Host-: só vale neste domínio exato, com Secure e Path=/. HttpOnly: o JavaScript da página não lê.
export const COOKIE = "__Host-hibraw";
export const DIAS_SESSAO = 14;   // validade máxima da sessão
const DIAS_PARADA = 7;           // sem usar por 7 dias, a sessão vence
export const cookieSessao = (token) =>
  `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${DIAS_SESSAO * 86400}`;
export const cookieApagar = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
function tokenDoCookie(req) {
  const c = req.headers.get("cookie") || "";
  for (const parte of c.split(";")) {
    const [k, ...v] = parte.trim().split("=");
    if (k === COOKIE) { const t = v.join("="); return t.length > 0 && t.length <= 100 ? t : ""; }
  }
  return "";
}

/* ---------- sessões ---------- */
// O token anti-CSRF sai do token da sessão: só quem tem o cookie (HttpOnly) chega nele, e todas as
// abas da mesma sessão usam o mesmo valor.
const csrfDe = (token) => sha("csrf:" + token);
export async function criarSessao(usuarioId) {
  const token = randomBytes(32).toString("base64url"), csrf = csrfDe(token);
  await db().sql`INSERT INTO sessoes (hash, usuario_id, csrf_hash, expira)
    VALUES (${sha(token)}, ${usuarioId}, ${sha(csrf)}, NOW() + ${DIAS_SESSAO + " days"}::interval)`;
  await db().sql`UPDATE usuarios SET ultimo_acesso = NOW() WHERE id = ${usuarioId}`;
  if (Math.random() < 0.05) await db().sql`DELETE FROM sessoes WHERE expira < NOW() OR visto < NOW() - ${DIAS_PARADA + " days"}::interval`;
  return { token, csrf };
}

// Sessão válida do pedido, com o usuário (ativo). null se não houver.
export async function sessaoDe(req) {
  const token = tokenDoCookie(req);
  if (!token) return null;
  const h = sha(token);
  const r = await db().sql`SELECT s.hash, s.csrf_hash, s.visto < NOW() - INTERVAL '5 minutes' AS antiga,
      u.id, u.nome, u.email, u.papel, u.whatsapp, u.whatsapp_verificado IS NOT NULL AS whatsapp_ok, u.reconfirmar_whatsapp
    FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
    WHERE s.hash = ${h} AND s.expira > NOW() AND s.visto > NOW() - ${DIAS_PARADA + " days"}::interval AND u.ativo`;
  if (!r.length) return null;
  const l = r[0];
  if (l.antiga) await db().sql`UPDATE sessoes SET visto = NOW() WHERE hash = ${h}`;
  const csrf = csrfDe(token);
  if (sha(csrf) !== l.csrf_hash) return null;
  return { hash: l.hash, csrf, usuario: { id: l.id, nome: l.nome, email: l.email, papel: l.papel, whatsapp: l.whatsapp || "", whatsappVerificado: !!l.whatsapp_ok, reconfirmarWhatsapp: !!l.reconfirmar_whatsapp } };
}

export function csrfOk(sessao, req) {
  const enviado = req.headers.get("x-csrf-token") || "";
  return !!enviado && enviado.length <= 100 && iguais(enviado, sessao.csrf);
}

export async function encerrarSessao(req) {
  const token = tokenDoCookie(req);
  if (token) await db().sql`DELETE FROM sessoes WHERE hash = ${sha(token)}`;
}
export async function encerrarSessoesDo(usuarioId, excetoHash = "") {
  await db().sql`DELETE FROM sessoes WHERE usuario_id = ${usuarioId} AND hash <> ${excetoHash}`;
}

// Pedido que muda algo precisa vir do próprio site: Origin igual ao do servidor e corpo JSON.
// (Formulários de outros sites não conseguem mandar JSON nem o cabeçalho anti-CSRF.)
export function origemOk(req) {
  const origem = req.headers.get("origin");
  if (req.headers.get("sec-fetch-site") === "cross-site") return false;
  if (origem && origem !== new URL(req.url).origin) return false;
  return (req.headers.get("content-type") || "").toLowerCase().startsWith("application/json");
}

/* ---------- bloqueio de tentativas ---------- */
// Por IP: 10 erros em 15 min. Por e-mail: 5 erros em 15 min. Total: 100 (robôs com muitos IPs).
// Conta qualquer e-mail digitado, exista ou não: o bloqueio não revela quem tem conta.
const JANELA = "15 minutes", MAX_IP = 10, MAX_EMAIL = 5, MAX_TOTAL = 100;
export async function bloqueado(ip, email = "") {
  const r = await db().sql`SELECT
      COUNT(*) FILTER (WHERE ip = ${ip}) AS do_ip,
      COUNT(*) FILTER (WHERE email = ${email}) AS do_email,
      COUNT(*) AS total
    FROM login_falhas WHERE momento > NOW() - ${JANELA}::interval`;
  return Number(r[0].do_ip) >= MAX_IP || (!!email && Number(r[0].do_email) >= MAX_EMAIL) || Number(r[0].total) >= MAX_TOTAL;
}
export async function registrarFalha(ip, email = "") {
  await db().sql`INSERT INTO login_falhas (ip, email) VALUES (${ip}, ${email || null})`;
  if (Math.random() < 0.05) await db().sql`DELETE FROM login_falhas WHERE momento < NOW() - INTERVAL '1 day'`;
}
// Reserva uma tentativa ANTES de conferir a senha: grava primeiro e só depois conta (o que já foi gravado,
// inclusive por pedidos em paralelo). Assim uma rajada de pedidos simultâneos não fura o limite.
// Devolve { ok, id }. Bloqueado: a reserva é desfeita e ok = false. Senha certa: chame liberarTentativa(id).
export async function reservarTentativa(ip, email = "") {
  const [nova] = await db().sql`INSERT INTO login_falhas (ip, email) VALUES (${ip}, ${email || null}) RETURNING id`;
  const [r] = await db().sql`SELECT
      COUNT(*) FILTER (WHERE ip = ${ip}) AS do_ip,
      COUNT(*) FILTER (WHERE email = ${email}) AS do_email,
      COUNT(*) AS total
    FROM login_falhas WHERE momento > NOW() - ${JANELA}::interval`;
  const passou = Number(r.do_ip) > MAX_IP || (!!email && Number(r.do_email) > MAX_EMAIL) || Number(r.total) > MAX_TOTAL;
  if (passou) { await liberarTentativa(nova.id); return { ok: false, id: null }; }
  if (Math.random() < 0.05) await db().sql`DELETE FROM login_falhas WHERE momento < NOW() - INTERVAL '1 day'`;
  return { ok: true, id: nova.id };
}
export async function liberarTentativa(id) {
  if (id) await db().sql`DELETE FROM login_falhas WHERE id = ${id}`;
}
export async function limparFalhas(email) {
  await db().sql`DELETE FROM login_falhas WHERE email = ${email}`;
}

/* ---------- usuários ---------- */
const COLUNAS = (l) => ({ id: l.id, nome: l.nome, email: l.email, papel: l.papel, ativo: l.ativo, whatsapp: l.whatsapp || "",
  criado: l.criado, ultimoAcesso: l.ultimo_acesso, senhaDefinida: !!l.senha_definida, whatsappVerificado: !!l.whatsapp_ok });

export async function usuarioPorEmail(email) {
  const r = await db().sql`SELECT id, nome, email, papel, ativo, senha_hash FROM usuarios WHERE email = ${email}`;
  return r[0] || null;
}
export async function usuarioPorId(id) {
  const r = await db().sql`SELECT id, nome, email, papel, ativo, whatsapp, criado, ultimo_acesso, senha_hash IS NOT NULL AS senha_definida, whatsapp_verificado IS NOT NULL AS whatsapp_ok
    FROM usuarios WHERE id = ${id}`;
  return r.length ? COLUNAS(r[0]) : null;
}
export async function listarUsuarios() {
  const r = await db().sql`SELECT id, nome, email, papel, ativo, whatsapp, criado, ultimo_acesso, senha_hash IS NOT NULL AS senha_definida, whatsapp_verificado IS NOT NULL AS whatsapp_ok
    FROM usuarios ORDER BY criado`;
  return r.map(COLUNAS);
}
// Cria o usuário e as fatias iniciais dele (categorias próprias). Devolve o id, ou null se o e-mail já existe.
export async function criarUsuario({ nome, email, papel = "usuario", senhaHash = null }) {
  const id = randomUUID();
  const r = await db().sql`INSERT INTO usuarios (id, nome, email, papel, senha_hash) VALUES (${id}, ${nome}, ${email}, ${papel}, ${senhaHash})
    ON CONFLICT (email) DO NOTHING RETURNING id`;
  if (!r.length) return null;
  await dadosDo(id).iniciar();
  return id;
}
// Depois de uma redefinição pelo link do administrador: trava a conta até um código no WhatsApp já confirmado.
// (Quem ainda não tem WhatsApp confirmado não é travado: vai confirmar um número de qualquer jeito.)
export async function marcarReconfirmacao(usuarioId) {
  await db().sql`UPDATE usuarios SET reconfirmar_whatsapp = TRUE WHERE id = ${usuarioId} AND whatsapp_verificado IS NOT NULL`;
}
export async function definirSenha(usuarioId, senhaHash) {
  await db().sql`UPDATE usuarios SET senha_hash = ${senhaHash} WHERE id = ${usuarioId}`;
}
export async function senhaHashDe(usuarioId) {
  const r = await db().sql`SELECT senha_hash FROM usuarios WHERE id = ${usuarioId}`;
  return r[0]?.senha_hash || null;
}
export async function definirAtivo(usuarioId, ativo) {
  await db().sql`UPDATE usuarios SET ativo = ${!!ativo} WHERE id = ${usuarioId}`;
  if (!ativo) await encerrarSessoesDo(usuarioId);
}
export async function adminsAtivos() {
  const r = await db().sql`SELECT COUNT(*) AS n FROM usuarios WHERE papel = 'admin' AND ativo`;
  return Number(r[0].n);
}
export async function atualizarNome(usuarioId, nome) {
  await db().sql`UPDATE usuarios SET nome = ${nome} WHERE id = ${usuarioId}`;
}
// Dono de um número de WhatsApp (usuário ativo, número CONFIRMADO por código). Sem dono, WHATSAPP_NUMEROS -> admin inicial.
export async function usuarioDoWhatsapp(numero, numeroPermitidoEnv) {
  const vs = [...variantes(numero)].filter(Boolean);
  if (!vs.length) return null;
  const r = await db().sql`SELECT id FROM usuarios WHERE whatsapp = ANY(${vs}) AND ativo AND whatsapp_verificado IS NOT NULL`;
  if (r.length) return r[0].id;
  if (numeroPermitidoEnv(numero)) {
    const a = await db().sql`SELECT id FROM usuarios WHERE id = ${ADMIN_INICIAL} AND ativo`;
    return a.length ? a[0].id : null;
  }
  return null;
}

/* ---------- primeiro acesso ---------- */
// Enquanto nenhum administrador tem senha, a instalação está "sem dono" e aceita o primeiro acesso.
export async function precisaPrimeiroAcesso() {
  const r = await db().sql`SELECT COUNT(*) AS n FROM usuarios WHERE papel = 'admin' AND senha_hash IS NOT NULL`;
  return Number(r[0].n) === 0;
}
// Define nome, e-mail e senha do admin inicial, só se ele ainda não tem senha (atômico).
export async function concluirPrimeiroAcesso({ nome, email, senhaHash }) {
  const r = await db().sql`UPDATE usuarios SET nome = ${nome}, email = ${email}, senha_hash = ${senhaHash}
    WHERE id = ${ADMIN_INICIAL} AND senha_hash IS NULL
      AND NOT EXISTS (SELECT 1 FROM usuarios WHERE papel = 'admin' AND senha_hash IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM usuarios WHERE email = ${email} AND id <> ${ADMIN_INICIAL})
    RETURNING id`;
  if (!r.length) return null;
  // Instalação nova (banco vazio): cria as categorias padrão. Se já houver dados, nada é mexido.
  await dadosDo(ADMIN_INICIAL).iniciar();
  return r[0].id;
}

/* ---------- links de convite e de redefinição de senha ---------- */
const HORAS = { convite: 72, redefinir: 2 };
export async function criarTokenSenha(usuarioId, tipo) {
  const token = randomBytes(32).toString("base64url");
  // Um link novo cancela os anteriores do mesmo usuário.
  await db().sql`UPDATE tokens_senha SET usado = NOW() WHERE usuario_id = ${usuarioId} AND usado IS NULL`;
  await db().sql`INSERT INTO tokens_senha (hash, usuario_id, tipo, expira)
    VALUES (${sha(token)}, ${usuarioId}, ${tipo}, NOW() + ${HORAS[tipo] + " hours"}::interval)`;
  return { token, horas: HORAS[tipo] };
}
// Confere o link sem gastar (para mostrar o nome na tela).
export async function verTokenSenha(token) {
  if (typeof token !== "string" || token.length > 100) return null;
  const r = await db().sql`SELECT t.tipo, u.id, u.nome, u.email FROM tokens_senha t JOIN usuarios u ON u.id = t.usuario_id
    WHERE t.hash = ${sha(token)} AND t.usado IS NULL AND t.expira > NOW() AND u.ativo`;
  return r[0] || null;
}
// Gasta o link (uma vez só) e devolve o usuário.
export async function usarTokenSenha(token) {
  if (typeof token !== "string" || token.length > 100) return null;
  const r = await db().sql`UPDATE tokens_senha t SET usado = NOW() FROM usuarios u
    WHERE t.hash = ${sha(token)} AND t.usado IS NULL AND t.expira > NOW() AND u.id = t.usuario_id AND u.ativo
    RETURNING t.usuario_id, t.tipo, u.email, u.nome`;
  return r[0] || null;
}

/* ---------- ajustes do sistema ---------- */
export async function lerAjuste(chave, padrao = null) {
  const r = await db().sql`SELECT valor FROM ajustes_sistema WHERE chave = ${chave}`;
  return r.length ? r[0].valor : padrao;
}
export async function gravarAjuste(chave, valor) {
  await db().sql`INSERT INTO ajustes_sistema (chave, valor) VALUES (${chave}, ${JSON.stringify(valor)}::jsonb)
    ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`;
}

/* ---------- auditoria ---------- */
// detalhe nunca leva senha, token ou dado financeiro.
export async function auditar({ ator = null, acao, alvo = null, detalhe = null, ip = null }) {
  await db().sql`INSERT INTO auditoria (ator_id, acao, alvo_id, detalhe, ip)
    VALUES (${ator}, ${acao}, ${alvo}, ${detalhe ? JSON.stringify(detalhe) : null}::jsonb, ${ip})`;
}
export async function lerAuditoria(limite = 100) {
  const r = await db().sql`SELECT a.quando, a.acao, a.detalhe, a.ip, at.nome AS ator, al.nome AS alvo
    FROM auditoria a LEFT JOIN usuarios at ON at.id = a.ator_id LEFT JOIN usuarios al ON al.id = a.alvo_id
    ORDER BY a.quando DESC, a.id DESC LIMIT ${limite}`;
  return r;
}
