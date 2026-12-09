// API do painel (vários usuários). Cada pedido age só sobre os dados de quem está logado.
//
// Sem login:
//   GET  /api/sessao              -> { usuario, csrf } ou 401 { primeiroAcesso, cadastroAberto }
//   POST /api/entrar              { email, senha }        -> cookie de sessão + { usuario, csrf }
//   POST /api/sair                encerra a sessão (no servidor) e apaga o cookie
//   POST /api/cadastro            { nome, email, senha }  (só com cadastro aberto)
//   POST /api/primeiro-acesso     { senhaInstalacao, nome, email, senha }  (cria a senha do admin inicial)
//   POST /api/link/ver            { token }               -> { nome, email, tipo }  (convite ou redefinição)
//   POST /api/link/usar           { token, senha }        define a senha (link vale uma vez)
// Com login (cookie + cabeçalho x-csrf-token em tudo que muda algo):
//   GET  /api/dados               -> { fatias: { id: { v, versao } }, usuario }
//   GET  /api/fatias/:id          -> { v, versao } ou 404
//   PUT  /api/fatias/:id          { v, versao } -> { versao } | 409 { v, versao } | 400 { erro }
//   GET  /api/cripto/cotacoes?ids=bitcoin,ethereum -> { cotacoes: { id: { brl, var24h, em } }, erro? }
//   GET  /api/cripto/busca?q=pepe -> { moedas: [{ id, nome, simbolo }] }
//   POST /api/senha               { atual, nova }
//   PUT  /api/perfil              { nome }  (o WhatsApp só muda pelo código)
// Confirmação do WhatsApp (ligada com HIBRAW_BOT_ENVIO_URL; sem ela, nada acima funciona):
//   POST /api/whatsapp/codigo     { numero }  -> o número do Hibraw manda um código de 6 dígitos
//   POST /api/whatsapp/confirmar  { codigo }  -> { usuario } (o número passa a ser da conta)
// Só administrador (para os outros, 404). O admin NUNCA vê fatias de outra pessoa:
//   GET  /api/admin/usuarios | POST /api/admin/usuarios { nome, email, papel }
//   POST /api/admin/usuarios/:id/link   (novo link de senha, mostrado uma vez)
//   PUT  /api/admin/usuarios/:id/ativo  { ativo }
//   GET  /api/admin/auditoria | GET/PUT /api/admin/ajustes { cadastroAberto }
import { cotacoes, buscar as buscarCripto } from "../lib/cripto.mjs";
import { dadosDo } from "../lib/dados.mjs";
import {
  adminsAtivos, atualizarNome, auditar, bloqueado, concluirPrimeiroAcesso, cookieApagar, cookieSessao,
  criarSessao, criarTokenSenha, criarUsuario, csrfOk, definirAtivo, definirSenha, encerrarSessao, encerrarSessoesDo,
  gravarAjuste, iguais, lerAjuste, lerAuditoria, liberarTentativa, limparFalhas, listarUsuarios, nomeValido, normEmail, origemOk,
  marcarReconfirmacao, precisaPrimeiroAcesso, registrarFalha, reservarTentativa, senhaHashDe, sessaoDe, usarTokenSenha, usuarioPorEmail, usuarioPorId,
  verTokenSenha,
} from "../lib/auth.mjs";
import { conferirFalso, conferirSenha, gerarHash, problemaDaSenha } from "../lib/senhas.mjs";
import { AVISO_PRIVACIDADE, confirmarCodigo, enviarWhatsapp, exigeWhatsapp, numeroDeOutraConta, numeroValido, pedirCodigo } from "../lib/verificacao.mjs";
import { variantes } from "../lib/numeros.mjs";

const json = (dados, status = 200, extra = {}) =>
  new Response(JSON.stringify(dados), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });
const naoEncontrado = () => json({ erro: "não encontrado" }, 404);
const MAX_CORPO = 4_000_000;
const ERRO_LOGIN = "E-mail ou senha incorretos.";

