// Entende uma mensagem em português (com o Claude, pelo AI Gateway do Netlify),
// grava no banco do Hibraw e devolve o texto de confirmação para o WhatsApp.
import Anthropic from "@anthropic-ai/sdk";
import { dadosDo, uid, db } from "./dados.mjs";
import { blocoParaIA, transcrever, SemTranscricao } from "./midia.mjs";

/* ---------- datas e valores (mesmas regras da página) ---------- */
const p2 = (n) => String(n).padStart(2, "0");
const iso = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
const dt = (s) => { const a = s.split("-").map(Number); return new Date(a[0], a[1] - 1, a[2]); };
const addMeses = (s, n, dia) => {
  const d = dt(s), y = d.getFullYear(), m = d.getMonth() + n, ult = new Date(y, m + 1, 0).getDate();
  return iso(new Date(y, m, Math.min(dia || d.getDate(), ult)));
};
const difDias = (a, b) => Math.round((dt(a) - dt(b)) / 864e5);
const dataValida = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(dt(s)) && iso(dt(s)) === s;
const horaValida = (s) => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const brl = (c) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDia = (s) => s.slice(8, 10) + "/" + s.slice(5, 7);
const centavos = (v) => Math.round(Number(v) * 100);
export const hojeBR = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const diaSemana = (s) => dt(s).toLocaleDateString("pt-BR", { weekday: "long" });

const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const acharNome = (lista, nome) => {
  const n = norm(nome);
  if (!n) return null;
  return lista.find((x) => norm(x.nome) === n) || lista.find((x) => norm(x.nome).includes(n) || n.includes(norm(x.nome))) || null;
};

/* ---------- o que o modelo pode devolver ---------- */
const FERRAMENTA = {
  name: "registrar",
  description: "Registra no Hibraw tudo o que a pessoa pediu na mensagem. Uma mensagem pode ter várias ações.",
  input_schema: {
    type: "object",
    properties: {
      acoes: {
        type: "array",
        items: {
          type: "object",
          properties: {
            tipo: { type: "string", enum: ["gasto", "receita", "tarefa", "compromisso", "conta", "resumo", "ajuda", "nao_entendi"] },
            descricao: { type: "string", description: "gasto/receita: descrição curta com inicial maiúscula, ex. 'Mercado', 'Salário'" },
            valor: { type: "number", description: "gasto/receita: valor em reais. Se parcelado, o valor de CADA parcela (divida o total pelo número de parcelas)" },
            data: { type: "string", description: "AAAA-MM-DD. gasto/receita: data do pagamento ou vencimento. compromisso: dia" },
            pago: { type: "boolean", description: "gasto/receita: true se já foi pago/recebido/comprado; false se é uma conta a pagar ou valor a receber no futuro" },
            categoria: { type: "string", description: "nome exato de uma das categorias existentes que melhor combina, ou vazio" },
            conta: { type: "string", description: "nome exato de uma conta ou cartão existente citado na mensagem, ou vazio" },
            parcelas: { type: "integer", description: "gasto parcelado: número de parcelas mensais" },
            titulo: { type: "string", description: "tarefa ou compromisso" },
            prazo: { type: "string", description: "tarefa: AAAA-MM-DD ou vazio" },
            prioridade: { type: "string", enum: ["Normal", "Alta", "Urgente"] },
            projeto: { type: "string", description: "tarefa: projeto ou área, se citado" },
            inicio: { type: "string", description: "compromisso: HH:MM" },
            fim: { type: "string", description: "compromisso: HH:MM" },
            local: { type: "string" },
            repete: { type: "string", enum: ["", "semanal", "mensal"] },
            nome: { type: "string", description: "conta: nome da conta bancária ou do cartão a cadastrar" },
            tipo_conta: { type: "string", enum: ["Conta corrente", "Poupança", "Cartão de crédito", "Dinheiro"] },
            saldo_inicial: { type: "number", description: "conta: saldo inicial em reais" },
            dia_vencimento: { type: "integer", description: "cartão: dia do vencimento da fatura" },
            dia_fechamento: { type: "integer", description: "cartão: dia de fechamento da fatura, se dito" },
            limite: { type: "number", description: "cartão: limite em reais, se dito" },
            mes: { type: "string", description: "resumo: AAAA-MM" },
            pergunta: { type: "string", description: "nao_entendi: pergunta curta e natural, como uma pessoa escreveria no WhatsApp, sem emojis" },
          },
          required: ["tipo"],
        },
      },
      documento: { type: "string", enum: ["", "comprovante", "nota", "extrato", "fatura", "outro"], description: "Quando veio foto ou PDF: o que é o documento" },
    },
    required: ["acoes"],
  },
};

