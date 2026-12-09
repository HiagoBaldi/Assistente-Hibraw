// Conferência no servidor das fatias de financiamentos, consórcios, previdência e investimentos ("inv") e do histórico ("invlog").
// A página já valida os formulários; aqui o servidor recusa formatos que quebrariam o painel (tipos errados, números absurdos).
const TIPOS = new Set(["financiamento", "consorcio", "previdencia", "cdb", "lci", "lca", "tesouro", "fundo_rf", "acoes", "fii", "poupanca", "cripto", "outro"]);
const STATUS = new Set(["ativo", "quitado", "contemplado", "cancelado", "vencido", "resgatado"]);
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CENTAVOS = 1e13; // R$ 100 bilhões
const MAX_ITENS = 500;

const texto = (v, max) => v == null || (typeof v === "string" && v.length <= max);
const data = (v) => v == null || v === "" || (typeof v === "string" && DATA.test(v));
const num = (v, min, max) => v == null || v === "" || (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max);
const centavos = (v) => num(v, 0, MAX_CENTAVOS);
const lista = (v, max) => v == null || (Array.isArray(v) && v.length <= max);

function item(x, i) {
  const onde = `item ${i + 1}`;
  if (!x || typeof x !== "object" || Array.isArray(x)) return `${onde}: formato inválido`;
  if (typeof x.id !== "string" || !x.id || x.id.length > 40) return `${onde}: id inválido`;
  if (!TIPOS.has(x.tipo)) return `${onde}: tipo inválido`;
  if (typeof x.nome !== "string" || !x.nome.trim() || x.nome.length > 120) return `${onde}: nome inválido`;
  if (x.status != null && !STATUS.has(x.status)) return `${onde}: situação inválida`;
  if (!texto(x.instituicao, 120) || !texto(x.notas, 2000) || !texto(x.contaId, 40)) return `${onde}: texto longo demais`;
  if (!data(x.inicio) || !data(x.fim)) return `${onde}: data inválida`;
  if (!centavos(x.valorInicial) || !num(x.lembrete, 0, 60)) return `${onde}: valor inválido`;
  if (!lista(x.valores, 2000) || !lista(x.resgates, 2000) || !lista(x.anexos, 50)) return `${onde}: lista grande demais`;
  for (const v of x.valores || []) if (!v || !data(v.data) || !centavos(v.valor)) return `${onde}: atualização de valor inválida`;
  for (const r of x.resgates || []) if (!r || !data(r.data) || !centavos(r.bruto) || !centavos(r.ir)) return `${onde}: resgate inválido`;
  for (const a of x.anexos || []) if (!a || !texto(a.nome, 200) || !texto(a.link, 1000)) return `${onde}: anexo inválido`;
  const k = x.cripto;
  if (k != null) {
    if (typeof k !== "object" || Array.isArray(k) || typeof k.id !== "string" || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(k.id)) return `${onde}: moeda inválida`;
    if (!texto(k.simbolo, 20) || !texto(k.nomeMoeda, 80) || !num(k.qtd, 0, 1e15)) return `${onde}: quantidade de cripto inválida`;
  }
  for (const r of x.resgates || []) if (r.qtd != null && !num(r.qtd, 0, 1e15)) return `${onde}: resgate inválido`;
  const f = x.fin;
  if (f != null) {
    if (typeof f !== "object" || !centavos(f.principal) || !num(f.taxaMes, 0, 20) || !num(f.n, 1, 600) || !num(f.pagasAntes, 0, 600)) return `${onde}: financiamento inválido`;
    if (f.sistema != null && f.sistema !== "SAC" && f.sistema !== "PRICE") return `${onde}: sistema de amortização inválido`;
    if (!data(f.primeira) || !centavos(f.iof) || !centavos(f.tarifas) || !centavos(f.seguroMensal) || !lista(f.extras, 600)) return `${onde}: financiamento inválido`;
    for (const e of f.extras || []) if (!e || !centavos(e.valor) || !num(e.apos, 0, 600) || !data(e.data)) return `${onde}: antecipação inválida`;
  }
  const c = x.cons;
  if (c != null) {
    if (typeof c !== "object" || !centavos(c.carta) || !num(c.taxaAdm, 0, 100) || !num(c.fundoReserva, 0, 100) || !num(c.n, 1, 300) || !num(c.pagasAntes, 0, 300)) return `${onde}: consórcio inválido`;
    if (!data(c.primeira) || !centavos(c.seguroMensal) || !centavos(c.parcelaManual) || !texto(c.grupo, 40) || !texto(c.cota, 40) || !lista(c.lances, 300)) return `${onde}: consórcio inválido`;
    for (const l of c.lances || []) if (!l || !centavos(l.valor) || !num(l.apos, 0, 300) || !data(l.data)) return `${onde}: lance inválido`;
  }
  const p = x.prev;
  if (p != null) {
    if (typeof p !== "object" || (p.plano !== "PGBL" && p.plano !== "VGBL") || (p.regime !== "regressivo" && p.regime !== "progressivo")) return `${onde}: previdência inválida`;
    if (!num(p.taxaAdm, 0, 10) || !num(p.taxaPerf, 0, 100) || !centavos(p.aporteMensal) || !data(p.primeira)) return `${onde}: previdência inválida`;
  }
  const a = x.apl;
  if (a != null) {
    if (typeof a !== "object" || !num(a.taxa, 0, 1000) || !data(a.vencimento)) return `${onde}: aplicação inválida`;
    if (a.indexador != null && !["", "pre", "pos", "ipca"].includes(a.indexador)) return `${onde}: indexador inválido`;
  }
  return "";
}

// Devolve "" se estiver tudo certo, ou a mensagem do primeiro problema.
export function validarFatia(id, v) {
  if (!Array.isArray(v)) return "formato inválido";
  if (id === "inv") {
    if (v.length > MAX_ITENS) return `até ${MAX_ITENS} itens`;
    const ids = new Set();
    for (let i = 0; i < v.length; i++) {
      const e = item(v[i], i);
      if (e) return e;
      if (ids.has(v[i].id)) return `item ${i + 1}: id repetido`;
      ids.add(v[i].id);
    }
  }
  if (id === "invlog") {
    if (v.length > 300) return "histórico grande demais";
    for (const l of v) if (!l || typeof l.acao !== "string" || l.acao.length > 40 || !texto(l.nome, 120) || !texto(l.detalhe, 300)) return "histórico inválido";
  }
  return "";
}
