// Modo demonstração: testa o Hibraw inteiro neste computador, sem servidor, sem celular e sem mexer nos dados reais.
//   npm run demo
// - Banco PostgreSQL temporário, em memória: ao fechar (Ctrl+C), tudo some.
// - "WhatsApp de mentira": os códigos de verificação aparecem AQUI no terminal, em vez de chegar no celular.
// - Site em http://127.0.0.1:8091
import http from "node:http";
import { NetlifyDB } from "@netlify/database-dev";

const PORTA_SITE = 8091, PORTA_BOT = 8092;
const SENHA_INSTALACAO = "demonstracao-hibraw";

// "WhatsApp de mentira": recebe o pedido do site e mostra a mensagem no terminal.
const bot = http.createServer((req, res) => {
  let corpo = "";
  req.on("data", (c) => (corpo += c));
  req.on("end", () => {
    try {
      const { numero, texto } = JSON.parse(corpo);
      const codigo = (String(texto).match(/\*(\d{6})\*/) || [])[1];
      console.log("");
      console.log("  ┌──────────────────────────────────────────────┐");
      console.log(`  │  WhatsApp de mentira  →  ${String(numero).padEnd(20)}│`);
      if (codigo) console.log(`  │  CÓDIGO: ${codigo}                              │`);
      console.log("  └──────────────────────────────────────────────┘");
      if (!codigo) console.log("  " + texto);
      res.writeHead(200, { "content-type": "application/json" }); res.end("{}");
    } catch { res.writeHead(400); res.end("{}"); }
  });
});
await new Promise((ok) => bot.listen(PORTA_BOT, "127.0.0.1", ok));

const banco = new NetlifyDB();
process.env.NETLIFY_DB_URL = await banco.start();
process.env.HIBRAW_SENHA = SENHA_INSTALACAO;
process.env.HIBRAW_BOT_TOKEN = "token-da-demonstracao";
process.env.HIBRAW_BOT_ENVIO_URL = `http://127.0.0.1:${PORTA_BOT}`;
process.env.PORTA = String(PORTA_SITE);
const { migrar } = await import("./migrar.mjs");
await migrar({ log: () => {} });
await import("../servidor.mjs");

console.log("");
console.log("  ================= HIBRAW — MODO DEMONSTRAÇÃO =================");
console.log(`  Site:                       http://127.0.0.1:${PORTA_SITE}`);
console.log(`  Senha da instalação:        ${SENHA_INSTALACAO}   (pedida no "Primeiro acesso")`);
console.log("  Códigos do WhatsApp:        aparecem aqui embaixo");
console.log("  Banco temporário: ao fechar com Ctrl+C, tudo some. Seus dados reais não são tocados.");
console.log("  ===============================================================");

const sair = async () => { bot.close(); await banco.stop().catch(() => {}); process.exit(0); };
process.on("SIGINT", sair);
process.on("SIGTERM", sair);
