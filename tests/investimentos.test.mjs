// Testes da ligação dos módulos com o resto do painel (public/investimentos.js). Rodar: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { carregar } from "./carregar.mjs";

const { HInv: I, HCalc: C } = carregar("calc.js", "investimentos.js");
const HOJE = "2026-12-04";
const CATS = { fin: "cat-fin", cons: "cat-cons", prev: "", inv: "" };
const ctx = { hoje: HOJE, catId: (g) => CATS[g] || "" };
const saldo = (S, id) => S.contas.find((c) => c.id === id).saldo + S.tx.filter((t) => t.contaId === id && t.pago).reduce((a, t) => a + (t.tipo === "rec" ? t.valor : -t.valor), 0);

function estado() {
  return { contas: [{ id: "c1", nome: "Conta", tipo: "Conta corrente", saldo: 5_000_000 }, { id: "k1", nome: "Cartão", tipo: "Cartão de crédito", saldo: 0 }], tx: [], cfg: { metas: [] }, inv: [], invlog: [] };
}
const financiamento = (o = {}) => ({ id: "f1", tipo: "financiamento", nome: "Carro", status: "ativo", inicio: "2026-10-01", contaId: "c1",
  fin: { principal: 1_200_000, taxaMes: 1, n: 12, sistema: "PRICE", primeira: "2026-11-10", pagasAntes: 0, extras: [], ...o } });
const parcelas = (S, id) => S.tx.filter((t) => t.inv === id && t.invTipo === "parcela").sort((a, b) => a.parc - b.parc);

/* ---------- lançamentos ligados ---------- */
test("financiamento lança parcelas até o fim do mês que vem, como despesa na conta ligada", () => {
  const S = estado(), inv = financiamento();
  S.inv.push(inv);
  I.sincronizar(S, inv, ctx);
  const p = parcelas(S, "f1");
  assert.deepEqual(p.map((t) => t.data), ["2026-11-10", "2026-12-10", "2027-01-10"]);
  assert.ok(p.every((t) => t.tipo === "desp" && !t.pago && t.contaId === "c1" && t.catId === "cat-fin" && !t.transf));
  assert.equal(p[0].id, "inv-f1-1");
  assert.equal(p[0].valor, C.tabelaFinanciamento(inv.fin)[0].parcela);
  assert.equal(p[0].desc, "Parcela Carro (1/12)");
  // rodar de novo não duplica
  I.sincronizar(S, inv, ctx);
  assert.equal(parcelas(S, "f1").length, 3);
});
test("parcelas já pagas antes do cadastro não são lançadas", () => {
  const S = estado(), inv = financiamento({ pagasAntes: 1 });
  S.inv.push(inv);
  I.sincronizar(S, inv, ctx);
  assert.deepEqual(parcelas(S, "f1").map((t) => t.parc), [2, 3]);
  assert.equal(I.pagas(S, inv), 1);
});
test("pagar a parcela tira da conta; editar o financiamento corrige só as pendentes", () => {
  const S = estado(), inv = financiamento();
  S.inv.push(inv);
  I.sincronizar(S, inv, ctx);
  const [p1] = parcelas(S, "f1");
  p1.pago = true;
  assert.equal(saldo(S, "c1"), 5_000_000 - p1.valor);
  const pago = p1.valor;
  inv.fin.principal = 2_400_000; // edição
  I.sincronizar(S, inv, ctx);
  const p = parcelas(S, "f1");
  assert.equal(p[0].valor, pago, "parcela paga não muda");
  assert.equal(p[1].valor, C.tabelaFinanciamento(inv.fin)[1].parcela);
  assert.equal(saldo(S, "c1"), 5_000_000 - pago);
});
test("parcela pendente ajustada à mão não é sobrescrita ao sincronizar", () => {
  const S = estado(), inv = financiamento();
  S.inv.push(inv);
  I.sincronizar(S, inv, ctx);
  const p2 = parcelas(S, "f1")[1];
  Object.assign(p2, { valor: 123_456, ajustado: true });
  inv.fin.principal = 2_400_000;
  I.sincronizar(S, inv, ctx);
  assert.equal(parcelas(S, "f1")[1].valor, 123_456);
  assert.notEqual(parcelas(S, "f1")[2].valor, 123_456);
});
test("prazo menor ou item cancelado remove as parcelas pendentes que sobraram", () => {
  const S = estado(), inv = financiamento({ n: 3 });
  S.inv.push(inv);
  I.sincronizar(S, inv, ctx);
  assert.equal(parcelas(S, "f1").length, 3);
  inv.fin.n = 2;
  I.sincronizar(S, inv, ctx);
  assert.equal(parcelas(S, "f1").length, 2);
  parcelas(S, "f1")[0].pago = true;
  inv.status = "cancelado";
  I.sincronizar(S, inv, ctx);
  assert.deepEqual(parcelas(S, "f1").map((t) => t.pago), [true]);
});
test("excluir sem apagar pagos mantém o histórico; apagando tudo, o saldo da conta volta", () => {
  const S = estado(), inv = financiamento();
  S.inv.push(inv);
  I.sincronizar(S, inv, ctx);
  parcelas(S, "f1")[0].pago = true;
  const S2 = structuredClone(S);
  I.remover(S, inv, false);
  assert.equal(S.inv.length, 0);
  assert.equal(S.tx.length, 1);
  assert.equal(S.tx[0].invOrfao, "Carro");
  I.remover(S2, S2.inv[0], true);
  assert.equal(S2.tx.length, 0);
  assert.equal(saldo(S2, "c1"), 5_000_000);
});
test("quitado quando todas as parcelas foram pagas", () => {
  const S = estado(), inv = financiamento({ n: 2, primeira: "2026-11-10" });
  S.inv.push(inv);
  I.sincronizar(S, inv, ctx);
  parcelas(S, "f1").forEach((t) => (t.pago = true));
  assert.equal(I.atualizarStatus(S, inv), true);
  assert.equal(inv.status, "quitado");
  assert.equal(I.saldoDevedor(S, inv), 0);
});

