// Testes da validação no servidor (netlify/lib/validar-inv.mjs). Rodar: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { validarFatia } from "../netlify/lib/validar-inv.mjs";
import { carregar } from "./carregar.mjs";

const { HInv: I } = carregar("calc.js", "investimentos.js");

test("aceita os dados de exemplo de todos os tipos", () => {
  assert.equal(validarFatia("inv", I.exemplos("2026-12-04", "c1")), "");
});
test("recusa tipo, número e data inválidos", () => {
  const base = { id: "a", tipo: "cdb", nome: "CDB", inicio: "2026-01-01" };
  assert.match(validarFatia("inv", [{ ...base, tipo: "bitcoin" }]), /tipo/);
  assert.match(validarFatia("inv", [{ ...base, inicio: "01/01/2026" }]), /data/);
  assert.match(validarFatia("inv", [{ ...base, valorInicial: -5 }]), /valor/);
  assert.match(validarFatia("inv", [{ ...base, fin: { principal: 100, taxaMes: 99, n: 10 } }]), /financiamento/);
  assert.match(validarFatia("inv", [{ ...base, prev: { plano: "XYZ", regime: "regressivo" } }]), /previdência/);
  assert.match(validarFatia("inv", [base, base]), /repetido/);
  assert.match(validarFatia("inv", {}), /formato/);
});
test("histórico com ação longa demais é recusado", () => {
  assert.equal(validarFatia("invlog", [{ acao: "criou", nome: "x", detalhe: "" }]), "");
  assert.match(validarFatia("invlog", [{ acao: "x".repeat(41) }]), /histórico/);
});