function instrucoes(hoje, cats, contas) {
  return `Você é o assistente do Hibraw, um painel pessoal de finanças, agenda e tarefas. A pessoa escreve pelo WhatsApp, em português, e você transforma a mensagem em ações chamando a ferramenta "registrar".

Hoje é ${diaSemana(hoje)}, ${hoje} (horário de Brasília). Resolva datas relativas ("ontem", "amanhã", "sexta", "dia 10") a partir de hoje; "dia 10" sem mês é o próximo dia 10.

Categorias existentes (nome · tipo): ${cats.map((c) => `${c.nome} · ${c.tipo === "rec" ? "receita" : "despesa"}`).join("; ") || "nenhuma"}.
Contas e cartões existentes: ${contas.map((c) => `${c.nome} (${c.tipo})`).join("; ") || "nenhum"}.

Regras:
- "gastei", "paguei", "comprei" = gasto com pago=true e data de hoje se nenhuma for dita.
- Conta a pagar no futuro ("a luz vence dia 10", "tenho que pagar") = gasto com pago=false e a data do vencimento.
- "recebi" = receita com pago=true. "vou receber" = receita com pago=false.
- Compra no cartão de crédito = gasto pago=true com conta = nome do cartão.
- Escolha a categoria só entre as existentes; se nenhuma servir, deixe vazio. Use o tipo certo (despesa para gasto, receita para receita).
- Só preencha "conta" com uma das contas existentes. Para cadastrar uma conta ou cartão novo, use o tipo "conta".
- Nunca invente valores, datas ou nomes. Se faltar o valor de um gasto ou receita, use "nao_entendi" com uma pergunta curta.
- "quanto gastei", "resumo", "como está o mês" = resumo.
- "ajuda", "o que você faz", "oi" = ajuda.
- Quando escrever texto (pergunta, descrição, título), escreva em português do dia a dia, curto e natural, como uma pessoa no WhatsApp. Nunca use emojis.`;
}

// Regras a mais quando a pessoa manda foto ou PDF (comprovante, nota, recibo, boleto, extrato, fatura).
function instrucoesDocumento(nome) {
  return `

A pessoa mandou uma foto ou um PDF. Leia o documento com atenção e registre o que ele mostra. Se ela escreveu uma legenda, siga o que a legenda pedir.${nome ? `\nO nome da pessoa é ${nome}.` : ""}
- Comprovante de Pix, TED, transferência ou pagamento: um lançamento só. Se ${nome ? "ela" : "a pessoa"} pagou ou enviou, é gasto; se recebeu, é receita. Use a data do comprovante, pago=true, e uma descrição curta com o recebedor ou o motivo (ex. "Pix para Maria", "Aluguel"). Se não der para saber se ela pagou ou recebeu, use "nao_entendi" perguntando.
- Nota fiscal, cupom ou recibo: um gasto com o valor TOTAL pago (não lance item por item), com o nome da loja ou do serviço na descrição e a data da compra.
- Boleto ou conta (luz, água, internet) ainda não paga: gasto com pago=false e a data de vencimento. Se tiver marca de pago, pago=true.
- Extrato bancário: um lançamento para CADA movimentação, com a data de cada uma e pago=true. Saídas são gastos e entradas são receitas. Ignore linhas de saldo, saldo anterior, totais e bloqueios. Descrições curtas e legíveis, sem códigos (ex. "PIX ENVIADO JOAO S 1234" vira "Pix para João S.").
- Fatura de cartão de crédito: um gasto para cada compra, com a data da compra. Se o cartão estiver entre os existentes, preencha "conta" com ele. Compra parcelada aparece uma parcela por fatura: lance só a parcela desta fatura, sem usar "parcelas". Ignore o pagamento da fatura anterior, juros já somados e totais.
- Se o documento for de um banco ou cartão que está entre as contas existentes, preencha "conta" com ele.
- Preencha "documento" com o tipo do documento.
- Se a imagem não for um documento financeiro, ou estiver ilegível, use "nao_entendi" dizendo o que faltou, de um jeito simples.`;
}

/* ---------- jeito de escrever: natural, sem emojis ---------- */
// Tira qualquer emoji que tenha escapado (texto da IA ou atalho escrito pela pessoa) e arruma os espaços.
export const semEmoji = (s) => String(s || "")
  .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}️‍⃣]/gu, "")
  .replace(/[ \t]{2,}/g, " ").replace(/ +\n/g, "\n").replace(/\n +/g, "\n").trim();
// Varia a abertura da confirmação, para não soar como robô repetindo a mesma frase.
const escolher = (lista) => lista[Math.floor(Math.random() * lista.length)];
const ABERTURAS = ["Pronto,", "Anotado,", "Feito,", "Certo,"];
// "hoje", "ontem", "amanhã" ou "dia 10/12".
const quando = (data, hoje) => {
  const d = difDias(data, hoje);
  return d === 0 ? "hoje" : d === -1 ? "ontem" : d === 1 ? "amanhã" : `dia ${fmtDia(data)}`;
};
const minuscula = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);

