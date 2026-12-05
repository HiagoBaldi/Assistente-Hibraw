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
process.env.HIBRAW_DEMO_MOLDURA = "1"; // deixa o protótipo de celular (/prototipo.html) mostrar o site dentro da moldura
const { migrar } = await import("./migrar.mjs");
await migrar({ log: () => {} });
await import("../servidor.mjs");

// Contas prontas (só neste banco temporário): administrador e uma usuária, já com WhatsApp confirmado e alguns
// lançamentos, para abrir direto no painel. Nada disso existe fora da demonstração.
const SENHA_DEMO = "Hibraw-Demonstracao-2026";
const { concluirPrimeiroAcesso, criarUsuario } = await import("../netlify/lib/auth.mjs");
const { db, dadosDo } = await import("../netlify/lib/dados.mjs");
const { gerarHash } = await import("../netlify/lib/senhas.mjs");
const hash = await gerarHash(SENHA_DEMO);
await concluirPrimeiroAcesso({ nome: "Administrador (demo)", email: "admin@demo.hibraw", senhaHash: hash });
const anaId = await criarUsuario({ nome: "Ana Souza (demo)", email: "ana@demo.hibraw", senhaHash: hash });
await db().sql`UPDATE usuarios SET whatsapp = '5511900000001', whatsapp_verificado = NOW() WHERE id = 'u-admin'`;
await db().sql`UPDATE usuarios SET whatsapp = '5511900000002', whatsapp_verificado = NOW() WHERE id = ${anaId}`;

const mes = new Date().toISOString().slice(0, 7), dia = (n) => `${mes}-${String(n).padStart(2, "0")}`;
async function exemplo(uid, banco, salario, aluguel) {
  const d = dadosDo(uid);
  const cats = (await d.lerFatia("cats")).v, cat = (n) => cats.find((c) => c.nome === n)?.id || "";
  const conta = "c-" + uid.slice(0, 6), cartao = "k-" + uid.slice(0, 6);
  const grava = async (f, v) => { const a = await d.lerFatia(f); await d.gravarFatia(f, v, a ? a.versao : 0); };
  await grava("contas", [{ id: conta, nome: banco, tipo: "Conta corrente", saldo: 350000 }, { id: cartao, nome: "Cartão " + banco, tipo: "Cartão de crédito", saldo: 0, venc: 10 }]);
  const tx = (id, desc, valor, tipo, c, dd, pago, contaId = conta) => ({ id, desc, valor, tipo, catId: cat(c), contaId, data: dia(dd), pago });
  await grava("tx-" + mes, [tx("t1", "Salário", salario, "rec", "Salário", 5, true), tx("t2", "Aluguel", aluguel, "desp", "Moradia", 7, true),
    tx("t3", "Supermercado", 48790, "desp", "Alimentação", 9, true, cartao), tx("t4", "Internet", 11990, "desp", "Contas e serviços", 20, false),
    tx("t5", "Cinema", 8800, "desp", "Lazer", 22, false, cartao)]);
  await grava("tarefas", [{ id: "a1", titulo: "Separar recibos do mês", prazo: dia(25), prio: "Normal", proj: "Pessoal", feito: false }]);
}
await exemplo("u-admin", "Nubank", 780000, 210000);
await exemplo(anaId, "Itaú", 520000, 160000);

console.log("");
console.log("  ================= HIBRAW — MODO DEMONSTRAÇÃO =================");
console.log(`  Site:                       http://127.0.0.1:${PORTA_SITE}`);
console.log(`  Protótipo de celular:       http://127.0.0.1:${PORTA_SITE}/prototipo.html`);
console.log("  Contas prontas (senha igual para as duas):");
console.log(`     admin@demo.hibraw   /   ${SENHA_DEMO}   (administrador)`);
console.log(`     ana@demo.hibraw     /   ${SENHA_DEMO}   (usuária)`);
console.log("  Códigos do WhatsApp:        aparecem aqui embaixo");
console.log("  Banco temporário: ao fechar com Ctrl+C, tudo some. Seus dados reais não são tocados.");
console.log("  ===============================================================");

const sair = async () => { bot.close(); await banco.stop().catch(() => {}); process.exit(0); };
process.on("SIGINT", sair);
process.on("SIGTERM", sair);
