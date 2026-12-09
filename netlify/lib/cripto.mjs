// Cotações de criptomoedas em reais, buscadas no CoinGecko (API pública, sem chave).
// O painel não fala direto com a internet (a política de segurança só deixa falar com o próprio site):
// pede aqui, e o servidor guarda cada preço por 1 minuto, para muitos painéis abertos não estourarem o limite do CoinGecko.
// Se o CoinGecko não responder, devolve o último preço conhecido, marcado com a hora em que foi lido.
const API = process.env.HIBRAW_CRIPTO_API || "https://api.coingecko.com/api/v3";
const VALIDADE = 60_000;
const ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const MAX_IDS = 60;

const precos = new Map(); // id -> { brl, var24h, em (ms em que o servidor leu), fonte (segundos, hora da cotação no CoinGecko) }
let buscando = null;

export const idValido = (id) => typeof id === "string" && ID.test(id);

async function pedir(caminho, fetcher) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10_000);
  try {
    const r = await fetcher(API + caminho, { headers: { accept: "application/json" }, signal: ctl.signal });
    if (!r.ok) throw new Error("CoinGecko respondeu " + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

// ids: lista de ids do CoinGecko (ex.: ["bitcoin", "ethereum"]). Devolve { cotacoes: { id: { brl, var24h, em } }, erro? }.
export async function cotacoes(ids, { agora = Date.now(), fetcher = fetch } = {}) {
  const lista = [...new Set((ids || []).filter(idValido))].slice(0, MAX_IDS);
  const faltam = lista.filter((id) => !precos.has(id) || agora - precos.get(id).em > VALIDADE);
  let erro = "";
  if (faltam.length) {
    try {
      // Um pedido de cada vez: quem chega enquanto outro busca espera o mesmo resultado.
      while (buscando) await buscando.catch(() => {});
      const ainda = faltam.filter((id) => !precos.has(id) || agora - precos.get(id).em > VALIDADE);
      if (ainda.length) {
        buscando = pedir(`/simple/price?ids=${ainda.join(",")}&vs_currencies=brl&include_24hr_change=true&include_last_updated_at=true`, fetcher);
        const d = await buscando;
        for (const id of ainda) {
          const x = d && d[id];
          if (x && typeof x.brl === "number" && Number.isFinite(x.brl) && x.brl >= 0)
            precos.set(id, { brl: x.brl, var24h: Number.isFinite(x.brl_24h_change) ? x.brl_24h_change : null, em: agora, fonte: x.last_updated_at || 0 });
        }
      }
    } catch (e) {
      erro = "Não consegui buscar as cotações agora; mostrando o último preço conhecido.";
      console.error("cripto: cotações", e?.message || e);
    } finally { buscando = null; }
  }
  const out = {};
  for (const id of lista) { const p = precos.get(id); if (p) out[id] = { brl: p.brl, var24h: p.var24h, em: new Date(p.fonte ? p.fonte * 1000 : p.em).toISOString() }; }
  return erro ? { cotacoes: out, erro } : { cotacoes: out };
}

// Procura uma moeda pelo nome ou símbolo (ex.: "pepe", "solana"). Devolve até 10: { id, nome, simbolo }.
const buscas = new Map();
export async function buscar(q, { agora = Date.now(), fetcher = fetch } = {}) {
  const termo = String(q || "").trim().slice(0, 40);
  if (termo.length < 2) return { moedas: [] };
  const chave = termo.toLowerCase(), c = buscas.get(chave);
  if (c && agora - c.em < 10 * 60_000) return { moedas: c.moedas };
  try {
    const d = await pedir(`/search?query=${encodeURIComponent(termo)}`, fetcher);
    const moedas = (Array.isArray(d?.coins) ? d.coins : []).filter((m) => idValido(m.id)).slice(0, 10)
      .map((m) => ({ id: m.id, nome: String(m.name || m.id).slice(0, 80), simbolo: String(m.symbol || "").toUpperCase().slice(0, 20) }));
    if (buscas.size > 200) buscas.clear();
    buscas.set(chave, { em: agora, moedas });
    return { moedas };
  } catch (e) {
    console.error("cripto: busca", e?.message || e);
    return { moedas: [], erro: "Não consegui procurar agora. Tente de novo em instantes." };
  }
}

// Só para os testes.
export const _limpar = () => { precos.clear(); buscas.clear(); buscando = null; };