// conteudo: o texto da pessoa ou, com foto/PDF, a lista de blocos (documento + legenda).
async function interpretar(conteudo, hoje, cats, contas, { documento = false, nome = "" } = {}) {
  const anthropic = new Anthropic(); // no Netlify, a chave vem do AI Gateway; no seu servidor, de ANTHROPIC_API_KEY (.env)
  // A lista de modelos do gateway muda com o tempo: tenta o configurado e, se não existir, os seguintes.
  const modelos = [...new Set([process.env.HIBRAW_MODELO, "claude-haiku-5-5", "claude-sonnet-5-5"].filter(Boolean))];
  let r, ultimoErro;
  for (const model of modelos) {
    try {
      r = await anthropic.messages.create({
        model,
        max_tokens: documento ? 16000 : 1500, // extrato pode ter centenas de linhas
        system: instrucoes(hoje, cats, contas) + (documento ? instrucoesDocumento(nome) : ""),
        tools: [FERRAMENTA],
        tool_choice: { type: "tool", name: "registrar" },
        messages: [{ role: "user", content: typeof conteudo === "string" ? conteudo.slice(0, 2000) : conteudo }],
      });
      break;
    } catch (e) {
      ultimoErro = e;
      if (e?.status !== 404 && e?.status !== 400) throw e;
      console.warn(`assistente: modelo ${model} indisponível, tentando o próximo`);
    }
  }
  if (!r) throw ultimoErro;
  const uso = r.content.find((b) => b.type === "tool_use");
  const acoes = Array.isArray(uso?.input?.acoes) ? uso.input.acoes.slice(0, documento ? 400 : 10) : [];
  return documento ? Object.assign(acoes, { documento: uso?.input?.documento || "" }) : acoes;
}

const AJUDA = `Oi! Eu anoto tudo no Hibraw pra você. É só me escrever do seu jeito, por exemplo:
- gastei 50 no mercado
- paguei 120 de internet no Nubank
- comprei uma TV de 3000 em 10x no cartão Nubank
- conta de luz de 230 vence dia 10
- recebi 3500 de salário
- tarefa: mandar documentos ao contador até sexta, urgente
- reunião com João amanhã às 15h
- novo cartão Nubank, vence dia 5
- quanto gastei este mês?
Também dá pra mandar áudio falando o gasto, foto de comprovante, nota ou recibo, e o PDF do extrato ou da fatura do cartão. Eu leio e lanço pra você. Quando o extrato tem muita coisa, eu mostro um resumo e pergunto antes.
Se quiser ver como está o mês, manda "resumo". E "ajuda" mostra esta lista de novo.`;
const NAO_ENTENDI = 'Não entendi direito. Pode escrever de outro jeito? Se quiser, manda "ajuda" que eu mostro uns exemplos.';

function resumoDoMes(tx, mes) {
  // Transferências entre contas não são entrada nem saída de dinheiro (igual ao painel).
  const l = tx.filter((t) => !t.transf && t.data.startsWith(mes));
  const som = (f) => l.filter(f).reduce((a, t) => a + t.valor, 0);
  const rec = som((t) => t.tipo === "rec" && t.pago), pago = som((t) => t.tipo === "desp" && t.pago);
  const aPagar = som((t) => t.tipo === "desp" && !t.pago), aReceber = som((t) => t.tipo === "rec" && !t.pago);
  return { l, rec, pago, aPagar, aReceber };
}

/* ---------- atalhos: respostas prontas, sem chamar a IA (economiza créditos) ---------- */
// A pessoa edita a lista na página "Atalhos" (fica em cfg.atalhos). Sem lista salva, vale esta.
export const ATALHOS_PADRAO = [
  { palavras: "ajuda, help, oi, ola, menu, inicio, comandos, ?", resposta: "ajuda" },
  { palavras: "resumo, saldo, extrato, resumo do mes", resposta: "resumo" },
];
const limpar = (s) => norm(s).replace(/[!.,;:]+/g, " ").replace(/\s+/g, " ").trim();
export function acharAtalho(texto, lista) {
  const t = limpar(texto);
  if (!t) return null;
  for (const a of Array.isArray(lista) ? lista : ATALHOS_PADRAO) {
    const palavras = String(a.palavras || "").split(",").map((p) => p.trim() === "?" ? "?" : limpar(p)).filter(Boolean);
    if (palavras.includes(t === "?" ? "?" : t)) return a;
  }
  return null;
}

// Repete como a página: semanal no mesmo dia da semana, mensal no mesmo dia do mês.
const eventoNoDia = (e, d) =>
  e.data === d || (!!e.freq && e.data < d && (!e.ate || e.ate >= d) &&
    (e.freq === "semanal" ? dt(e.data).getDay() === dt(d).getDay() : dt(e.data).getDate() === dt(d).getDate()));

