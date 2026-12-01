// API do painel: lê e grava as fatias de dados. Toda chamada exige a senha do Hibraw.
//   GET /api/dados               -> { fatias: { id: { v, versao } } }
//   PUT /api/fatias/:id          corpo { v, versao }  -> { versao } ou 409 { v, versao } se alguém gravou antes
import { db, idValido, lerTudo, senhaConfere } from "../lib/dados.mjs";

const json = (dados, status = 200) =>
  new Response(JSON.stringify(dados), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export default async (req) => {
  if (!process.env.HIBRAW_SENHA) return json({ erro: "HIBRAW_SENHA não configurada no Netlify" }, 503);
  if (!senhaConfere(req)) {
    await new Promise((r) => setTimeout(r, 700)); // atrasa tentativas de adivinhar a senha
    return json({ erro: "senha" }, 401);
  }
  const url = new URL(req.url);
  const partes = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);

  try {
    if (req.method === "GET" && partes[0] === "dados") return json({ fatias: await lerTudo() });

    if (req.method === "PUT" && partes[0] === "fatias" && partes[1]) {
      const id = decodeURIComponent(partes[1]);
      if (!idValido(id)) return json({ erro: "fatia inválida" }, 400);
      const corpo = await req.json().catch(() => null);
      if (!corpo || !("v" in corpo) || !Number.isInteger(corpo.versao)) return json({ erro: "corpo inválido" }, 400);
      if (id === "cfg" ? typeof corpo.v !== "object" || Array.isArray(corpo.v) : !Array.isArray(corpo.v))
        return json({ erro: "formato inválido" }, 400);

      const client = await db().pool.connect();
      try {
        await client.query("BEGIN");
        const r = await client.query("SELECT v, versao FROM fatias WHERE id = $1 FOR UPDATE", [id]);
        const atual = r.rows.length ? r.rows[0].versao : 0;
        if (atual !== corpo.versao) {
          await client.query("ROLLBACK");
          return json({ conflito: true, v: r.rows[0]?.v ?? null, versao: atual }, 409);
        }
        const w = await client.query(
          `INSERT INTO fatias (id, v, versao, atualizado) VALUES ($1, $2::jsonb, 1, NOW())
           ON CONFLICT (id) DO UPDATE SET v = EXCLUDED.v, versao = fatias.versao + 1, atualizado = NOW()
           RETURNING versao`,
          [id, JSON.stringify(corpo.v)]
        );
        await client.query("COMMIT");
        return json({ versao: w.rows[0].versao });
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    }
    return json({ erro: "não encontrado" }, 404);
  } catch (e) {
    console.error("api", e);
    return json({ erro: "falha no servidor" }, 500);
  }
};

export const config = { path: ["/api/dados", "/api/fatias/*"] };
