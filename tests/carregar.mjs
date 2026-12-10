// Carrega os scripts da página (calc.js e investimentos.js) num contexto isolado, sem navegador.
import { readFileSync } from "node:fs";
import vm from "node:vm";

const raiz = new URL("../public/", import.meta.url);
export function carregar(...arquivos) {
  const ctx = vm.createContext({ Math, Date, JSON, Number, String, Array, Object, Set, Map, isNaN, isFinite, console });
  for (const a of arquivos) vm.runInContext(readFileSync(new URL(a, raiz), "utf8"), ctx, { filename: a });
  return ctx;
}