async function corpoDe(req) {
  if (Number(req.headers.get("content-length") || 0) > MAX_CORPO) return null;
  const t = await req.text().catch(() => "");
  if (t.length > MAX_CORPO) return null;
  try { const o = JSON.parse(t); return o && typeof o === "object" && !Array.isArray(o) ? o : null; } catch { return null; }
}
const texto = (v, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");
const ipDe = (req, context) => context?.ip || req.headers.get("x-nf-client-connection-ip") || "desconhecido";
// Com a conta travada para reconfirmação, o número completo não sai (quem redefiniu a senha pode não ser o dono):
// só os 4 últimos dígitos, para a pessoa reconhecer o próprio número.
const publico = (u) => ({ id: u.id, nome: u.nome, email: u.email, papel: u.papel,
  whatsapp: u.reconfirmarWhatsapp ? "" : u.whatsapp || "", whatsappFinal: String(u.whatsapp || "").slice(-4),
  whatsappVerificado: !!u.whatsappVerificado, reconfirmarWhatsapp: !!u.reconfirmarWhatsapp });
// O administrador vê nome, e-mail e acessos, nunca o WhatsApp das pessoas.
const paraAdmin = (u) => { if (!u) return u; const { whatsapp, ...resto } = u; return resto; };

export default async (req, context) => {
  const url = new URL(req.url);
  const p = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
  const m = req.method, ip = ipDe(req, context);
  const rota = (metodo, ...partes) => m === metodo && p.length === partes.length && partes.every((x, i) => x === "*" || x === p[i]);
  const muda = m !== "GET" && m !== "HEAD";

  try {
    // Todo pedido que muda algo precisa vir do próprio site, em JSON.
    if (muda && !origemOk(req)) return json({ erro: "origem" }, 403);

    /* ---------- sem login ---------- */
    if (rota("GET", "sessao")) {
      const s = await sessaoDe(req);
      if (s) return json({ usuario: publico(s.usuario), csrf: s.csrf, exigeWhatsapp: exigeWhatsapp() });
      return json({ erro: "sessao", primeiroAcesso: await precisaPrimeiroAcesso(), cadastroAberto: (await lerAjuste("cadastro_aberto", false)) === true }, 401);
    }

    if (rota("POST", "entrar")) {
      const c = await corpoDe(req);
      const email = normEmail(c?.email), senha = texto(c?.senha);
      const tentativa = await reservarTentativa(ip, email); // conta a tentativa antes de conferir (pedidos em paralelo não furam)
      if (!tentativa.ok) return json({ erro: "bloqueado", minutos: 15 }, 429);
      const u = email ? await usuarioPorEmail(email) : null;
      // Mesma resposta e mesmo tempo para e-mail desconhecido, senha errada e conta desativada.
      const ok = u && u.senha_hash ? await conferirSenha(senha, u.senha_hash) : await conferirFalso(senha);
      if (!ok || !u.ativo) {
        if (u) await auditar({ ator: u.id, acao: u.ativo ? "login_falhou" : "login_conta_desativada", ip });
        return json({ erro: "credenciais", mensagem: ERRO_LOGIN }, 401); // a tentativa fica contada
      }
      await liberarTentativa(tentativa.id);
      await limparFalhas(email);
      const { token, csrf } = await criarSessao(u.id);
      await auditar({ ator: u.id, acao: "login", ip });
      return json({ usuario: publico(u), csrf }, 200, { "set-cookie": cookieSessao(token) });
    }

    if (rota("POST", "sair")) {
      const s = await sessaoDe(req);
      await encerrarSessao(req);
      if (s) await auditar({ ator: s.usuario.id, acao: "logout", ip });
      return json({ ok: true }, 200, { "set-cookie": cookieApagar() });
    }

    if (rota("POST", "cadastro")) {
      if ((await lerAjuste("cadastro_aberto", false)) !== true) return naoEncontrado();
      if (await bloqueado(ip)) return json({ erro: "bloqueado", minutos: 15 }, 429);
      const c = await corpoDe(req);
      const nome = nomeValido(c?.nome), email = normEmail(c?.email), senha = texto(c?.senha, 400);
      if (!nome || !email) return json({ erro: "dados", mensagem: "Informe nome e um e-mail válido." }, 400);
      const prob = problemaDaSenha(senha, { email, nome });
      if (prob) return json({ erro: "senha", mensagem: prob }, 400);
      const id = await criarUsuario({ nome, email, senhaHash: await gerarHash(senha) });
      if (!id) { await registrarFalha(ip); return json({ erro: "email", mensagem: "Não foi possível criar a conta com esse e-mail." }, 409); }
      await auditar({ ator: id, acao: "cadastro", alvo: id, ip });
      const { token, csrf } = await criarSessao(id);
      return json({ usuario: publico({ id, nome, email, papel: "usuario" }), csrf }, 201, { "set-cookie": cookieSessao(token) });
    }

    if (rota("POST", "primeiro-acesso")) {
      if (!(await precisaPrimeiroAcesso())) return naoEncontrado();
      const tentativa = await reservarTentativa(ip);
      if (!tentativa.ok) return json({ erro: "bloqueado", minutos: 15 }, 429);
      const c = await corpoDe(req);
      const instalacao = process.env.HIBRAW_SENHA;
      if (!instalacao || !iguais(texto(c?.senhaInstalacao), instalacao)) {
        return json({ erro: "instalacao", mensagem: "A senha da instalação não confere." }, 401); // a tentativa fica contada
      }
      await liberarTentativa(tentativa.id);
      const nome = nomeValido(c?.nome), email = normEmail(c?.email), senha = texto(c?.senha, 400);
      if (!nome || !email) return json({ erro: "dados", mensagem: "Informe nome e um e-mail válido." }, 400);
      const prob = problemaDaSenha(senha, { email, nome });
      if (prob) return json({ erro: "senha", mensagem: prob }, 400);
      const id = await concluirPrimeiroAcesso({ nome, email, senhaHash: await gerarHash(senha) });
      if (!id) return json({ erro: "email", mensagem: "Não foi possível usar esse e-mail." }, 409);
      await auditar({ ator: id, acao: "primeiro_acesso", alvo: id, ip });
      const { token, csrf } = await criarSessao(id);
      return json({ usuario: publico({ id, nome, email, papel: "admin" }), csrf }, 200, { "set-cookie": cookieSessao(token) });
    }

    if (rota("POST", "link", "ver")) {
      const c = await corpoDe(req);
      const t = await verTokenSenha(texto(c?.token, 100));
      return t ? json({ nome: t.nome, email: t.email, tipo: t.tipo }) : json({ erro: "link", mensagem: "Este link venceu ou já foi usado. Peça um novo ao administrador." }, 410);
    }

    if (rota("POST", "link", "usar")) {
      if (await bloqueado(ip)) return json({ erro: "bloqueado", minutos: 15 }, 429);
      const c = await corpoDe(req);
      const tk = texto(c?.token, 100), senha = texto(c?.senha, 400);
      const info = await verTokenSenha(tk);
      if (!info) { await registrarFalha(ip); return json({ erro: "link", mensagem: "Este link venceu ou já foi usado. Peça um novo ao administrador." }, 410); }
      const prob = problemaDaSenha(senha, { email: info.email, nome: info.nome });
      if (prob) return json({ erro: "senha", mensagem: prob }, 400);
      const usado = await usarTokenSenha(tk); // gasta o link de forma atômica (vale uma vez)
      if (!usado) return json({ erro: "link", mensagem: "Este link venceu ou já foi usado. Peça um novo ao administrador." }, 410);
      await definirSenha(usado.usuario_id, await gerarHash(senha));
      // Link de nova senha (quem gera é o administrador): a conta só volta a abrir com um código no WhatsApp
      // que a própria pessoa já tinha confirmado. Assim redefinir a senha não basta para entrar na conta de alguém.
      if (usado.tipo === "redefinir") await marcarReconfirmacao(usado.usuario_id);
      await encerrarSessoesDo(usado.usuario_id); // sessões antigas caem depois de trocar a senha
      await auditar({ ator: usado.usuario_id, acao: usado.tipo === "convite" ? "convite_aceito" : "senha_redefinida", alvo: usado.usuario_id, ip });
      return json({ ok: true, email: usado.email });
    }

    /* ---------- com login ---------- */
    const s = await sessaoDe(req);
    if (!s) return json({ erro: "sessao" }, 401);
    if (muda && !csrfOk(s, req)) return json({ erro: "csrf" }, 403);
    const eu = s.usuario, dados = dadosDo(eu.id);

    /* ---------- confirmação do WhatsApp (obrigatória quando o bot está configurado) ---------- */
    if (rota("POST", "whatsapp", "codigo")) {
      if (!exigeWhatsapp()) return naoEncontrado();
      const c = await corpoDe(req);
      let numero;
      if (eu.reconfirmarWhatsapp) {
        numero = eu.whatsapp; // conta travada: o código vai SEMPRE para o número já confirmado (o pedido não escolhe)
      } else {
        numero = texto(c?.numero, 30).replace(/\D/g, "");
        if (!numeroValido(numero)) return json({ erro: "dados", mensagem: "Use o número com DDI e DDD, só dígitos (ex.: 5511999998888)." }, 400);
        if (eu.whatsappVerificado && variantes(eu.whatsapp).has(numero)) return json({ erro: "dados", mensagem: "Esse já é o seu número confirmado." }, 400);
        if (await numeroDeOutraConta(numero, eu.id)) return json({ erro: "em_uso", mensagem: "Esse número já foi confirmado por outra conta." }, 409);
      }
      const r = await pedirCodigo(eu.id, numero);
      if (r.erro) return json(r, r.erro === "espera" || r.erro === "limite" ? 429 : r.erro === "sem_whatsapp" ? 400 : 503);
      await auditar({ ator: eu.id, acao: "whatsapp_codigo_enviado", alvo: eu.id, ip });
      return json(r);
    }
    if (rota("POST", "whatsapp", "confirmar")) {
      if (!exigeWhatsapp()) return naoEncontrado();
      const c = await corpoDe(req);
      // Conta travada: só vale código mandado para o número que já era dela.
      const r = await confirmarCodigo(eu.id, texto(c?.codigo, 12).replace(/\D/g, ""), eu.reconfirmarWhatsapp ? eu.whatsapp : null);
      if (r.erro) return json(r, r.erro === "em_uso" ? 409 : 400);
      await auditar({ ator: eu.id, acao: eu.reconfirmarWhatsapp ? "whatsapp_reconfirmado" : "whatsapp_confirmado", alvo: eu.id, ip });
      // Número novo na conta: o Hibraw avisa pelo WhatsApp que as mensagens passam por inteligência artificial.
      // Não espera o envio (a tela não fica presa se o bot demorar); se falhar, só registra.
      if (!eu.reconfirmarWhatsapp) enviarWhatsapp(r.numero, AVISO_PRIVACIDADE).then((e) => { if (e !== "ok") console.error("api: aviso de privacidade não enviado", e); }).catch(() => {});
      return json({ usuario: publico({ ...eu, whatsapp: r.numero, whatsappVerificado: true, reconfirmarWhatsapp: false }) });
    }
    // Senha redefinida pelo link do administrador: travada até o código no WhatsApp antigo (mesmo com a confirmação desligada).
    if (eu.reconfirmarWhatsapp) return json({ erro: "whatsapp_reconfirmar", mensagem: "Confirme que é você pelo código no seu WhatsApp para continuar." }, 403);
    // Sem WhatsApp confirmado não passa daqui: nem ler nem gravar dados, nem área de administração.
    if (exigeWhatsapp() && !eu.whatsappVerificado) return json({ erro: "whatsapp", mensagem: "Confirme seu WhatsApp para continuar." }, 403);

    if (rota("GET", "dados")) return json({ fatias: await dados.lerTudo(), usuario: publico(eu) });

    if (rota("GET", "fatias", "*")) {
      const f = await dados.lerFatia(decodeURIComponent(p[1]));
      return f ? json(f) : naoEncontrado();
    }

    if (rota("PUT", "fatias", "*")) {
      const c = await corpoDe(req);
      if (!c || !("v" in c)) return json({ erro: "corpo inválido" }, 400);
      const r = await dados.gravarFatia(decodeURIComponent(p[1]), c.v, c.versao);
      if (r.erro) return json({ erro: r.erro }, r.erro === "fatia inválida" ? 404 : 400);
      if (r.conflito) return json({ conflito: true, v: r.v, versao: r.versao }, 409);
      return json({ versao: r.versao });
    }

    // Cotações de cripto em reais (o painel não pode falar direto com o CoinGecko).
    if (rota("GET", "cripto", "cotacoes")) return json(await cotacoes(String(url.searchParams.get("ids") || "").split(",")));
    if (rota("GET", "cripto", "busca")) return json(await buscarCripto(url.searchParams.get("q")));

    if (rota("POST", "senha")) {
      const c = await corpoDe(req);
      const atual = texto(c?.atual, 400), nova = texto(c?.nova, 400);
      const tentativa = await reservarTentativa(ip, eu.email);
      if (!tentativa.ok) return json({ erro: "bloqueado", minutos: 15 }, 429);
      if (!(await conferirSenha(atual, await senhaHashDe(eu.id)))) {
        return json({ erro: "atual", mensagem: "A senha atual não confere." }, 400); // a tentativa fica contada
      }
      await liberarTentativa(tentativa.id);
      const prob = problemaDaSenha(nova, eu);
      if (prob) return json({ erro: "senha", mensagem: prob }, 400);
      await definirSenha(eu.id, await gerarHash(nova));
      await encerrarSessoesDo(eu.id, s.hash); // outros aparelhos saem; este continua
      await auditar({ ator: eu.id, acao: "senha_trocada", alvo: eu.id, ip });
      return json({ ok: true });
    }

    if (rota("PUT", "perfil")) {
      const c = await corpoDe(req);
      const nome = nomeValido(c?.nome);
      if (!nome) return json({ erro: "dados", mensagem: "Informe seu nome." }, 400);
      // Só o nome. O WhatsApp muda apenas pelo código (POST /api/whatsapp/codigo): digitar um número aqui
      // deixaria qualquer pessoa pegar o número de outra e receber as mensagens dela.
      await atualizarNome(eu.id, nome);
      return json({ usuario: publico({ ...eu, nome }) });
    }

    /* ---------- administração ---------- */
    if (p[0] === "admin") {
      if (eu.papel !== "admin") return naoEncontrado(); // quem não é admin nem sabe que existe

      if (rota("GET", "admin", "usuarios")) return json({ usuarios: (await listarUsuarios()).map(paraAdmin) });

      if (rota("POST", "admin", "usuarios")) {
        const c = await corpoDe(req);
        const nome = nomeValido(c?.nome), email = normEmail(c?.email), papel = c?.papel === "admin" ? "admin" : "usuario";
        if (!nome || !email) return json({ erro: "dados", mensagem: "Informe nome e um e-mail válido." }, 400);
        const id = await criarUsuario({ nome, email, papel });
        if (!id) return json({ erro: "email", mensagem: "Já existe uma conta com esse e-mail." }, 409);
        const { token, horas } = await criarTokenSenha(id, "convite");
        await auditar({ ator: eu.id, acao: "admin_criou_usuario", alvo: id, detalhe: { papel }, ip });
        return json({ usuario: paraAdmin(await usuarioPorId(id)), link: `${url.origin}/#senha=${token}`, horas }, 201);
      }

      if (rota("POST", "admin", "usuarios", "*", "link")) {
        const alvo = await usuarioPorId(p[2]);
        if (!alvo) return naoEncontrado();
        const tipo = alvo.senhaDefinida ? "redefinir" : "convite";
        const { token, horas } = await criarTokenSenha(alvo.id, tipo);
        await auditar({ ator: eu.id, acao: "admin_gerou_link_senha", alvo: alvo.id, detalhe: { tipo }, ip });
        return json({ link: `${url.origin}/#senha=${token}`, horas, tipo });
      }

      if (rota("PUT", "admin", "usuarios", "*", "ativo")) {
        const alvo = await usuarioPorId(p[2]);
        if (!alvo) return naoEncontrado();
        const c = await corpoDe(req);
        const ativo = c?.ativo === true;
        if (!ativo && alvo.id === eu.id) return json({ erro: "dados", mensagem: "Você não pode desativar a sua própria conta." }, 400);
        if (!ativo && alvo.papel === "admin" && alvo.ativo && (await adminsAtivos()) <= 1) return json({ erro: "dados", mensagem: "É preciso manter pelo menos um administrador ativo." }, 400);
        await definirAtivo(alvo.id, ativo);
        await auditar({ ator: eu.id, acao: ativo ? "admin_ativou_usuario" : "admin_desativou_usuario", alvo: alvo.id, ip });
        return json({ usuario: paraAdmin(await usuarioPorId(alvo.id)) });
      }

      if (rota("GET", "admin", "auditoria")) return json({ eventos: await lerAuditoria(150) });

      if (rota("GET", "admin", "ajustes")) return json({ cadastroAberto: (await lerAjuste("cadastro_aberto", false)) === true });
      if (rota("PUT", "admin", "ajustes")) {
        const c = await corpoDe(req);
        const aberto = c?.cadastroAberto === true;
        await gravarAjuste("cadastro_aberto", aberto);
        await auditar({ ator: eu.id, acao: "admin_mudou_ajuste", detalhe: { cadastroAberto: aberto }, ip });
        return json({ cadastroAberto: aberto });
      }
      return naoEncontrado();
    }

    return naoEncontrado();
  } catch (e) {
    console.error("api: erro", e?.message || e);
    return json({ erro: "falha no servidor" }, 500);
  }
};

export const config = { path: ["/api/sessao", "/api/entrar", "/api/sair", "/api/cadastro", "/api/primeiro-acesso", "/api/link/*", "/api/dados", "/api/fatias/*", "/api/senha", "/api/perfil", "/api/whatsapp/*", "/api/cripto/*", "/api/admin/*"] };

