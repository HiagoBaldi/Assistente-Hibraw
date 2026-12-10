// Testes do motor de cálculo (public/calc.js). Rodar: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { carregar } from "./carregar.mjs";

const { HCalc: C } = carregar("calc.js");
const soma = (l, k) => l.reduce((a, x) => a + (x[k] || 0), 0);

/* ---------- SAC e PRICE ---------- */
test("PRICE: R$ 100.000 a 1% a.m. em 12x tem parcela de R$ 8.884,88", () => {
  const l = C.tabelaFinanciamento({ principal: 10_000_000, taxaMes: 1, n: 12, sistema: "PRICE" });
  assert.equal(l.length, 12);
  assert.equal(l[0].parcela, 888_488);
  assert.equal(l[0].juros, 100_000);
  assert.equal(l.at(-1).saldo, 0);
});
test("PRICE: amortizações somam o principal e juros = total pago - principal", () => {
  const l = C.tabelaFinanciamento({ principal: 25_000_000, taxaMes: 0.9, n: 360, sistema: "PRICE" });
  const r = C.resumoTabela(l);
  assert.equal(r.amortizado, 25_000_000);
  assert.equal(r.juros, r.totalPago - 25_000_000);
  assert.equal(soma(l, "juros"), r.juros);
  assert.equal(l.at(-1).saldo, 0);
  // parcelas iguais, exceto a última, que absorve o arredondamento de centavos acumulado em 360 meses (< 1% da parcela)
  assert.ok(l.slice(0, -1).every((x) => x.parcela === l[0].parcela));
  assert.ok(Math.abs(l.at(-1).parcela - l[0].parcela) < l[0].parcela / 100);
});
test("SAC: amortização constante, parcela cai e saldo final zero", () => {
  const l = C.tabelaFinanciamento({ principal: 12_000_000, taxaMes: 1, n: 120, sistema: "SAC" });
  assert.equal(l.length, 120);
  assert.equal(l[0].amort, 100_000);
  assert.equal(l[0].parcela, 100_000 + 120_000);
  assert.equal(l[1].parcela, 100_000 + 119_000);
  assert.equal(l.at(-1).saldo, 0);
  const r = C.resumoTabela(l);
  assert.equal(r.amortizado, 12_000_000);
  // juros do SAC: i * amort * n(n+1)/2 = 0,01 * 100.000 * 7.260 = 7.260.000 centavos
  assert.equal(r.juros, 7_260_000);
});
test("SAC paga menos juros que PRICE com mesmos dados", () => {
  const base = { principal: 30_000_000, taxaMes: 0.8, n: 240 };
  const sac = C.resumoTabela(C.tabelaFinanciamento({ ...base, sistema: "SAC" }));
  const price = C.resumoTabela(C.tabelaFinanciamento({ ...base, sistema: "PRICE" }));
  assert.ok(sac.juros < price.juros);
});
test("taxa zero: parcelas iguais sem juros", () => {
  const l = C.tabelaFinanciamento({ principal: 120_000, taxaMes: 0, n: 12, sistema: "PRICE" });
  assert.equal(soma(l, "juros"), 0);
  assert.ok(l.every((x) => x.parcela === 10_000));
});

