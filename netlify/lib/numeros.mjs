// Números de WhatsApp autorizados (WHATSAPP_NUMEROS, separados por vírgula, ex. 5511999998888).
// No Brasil o WhatsApp às vezes entrega o número sem o 9 do celular. Aceita as duas formas.
export function variantes(n) {
  const d = String(n || "").replace(/\D/g, "");
  const out = new Set([d]);
  if (d.startsWith("55") && d.length === 13 && d[4] === "9") out.add(d.slice(0, 4) + d.slice(5));
  if (d.startsWith("55") && d.length === 12) out.add(d.slice(0, 4) + "9" + d.slice(4));
  return out;
}
export function numeroPermitido(de) {
  const lista = String(process.env.WHATSAPP_NUMEROS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const meus = new Set(lista.flatMap((n) => [...variantes(n)]));
  return [...variantes(de)].some((v) => meus.has(v));
}