async function responderAtalho(a, hoje, usuarioId) {
  const fatias = (ids) => dadosDo(usuarioId).lerFatias(ids);
  switch (a.resposta) {
    case "ajuda": return AJUDA;
    case "texto": return String(a.texto || "").trim() || AJUDA;
    case "tarefas": {
      const { tarefas = [] } = await fatias(["tarefas"]);
      const l = tarefas.filter((t) => !t.feito).sort((x, y) => (x.prazo || "9").localeCompare(y.prazo || "9"));
      if (!l.length) return "Nenhuma tarefa pendente por enquanto.";
      return `${l.length === 1 ? "Você tem 1 tarefa pendente" : `Você tem ${l.length} tarefas pendentes`}:\n` + l.slice(0, 15).map((t) =>
        `- ${t.titulo}${t.prazo ? `, ${t.prazo < hoje ? "atrasada desde" : "para"} ${fmtDia(t.prazo)}` : ""}${t.prio && t.prio !== "Normal" ? ` (${minuscula(t.prio)})` : ""}`).join("\n") +
        (l.length > 15 ? `\ne mais ${l.length - 15}.` : "");
    }
    case "agenda": {
      const { eventos = [] } = await fatias(["eventos"]);
      const l = eventos.filter((e) => eventoNoDia(e, hoje)).sort((x, y) => (x.ini || "").localeCompare(y.ini || ""));
      if (!l.length) return "Nada na agenda hoje.";
      return `Sua agenda de hoje (${fmtDia(hoje)}):\n` + l.map((e) => `- ${e.ini ? e.ini + ", " : ""}${e.titulo}${e.local ? `, em ${e.local}` : ""}`).join("\n");
    }
    case "pagar": {
      const mes = hoje.slice(0, 7), meses = [addMeses(hoje, -1, 1).slice(0, 7), mes, addMeses(hoje, 1, 1).slice(0, 7)];
      const o = await fatias(meses.map((m) => "tx-" + m));
      const l = meses.flatMap((m) => o["tx-" + m] || [])
        .filter((t) => t.tipo === "desp" && !t.pago && difDias(t.data, hoje) <= 7).sort((x, y) => x.data.localeCompare(y.data));
      if (!l.length) return "Nada pra pagar nos próximos 7 dias.";
      return `Nos próximos 7 dias você tem ${brl(l.reduce((s, t) => s + t.valor, 0))} pra pagar:\n` +
        l.map((t) => `- ${fmtDia(t.data)}, ${t.desc}: ${brl(t.valor)}${t.data < hoje ? " (atrasada)" : ""}`).join("\n");
    }
    default: return aplicarAcoes([{ tipo: "resumo" }], hoje, usuarioId);
  }
}

/* ---------- áudios, fotos e PDFs ---------- */
// Mais que isso num documento só (extrato, fatura) e o robô mostra um resumo e pergunta antes de lançar.
export const LIMITE_SEM_CONFIRMAR = 3;
const PENDENTE_HORAS = 24;
const ehLancamento = (a) => (a.tipo === "gasto" || a.tipo === "receita") && centavos(a.valor) > 0;

// "sim", "pode lançar", "ok" -> "sim"; "não", "cancela" -> "nao"; o resto -> "".
export function respostaSimNao(texto) {
  const t = limpar(texto).replace(/[?]/g, "").trim();
  if (!t || t.split(" ").length > 6) return "";
  if (/^(nao|n|cancela|cancelar|cancelado|descarta|descartar|esquece|deixa|deixa pra la|nem|negativo|melhor nao)\b/.test(t)) return "nao";
  if (/^(sim|s|pode|ok|okay|isso|confirmo|confirma|confirmado|manda|lanca|lancar|claro|beleza|blz|bora|vai|certo|perfeito|yes|positivo|com certeza)\b/.test(t)) return "sim";
  return "";
}

export const pendentes = {
  async ler(u) {
    const r = await db().sql`SELECT acoes FROM pendentes_whatsapp WHERE usuario_id = ${u} AND criado > NOW() - make_interval(hours => ${PENDENTE_HORAS})`;
    return r.length ? r[0].acoes : null;
  },
  async guardar(u, acoes) {
    await db().sql`INSERT INTO pendentes_whatsapp (usuario_id, acoes, criado) VALUES (${u}, ${JSON.stringify(acoes)}::jsonb, NOW())
      ON CONFLICT (usuario_id) DO UPDATE SET acoes = EXCLUDED.acoes, criado = NOW()`;
  },
  async apagar(u) { await db().sql`DELETE FROM pendentes_whatsapp WHERE usuario_id = ${u}`; },
};

