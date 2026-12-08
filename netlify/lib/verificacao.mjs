// Confirmação do WhatsApp por código.
// O número do Hibraw (bot com Baileys) manda um código de 6 dígitos para o número que a pessoa informou.
// Só depois de digitar o código o número passa a valer para a conta (e as mensagens dele caem nas finanças dela).
//
// Ligado quando HIBRAW_BOT_ENVIO_URL está configurado (endereço local do bot, ex. http://127.0.0.1:8081).
// Aí a confirmação é OBRIGATÓRIA: sem ela a pessoa não usa o painel.
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { db } from "./dados.mjs";
import { variantes } from "./numeros.mjs";

export const VALIDADE_MIN = 10;     // código vale 10 minutos
export const ESPERA_SEG = 60;       // intervalo mínimo entre dois códigos
export const MAX_POR_HORA = 5;      // códigos por hora, por pessoa
export const MAX_TENTATIVAS = 5;    // erros de digitação por código

export const exigeWhatsapp = () => !!process.env.HIBRAW_BOT_ENVIO_URL;
export const numeroValido = (n) => /^\d{10,15}$/.test(n);
const hashDe = (usuarioId, codigo) => createHash("sha256").update(`whatsapp:${usuarioId}:${codigo}`).digest("hex");
const iguais = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Pede ao bot para mandar a mensagem. Devolve "ok", "sem_whatsapp" (número não tem WhatsApp) ou "fora" (bot parado).
export async function enviarWhatsapp(numero, texto) {
  const base = process.env.HIBRAW_BOT_ENVIO_URL;
  if (!base) return "fora";
  try {
    const r = await fetch(base.replace(/\/$/, "") + "/enviar", {
      method: "POST",
      headers: { authorization: "Bearer " + (process.env.HIBRAW_BOT_TOKEN || ""), "content-type": "application/json" },
      body: JSON.stringify({ numero, texto }),
      signal: AbortSignal.timeout(15000),
    });
    if (r.ok) return "ok";
    if (r.status === 404) return "sem_whatsapp";
    return "fora";
  } catch {
    return "fora";
  }
}

// Aviso de privacidade mandado pelo número do Hibraw assim que alguém confirma um número novo
// (e, uma vez, para quem já tinha número confirmado: scripts/avisar-privacidade.mjs).
export const AVISO_PRIVACIDADE = [
  "Olá! Aqui é o Hibraw. Um aviso rápido sobre privacidade.",
  "Para entender o que você manda neste WhatsApp (textos, fotos de comprovantes, áudios e PDFs de extrato), o Hibraw usa um serviço de inteligência artificial. A mensagem vai para esse serviço só para ser lida e virar lançamento, e a resposta volta para cá.",
  "Suas finanças ficam guardadas no servidor do Hibraw e só você tem acesso a elas. Se preferir não passar nada pela inteligência artificial, é só lançar tudo direto pelo site.",
  "Qualquer dúvida, fale com o administrador do Hibraw.",
].join("\n\n");

// Número já confirmado por OUTRA conta?
export async function numeroDeOutraConta(numero, usuarioId) {
  const r = await db().sql`SELECT 1 FROM usuarios WHERE whatsapp = ANY(${[...variantes(numero)]}) AND id <> ${usuarioId} AND whatsapp_verificado IS NOT NULL`;
  return r.length > 0;
}

