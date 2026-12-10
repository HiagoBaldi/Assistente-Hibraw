// Senhas: hash Argon2id (hash-wasm, roda em qualquer Node, sem binário nativo) e regras de senha fraca.
// Nunca registre a senha em log nem a devolva em resposta.
import { argon2id, argon2Verify } from "hash-wasm";
import { randomBytes } from "node:crypto";

// Parâmetros da recomendação da OWASP para Argon2id: 19 MiB de memória, 2 passagens, 1 linha.
const PARAMS = { parallelism: 1, iterations: 2, memorySize: 19456, hashLength: 32 };

export async function gerarHash(senha) {
  return argon2id({ password: senha, salt: randomBytes(16), ...PARAMS, outputType: "encoded" });
}

export async function conferirSenha(senha, hash) {
  if (typeof senha !== "string" || typeof hash !== "string" || !hash.startsWith("$argon2id$")) return false;
  try { return await argon2Verify({ password: senha, hash }); } catch { return false; }
}

// Hash de uma senha qualquer, usado quando o e-mail não existe: assim a resposta demora o mesmo tanto
// e ninguém descobre quais e-mails têm conta pelo tempo de resposta.
let _falso = null;
export async function conferirFalso(senha) {
  _falso ??= await gerarHash(randomBytes(18).toString("base64url"));
  await conferirSenha(String(senha || ""), _falso);
  return false;
}

export const SENHA_MIN = 10, SENHA_MAX = 200;

// As senhas mais usadas (listas públicas de vazamentos, com as comuns no Brasil). Comparadas em minúsculas.
const COMUNS = new Set(`
123456 123456789 12345678 12345 1234567 1234567890 123123 111111 000000 qwerty abc123 password password1
password123 senha senha123 senha1234 senha12345 minhasenha mudar123 mudar@123 trocar123 brasil brasil123
iloveyou admin admin123 administrador welcome welcome1 letmein monkey dragon football baseball
master sunshine princess qwerty123 qwertyuiop 1q2w3e4r 1q2w3e4r5t 1q2w3e 1qaz2wsx zaq12wsx asdfghjkl
asdfgh asdf1234 qwer1234 102030 10203040 1020304050 121212 123321 654321 666666 7777777 88888888
987654321 9876543210 1234554321 11223344 112233 123qwe 123abc abcd1234 aa123456 a123456 a12345678
passw0rd p@ssw0rd p@ssword p@ssw0rd123 changeme default secret trustno1 superman batman starwars
pokemon naruto flamengo corinthians palmeiras saopaulo vasco gremio internacional cruzeiro santos
botafogo fluminense flamengo123 corinthians123 palmeiras123 jesus jesuscristo deusefiel deus123
amor amor123 teamo teamo123 eusouforte familia familia123 felicidade gabriel gabriela lucas mariana
juliana fernanda rafael matheus pedro beatriz amanda bruna carolina camila leticia larissa
qwertyuiop123 1234567891 12341234 123456789a 0123456789 01234567 hibraw hibraw123 financas financas123
dinheiro dinheiro123 banco123 cartao123 nubank itau bradesco santander caixa
`.split(/\s+/).filter(Boolean));

// Devolve "" se a senha é aceitável, ou o motivo (em pt-BR) para mostrar na tela.
export function problemaDaSenha(senha, { email = "", nome = "" } = {}) {
  if (typeof senha !== "string" || senha.length < SENHA_MIN) return `Use pelo menos ${SENHA_MIN} caracteres.`;
  if (senha.length > SENHA_MAX) return `Use no máximo ${SENHA_MAX} caracteres.`;
  const s = senha.toLowerCase();
  if (COMUNS.has(s) || COMUNS.has(s.replace(/[\d!@#$%*.]+$/, ""))) return "Essa senha é muito comum. Escolha outra.";
  if (/^(.)\1+$/.test(senha)) return "Não use o mesmo caractere repetido.";
  if (/^(0123456789|1234567890|9876543210|abcdefghij)/i.test(senha) && new Set(s).size <= 10 && s.length <= 12) return "Não use sequências simples.";
  const usuario = String(email).toLowerCase().split("@")[0];
  if (usuario.length >= 4 && s.includes(usuario)) return "Não use o seu e-mail na senha.";
  const primeiro = String(nome).toLowerCase().split(/\s+/)[0] || "";
  if (primeiro.length >= 4 && s.replace(/[^a-zà-ú]/g, "") === primeiro) return "Não use só o seu nome na senha.";
  return "";
}

// Senha forte e aleatória (para o seed local).
export const senhaAleatoria = () => randomBytes(15).toString("base64url");
