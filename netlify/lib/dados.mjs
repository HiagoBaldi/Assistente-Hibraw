// Acesso ao banco do Hibraw, compartilhado pela API do painel e pela função do WhatsApp.
import { getDatabase } from "@netlify/database";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

let _db = null;
export const db = () => (_db ??= getDatabase());

// Ids válidos de fatia: os mesmos que a página usa.
export const FATIAS = ["cfg", "contas", "cats", "rec", "eventos", "tarefas", "pessoas", "inv", "invlog"];
export const idValido = (id) => FATIAS.includes(id) || /^tx-\d{4}-\d{2}$/.test(id);

// Categorias padrão, iguais às da página, para quando o banco ainda está vazio.
const CATS_PADRAO = [
  ["Moradia", "desp"], ["Alimentação", "desp"], ["Transporte", "desp"], ["Saúde", "desp"], ["Lazer", "desp"],
  ["Contas e serviços", "desp"], ["Impostos", "desp"], ["Salário", "rec"], ["Vendas", "rec"], ["Outras receitas", "rec"],
];
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const valorPadrao = (id) => {
  if (id === "cfg") return { nome: "Hibraw", antec: 3, exemplo: false };
  if (id === "cats") return CATS_PADRAO.map(([nome, tipo]) => ({ id: uid(), nome, tipo }));
  return [];
};

/* ---------- login ---------- */
const sha = (s) => createHash("sha256").update(String(s)).digest();
// Compara sem vazar tempo de comparação.
const iguais = (a, b) => timingSafeEqual(sha(a), sha(b));

// HIBRAW_SENHA dá acesso total; HIBRAW_SENHA_LEITURA (opcional) só deixa olhar.
export function papelDaSenha(senha) {
  const total = process.env.HIBRAW_SENHA, leitura = process.env.HIBRAW_SENHA_LEITURA;
  const ehTotal = !!total && iguais(senha || "", total);
  const ehLeitura = !!leitura && iguais(senha || "", leitura);
  return ehTotal ? "total" : ehLeitura ? "leitura" : null;
}

const DIAS_SESSAO = 30;
export async function criarSessao(papel) {
  const token = randomBytes(32).toString("base64url");
  const hash = sha(token).toString("hex");
  await db().sql`INSERT INTO sessoes (hash, papel, expira) VALUES (${hash}, ${papel}, NOW() + ${DIAS_SESSAO + " days"}::interval)`;
  // Limpeza ocasional de sessões vencidas.
  if (Math.random() < 0.05) await db().sql`DELETE FROM sessoes WHERE expira < NOW()`;
  return token;
}
const tokenDe = (req) => (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
// Devolve 'total', 'leitura' ou null.
export async function papelDaSessao(req) {
  const token = tokenDe(req);
  if (!token || token.length > 200) return null;
  const hash = sha(token).toString("hex");
  const r = await db().sql`SELECT papel FROM sessoes WHERE hash = ${hash} AND expira > NOW()`;
  return r.length ? r[0].papel : null;
}
export async function encerrarSessao(req) {
  const token = tokenDe(req);
  if (token && token.length <= 200) await db().sql`DELETE FROM sessoes WHERE hash = ${sha(token).toString("hex")}`;
}

// Bloqueio de tentativas: 10 erros por IP em 15 min, ou 100 no total (contra robôs com muitos IPs).
const JANELA = "15 minutes", MAX_IP = 10, MAX_TOTAL = 100;
export async function bloqueado(ip) {
  const r = await db().sql`SELECT
      COUNT(*) FILTER (WHERE ip = ${ip}) AS do_ip,
      COUNT(*) AS total
    FROM login_falhas WHERE momento > NOW() - ${JANELA}::interval`;
  return Number(r[0].do_ip) >= MAX_IP || Number(r[0].total) >= MAX_TOTAL;
}
export async function registrarFalha(ip) {
  await db().sql`INSERT INTO login_falhas (ip) VALUES (${ip})`;
  if (Math.random() < 0.05) await db().sql`DELETE FROM login_falhas WHERE momento < NOW() - INTERVAL '1 day'`;
}

export async function lerTudo() {
  const linhas = await db().sql`SELECT id, v, versao FROM fatias`;
  const out = {};
  for (const l of linhas) out[l.id] = { v: l.v, versao: l.versao };
  return out;
}

// Abre uma transação, trava as fatias pedidas e entrega um objeto { id: valor } para a função alterar.
// Só grava as fatias marcadas em `mudou`. Cada gravação soma 1 na versão, e a página percebe a mudança.
export async function comFatias(ids, fn) {
  const client = await db().pool.connect();
  try {
    await client.query("BEGIN");
    const ds = {};
    const versoes = {};
    for (const id of ids) {
      const r = await client.query("SELECT v, versao FROM fatias WHERE id = $1 FOR UPDATE", [id]);
      ds[id] = r.rows.length ? r.rows[0].v : valorPadrao(id);
      versoes[id] = r.rows.length ? r.rows[0].versao : 0;
    }
    const mudou = new Set();
    const extra = async (id) => {
      // Permite carregar mais uma fatia no meio do caminho (por exemplo, outro mês de lançamentos).
      if (id in ds) return ds[id];
      const r = await client.query("SELECT v, versao FROM fatias WHERE id = $1 FOR UPDATE", [id]);
      ds[id] = r.rows.length ? r.rows[0].v : valorPadrao(id);
      versoes[id] = r.rows.length ? r.rows[0].versao : 0;
      return ds[id];
    };
    const resultado = await fn(ds, mudou, extra);
    // Categorias padrão recém-criadas precisam ser gravadas se algum lançamento passou a usá-las.
    if (versoes.cats === 0 && mudou.size) mudou.add("cats");
    for (const id of mudou) {
      await client.query(
        `INSERT INTO fatias (id, v, versao, atualizado) VALUES ($1, $2::jsonb, 1, NOW())
         ON CONFLICT (id) DO UPDATE SET v = EXCLUDED.v, versao = fatias.versao + 1, atualizado = NOW()`,
        [id, JSON.stringify(ds[id])]
      );
    }
    await client.query("COMMIT");
    return resultado;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