// Tira do lote o que já está no Hibraw (mesmo tipo, valor e dia). Dois iguais no extrato e um no Hibraw: entra um.
export async function semRepetidos(acoes, hoje, usuarioId) {
  const dataDe = (a) => (dataValida(a.data) ? a.data : hoje);
  const meses = [...new Set(acoes.filter(ehLancamento).map((a) => "tx-" + dataDe(a).slice(0, 7)))];
  const o = meses.length ? await dadosDo(usuarioId).lerFatias(meses) : {};
  const existentes = new Map();
  for (const m of meses) for (const t of o[m] || []) {
    const k = `${t.tipo}|${t.valor}|${t.data}`;
    existentes.set(k, (existentes.get(k) || 0) + 1);
  }
  const novas = [];
  let repetidas = 0;
  for (const a of acoes) {
    if (!ehLancamento(a)) { novas.push(a); continue; }
    const k = `${a.tipo === "gasto" ? "desp" : "rec"}|${centavos(a.valor)}|${dataDe(a)}`;
    if (existentes.get(k) > 0) { existentes.set(k, existentes.get(k) - 1); repetidas++; continue; }
    novas.push(a);
  }
  return { novas, repetidas };
}

const NOME_DOC = { extrato: "o extrato", fatura: "a fatura", comprovante: "o comprovante", nota: "a nota", outro: "o documento" };
const contar = (n, um, varios) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);
function totais(acoes) {
  const l = acoes.filter(ehLancamento);
  const g = l.filter((a) => a.tipo === "gasto"), r = l.filter((a) => a.tipo === "receita");
  const soma = (x) => x.reduce((s, a) => s + centavos(a.valor), 0);
  return { l, g, r, somaG: soma(g), somaR: soma(r) };
}
const partes = (t) => [t.g.length && `${contar(t.g.length, "gasto", "gastos")} somando ${brl(t.somaG)}`,
  t.r.length && `${contar(t.r.length, "entrada", "entradas")} somando ${brl(t.somaR)}`].filter(Boolean).join(" e ");

// Mensagem que pede a confirmação de um lote grande.
export function perguntaDoLote(acoes, repetidas, documento, hoje) {
  const t = totais(acoes);
  const datas = t.l.map((a) => (dataValida(a.data) ? a.data : hoje)).sort();
  const periodo = datas.length && datas[0] !== datas[datas.length - 1] ? `, de ${fmtDia(datas[0])} a ${fmtDia(datas[datas.length - 1])}` : "";
  let m = `Li ${NOME_DOC[documento] || "o documento"} e achei ${contar(t.l.length, "lançamento", "lançamentos")}${periodo}: ${partes(t)}.`;
  const amostra = t.l.slice(0, 8).map((a) => `- ${fmtDia(dataValida(a.data) ? a.data : hoje)}, ${String(a.descricao || (a.tipo === "gasto" ? "Gasto" : "Entrada")).slice(0, 40)}: ${brl(centavos(a.valor))}${a.tipo === "receita" ? " (entrada)" : ""}`);
  m += `\n${t.l.length > amostra.length ? "Alguns deles" : "São estes"}:\n${amostra.join("\n")}`;
  if (t.l.length > amostra.length) m += `\ne mais ${t.l.length - amostra.length}.`;
  if (repetidas) m += `\n${repetidas === 1 ? "Deixei de fora 1 que já estava" : `Deixei de fora ${repetidas} que já estavam`} no Hibraw.`;
  return m + `\nPosso lançar ${t.l.length === 1 ? "esse" : t.l.length === 2 ? "os dois" : "todos"}? Me responde sim ou não.`;
}

// Responde "sim"/"não" a um lote pendente. Devolve a resposta, ou null se a mensagem não for sobre isso.
async function confirmarPendente(texto, hoje, usuarioId) {
  const sn = respostaSimNao(texto);
  if (!sn) return null;
  const acoes = await pendentes.ler(usuarioId);
  if (!acoes) return null;
  await pendentes.apagar(usuarioId);
  if (sn === "nao") return "Tudo bem, não lancei nada. Se quiser, me manda o arquivo de novo depois.";
  const { novas, repetidas } = await semRepetidos(acoes, hoje, usuarioId); // algo pode ter sido lançado enquanto isso
  if (!novas.length) return "Esses lançamentos já estavam todos no Hibraw, não precisei lançar nada.";
  await aplicarAcoes(novas, hoje, usuarioId);
  const t = totais(novas);
  return `${escolher(ABERTURAS)} lancei ${t.l.length === 1 ? "o lançamento" : "tudo"}: ${partes(t)}.` +
    (repetidas ? ` Pulei ${contar(repetidas, "que já estava", "que já estavam")} lá.` : "") + " Dá uma olhada no painel se quiser conferir as categorias.";
}

async function nomeDe(usuarioId) {
  try { const r = await db().sql`SELECT nome FROM usuarios WHERE id = ${usuarioId}`; return r[0]?.nome || ""; } catch { return ""; }
}

