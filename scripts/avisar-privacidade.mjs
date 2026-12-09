// Manda o aviso de privacidade (AVISO_PRIVACIDADE) UMA vez para quem já tem WhatsApp confirmado.
// Quem confirmar um número daqui para frente recebe o aviso na hora (api.mjs), não precisa deste script.
//
//   node --env-file=.env scripts/avisar-privacidade.mjs            -> só conta quantos vão receber (não manda nada)
//   node --env-file=.env scripts/avisar-privacidade.mjs --enviar   -> manda, com 20 a 45 s entre uma mensagem e outra
//
// Precisa do site parado ou rodando (tanto faz) e do bot ligado (porta de envio). Rodar de novo não repete:
// cada envio fica na auditoria ("aviso_privacidade_enviado") e quem já recebeu é pulado.
import { db } from "../netlify/lib/dados.mjs";
import { auditar } from "../netlify/lib/auth.mjs";
import { AVISO_PRIVACIDADE, enviarWhatsapp } from "../netlify/lib/verificacao.mjs";

const ENVIAR = process.argv.includes("--enviar");
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
const final = (n) => "***" + String(n).slice(-4); // no log, só os 4 últimos dígitos

const lista = await db().sql`SELECT u.id, u.whatsapp FROM usuarios u
  WHERE u.ativo AND u.whatsapp IS NOT NULL AND u.whatsapp_verificado IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM auditoria a WHERE a.alvo_id = u.id AND a.acao = 'aviso_privacidade_enviado')
  ORDER BY u.criado`;

console.log(`${lista.length} número(s) confirmado(s) ainda sem o aviso.`);
if (!ENVIAR) { console.log("Nada foi enviado. Para mandar, rode de novo com --enviar."); process.exit(0); }
if (!process.env.HIBRAW_BOT_ENVIO_URL) { console.error("Falta HIBRAW_BOT_ENVIO_URL no .env."); process.exit(1); }

let ok = 0, falhas = 0;
for (const [i, u] of lista.entries()) {
  if (i > 0) await esperar(20000 + Math.floor(Math.random() * 25000)); // intervalo, para não parecer disparo em massa
  const r = await enviarWhatsapp(u.whatsapp, AVISO_PRIVACIDADE);
  if (r === "ok") {
    ok++;
    await auditar({ acao: "aviso_privacidade_enviado", alvo: u.id });
    console.log(`${i + 1}/${lista.length} enviado para ${final(u.whatsapp)}`);
  } else {
    falhas++;
    console.log(`${i + 1}/${lista.length} NÃO enviado para ${final(u.whatsapp)} (${r})`);
    if (r === "fora") { console.error("O bot não respondeu. Parei aqui; rode de novo quando ele voltar (quem já recebeu é pulado)."); break; }
  }
}
console.log(`Pronto: ${ok} enviado(s), ${falhas} falha(s).`);
process.exit(0);
