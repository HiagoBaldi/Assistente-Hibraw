// API do painel.
//   POST /api/login   corpo { senha }  -> { token, papel }   (401 senha errada, 429 bloqueado por excesso de erros)
//   POST /api/sair    encerra a sessão do token enviado
//   GET  /api/dados   -> { fatias: { id: { v, versao } }, papel }
//   PUT  /api/fatias/:id  corpo { v, versao } -> { versao } ou 409 { v, versao } se alguém gravou antes
// Tudo, menos o login, exige "Authorization: Bearer <token>". Sessão de leitura não pode gravar (403).
import { bloqueado, criarSessao, db, encerrarSessao, idValido, lerTudo, papelDaSenha, papelDaSessao, registrarFalha } from "../lib/dados.mjs";
import { validarFatia } from "../lib/validar-inv.mjs";

const json = (dados, status = 200) =>
  new Response(JSON.stringify(dados), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export default async (req, context) => {
  if (!process.env.HIBRAW_SENHA) return json({ erro: "HIBRAW_SENHA não configurada no Netlify" }, 503);
  const url = new URL(req.url);
  const partes = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);

  try {
    if (req.method === "POST" && partes[0] === "login") {
      const ip = context?.ip || req.headers.get("x-nf-client-connection-ip") || "desconhecido";
      // Bloqueado responde na hora, sem gastar tempo de função.
      if (await bloqueado(ip)) return json({ erro: "bloqueado", minutos: 15 }, 429);
      const corpo = await req.json().catch(() => null);
      const papel = papelDaSenha(typeof corpo?.senha === "string" ? corpo.senha.slice(0, 200) : "");
      if (!papel) { await registrarFalha(ip); return json({ erro: "senha" }, 401); }
      return json({ token: await criarSessao(papel), papel });
    }
    if (req.method === "POST" && partes[0] === "sair") { await encerrarSessao(req); return json({ ok: true }); }

    const papel = await papelDaSessao(req);
    if (!papel) return json({ erro: "sessao" }, 401);

    if (req.method === "GET" && partes[0] === "dados") return json({ fatias: await lerTudo(), papel });

    if (req.method === "PUT" && partes[0] === "fatias" && partes[1]) {
      if (papel !== "total") return json({ erro: "somente leitura" }, 403);
      const id = decodeURIComponent(partes[1]);
      if (!idValido(id)) return json({ erro: "fatia inválida" }, 400);
      const corpo = await req.json().catch(() => null);
      if (!corpo || !("v" in corpo) || !Number.isInteger(corpo.versao)) return json({ erro: "corpo inválido" }, 400);
      if (id === "cfg" ? typeof corpo.v !== "object" || Array.isArray(corpo.v) : !Array.isArray(corpo.v))
        return json({ erro: "formato inválido" }, 400);
      if (id === "inv" || id === "invlog") {
        const problema = validarFatia(id, corpo.v);
        if (problema) return json({ erro: problema }, 400);
      }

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

export const config = { path: ["/api/login", "/api/sair", "/api/dados", "/api/fatias/*"] };
