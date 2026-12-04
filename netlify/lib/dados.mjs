// Acesso aos dados financeiros do Hibraw. Este é o ÚNICO arquivo que lê ou grava a tabela `fatias`.
// Tudo passa por dadosDo(usuarioId): sem usuário não há consulta, e toda consulta filtra pelo dono.
// Fatias são pedaços dos dados no mesmo formato da página: cfg, contas, cats, ..., tx-AAAA-MM.
import { getDatabase } from "@netlify/database";
import { problemaDasRefs } from "./refs.mjs";
import { validarFatia } from "./validar-inv.mjs";

let _db = null;
export const db = () => (_db ??= getDatabase());

// Ids válidos de fatia: os mesmos que a página usa.
export const FATIAS = ["cfg", "contas", "cats", "rec", "eventos", "tarefas", "pessoas", "inv", "invlog"];
export const idValido = (id) => typeof id === "string" && (FATIAS.includes(id) || /^tx-\d{4}-\d{2}$/.test(id));

// Categorias padrão. Cada usuário recebe a SUA cópia (ids próprios) ao ser criado; nada é compartilhado.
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

const MAX_BYTES = 2_000_000; // uma fatia não passa de ~2 MB

// Confere formato e conteúdo de uma fatia antes de gravar. Devolve "" ou o problema.
export function problemaDaFatia(id, v) {
  if (!idValido(id)) return "fatia inválida";
  if (id === "cfg" ? !v || typeof v !== "object" || Array.isArray(v) : !Array.isArray(v)) return "formato inválido";
  if (JSON.stringify(v).length > MAX_BYTES) return "fatia grande demais";
  if (Array.isArray(v) && v.some((x) => !x || typeof x !== "object" || Array.isArray(x))) return "item inválido";
  if (id === "inv" || id === "invlog") return validarFatia(id, v);
  return "";
}

// Fatias que guardam ids usados como referência por outras (contas de um lançamento etc.).
const FATIAS_REF = ["contas", "cats", "pessoas", "inv"];

export function dadosDo(usuarioId) {
  if (typeof usuarioId !== "string" || !usuarioId) throw new Error("dadosDo: usuário obrigatório");
  const u = usuarioId;

  // Lê, dentro da transação, as fatias que servem de referência, para checar os vínculos.
  async function refsDoUsuario(client, ignorar) {
    const r = await client.query("SELECT id, v FROM fatias WHERE usuario_id = $1 AND id = ANY($2)", [u, FATIAS_REF.filter((x) => x !== ignorar)]);
    const out = {};
    for (const id of FATIAS_REF) out[id] = new Set();
    for (const l of r.rows) if (Array.isArray(l.v)) out[l.id] = new Set(l.v.map((x) => x && x.id).filter(Boolean));
    return out;
  }

  return {
    usuarioId: u,

    async lerTudo() {
      const linhas = await db().sql`SELECT id, v, versao FROM fatias WHERE usuario_id = ${u}`;
      const out = {};
      for (const l of linhas) out[l.id] = { v: l.v, versao: l.versao };
      return out;
    },

    async lerFatias(ids) {
      const linhas = await db().sql`SELECT id, v FROM fatias WHERE usuario_id = ${u} AND id = ANY(${ids})`;
      const out = {};
      for (const l of linhas) out[l.id] = l.v;
      return out;
    },

    // Uma fatia só existe para o dono. A de outra pessoa (ou que não existe) volta null -> 404 na API.
    async lerFatia(id) {
      if (!idValido(id)) return null;
      const r = await db().sql`SELECT v, versao FROM fatias WHERE usuario_id = ${u} AND id = ${id}`;
      return r.length ? { v: r[0].v, versao: r[0].versao } : null;
    },

    // Grava com controle de versão. Devolve { versao } ou { conflito, v, versao } ou { erro }.
    async gravarFatia(id, v, versao) {
      const problema = problemaDaFatia(id, v);
      if (problema) return { erro: problema };
      if (!Number.isInteger(versao) || versao < 0) return { erro: "versão inválida" };
      const client = await db().pool.connect();
      try {
        await client.query("BEGIN");
        const r = await client.query("SELECT v, versao FROM fatias WHERE usuario_id = $1 AND id = $2 FOR UPDATE", [u, id]);
        const atual = r.rows.length ? r.rows[0].versao : 0;
        if (atual !== versao) {
          await client.query("ROLLBACK");
          return { conflito: true, v: r.rows[0]?.v ?? null, versao: atual };
        }
        // Vínculos: só pode ligar a contas, categorias, pessoas e itens do PRÓPRIO usuário.
        const refs = await refsDoUsuario(client, FATIAS_REF.includes(id) ? id : null);
        if (FATIAS_REF.includes(id)) refs[id] = new Set(v.map((x) => x && x.id).filter(Boolean));
        const ruim = problemaDasRefs(id, v, r.rows[0]?.v ?? null, refs);
        if (ruim) { await client.query("ROLLBACK"); return { erro: ruim }; }
        const w = await client.query(
          `INSERT INTO fatias (usuario_id, id, v, versao, atualizado) VALUES ($1, $2, $3::jsonb, 1, NOW())
           ON CONFLICT (usuario_id, id) DO UPDATE SET v = EXCLUDED.v, versao = fatias.versao + 1, atualizado = NOW()
           RETURNING versao`,
          [u, id, JSON.stringify(v)]
        );
        await client.query("COMMIT");
        return { versao: w.rows[0].versao };
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },

    // Abre uma transação, trava as fatias pedidas e entrega { id: valor } para a função alterar.
    // Só grava as fatias marcadas em `mudou`. Usado pelo assistente do WhatsApp.
    async comFatias(ids, fn) {
      const client = await db().pool.connect();
      try {
        await client.query("BEGIN");
        const ds = {}, versoes = {};
        const carregar = async (id) => {
          if (!idValido(id)) throw new Error("fatia inválida");
          const r = await client.query("SELECT v, versao FROM fatias WHERE usuario_id = $1 AND id = $2 FOR UPDATE", [u, id]);
          ds[id] = r.rows.length ? r.rows[0].v : valorPadrao(id);
          versoes[id] = r.rows.length ? r.rows[0].versao : 0;
          return ds[id];
        };
        for (const id of ids) await carregar(id);
        const mudou = new Set();
        const extra = async (id) => (id in ds ? ds[id] : carregar(id));
        const resultado = await fn(ds, mudou, extra);
        // Categorias padrão recém-criadas precisam ser gravadas se algum lançamento passou a usá-las.
        if (versoes.cats === 0 && mudou.size) mudou.add("cats");
        for (const id of mudou) {
          const p = problemaDaFatia(id, ds[id]);
          if (p) throw new Error("fatia inválida: " + p);
          await client.query(
            `INSERT INTO fatias (usuario_id, id, v, versao, atualizado) VALUES ($1, $2, $3::jsonb, 1, NOW())
             ON CONFLICT (usuario_id, id) DO UPDATE SET v = EXCLUDED.v, versao = fatias.versao + 1, atualizado = NOW()`,
            [u, id, JSON.stringify(ds[id])]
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
    },

    // Cria as fatias iniciais de um usuário novo (categorias próprias, clonadas do padrão).
    async iniciar() {
      for (const id of ["cfg", "cats"])
        await db().sql`INSERT INTO fatias (usuario_id, id, v) VALUES (${u}, ${id}, ${JSON.stringify(valorPadrao(id))}::jsonb)
          ON CONFLICT (usuario_id, id) DO NOTHING`;
    },
  };
}