/* ---------- amortização extraordinária ---------- */
test("antecipação reduzindo prazo (PRICE): parcela igual, termina antes, paga menos juros", () => {
  const base = { principal: 10_000_000, taxaMes: 1, n: 24, sistema: "PRICE" };
  const sem = C.tabelaFinanciamento(base);
  const com = C.tabelaFinanciamento({ ...base, extras: [{ apos: 6, valor: 3_000_000, modo: "prazo" }] });
  assert.ok(com.length < sem.length);
  assert.equal(com[10].parcela, sem[0].parcela);
  assert.equal(com.at(-1).saldo, 0);
  assert.equal(C.resumoTabela(com).amortizado, 10_000_000);
  assert.ok(C.resumoTabela(com).juros < C.resumoTabela(sem).juros);
});
test("antecipação reduzindo parcela (PRICE): mesmo número de parcelas, parcela menor", () => {
  const base = { principal: 10_000_000, taxaMes: 1, n: 24, sistema: "PRICE" };
  const sem = C.tabelaFinanciamento(base);
  const com = C.tabelaFinanciamento({ ...base, extras: [{ apos: 6, valor: 3_000_000, modo: "parcela" }] });
  assert.equal(com.length, 24);
  assert.ok(com[6].parcela < sem[6].parcela);
  assert.equal(com[6].parcela, Math.round(C.pmtPrice(com[5].saldo, 0.01, 18)));
  assert.equal(com.at(-1).saldo, 0);
});
test("antecipação no SAC: prazo encurta mantendo a amortização; parcela recalcula a amortização", () => {
  const base = { principal: 12_000_000, taxaMes: 1, n: 120, sistema: "SAC" };
  const prazo = C.tabelaFinanciamento({ ...base, extras: [{ apos: 10, valor: 2_000_000, modo: "prazo" }] });
  assert.equal(prazo.length, 100); // 10 pagas + (12.000.000 - 1.000.000 - 2.000.000) / 100.000 = 90
  assert.equal(prazo[20].amort, 100_000);
  const parc = C.tabelaFinanciamento({ ...base, extras: [{ apos: 10, valor: 2_000_000, modo: "parcela" }] });
  assert.equal(parc.length, 120);
  assert.equal(parc[10].amort, Math.round(9_000_000 / 110));
  assert.equal(parc.at(-1).saldo, 0);
});
test("antecipação que quita tudo encerra a tabela", () => {
  const l = C.tabelaFinanciamento({ principal: 1_000_000, taxaMes: 1, n: 12, sistema: "PRICE", extras: [{ apos: 3, valor: 99_999_999, modo: "prazo" }] });
  assert.equal(l.length, 3);
  assert.equal(l.at(-1).saldo, 0);
  assert.equal(C.resumoTabela(l).amortizado, 1_000_000);
});

/* ---------- CET e IOF ---------- */
test("CET sem custos é a própria taxa; com custos fica maior", () => {
  const l = C.tabelaFinanciamento({ principal: 10_000_000, taxaMes: 1, n: 12, sistema: "PRICE" });
  assert.ok(Math.abs(C.cet(10_000_000, l, 0, 0).mensal - 1) < 0.001);
  assert.ok(C.cet(10_000_000, l, 300_000, 0).mensal > 1.4);
});
test("CET conta a antecipação como saída de caixa (não cai abaixo da taxa)", () => {
  const l = C.tabelaFinanciamento({ principal: 30_000_000, taxaMes: 0.79, n: 360, sistema: "SAC", extras: [{ apos: 12, valor: 1_000_000, modo: "prazo" }] });
  assert.ok(Math.abs(C.cet(30_000_000, l, 0, 0).mensal - 0.79) < 0.001);
  assert.ok(C.cet(30_000_000, l, 250_000, 0).mensal > 0.79);
});
test("IOF crédito PF: 0,38% + 0,0082% ao dia sobre cada amortização (limite 365 dias)", () => {
  // Decreto 6.306/2007, art. 7º (valores marcados "verificar" em REGRAS.iofCredito)
  const linhas = [{ amort: 1_000_000 }, { amort: 1_000_000 }];
  const iof = C.iofCredito(2_000_000, linhas, "2026-01-01", ["2026-01-31", "2028-01-01"]);
  const esperado = Math.round(2_000_000 * 0.0038 + 1_000_000 * 0.000082 * 30 + 1_000_000 * 0.000082 * 365);
  assert.equal(iof, esperado);
});