/* ---------- antecipação ---------- */
test("antecipação sai da conta e reduz o saldo devedor e o prazo", () => {
  const S = estado(), inv = financiamento();
  S.inv.push(inv);
  I.sincronizar(S, inv, ctx);
  parcelas(S, "f1")[0].pago = true;
  const devia = I.saldoDevedor(S, inv);
  const t = I.antecipar(S, inv, { valor: 500_000, modo: "prazo", data: "2026-12-01" }, "cat-fin");
  assert.equal(t.tipo, "desp");
  assert.equal(t.pago, true);
  assert.equal(inv.fin.extras[0].apos, 1);
  assert.equal(I.saldoDevedor(S, inv), devia - 500_000);
  assert.ok(I.cronograma(inv).linhas.length < 12);
  I.sincronizar(S, inv, ctx);
  // desfazer devolve tudo
  I.desfazerExtra(S, inv, inv.fin.extras[0].id);
  assert.equal(inv.fin.extras.length, 0);
  assert.equal(S.tx.some((x) => x.invTipo === "extra"), false);
  assert.equal(I.saldoDevedor(S, inv), devia);
});
test("antecipação reduzindo parcela corrige o valor das parcelas pendentes", () => {
  const S = estado(), inv = financiamento();
  S.inv.push(inv);
  I.sincronizar(S, inv, ctx);
  parcelas(S, "f1")[0].pago = true;
  const antes = parcelas(S, "f1")[1].valor;
  I.antecipar(S, inv, { valor: 500_000, modo: "parcela", data: "2026-12-01" }, "cat-fin");
  I.sincronizar(S, inv, ctx);
  assert.ok(parcelas(S, "f1")[1].valor < antes);
  assert.equal(I.cronograma(inv).linhas.length, 12);
});

/* ---------- consórcio ---------- */
const consorcio = () => ({ id: "k9", tipo: "consorcio", nome: "Casa", status: "ativo", inicio: "2026-10-01", contaId: "c1",
  cons: { carta: 6_000_000, taxaAdm: 20, fundoReserva: 0, seguroMensal: 0, n: 60, primeira: "2026-11-15", pagasAntes: 0, lances: [], contemplacao: null, credito: "aguardando" } });
