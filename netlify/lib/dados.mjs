// Acesso ao banco do Hibraw, compartilhado pela API do painel e pela função do WhatsApp.
import { getDatabase } from "@netlify/database";
import { createHash, timingSafeEqual } from "node:crypto";

let _db = null;
export const db = () => (_db ??= getDatabase());

// Ids válidos de fatia: os mesmos que a página usa.
export const FATIAS = ["cfg", "contas", "cats", "rec", "eventos", "tarefas", "pessoas"];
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

// Compara a senha enviada com HIBRAW_SENHA sem vazar tempo de comparação.
export function senhaConfere(req) {
  const certa = process.env.HIBRAW_SENHA;
  const enviada = req.headers.get("x-hibraw-senha") || "";
  if (!certa) return false;
  const a = createHash("sha256").update(enviada).digest();
  const b = createHash("sha256").update(certa).digest();
  return timingSafeEqual(a, b);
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