/* ---------- consórcio ---------- */
test("consórcio: parcela = carta x (1 + taxa adm + fundo) / prazo, mais seguro", () => {
  const r = C.tabelaConsorcio({ carta: 6_000_000, taxaAdm: 18, fundoReserva: 2, seguroMensal: 1_000, n: 60 });
  assert.equal(r.total, 7_200_000);
  assert.equal(r.linhas.length, 60);
  assert.equal(r.linhas[0].parcela, 120_000 + 1_000);
  assert.equal(r.linhas[0].fundo, 100_000);
  assert.equal(r.linhas.at(-1).saldo, 0);
});
test("lance reduzindo prazo tira parcelas do fim", () => {
  const r = C.tabelaConsorcio({ carta: 6_000_000, taxaAdm: 20, n: 60, lances: [{ apos: 12, valor: 1_440_000, modo: "prazo" }] });
  // 1.440.000 / 120.000 = 12 parcelas a menos
  assert.equal(r.linhas.length, 48);
  assert.equal(r.linhas[12].lance, 0);
  assert.equal(r.linhas[11].lance, 1_440_000);
  assert.equal(r.linhas.at(-1).saldo, 0);
});
test("lance reduzindo parcela mantém o prazo e diminui as parcelas restantes", () => {
  const r = C.tabelaConsorcio({ carta: 6_000_000, taxaAdm: 20, n: 60, lances: [{ apos: 12, valor: 1_440_000, modo: "parcela" }] });
  assert.equal(r.linhas.length, 60);
  assert.equal(r.linhas[12].parcela, Math.round((7_200_000 - 12 * 120_000 - 1_440_000) / 48));
  assert.equal(r.linhas.at(-1).saldo, 0);
});
test("lance embutido reduz o crédito líquido", () => {
  const r = C.tabelaConsorcio({ carta: 10_000_000, taxaAdm: 15, n: 100, lances: [{ apos: 5, valor: 2_500_000, embutido: true, modo: "prazo" }] });
  assert.equal(r.creditoLiquido, 7_500_000);
  assert.equal(r.embutido, 2_500_000);
});
test("simulador de consórcio: espera média e renda perdida do lance", () => {
  const s = C.simularConsorcio({ carta: 10_000_000, taxaAdm: 20, n: 100, participantes: 200, contemplacoesMes: 2, lancePct: 30, cdiAa: 0 });
  assert.equal(s.esperaSorteio, 50);
  assert.equal(s.lance, 3_000_000);
  assert.equal(s.rendaPerdida, 0);
  assert.equal(s.restanteComLance, Math.ceil((12_000_000 - 3_000_000) / 120_000));
});

/* ---------- IR renda fixa: Lei 11.033/2004, art. 1º (22,5% até 180 dias; 20% até 360; 17,5% até 720; 15% acima) ---------- */
test("tabela regressiva de renda fixa nos limites de 180, 360 e 720 dias", () => {
  assert.equal(C.aliquotaRendaFixa(1), 22.5);
  assert.equal(C.aliquotaRendaFixa(180), 22.5);
  assert.equal(C.aliquotaRendaFixa(181), 20);
  assert.equal(C.aliquotaRendaFixa(360), 20);
  assert.equal(C.aliquotaRendaFixa(361), 17.5);
  assert.equal(C.aliquotaRendaFixa(720), 17.5);
  assert.equal(C.aliquotaRendaFixa(721), 15);
});
test("IR de renda fixa incide só sobre o rendimento", () => {
  const r = C.irRendaFixa([{ data: "2026-01-01", principal: 1_000_000 }], 1_100_000, 1_100_000, "2026-03-01");
  assert.equal(r.ganho, 100_000);
  assert.equal(r.ir, 22_500);
  assert.equal(r.principal, 1_000_000);
});
test("resgate parcial consome o lote mais antigo primeiro", () => {
  const lotes = [{ data: "2024-01-01", principal: 500_000 }, { data: "2026-06-01", principal: 500_000 }];
  const r = C.irRendaFixa(lotes, 1_200_000, 600_000, "2026-07-01");
  assert.equal(r.principal, 500_000);
  assert.equal(r.detalhe.length, 1);
  assert.equal(r.detalhe[0].aliquota, 15);
  assert.equal(r.lotes.length, 1);
  assert.equal(r.lotes[0].data, "2026-06-01");
});