// Foto ou PDF: o Claude lê o documento. Poucos lançamentos entram direto; muitos esperam um "sim".
async function processarDocumento(md, legenda, hoje, usuarioId, ctx) {
  const blocos = [blocoParaIA(md), { type: "text", text: legenda ? legenda.slice(0, 2000) : "Registre o que este documento mostra." }];
  const acoes = await interpretar(blocos, hoje, ctx.cats || [], ctx.contas || [], { documento: true, nome: await nomeDe(usuarioId) });
  if (!acoes.length) return "Não consegui ler esse arquivo. Se puder, manda uma foto mais nítida ou o PDF original.";
  const lanc = acoes.filter(ehLancamento);
  if (lanc.length <= LIMITE_SEM_CONFIRMAR) return aplicarAcoes(acoes, hoje, usuarioId);
  const { novas, repetidas } = await semRepetidos(acoes, hoje, usuarioId);
  const restantes = novas.filter(ehLancamento);
  if (!restantes.length) return `Li ${NOME_DOC[acoes.documento] || "o documento"}, mas tudo o que tem nele já estava no Hibraw. Não precisei lançar nada.`;
  await pendentes.guardar(usuarioId, novas);
  return perguntaDoLote(novas, repetidas, acoes.documento, hoje);
}

// usuarioId: dono do número de WhatsApp. Tudo é lido e gravado só nos dados dele.
// midia (opcional): áudio, foto ou PDF já conferido por lerMidia() (midia.mjs).
export async function processarMensagem(texto, usuarioId, { midia } = {}) {
  if (!usuarioId) throw new Error("processarMensagem: usuário obrigatório");
  const hoje = hojeBR();
  texto = String(texto || "").trim();
  let ouvido = "";
  if (midia?.tipo === "audio") {
    try { ouvido = await transcrever(midia); } catch (e) {
      if (e instanceof SemTranscricao) return "Ainda não consigo ouvir áudio por aqui. Por enquanto, me escreve, por favor.";
      throw e;
    }
    if (!ouvido) return "Não consegui entender o áudio. Pode mandar de novo, ou escrever?";
    texto = [texto, ouvido].filter(Boolean).join("\n");
  }
  const ctx = await dadosDo(usuarioId).lerFatias(["cats", "contas", "cfg"]);
  if (midia?.tipo === "imagem" || midia?.tipo === "pdf") return semEmoji(await processarDocumento(midia, texto, hoje, usuarioId, ctx));
  // Resposta a um extrato que está esperando confirmação ("sim" / "não").
  const confirmacao = await confirmarPendente(texto, hoje, usuarioId);
  if (confirmacao) return semEmoji(confirmacao);
  const rapido = acharAtalho(texto, ctx.cfg?.atalhos);
  if (rapido) return semEmoji(await responderAtalho(rapido, hoje, usuarioId));
  // Contexto para o modelo (sem travar nada enquanto ele pensa).
  const acoes = await interpretar(texto, hoje, ctx.cats || [], ctx.contas || []);
  const ecoAudio = ouvido ? `Pelo áudio, entendi: "${ouvido.slice(0, 300)}". ` : "";
  if (!acoes.length) return ecoAudio + NAO_ENTENDI;
  // No áudio, quando o robô não entendeu, repete o que ouviu (a transcrição pode ter errado uma palavra).
  const eco = ecoAudio && acoes.every((a) => a.tipo === "nao_entendi") ? ecoAudio : "";
  return semEmoji(eco + (await aplicarAcoes(acoes, hoje, usuarioId)));
}

