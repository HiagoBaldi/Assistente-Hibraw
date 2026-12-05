// Aplica as migrações (netlify/database/migrations/*.sql) num PostgreSQL próprio, em ordem.
// No Netlify isso acontece sozinho na publicação; no seu servidor, rode:  npm run migrar
//
// Guarda o que já foi aplicado na tabela hibraw_migracoes: rodar de novo não repete nada.
// Cada migração roda numa transação: se der erro, nada daquela migração fica pela metade.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { getDatabase } from "@netlify/database";

const PASTA = fileURLToPath(new URL("../netlify/database/migrations", import.meta.url));

export async function migrar({ connectionString = process.env.NETLIFY_DB_URL, pasta = PASTA, log = console.log } = {}) {
  if (!connectionString) throw new Error("Falta NETLIFY_DB_URL (endereço do PostgreSQL) no arquivo .env.");
  const { pool } = getDatabase({ connectionString });
  const aplicadas = [];
  try {
    await pool.query("CREATE TABLE IF NOT EXISTS hibraw_migracoes (nome TEXT PRIMARY KEY, aplicada TIMESTAMPTZ NOT NULL DEFAULT NOW())");
    const feitas = new Set((await pool.query("SELECT nome FROM hibraw_migracoes")).rows.map((r) => r.nome));
    const arquivos = readdirSync(pasta).filter((f) => /^\d+_[\w-]+\.sql$/.test(f)).sort();
    for (const arq of arquivos) {
      const nome = arq.replace(/\.sql$/, "");
      if (feitas.has(nome)) continue;
      const sql = readFileSync(join(pasta, arq), "utf8");
      const cliente = await pool.connect();
      try {
        await cliente.query("BEGIN");
        await cliente.query(sql);
        await cliente.query("INSERT INTO hibraw_migracoes (nome) VALUES ($1)", [nome]);
        await cliente.query("COMMIT");
      } catch (e) {
        await cliente.query("ROLLBACK").catch(() => {});
        throw new Error(`Migração ${nome} falhou e foi desfeita: ${e.message}`);
      } finally {
        cliente.release();
      }
      aplicadas.push(nome);
      log(`Aplicada: ${nome}`);
    }
    if (!aplicadas.length) log("Banco já está atualizado. Nada a aplicar.");
    return aplicadas;
  } finally {
    await pool.end().catch(() => {});
  }
}

// Rodando direto pela linha de comando (npm run migrar).
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  migrar().catch((e) => { console.error(e.message); process.exit(1); });
}