/* ---------- Previdência: Lei 11.053/2004 (regressiva 35% até 2 anos ... 10% acima de 10; progressiva retém 15%) ---------- */
test("previdência regressiva: limites de 2 e 10 anos", () => {
  assert.equal(C.aliquotaPrevRegressiva("2020-03-10", "2022-03-10"), 35);
  assert.equal(C.aliquotaPrevRegressiva("2020-03-10", "2022-03-11"), 30);
  assert.equal(C.aliquotaPrevRegressiva("2014-01-01", "2024-01-01"), 15);
  assert.equal(C.aliquotaPrevRegressiva("2014-01-01", "2024-01-02"), 10);
});
test("VGBL tributa só o rendimento; PGBL tributa o valor todo", () => {
  const lotes = [{ data: "2015-01-01", principal: 1_000_000 }];
  const v = C.irPrevidencia({ plano: "VGBL", regime: "regressivo" }, lotes, 1_500_000, 1_500_000, "2026-01-01");
  assert.equal(v.base, 500_000);
  assert.equal(v.ir, 50_000);
  const p = C.irPrevidencia({ plano: "PGBL", regime: "regressivo" }, lotes, 1_500_000, 1_500_000, "2026-01-01");
  assert.equal(p.base, 1_500_000);
  assert.equal(p.ir, 150_000);
});
test("regime progressivo retém 15% como antecipação", () => {
  const lotes = [{ data: "2025-06-01", principal: 1_000_000 }];
  const p = C.irPrevidencia({ plano: "PGBL", regime: "progressivo" }, lotes, 1_000_000, 400_000, "2026-01-01");
  assert.equal(p.ir, 60_000);
});
test("VGBL sem rendimento não paga IR", () => {
  const r = C.irPrevidencia({ plano: "VGBL", regime: "regressivo" }, [{ data: "2025-01-01", principal: 1_000_000 }], 950_000, 500_000, "2026-01-01");
  assert.equal(r.ir, 0);
  assert.equal(r.ganho, 0);
});
test("dedução do PGBL limitada a 12% da renda bruta (Lei 9.532/1997, art. 11)", () => {
  const d = C.deducaoPGBL(10_000_000, 2_000_000, 27.5);
  assert.equal(d.limite, 1_200_000);
  assert.equal(d.deduz, 1_200_000);
  assert.equal(d.economia, 330_000);
  assert.equal(C.deducaoPGBL(10_000_000, 500_000, 27.5).falta, 700_000);
});
test("projeção de previdência sem rentabilidade soma os aportes", () => {
  const p = C.projecaoPrevidencia({ saldo: 100_000, aporteMensal: 50_000, anos: 2, rentAa: 0, taxaAdmAa: 0, plano: "VGBL" });
  assert.equal(p.saldo, 100_000 + 24 * 50_000);
  assert.equal(p.rendimento, 0);
  assert.equal(p.serie.length, 2);
});

/* ---------- renda fixa e comparação ---------- */
test("taxa efetiva: pós-fixado em % do CDI e IPCA + taxa", () => {
  assert.equal(C.taxaEfetivaAa("pos", 110, 10, 0), 11);
  assert.ok(Math.abs(C.taxaEfetivaAa("ipca", 6, 0, 4) - 10.24) < 1e-9);
  assert.equal(C.corrigir(100_000, 10, 365), 110_000);
});
test("comparação com CDI: 100% do CDI quando rende igual", () => {
  const c = C.comparar({ valorInicial: 100_000, valorAtual: 110_000, inicio: "2025-01-01", data: "2026-01-01", cdiAa: 10, ipcaAa: 4 });
  assert.ok(Math.abs(c.pctCdi - 100) < 0.01);
});