// Gera e manda um código. Devolve { ok, minutos } ou { erro, mensagem, segundos? }.
export async function pedirCodigo(usuarioId, numero) {
  const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const hash = hashDe(usuarioId, codigo);
  // Limites conferidos e gravados num comando só (atômico): pedidos em paralelo não furam a espera nem o limite por hora.
  const gravou = await db().sql`INSERT INTO codigos_whatsapp (usuario_id, numero, hash, expira, tentativas, enviados, janela, criado)
    VALUES (${usuarioId}, ${numero}, ${hash}, NOW() + ${VALIDADE_MIN + " minutes"}::interval, 0, 1, NOW(), NOW())
    ON CONFLICT (usuario_id) DO UPDATE SET numero = EXCLUDED.numero, hash = EXCLUDED.hash, expira = EXCLUDED.expira, tentativas = 0, criado = NOW(),
      enviados = CASE WHEN codigos_whatsapp.janela > NOW() - INTERVAL '1 hour' THEN codigos_whatsapp.enviados + 1 ELSE 1 END,
      janela = CASE WHEN codigos_whatsapp.janela > NOW() - INTERVAL '1 hour' THEN codigos_whatsapp.janela ELSE NOW() END
    WHERE codigos_whatsapp.criado <= NOW() - ${ESPERA_SEG + " seconds"}::interval
      AND (codigos_whatsapp.janela <= NOW() - INTERVAL '1 hour' OR codigos_whatsapp.enviados < ${MAX_POR_HORA})
    RETURNING usuario_id`;
  if (!gravou.length) {
    const [antes] = await db().sql`SELECT EXTRACT(EPOCH FROM NOW() - criado)::int AS desde FROM codigos_whatsapp WHERE usuario_id = ${usuarioId}`;
    const segundos = Math.max(1, ESPERA_SEG - (antes?.desde ?? 0));
    if (antes && antes.desde < ESPERA_SEG) return { erro: "espera", segundos, mensagem: `Espere ${segundos} segundos para pedir outro código.` };
    return { erro: "limite", mensagem: "Muitos códigos pedidos. Tente de novo daqui a uma hora." };
  }

  const envio = await enviarWhatsapp(numero, `Seu código de verificação do Hibraw é *${codigo}*. Ele vale ${VALIDADE_MIN} minutos. Se você não pediu este código, ignore esta mensagem.`);
  if (envio !== "ok") {
    await db().sql`UPDATE codigos_whatsapp SET expira = NOW() WHERE usuario_id = ${usuarioId}`; // código que não chegou não vale
    if (envio === "sem_whatsapp") return { erro: "sem_whatsapp", mensagem: "Esse número não tem WhatsApp. Confira o DDI e o DDD." };
    return { erro: "fora", mensagem: "O WhatsApp do Hibraw está fora do ar agora. Tente de novo em alguns minutos." };
  }
  return { ok: true, minutos: VALIDADE_MIN };
}

// Confere o código. Certo: o número passa a ser da conta. Devolve { ok, numero } ou { erro, mensagem }.
// numeroExigido: na reconfirmação (senha redefinida pelo administrador), só vale código mandado para esse número.
export async function confirmarCodigo(usuarioId, codigo, numeroExigido = null) {
  const vencido = { erro: "vencido", mensagem: "Este código venceu ou foi usado. Peça um novo." };
  if (!/^\d{6}$/.test(codigo)) return { erro: "formato", mensagem: "O código tem 6 números." };
  // A tentativa é gasta ANTES de comparar, num comando só: pedidos em paralelo não ganham chutes extras.
  const [c] = await db().sql`UPDATE codigos_whatsapp SET tentativas = tentativas + 1
    WHERE usuario_id = ${usuarioId} AND expira > NOW() AND tentativas < ${MAX_TENTATIVAS}
    RETURNING numero, hash, tentativas`;
  if (!c) return vencido;
  if (numeroExigido && !variantes(numeroExigido).has(c.numero)) return vencido; // código de outro número não destrava
  if (!iguais(hashDe(usuarioId, codigo), c.hash)) {
    const restam = MAX_TENTATIVAS - c.tentativas;
    if (restam <= 0) { await db().sql`UPDATE codigos_whatsapp SET expira = NOW() WHERE usuario_id = ${usuarioId}`; return { erro: "vencido", mensagem: "Código errado muitas vezes. Peça um novo." }; }
    return { erro: "errado", mensagem: `Código errado. ${restam === 1 ? "Resta 1 tentativa" : `Restam ${restam} tentativas`}.` };
  }
  // Gasta o código (vale uma vez só, mesmo com dois pedidos certos ao mesmo tempo).
  const [usado] = await db().sql`DELETE FROM codigos_whatsapp WHERE usuario_id = ${usuarioId} AND hash = ${c.hash} RETURNING numero`;
  if (!usado) return vencido;
  const emUso = { erro: "em_uso", mensagem: "Esse número já foi confirmado por outra conta." };
  if (await numeroDeOutraConta(c.numero, usuarioId)) return emUso;
  try {
    // Um cadastro antigo NÃO confirmado com o mesmo número perde o número (quem prova que é dono fica com ele).
    await db().sql`UPDATE usuarios SET whatsapp = NULL WHERE whatsapp = ANY(${[...variantes(c.numero)]}) AND id <> ${usuarioId} AND whatsapp_verificado IS NULL`;
    await db().sql`UPDATE usuarios SET whatsapp = ${c.numero}, whatsapp_verificado = NOW(), reconfirmar_whatsapp = FALSE WHERE id = ${usuarioId}`;
  } catch (e) {
    if ((e?.code || e?.cause?.code) === "23505") return emUso; // outra conta confirmou o mesmo número no mesmo instante
    throw e;
  }
  return { ok: true, numero: c.numero };
}
