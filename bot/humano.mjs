// Jeito "humano" de responder no WhatsApp, para o número do Hibraw parecer uma pessoa e correr menos risco de banimento.
// Separado da conexão (Baileys) para poder ser testado sozinho. Tudo é configurável pelo .env:
//   BOT_HUMANO              1 liga (padrão), 0 desliga tudo abaixo (responde na hora, como antes)
//   BOT_LER                 1 marca a mensagem como lida (tiques azuis) antes de responder. Padrão: 1
//   BOT_LEITURA_MS          espera antes de começar a digitar, sorteada entre os dois valores. Padrão: 800-2500
//   BOT_DIGITANDO           1 mostra "digitando..." enquanto prepara a resposta. Padrão: 1
//   BOT_VELOCIDADE          letras por segundo da "digitação" (define quanto tempo fica digitando). Padrão: 30
//   BOT_DIGITANDO_MS        tempo mínimo-máximo digitando cada mensagem. Padrão: 1200-8000
//   BOT_PARTE_MAX           resposta maior que isto (em letras) é dividida em partes, cada uma digitada. Padrão: 800
//   BOT_ONLINE              "atendendo" (online só enquanto responde, padrão), "sempre" ou "nunca"
//   BOT_ONLINE_POR_MS       quanto tempo continua online depois da última resposta (modo atendendo). Padrão: 60000
//   BOT_INTERVALO_MS        intervalo mínimo entre duas mensagens enviadas, para qualquer pessoa. Padrão: 2000
//   BOT_LIMITE_CONTATO      máximo de respostas por minuto para a mesma pessoa; acima disso, ignora. Padrão: 10
//   BOT_LIMITE_HORA         máximo de respostas por hora no total; acima disso, para de responder até baixar. Padrão: 300
//   BOT_SEM_EMOJI           1 tira qualquer emoji do texto antes de mandar (padrão), 0 deixa como veio

// Tira emojis (e os pedaços invisíveis que os acompanham) e arruma os espaços que sobrarem.
export const semEmoji = (s) => String(s || "")
  .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}️‍⃣]/gu, "")
  .replace(/[ \t]{2,}/g, " ").replace(/ +\n/g, "\n").replace(/\n +/g, "\n").trim();

const num = (v, padrao) => { const n = Number(v); return v !== undefined && v !== "" && Number.isFinite(n) && n >= 0 ? n : padrao; };
const faixa = (v, padrao) => {
  if (v === undefined || String(v).trim() === "") return padrao;
  const [a, b] = String(v ?? "").split(/[-,]/).map((x) => Number(x.trim()));
  if (!Number.isFinite(a) || a < 0) return padrao;
  return Number.isFinite(b) && b >= a ? [a, b] : [a, a];
};
const ligado = (v, padrao) => (v === undefined || v === "" ? padrao : !/^(0|false|nao|não|off)$/i.test(String(v).trim()));

export function lerConfig(env = process.env) {
  const humano = ligado(env.BOT_HUMANO, true);
  const online = ["sempre", "nunca", "atendendo"].includes(env.BOT_ONLINE) ? env.BOT_ONLINE : "atendendo";
  return {
    humano,
    ler: humano && ligado(env.BOT_LER, true),
    leitura: humano ? faixa(env.BOT_LEITURA_MS, [800, 2500]) : [0, 0],
    digitando: humano && ligado(env.BOT_DIGITANDO, true),
    velocidade: Math.max(1, num(env.BOT_VELOCIDADE, 30)),
    digitandoMs: faixa(env.BOT_DIGITANDO_MS, [1200, 8000]),
    parteMax: Math.max(100, num(env.BOT_PARTE_MAX, 800)),
    online: humano ? online : "nunca",
    onlinePorMs: num(env.BOT_ONLINE_POR_MS, 60000),
    intervaloMs: humano ? num(env.BOT_INTERVALO_MS, 2000) : 0,
    limiteContato: num(env.BOT_LIMITE_CONTATO, 10),
    limiteHora: num(env.BOT_LIMITE_HORA, 300),
    semEmoji: ligado(env.BOT_SEM_EMOJI, true),
  };
}

const sortear = ([a, b], rnd = Math.random) => Math.round(a + (b - a) * rnd());

// Divide um texto grande em partes de até "max" letras, sem cortar no meio: tenta parágrafos, depois linhas,
// depois frases e, só em último caso, palavras.
export function dividir(texto, max) {
  const t = String(texto || "").trim();
  if (t.length <= max) return t ? [t] : [];
  const separadores = [/\n\s*\n/, /\n/, /(?<=[.!?…])\s+/, /\s+/];
  const juntar = (pedacos, sep) => { // agrupa pedaços vizinhos até o limite
    const saida = []; let atual = "";
    for (const p of pedacos) {
      const tentativa = atual ? atual + sep + p : p;
      if (tentativa.length <= max) { atual = tentativa; continue; }
      if (atual) saida.push(atual);
      atual = p;
    }
    if (atual) saida.push(atual);
    return saida;
  };
  const quebrar = (bloco, nivel) => {
    if (bloco.length <= max) return [bloco];
    if (nivel >= separadores.length) { const r = []; for (let i = 0; i < bloco.length; i += max) r.push(bloco.slice(i, i + max)); return r; }
    const sep = ["\n\n", "\n", " ", " "][nivel]; // como juntar de novo os pedaços que couberem na mesma parte
    const pedacos = bloco.split(separadores[nivel]).map((p) => p.trim()).filter(Boolean);
    if (pedacos.length <= 1) return quebrar(bloco, nivel + 1);
    return juntar(pedacos.flatMap((p) => quebrar(p, nivel + 1)), sep);
  };
  return quebrar(t, 0);
}

