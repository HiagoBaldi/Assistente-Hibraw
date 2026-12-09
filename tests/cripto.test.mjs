// Testes das criptomoedas: cotação automática (servidor) e valor no patrimônio (public/investimentos.js). Rodar: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { carregar } from "./carregar.mjs";
import { cotacoes, buscar, _limpar } from "../netlify/lib/cripto.mjs";
import { validarFatia } from "../netlify/lib/validar-inv.mjs";

const { HInv: I } = carregar("calc.js", "investimentos.js");
const HOJE = "2026-12-09";
const estado = () => ({ contas: [{ id: "c1", nome: "Conta", tipo: "Conta corrente", saldo: 10_000_000 }], tx: [], cfg: { metas: [] }, inv: [], invlog: [] });
const btc = (o = {}) => ({ id: "b1", tipo: "cripto", nome: "Bitcoin", status: "ativo", inicio: "2026-01-10", contaId: "c1", valorInicial: 1_500_000,
  apl: { indexador: "", taxa: 0, vencimento: "", liquidez: "diaria" }, valores: [], resgates: [], cripto: { id: "bitcoin", simbolo: "BTC", nomeMoeda: "Bitcoin", qtd: 0.05, ...o } });
const idx = (brl) => ({ cotacoes: { bitcoin: { brl, var24h: 1.5, em: "2026-12-09T12:00:00.000Z" } } });

test("valor da cripto = quantidade × preço de mercado, e entra no patrimônio", () => {
  const S = estado(), inv = btc(); S.inv.push(inv);
  assert.equal(I.valorAtual(S, inv, HOJE, idx(400_000)), 2_000_000); // 0,05 × R$ 400.000 = R$ 20.000
  assert.equal(I.resultado(S, inv, HOJE, idx(400_000)), 500_000);
  const p = I.patrimonio(S, HOJE, idx(400_000));
  assert.equal(p.investimentos, 2_000_000);
  assert.equal(p.porTipo.cripto, 2_000_000);
});

test("sem cotação, cai no valor pago (não some do patrimônio)", () => {
  const S = estado(), inv = btc(); S.inv.push(inv);
  assert.equal(I.valorAtual(S, inv, HOJE, {}), 1_500_000);
});

test("comprei mais soma a quantidade; vender tira na proporção e desfazer devolve", () => {
  const S = estado(), inv = btc(); S.inv.push(inv);
  I.aporte(S, inv, { valor: 400_000, data: HOJE, contaId: "c1", qtd: 0.01 });
  assert.equal(inv.cripto.qtd, 0.06);
  assert.equal(I.valorAtual(S, inv, HOJE, idx(400_000)), 2_400_000);
  const r = I.resgate(S, inv, { valor: 1_200_000, data: HOJE, contaId: "c1" }, idx(400_000), "cat-rend");
  assert.equal(r.bruto, 1_200_000);
  assert.equal(inv.cripto.qtd, 0.03);
  assert.equal(I.valorAtual(S, inv, HOJE, idx(400_000)), 1_200_000);
  I.desfazerResgate(S, inv, inv.resgates[0].id);
  assert.equal(inv.cripto.qtd, 0.06);
});

test("vender tudo zera a quantidade e encerra", () => {
  const S = estado(), inv = btc(); S.inv.push(inv);
  I.resgate(S, inv, { valor: 2_000_000, data: HOJE, contaId: "c1" }, idx(400_000), "cat-rend");
  assert.equal(inv.cripto.qtd, 0);
  assert.equal(inv.status, "resgatado");
});

test("servidor confere o formato da cripto", () => {
  assert.equal(validarFatia("inv", [btc()]), "");
  assert.match(validarFatia("inv", [btc({ id: "Bit Coin!" })]), /moeda/);
  assert.match(validarFatia("inv", [btc({ qtd: -1 })]), /quantidade/);
});

const resposta = (corpo, ok = true) => async () => ({ ok, status: ok ? 200 : 429, json: async () => corpo });

test("cotações: busca no CoinGecko, guarda 1 minuto e devolve o último preço se falhar", async () => {
  _limpar();
  let pedidos = 0;
  const f = async (url) => { pedidos++; assert.match(url, /simple\/price\?ids=bitcoin,ethereum&vs_currencies=brl/); return { ok: true, status: 200, json: async () => ({ bitcoin: { brl: 500000, brl_24h_change: -2.1, last_updated_at: 1765281600 }, ethereum: { brl: 20000 } }) }; };
  const a = await cotacoes(["bitcoin", "ethereum", "bitcoin", "../x"], { agora: 1000, fetcher: f });
  assert.equal(a.cotacoes.bitcoin.brl, 500000);
  assert.equal(a.cotacoes.bitcoin.var24h, -2.1);
  assert.equal(a.cotacoes.ethereum.brl, 20000);
  assert.equal(a.erro, undefined);
  await cotacoes(["bitcoin"], { agora: 30_000, fetcher: f });
  assert.equal(pedidos, 1); // ainda vale
  const b = await cotacoes(["bitcoin"], { agora: 120_000, fetcher: resposta({}, false) });
  assert.equal(b.cotacoes.bitcoin.brl, 500000);
  assert.ok(b.erro);
});

test("busca de moeda pelo nome ou símbolo", async () => {
  _limpar();
  const r = await buscar("pepe", { fetcher: resposta({ coins: [{ id: "pepe", name: "Pepe", symbol: "pepe" }, { id: "BAD ID", name: "x", symbol: "x" }] }) });
  assert.deepEqual(r.moedas, [{ id: "pepe", nome: "Pepe", simbolo: "PEPE" }]);
  assert.deepEqual((await buscar("a")).moedas, []);
});
