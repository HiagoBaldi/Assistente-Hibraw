// Vínculos entre fatias (a "chave estrangeira" dos dados em JSON).
// Um lançamento só pode apontar para conta/cartão, categoria, pessoa e item de patrimônio do MESMO usuário.
// Vínculos que já estavam gravados continuam aceitos (por exemplo, a conta foi apagada depois e o
// lançamento antigo ainda guarda o id): só um vínculo NOVO precisa existir nos dados do usuário.

// campo -> fatia onde o id precisa existir
const CAMPOS = {
  tx: { contaId: "contas", catId: "cats", pessoaId: "pessoas", inv: "inv" },
  rec: { contaId: "contas", catId: "cats", pessoaId: "pessoas" },
  inv: { contaId: "contas" },
};
const tipoDe = (id) => (id.startsWith("tx-") ? "tx" : id);

// refs: { contas: Set, cats: Set, pessoas: Set, inv: Set } com os ids do próprio usuário.
export function problemaDasRefs(id, novo, antigo, refs) {
  const campos = CAMPOS[tipoDe(id)];
  if (!campos || !Array.isArray(novo)) return "";
  const jaTinha = {};
  for (const c of Object.keys(campos)) jaTinha[c] = new Set((Array.isArray(antigo) ? antigo : []).map((x) => x && x[c]).filter(Boolean));
  for (const item of novo) {
    for (const [campo, fatia] of Object.entries(campos)) {
      const ref = item[campo];
      if (ref == null || ref === "") continue;
      if (campo === "inv" && item.invOrfao) continue; // item de patrimônio já excluído; o lançamento pago fica
      if (typeof ref !== "string") return `vínculo inválido em ${campo}`;
      if (refs[fatia]?.has(ref) || jaTinha[campo].has(ref)) continue;
      return `vínculo inválido: ${campo} não existe nos seus dados`;
    }
  }
  return "";
}