// Quanto tempo fica "digitando" uma mensagem: proporcional ao tamanho, dentro do mínimo e máximo, com variação.
export function tempoDigitando(texto, cfg, rnd = Math.random) {
  const [min, max] = cfg.digitandoMs;
  const base = (String(texto).length / cfg.velocidade) * 1000;
  const comVariacao = base * (0.85 + 0.3 * rnd());
  return Math.round(Math.min(max, Math.max(min, comVariacao)));
}

// Limites contra banimento: por pessoa (por minuto) e total (por hora). Guarda só os horários das respostas.
export class Limites {
  constructor(cfg) { this.cfg = cfg; this.porContato = new Map(); this.total = []; }
  pode(contato, agora = Date.now()) {
    const { limiteContato, limiteHora } = this.cfg;
    this.total = this.total.filter((t) => agora - t < 3600_000);
    if (limiteHora > 0 && this.total.length >= limiteHora) return "hora";
    const lista = (this.porContato.get(contato) || []).filter((t) => agora - t < 60_000);
    this.porContato.set(contato, lista);
    if (limiteContato > 0 && lista.length >= limiteContato) return "contato";
    return "ok";
  }
  registrar(contato, agora = Date.now()) {
    this.total.push(agora);
    const lista = this.porContato.get(contato) || [];
    lista.push(agora); this.porContato.set(contato, lista);
    if (this.porContato.size > 5000) this.porContato.delete(this.porContato.keys().next().value);
  }
}

const esperarReal = (ms) => new Promise((r) => setTimeout(r, ms));

// Cria o "atendente". obterSock() devolve a conexão atual (muda a cada reconexão).
// enviarTexto(sock, jid, texto) manda uma mensagem e devolve o que o Baileys devolver.
export function criarHumano({ obterSock, enviarTexto, cfg = lerConfig(), esperar = esperarReal, agora = () => Date.now(), rnd = Math.random, log = console, agendar = setTimeout, cancelar = clearTimeout }) {
  const limites = new Limites(cfg);
  let fila = Promise.resolve();
  let ultimoEnvio = -Infinity; // nenhuma mensagem enviada ainda
  let timerOffline = null;

  const presenca = async (tipo, jid) => {
    const sock = obterSock();
    if (!sock) return;
    try { await sock.sendPresenceUpdate(tipo, jid); } catch { /* presença é só enfeite: nunca impede a resposta */ }
  };
  const ficarOnline = async () => {
    if (cfg.online === "nunca") return;
    if (timerOffline) { cancelar(timerOffline); timerOffline = null; }
    await presenca("available");
  };
  const programarOffline = () => {
    if (cfg.online !== "atendendo") return;
    if (timerOffline) cancelar(timerOffline);
    timerOffline = agendar(() => { timerOffline = null; presenca("unavailable"); }, cfg.onlinePorMs);
    timerOffline?.unref?.();
  };

  // Uma mensagem por vez, para todo mundo, com intervalo mínimo entre elas (o WhatsApp desconfia de rajadas).
  const naFila = (tarefa) => {
    const p = fila.then(tarefa, tarefa);
    fila = p.catch(() => {});
    return p;
  };
  const respeitarIntervalo = async () => {
    if (!cfg.intervaloMs) return;
    const falta = ultimoEnvio + cfg.intervaloMs + sortear([0, 1000], rnd) - agora();
    if (falta > 0) await esperar(falta);
  };

  // Digita e manda cada parte. Devolve as mensagens enviadas (para o bot lembrar os ids).
  const digitarEEnviar = async (jid, texto, marca) => {
    const enviadas = [];
    // A marca (🤖, só no modo "voce") entra depois do filtro: ela é necessária para o bot não responder a si mesmo.
    const partes = dividir(cfg.semEmoji ? semEmoji(texto) : texto, cfg.parteMax);
    for (let i = 0; i < partes.length; i++) {
      await respeitarIntervalo();
      if (cfg.digitando) {
        await presenca("composing", jid);
        await esperar(tempoDigitando(partes[i], cfg, rnd));
        await presenca("paused", jid);
      }
      const sock = obterSock();
      if (!sock) throw new Error("desconectado");
      enviadas.push(await enviarTexto(sock, jid, marca + partes[i]));
      ultimoEnvio = agora();
    }
    return enviadas;
  };

  return {
    limites,
    // Conectou: no modo "sempre" já aparece online; nos outros, fica offline (o celular continua recebendo notificações).
    async aoConectar() { if (cfg.online === "sempre") await presenca("available"); else await presenca("unavailable"); },

    // Resposta a uma mensagem recebida. Devolve as mensagens enviadas, ou [] quando um limite segurou a resposta.
    async responder(msg, texto, marca = "") {
      const jid = msg.key.remoteJid;
      const motivo = limites.pode(jid, agora());
      if (motivo !== "ok") {
        log.warn(motivo === "hora" ? "limite por hora atingido: resposta segurada" : "muitas mensagens da mesma pessoa: resposta segurada");
        return [];
      }
      limites.registrar(jid, agora());
      return naFila(async () => {
        await ficarOnline();
        if (cfg.ler) { const sock = obterSock(); try { await sock?.readMessages([msg.key]); } catch { /* opcional */ } }
        const leitura = sortear(cfg.leitura, rnd);
        if (leitura) await esperar(leitura);
        try { return await digitarEEnviar(jid, texto, marca); }
        finally { programarOffline(); }
      });
    },

    // Mensagem que o Hibraw pede para mandar (código de verificação): mesma fila e digitação, sem limite por pessoa.
    async enviar(jid, texto, marca = "") {
      return naFila(async () => {
        await ficarOnline();
        try { return await digitarEEnviar(jid, texto, marca); }
        finally { programarOffline(); }
      });
    },
  };
}