// Fatura do cartão: mesma regra do painel. A compra cai na fatura pelo dia de fechamento; a parcela i (0, 1, 2...)
// cai i faturas depois. Devolve o vencimento (AAAA-MM-DD) da fatura da parcela.
export function vencimentoParcela(c, dataCompra, i = 0) {
  const f0 = +c.fecha, v0 = +c.venc, V = v0 >= 1 && v0 <= 31 ? v0 : 10;
  const F = f0 >= 1 && f0 <= 31 ? f0 : (v0 || 10) > 7 ? (v0 || 10) - 7 : (v0 || 10) + 21;
  const naData = (y, m, d) => { const x = new Date(y, m, Math.min(d, new Date(y, m + 1, 0).getDate())); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
  const [y, m, d] = dataCompra.split("-").map(Number);
  const fecha = naData(y, d > Math.min(F, new Date(y, m, 0).getDate()) ? m : m - 1, F);
  const [fy, fm] = fecha.split("-").map(Number);
  const vence = V > F ? naData(fy, fm - 1, V) : naData(fy, fm, V);
  const [vy, vm] = vence.split("-").map(Number);
  return naData(vy, vm - 1 + i, V);
}

// Grava as ações já interpretadas e monta a resposta. Separado da IA para poder ser testado sozinho.
export async function aplicarAcoes(acoes, hoje = hojeBR(), usuarioId) {
  return dadosDo(usuarioId).comFatias(["cats", "contas", "tarefas", "eventos"], async (ds, mudou, extra) => {
    const linhas = [];
    for (const a of acoes) {
      if (a.tipo === "gasto" || a.tipo === "receita") {
        const tipo = a.tipo === "gasto" ? "desp" : "rec";
        const valor = centavos(a.valor);
        if (!(valor > 0)) { linhas.push(`Quanto foi ${a.descricao ? `o "${a.descricao}"` : a.tipo === "gasto" ? "o gasto" : "a receita"}?`); continue; }
        const data = dataValida(a.data) ? a.data : hoje;
        const cat = acharNome(ds.cats.filter((c) => c.tipo === tipo), a.categoria) || acharNome(ds.cats, a.categoria);
        const conta = acharNome(ds.contas, a.conta);
        // Compra no cartão de crédito fica a pagar até a fatura ser paga (igual ao painel).
        const noCartao = tipo === "desp" && conta && conta.tipo === "Cartão de crédito";
        const pago = noCartao ? false : typeof a.pago === "boolean" ? a.pago : data <= hoje;
        const n = Math.min(48, Math.max(1, parseInt(a.parcelas) || 1));
        const desc = String(a.descricao || (tipo === "desp" ? "Gasto" : "Receita")).slice(0, 80);
        const dia = dt(data).getDate(), grupo = n > 1 || noCartao ? uid() : "";
        // Compra antiga no cartão: parcelas de faturas que já venceram já foram pagas no banco (igual ao painel).
        let jaPagas = 0;
        for (let i = 0; i < n; i++) {
          const d = addMeses(data, i, dia), id = "tx-" + d.slice(0, 7);
          const velha = noCartao && vencimentoParcela(conta, data, i) < hoje;
          if (velha) jaPagas++;
          const fatia = await extra(id);
          fatia.push({ id: uid(), desc: n > 1 ? `${desc} (${i + 1}/${n})` : desc, valor, tipo, catId: cat ? cat.id : "",
            contaId: conta ? conta.id : "", pessoaId: "", data: d, pago: (i === 0 && pago) || velha, origem: "whatsapp",
            ...(grupo ? { grupo } : {}), ...(noCartao ? { parc: i + 1, nparc: n, compra: data, nome: desc } : {}), ...(velha ? { pagaAntes: true } : {}) });
          mudou.add(id);
        }
        // Ex.: "Pronto, anotei o gasto de R$ 50,00 com Mercado hoje, em Alimentação, no Nubank. Já está como pago."
        const oque = tipo === "desp" ? "o gasto" : "a receita";
        const valorTxt = n > 1 ? `${n}x de ${brl(valor)}` : brl(valor);
        const comeco = n > 1 ? `começando ${quando(data, hoje)}` : quando(data, hoje);
        let l = `${escolher(ABERTURAS)} anotei ${oque} de ${valorTxt} com ${desc} ${comeco}`;
        if (cat) l += `, em ${cat.nome}`;
        if (conta) l += noCartao ? `, no cartão ${conta.nome}` : `, na conta ${conta.nome}`;
        l += ". " + (noCartao ? (jaPagas ? `${jaPagas === n ? (n === 1 ? "É de uma fatura que já venceu, então já ficou como paga." : "Todas as parcelas são de faturas que já venceram, então já ficaram como pagas.") : `As ${jaPagas} primeiras parcelas são de faturas que já venceram e já ficaram como pagas; as outras vão para as próximas faturas.`}` : "Vai para a fatura do cartão.")
          : pago ? (tipo === "desp" ? "Já está como pago." : "Já está como recebido.")
          : (tipo === "desp" ? "Fica como conta a pagar." : "Fica como valor a receber."));
        if (!cat) l += " Ficou sem categoria.";
        if (a.conta && !conta) l += ` Não achei a conta "${a.conta}", então lancei sem conta.`;
        linhas.push(l);
      } else if (a.tipo === "tarefa") {
        if (!a.titulo) { linhas.push("Qual é a tarefa?"); continue; }
        const prazo = dataValida(a.prazo) ? a.prazo : "";
        const prio = ["Normal", "Alta", "Urgente"].includes(a.prioridade) ? a.prioridade : "Normal";
        ds.tarefas.push({ id: uid(), titulo: String(a.titulo).slice(0, 120), prazo, prio, proj: String(a.projeto || "").slice(0, 40), feito: false });
        mudou.add("tarefas");
        linhas.push(`${escolher(ABERTURAS)} anotei a tarefa "${a.titulo}"${prazo ? `, para ${quando(prazo, hoje)}` : ""}${prio !== "Normal" ? `, com prioridade ${minuscula(prio)}` : ""}.`);
      } else if (a.tipo === "compromisso") {
        if (!a.titulo || !dataValida(a.data)) { linhas.push("Qual é o compromisso e em que dia?"); continue; }
        const ini = horaValida(a.inicio) ? a.inicio : "", fim = horaValida(a.fim) ? a.fim : "";
        const freq = ["semanal", "mensal"].includes(a.repete) ? a.repete : "";
        ds.eventos.push({ id: uid(), titulo: String(a.titulo).slice(0, 120), data: a.data, ini, fim, local: String(a.local || "").slice(0, 120), freq, ate: "", pessoaId: "" });
        mudou.add("eventos");
        const dia = quando(a.data, hoje), semana = diaSemana(a.data);
        linhas.push(`${escolher(ABERTURAS)} coloquei na agenda: ${a.titulo}, ${dia.startsWith("dia ") ? `${semana}, ${dia}` : `${dia} (${semana})`}${ini ? ` às ${ini}` : ""}.${freq ? ` Vai se repetir ${freq === "semanal" ? "toda semana" : "todo mês"}.` : ""}`);
      } else if (a.tipo === "conta") {
        const nome = String(a.nome || "").trim().slice(0, 60);
        if (!nome) { linhas.push("Qual é o nome da conta ou do cartão?"); continue; }
        if (ds.contas.some((c) => norm(c.nome) === norm(nome))) { linhas.push(`"${nome}" já está cadastrado, não precisei criar de novo.`); continue; }
        const tipoConta = ["Conta corrente", "Poupança", "Cartão de crédito", "Dinheiro"].includes(a.tipo_conta) ? a.tipo_conta : "Conta corrente";
        const venc = Number.isInteger(a.dia_vencimento) && a.dia_vencimento >= 1 && a.dia_vencimento <= 31 ? String(a.dia_vencimento) : "";
        const fecha = Number.isInteger(a.dia_fechamento) && a.dia_fechamento >= 1 && a.dia_fechamento <= 31 && String(a.dia_fechamento) !== venc ? String(a.dia_fechamento) : "";
        const limite = tipoConta === "Cartão de crédito" ? centavos(a.limite) || 0 : 0;
        ds.contas.push({ id: uid(), nome, tipo: tipoConta, saldo: centavos(a.saldo_inicial) || 0, venc, ...(tipoConta === "Cartão de crédito" ? { fecha, limite } : {}) });
        mudou.add("contas");
        const detalhes = [fecha && `fecha dia ${fecha}`, venc && `vence dia ${venc}`, limite && `limite de ${brl(limite)}`].filter(Boolean);
        linhas.push(`${escolher(ABERTURAS)} ${tipoConta === "Cartão de crédito" ? "cadastrei o cartão" : "cadastrei a conta"} ${nome}${detalhes.length ? ` (${detalhes.join(", ")})` : ""}.`);
      } else if (a.tipo === "resumo") {
        const mes = /^\d{4}-\d{2}$/.test(a.mes || "") ? a.mes : hoje.slice(0, 7);
        const r = resumoDoMes(await extra("tx-" + mes), mes);
        const porCat = {};
        r.l.filter((t) => t.tipo === "desp").forEach((t) => {
          // Subcategoria soma na categoria principal (igual ao painel).
          const c = ds.cats.find((x) => x.id === t.catId), raiz = c && c.pai ? ds.cats.find((x) => x.id === c.pai) || c : c;
          const k = (raiz || {}).nome || "Sem categoria";
          porCat[k] = (porCat[k] || 0) + t.valor;
        });
        const top = Object.entries(porCat).sort((x, y) => y[1] - x[1]).slice(0, 3);
        const atrasados = r.l.filter((t) => !t.pago && t.tipo === "desp" && t.data < hoje);
        let l = `Seu resumo de ${mes.slice(5, 7)}/${mes.slice(0, 4)}:\nRecebido: ${brl(r.rec)}\nPago: ${brl(r.pago)}\nSaldo: ${brl(r.rec - r.pago)}\nA pagar: ${brl(r.aPagar)}\nA receber: ${brl(r.aReceber)}`;
        if (top.length) l += `\nOnde mais gastou: ${top.map(([k, v]) => `${k} (${brl(v)})`).join(", ")}.`;
        if (atrasados.length) l += `\nAtenção: ${atrasados.length === 1 ? "tem 1 conta atrasada" : `tem ${atrasados.length} contas atrasadas`}, somando ${brl(atrasados.reduce((s, t) => s + t.valor, 0))}.`;
        linhas.push(l);
      } else if (a.tipo === "ajuda") {
        linhas.push(AJUDA);
      } else {
        linhas.push(a.pergunta ? semEmoji(a.pergunta) : NAO_ENTENDI);
      }
    }
    return linhas.join("\n");
  });
}