test("lance com dinheiro sai da conta; lance embutido não; ambos reduzem o que falta", () => {
  const S = estado(), inv = consorcio();
  S.inv.push(inv);
  I.sincronizar(S, inv, ctx);
  parcelas(S, "k9")[0].pago = true;
  assert.equal(I.saldoDevedor(S, inv), 7_200_000 - 120_000);
  I.lance(S, inv, { valor: 1_200_000, modo: "prazo", data: "2026-12-01" }, "cat-cons");
  assert.equal(saldo(S, "c1"), 5_000_000 - 120_000 - 1_200_000);
  assert.equal(I.cronograma(inv).linhas.length, 50);
  I.lance(S, inv, { valor: 600_000, embutido: true, modo: "prazo", data: "2026-12-01" }, "cat-cons");
  assert.equal(saldo(S, "c1"), 5_000_000 - 120_000 - 1_200_000);
  assert.equal(I.cronograma(inv).creditoLiquido, 5_400_000);
  assert.equal(I.saldoDevedor(S, inv), 7_200_000 - 120_000 - 1_200_000 - 600_000);
});
test("contemplação com crédito na conta entra como transferência (não é receita) e pode ser desfeita", () => {
  const S = estado(), inv = consorcio();
  S.inv.push(inv);
  const t = I.contemplar(S, inv, { data: "2026-12-02", tipo: "sorteio", creditar: true });
  assert.equal(t.tipo, "rec");
  assert.ok(t.transf);
  assert.equal(t.valor, 6_000_000);
  assert.equal(inv.status, "contemplado");
  assert.equal(saldo(S, "c1"), 11_000_000);
  I.desfazerContemplacao(S, inv);
  assert.equal(inv.status, "ativo");
  assert.equal(saldo(S, "c1"), 5_000_000);
});

/* ---------- investimentos e previdência ---------- */
const cdb = () => ({ id: "i1", tipo: "cdb", nome: "CDB", status: "ativo", inicio: "2026-01-01", contaId: "c1", valorInicial: 0,
  apl: { indexador: "pre", taxa: 0, vencimento: "", liquidez: "diaria" }, valores: [], resgates: [] });
test("aporte sai da conta como transferência e soma no investimento", () => {
  const S = estado(), inv = cdb();
  S.inv.push(inv);
  const t = I.aporte(S, inv, { valor: 1_000_000, data: "2026-01-01" });
  assert.ok(t.transf);
  assert.equal(saldo(S, "c1"), 4_000_000);
  assert.equal(I.investido(S, inv), 1_000_000);
  assert.equal(I.valorAtual(S, inv, HOJE, {}), 1_000_000);
});
test("resgate de CDB: IR pela tabela regressiva, principal volta como transferência e rendimento líquido como receita", () => {
  const S = estado(), inv = cdb();
  S.inv.push(inv);
  I.aporte(S, inv, { valor: 1_000_000, data: "2026-01-01" });
  inv.valores.push({ id: "v", data: "2026-03-01", valor: 1_100_000 });
  const r = I.resgate(S, inv, { valor: 1_100_000, data: "2026-03-01" }, {}, "cat-rend");
  assert.equal(r.ganho, 100_000);
  assert.equal(r.ir, 22_500); // 59 dias: 22,5% (Lei 11.033/2004, art. 1º, I)
  const tr = S.tx.filter((t) => t.invTipo === "resgate"), ga = S.tx.filter((t) => t.invTipo === "ganho");
  assert.equal(tr[0].valor, 1_000_000);
  assert.ok(tr[0].transf);
  assert.equal(ga[0].valor, 77_500);
  assert.equal(ga[0].catId, "cat-rend");
  assert.ok(!ga[0].transf);
  assert.equal(inv.status, "resgatado");
  assert.equal(saldo(S, "c1"), 5_000_000 + 77_500);
  // desfazer
  I.desfazerResgate(S, inv, inv.resgates[0].id);
  assert.equal(inv.status, "ativo");
  assert.equal(saldo(S, "c1"), 4_000_000);
});
test("LCI é isenta de IR no resgate (regra marcada para verificar)", () => {
  const S = estado(), inv = { ...cdb(), tipo: "lci" };
  S.inv.push(inv);
  I.aporte(S, inv, { valor: 1_000_000, data: "2026-01-01" });
  inv.valores.push({ id: "v", data: "2026-06-01", valor: 1_050_000 });
  assert.equal(I.simularResgate(S, inv, 1_050_000, "2026-06-01", {}).ir, 0);
});
test("previdência: aporte mensal programado é transferência; resgate VGBL tributa só o rendimento", () => {
  const S = estado();
  const inv = { id: "p1", tipo: "previdencia", nome: "VGBL", status: "ativo", inicio: "2016-01-01", contaId: "c1", valorInicial: 1_000_000,
    prev: { plano: "VGBL", regime: "regressivo", taxaAdm: 1, aporteMensal: 20_000, primeira: "2026-12-20" }, valores: [], resgates: [] };
  S.inv.push(inv);
  I.sincronizar(S, inv, ctx);
  const p = parcelas(S, "p1");
  assert.equal(p.length, 2);
  assert.ok(p.every((t) => t.transf && t.valor === 20_000));
  inv.valores.push({ id: "v", data: "2026-12-01", valor: 1_500_000 });
  const r = I.simularResgate(S, inv, 1_500_000, "2026-12-04", {});
  assert.equal(r.ganho, 500_000);
  assert.equal(r.ir, 50_000); // mais de 10 anos: 10% (Lei 11.053/2004, art. 1º)
});

