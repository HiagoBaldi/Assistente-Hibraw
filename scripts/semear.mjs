// Dados de demonstração para o banco LOCAL: 1 administrador e 2 usuários comuns, cada um com
// contas, cartão, lançamentos e investimentos próprios.  Rodar: npm run semear  (com o `netlify dev` aberto)
//
// - Só roda num banco em localhost: recusa qualquer outro endereço.
// - O administrador é o admin inicial da migração (u-admin) e continua com os dados que já tinha;
//   este script só cria uma senha para ele se ainda não houver nenhuma.
// - As senhas geradas vão para .seed-senhas.txt (fora do git). Nada de senha no código.
// - Pode rodar de novo: quem já existe é mantido como está.
import { execSync } from "node:child_process";
import { writeFileSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { carregar } from "../tests/carregar.mjs";

const ARQ_SENHAS = fileURLToPath(new URL("../.seed-senhas.txt", import.meta.url));

function urlDoBanco() {
  if (process.env.NETLIFY_DB_URL) return process.env.NETLIFY_DB_URL;
  const saida = execSync("netlify database connect --json", { encoding: "utf8" }); // comando fixo, sem entrada do usuário
  return JSON.parse(saida).connection_string;
}
const url = urlDoBanco();
const host = new URL(url).hostname;
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
  console.error(`Recusado: o banco está em "${host}". Este script só roda no banco local (localhost).`);
  process.exit(1);
}
process.env.NETLIFY_DB_URL = url;

const { db, dadosDo } = await import("../netlify/lib/dados.mjs");
const { criarUsuario, usuarioPorEmail, usuarioPorId, definirSenha } = await import("../netlify/lib/auth.mjs");
const { gerarHash, senhaAleatoria } = await import("../netlify/lib/senhas.mjs");
const { HInv } = carregar("calc.js", "investimentos.js");

const hoje = new Date().toISOString().slice(0, 10);
const mes = hoje.slice(0, 7);
const dia = (n) => `${mes}-${String(n).padStart(2, "0")}`;
const id = () => randomUUID().slice(0, 12);
const senhas = [];

async function senhaPara(uid, nome, email) {
  const senha = senhaAleatoria();
  await definirSenha(uid, await gerarHash(senha));
  senhas.push(`${nome} <${email}>: ${senha}`);
}

// Gera as fatias de um usuário a partir das categorias que ele já ganhou ao ser criado.
async function semearDados(uid, p) {
  const d = dadosDo(uid);
  const cats = (await d.lerFatia("cats")).v;
  const cat = (n) => cats.find((c) => c.nome === n)?.id || "";
  const corrente = id(), cartao = id(), pessoa = id();
  const contas = [
    { id: corrente, nome: p.banco, tipo: "Conta corrente", saldo: p.saldo },
    { id: cartao, nome: p.cartao, tipo: "Cartão de crédito", saldo: 0, venc: 10 },
  ];
  const tx = (desc, valor, tipo, c, dd, pago, contaId = corrente, extra = {}) => ({ id: id(), desc, valor, tipo, catId: cat(c), contaId, data: dia(dd), pago, ...extra });
  const lancamentos = [
    tx("Salário", p.salario, "rec", "Salário", 5, true),
    tx(p.moradia[0], p.moradia[1], "desp", "Moradia", 7, true, corrente, { pessoaId: pessoa }),
    tx("Supermercado", p.mercado, "desp", "Alimentação", 9, true, cartao),
    tx("Combustível", 25000, "desp", "Transporte", 12, true, cartao),
    tx("Internet", 11990, "desp", "Contas e serviços", 20, false),
    tx("Cinema", 8800, "desp", "Lazer", 22, false, cartao),
  ];
  const inv = HInv.exemplos(hoje, corrente)
    .filter((x) => p.investimentos.includes(x.tipo + ":" + x.instituicao))
    .map((x) => ({ ...x, nome: x.nome.replace(" (exemplo)", "") }));
  const grava = async (fatia, v) => {
    const atual = await d.lerFatia(fatia);
    const r = await d.gravarFatia(fatia, v, atual ? atual.versao : 0);
    if (r.erro || r.conflito) throw new Error(`${fatia}: ${r.erro || "conflito"}`);
  };
  // Primeiro o que é referenciado (contas, pessoas, patrimônio), depois os lançamentos.
  await grava("contas", contas);
  await grava("pessoas", [{ id: pessoa, nome: p.moradia[2], tipo: "Recebedor", contato: "" }]);
  await grava("inv", inv);
  await grava("tx-" + mes, lancamentos);
  await grava("tarefas", [{ id: id(), titulo: p.tarefa, prazo: dia(25), prio: "Normal", proj: "Pessoal", feito: false }]);
  await grava("cfg", { nome: "Hibraw", antec: 3, exemplo: false });
}

const PESSOAS = [
  { nome: "Ana Souza", email: "ana@hibraw.local", banco: "Nubank", cartao: "Cartão Nubank", saldo: 420000, salario: 780000, mercado: 61240,
    moradia: ["Aluguel", 210000, "Imobiliária Centro"], tarefa: "Declarar imposto de renda",
    investimentos: ["cdb:Nubank", "tesouro:Tesouro Direto", "financiamento:Banco do Brasil"] },
  { nome: "Bruno Lima", email: "bruno@hibraw.local", banco: "Itaú", cartao: "Cartão Itaú", saldo: 150000, salario: 520000, mercado: 38900,
    moradia: ["Condomínio", 65000, "Condomínio Jardins"], tarefa: "Renovar seguro do carro",
    investimentos: ["consorcio:Embracon", "previdencia:Brasilprev", "acoes:XP"] },
];

try {
  // Administrador: o da migração. Só ganha senha se ainda não tiver.
  const admin = await usuarioPorId("u-admin");
  if (!admin) throw new Error("Admin inicial não encontrado. Aplique as migrações: netlify database migrations apply");
  if (!admin.senhaDefinida) await senhaPara(admin.id, admin.nome, admin.email);
  else console.log(`Administrador ${admin.email} já tem senha: mantida.`);

  for (const p of PESSOAS) {
    if (await usuarioPorEmail(p.email)) { console.log(`${p.email} já existe: mantido.`); continue; }
    const uid = await criarUsuario({ nome: p.nome, email: p.email, papel: "usuario" });
    await semearDados(uid, p);
    await senhaPara(uid, p.nome, p.email);
    console.log(`Criado: ${p.nome} <${p.email}>`);
  }

  if (senhas.length) {
    const antes = existsSync(ARQ_SENHAS) ? readFileSync(ARQ_SENHAS, "utf8") : "";
    const bloco = `# Senhas geradas por scripts/semear.mjs em ${new Date().toLocaleString("pt-BR")} (banco local; NÃO vai para o git)\n${senhas.join("\n")}\n\n`;
    writeFileSync(ARQ_SENHAS, antes + bloco, { mode: 0o600 });
    console.log(`${senhas.length} senha(s) gravada(s) em .seed-senhas.txt`);
  } else console.log("Nenhuma senha nova.");
} finally {
  await db().pool?.end?.().catch(() => {});
}