/* ---------- patrimônio e painel ---------- */
test("patrimônio soma contas, metas e investimentos e desconta dívidas e cartão", () => {
  const S = estado();
  S.cfg.metas = [{ id: "m1", nome: "Viagem", inicial: 100_000 }];
  S.tx.push({ id: "g", tipo: "desp", valor: 30_000, contaId: "k1", data: "2026-12-01", pago: false });
  const f = financiamento();
  S.inv.push(f);
  I.sincronizar(S, f, ctx);
  const c = cdb();
  S.inv.push(c);
  I.aporte(S, c, { valor: 1_000_000, data: "2026-06-01" });
  const p = I.patrimonio(S, HOJE, {});
  assert.equal(p.contas, 4_000_000);
  assert.equal(p.metas, 100_000);
  assert.equal(p.investimentos, 1_000_000);
  assert.equal(p.financiamentos, 1_200_000);
  assert.equal(p.cartao, 30_000);
  assert.equal(p.total, 4_000_000 + 100_000 + 1_000_000 - 1_200_000 - 30_000);
  // mover dinheiro para investimento não muda o patrimônio
  I.aporte(S, c, { valor: 500_000, data: "2026-12-01" });
  assert.equal(I.patrimonio(S, HOJE, {}).total, p.total);
});
test("compromissos do mês separam parcelas (despesa) e aportes (transferência)", () => {
  const S = estado(), f = financiamento();
  S.inv.push(f);
  I.sincronizar(S, f, ctx);
  const c = cdb();
  S.inv.push(c);
  I.aporte(S, c, { valor: 70_000, data: "2026-12-02" });
  const m = I.doMes(S, "2026-12");
  assert.equal(m.parcelas, C.tabelaFinanciamento(f.fin)[1].parcela);
  assert.equal(m.aportes, 70_000);
});

/* ---------- validação e CSV ---------- */
test("validação aponta campos obrigatórios", () => {
  assert.equal(I.validar({ tipo: "financiamento", nome: "", inicio: "2026-01-01" }), "Dê um nome.");
  assert.match(I.validar({ tipo: "financiamento", nome: "x", inicio: "2026-01-01", fin: { principal: 0, n: 10, taxaMes: 1 } }), /valor financiado/);
  assert.equal(I.validar(financiamento()), "");
});
test("CSV: exporta e importa posições de investimento", () => {
  const csv = "Tipo;Nome;Instituição;Início;Valor;Taxa;Indexador;Vencimento\nCDB;CDB Banco X;Banco X;01/02/2026;1.500,50;105;pos;01/02/2028\nFinanciamento;Casa;Caixa;01/01/2026;1000;1;;";
  const r = I.lerCSVItens(csv);
  assert.equal(r.itens.length, 1);
  assert.equal(r.itens[0].valorInicial, 150_050);
  assert.equal(r.itens[0].apl.indexador, "pos");
  assert.equal(r.itens[0].inicio, "2026-02-01");
  assert.equal(r.erros.length, 1);
  const S = estado();
  S.inv.push(r.itens[0]);
  const out = I.csvItens(S, HOJE, {});
  assert.match(out, /CDB Banco X/);
  assert.match(out.split("\r\n")[1], /1500,50/);
});
