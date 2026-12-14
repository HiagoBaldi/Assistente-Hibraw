"use strict";
/* ---------- utilidades ---------- */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
const p2=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const hoje=()=>iso(new Date());
const dt=s=>{const a=s.split('-').map(Number);return new Date(a[0],a[1]-1,a[2])};
const addDias=(s,n)=>{const d=dt(s);d.setDate(d.getDate()+n);return iso(d)};
const addMeses=(s,n,dia)=>{const d=dt(s),y=d.getFullYear(),m=d.getMonth()+n,ult=new Date(y,m+1,0).getDate();return iso(new Date(y,m,Math.min(dia||d.getDate(),ult)))};
const difDias=(a,b)=>Math.round((dt(a)-dt(b))/864e5);
const brl=c=>(c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
// Lê valores digitados de qualquer jeito: 1.234,56 · 1,234.56 · 1234.56 · 1.500 (mil e quinhentos) · 12,5 · 12.5
const numBR=s=>{s=String(s).replace(/[R$\s"]/g,'');
  if(/^-?\d{1,3}(\.\d{3})+$/.test(s))return parseFloat(s.replace(/\./g,'')); // só pontos em grupos de 3 = milhar
  const u=Math.max(s.lastIndexOf(','),s.lastIndexOf('.'));if(u<0)return parseFloat(s);
  return parseFloat(s.slice(0,u).replace(/[.,]/g,'')+'.'+s.slice(u+1)); // o último separador é o decimal
};
const parseMoney=s=>Math.round(numBR(s)*100);
const fmtDia=s=>dt(s).toLocaleDateString('pt-BR',{day:'2-digit',month:'short'}).replace('.','');
const fmtMes=m=>dt(m+'-01').toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
const mesMais=(m,n)=>addMeses(m+'-01',n).slice(0,7);
const nomeDe=(l,id)=>(l.find(x=>x.id===id)||{}).nome||'';

/* ---------- tema claro / escuro ---------- */
const TEMA_KEY='hibraw-tema';
const ICONE_LUA='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
const ICONE_SOL='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const temaAtual=()=>document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
/* Paletas dos gráficos: 7 cores em ordem fixa, uma versão para cada tema, todas validadas para daltonismo. */
const PALETAS={
  profissional:{nome:'Profissional',claro:['#2a78d6','#eb6834','#1baf7a','#eda100','#6250d6','#e34948','#0b93b0'],escuro:['#3987e5','#d95926','#199e70','#c98500','#9085e9','#e66767','#2aa7a7']},
  vibrante:{nome:'Vibrante',claro:['#0a6cff','#e8364f','#00a3c4','#ff7a00','#8a3ffc','#00a86b','#e0a000'],escuro:['#3d8bff','#f05468','#0f9fbc','#e2650a','#a06bff','#199e70','#c98500']},
  oceano:{nome:'Oceano',claro:['#1f5fbf','#e07b39','#12a39a','#d9a400','#5a4fcf','#c4453a','#3d8fd9'],escuro:['#4a86e0','#d9773a','#16a097','#c98500','#8a82ea','#e06a5e','#3f94dc']},
  terra:{nome:'Terra',claro:['#c0522a','#2f6fb0','#d19a00','#8b4fa8','#6d8f1f','#0b93b0','#a8432f'],escuro:['#d4683a','#4a88cc','#c98500','#a571c4','#6f9622','#2a9cc8','#c85a45']},
  tropical:{nome:'Tropical',claro:['#0f9d58','#2962ff','#ff6d00','#aa00ff','#d50000','#00a0b4','#e0a000'],escuro:['#1fa863','#5b86ff','#e2650a','#c24dff','#f04545','#0d9aad','#c98500']},
  sol:{nome:'Pôr do sol',claro:['#d1495b','#0b93b0','#e0a000','#8e4fa8','#e07a1f','#2f6fb0','#3d9a5b'],escuro:['#e0606f','#1a96a8','#c98500','#a571c4','#d9731a','#4a88cc','#3fa86a']},
  floresta:{nome:'Floresta',claro:['#2e7d32','#1f6fa8','#c25e1f','#7b4fa0','#b58900','#0b93b0','#a83d3d'],escuro:['#3f9a45','#4a88cc','#d4703a','#9c74c0','#c98500','#1ea0b8','#d06060']},
  neon:{nome:'Neon',claro:['#2fa82f','#0057ff','#ff8a00','#7a3cff','#00b3a4','#ff3d71','#d4a300'],escuro:['#3aa83a','#4d8bff','#d96c00','#9a6bff','#00a596','#f04f7a','#c98500']},
  sobria:{nome:'Sóbria',claro:['#2563a8','#c0662a','#00917f','#b88a00','#6a4fb0','#b83c48','#3a82c8'],escuro:['#4f86cc','#cc6e30','#109c88','#c98500','#8f78d0','#d05a64','#3f92d8']},
  // Um tom só: 7 degraus de claridade (OKLCH), conferidos no validador (claro e escuro). Ordem alternada
  // (escuro, claro, escuro...) para categorias vizinhas, como fatias lado a lado, sempre contrastarem.
  azuis:{nome:'Azuis',tom:true,claro:['#003477','#3177dc','#002151','#4a91f8','#02489f','#74acfe','#145ec1'],escuro:['#236bcf','#8ab9ff','#0052b4','#b6d3fe','#3d84ea','#e0ecfe','#5c9eff']},
  vermelhos:{nome:'Vermelhos',tom:true,claro:['#6e0107','#d33b36','#4b0003','#f0574e','#94020d','#ff7f73','#b7191c'],escuro:['#c52c2a','#ff968a','#a70311','#febfb7','#e24942','#ffe4e0','#ff655a']},
  verdes:{nome:'Verdes',tom:true,claro:['#02441c','#1b9247','#012d10','#3eab5e','#035d28','#5ac576','#057836'],escuro:['#02853c','#67d283','#026a2e','#82ec9c','#2e9e52','#baffc7','#4cb86a']},
  roxos:{nome:'Roxos',tom:true,claro:['#480c80','#8b5dce','#31005b','#a376e9','#5e2b9a','#bb91ff','#7444b4'],escuro:['#7f51c1','#c4a3ff','#6938a7','#d9c6fe','#9769dc','#eee7fe','#b082f7']},
  laranjas:{nome:'Laranjas',tom:true,claro:['#582a00','#b85f05','#3b1a00','#db7206','#773a00','#fa8927','#964c04'],escuro:['#a75605','#ff9b52','#864404','#ffc29a','#c96805','#fee6d6','#ec7c0e']},
  turquesas:{nome:'Turquesas',tom:true,claro:['#044043','#048b91','#002a2c','#02a6ad','#04585c','#24c1c9','#057176'],escuro:['#0a7e83','#3aced6','#016569','#5ce9f0','#0a999f','#b0fbff','#09b4bb']}};
let paletaAtual='profissional';
function aplicarPaleta(id){
  if(id&&PALETAS[id])paletaAtual=id;
  const p=PALETAS[paletaAtual],cores=temaAtual()==='dark'?p.escuro:p.claro,st=document.documentElement.style;
  cores.forEach((c,i)=>st.setProperty('--c'+(i+1),c));
}
function aplicarTema(t){
  if(t)document.documentElement.dataset.theme=t;
  aplicarPaleta();
  const b=$('#tema'),escuro=temaAtual()==='dark';
  b.innerHTML=escuro?ICONE_SOL:ICONE_LUA;
  b.setAttribute('aria-label',escuro?'Mudar para o tema claro':'Mudar para o tema escuro');
  b.title=escuro?'Tema claro':'Tema escuro';
}
try{aplicarTema(localStorage.getItem(TEMA_KEY)||'')}catch(e){aplicarTema('')}
try{if(localStorage.getItem('hibraw-menu')==='fechado'){document.querySelector('.shell').classList.add('nav-fechada');document.body.classList.add('menu-fechado')}}catch(e){}
// Ícones do menu (traço simples, 24×24).
const ICONES={
  inicio:'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  pagamentos:'M4 5h16v15H4z M4 9h16 M8 3v4 M16 3v4 M9 14.5l2 2 4-4',
  transacoes:'M7 4v16 M3 8l4-4 4 4 M17 20V4 M13 16l4 4 4-4',
  contas:'M3 10l9-6 9 6 M5 10v8 M9.5 10v8 M14.5 10v8 M19 10v8 M3 20h18',
  cartoes:'M3 6h18v12H3z M3 10h18 M7 15h4',
  agenda:'M4 5h16v15H4z M4 9h16 M8 3v4 M16 3v4 M8 13h2 M14 13h2 M8 16.5h2',
  tarefas:'M4 4h16v16H4z M8 12l3 3 5-6',
  planejamento:'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M12 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9 M12 11.5v1',
  metas:'M5 21V4 M5 4h12l-2.5 4L17 12H5',
  patrimonio:'M3 21h18 M5 21V11 M9.5 21V11 M14.5 21V11 M19 21V11 M2.5 11L12 4l9.5 7z',
  desempenho:'M3 3v18h18 M7 15l4-4 3 3 5-6 M15 8h4v4',
  categorias:'M3 12V4h8l10 10-8 8z M7.5 7.5h.01',
  pessoas:'M9 11a4 4 0 1 0 0-8a4 4 0 0 0 0 8z M2 21a7 7 0 0 1 14 0 M16 3.5a4 4 0 0 1 0 7.5 M22 21a7 7 0 0 0-4.5-6.5',
  ajustes:'M4 6h9 M17 6h3 M15 4v4 M4 12h3 M11 12h9 M9 10v4 M4 18h11 M19 18h1 M17 16v4',
  atalhos:'M13 2L4 14h7l-1 8 9-12h-7z',
  conta:'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0',
  usuarios:'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4'};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>aplicarTema(''));

/* ---------- estado ---------- */
const FATIAS=['cfg','contas','cats','rec','eventos','tarefas','pessoas','inv','invlog'];
function vazio(){
  const c=(nome,tipo)=>({id:uid(),nome,tipo});
  return {cfg:{nome:'Hibraw',antec:3,exemplo:false},contas:[],rec:[],eventos:[],tarefas:[],pessoas:[],tx:[],inv:[],invlog:[],
    cats:[c('Moradia','desp'),c('Alimentação','desp'),c('Transporte','desp'),c('Saúde','desp'),c('Lazer','desp'),c('Contas e serviços','desp'),c('Impostos','desp'),c('Salário','rec'),c('Vendas','rec'),c('Outras receitas','rec')]};
}
function exemplos(){
  const s=vazio(),h=hoje(),c1=uid(),c2=uid(),p1=uid();s.cfg.exemplo=true;
  const cat=n=>s.cats.find(c=>c.nome===n).id;
  s.contas=[{id:c1,nome:'Conta principal (exemplo)',tipo:'Conta corrente',saldo:320000},{id:c2,nome:'Cartão (exemplo)',tipo:'Cartão de crédito',saldo:0,venc:10}];
  s.pessoas=[{id:p1,nome:'Imobiliária (exemplo)',tipo:'Recebedor',contato:''}];
  const t=(desc,valor,tipo,catN,dias,pago,contaId=c1)=>({id:uid(),desc:desc+' (exemplo)',valor,tipo,catId:cat(catN),contaId,data:addDias(h,dias),pago});
  s.tx=[t('Salário',650000,'rec','Salário',-6,true),t('Aluguel',180000,'desp','Moradia',-4,true),t('Supermercado',42350,'desp','Alimentação',-3,true,c2),
    t('Conta de energia',23890,'desp','Contas e serviços',-1,false),t('Internet',11990,'desp','Contas e serviços',2,false),t('Plano de saúde',48000,'desp','Saúde',6,false),t('Venda avulsa',90000,'rec','Vendas',9,false)];
  s.tx[1].pessoaId=p1;
  s.rec=[{id:uid(),desc:'Internet (exemplo)',valor:11990,tipo:'desp',catId:cat('Contas e serviços'),contaId:c1,freq:'mensal',prox:addMeses(addDias(h,2),1),dia:dt(addDias(h,2)).getDate()}];
  s.eventos=[{id:uid(),titulo:'Reunião de equipe (exemplo)',data:h,ini:'15:00',fim:'16:00',local:'',freq:'semanal'},{id:uid(),titulo:'Consulta médica (exemplo)',data:addDias(h,3),ini:'09:30',fim:'10:30',local:'',freq:''}];
  s.inv=window.HInv?HInv.exemplos(h,c1):[];
  s.tarefas=[{id:uid(),titulo:'Enviar documentos ao contador (exemplo)',prazo:addDias(h,1),prio:'Alta',proj:'Fiscal',feito:false},{id:uid(),titulo:'Renovar seguro do carro (exemplo)',prazo:addDias(h,12),prio:'Normal',proj:'Pessoal',feito:false},{id:uid(),titulo:'Organizar recibos (exemplo)',prazo:'',prio:'Normal',proj:'Fiscal',feito:true}];
  return s;
}
let S=vazio();
const U={mes:hoje().slice(0,7),busca:'',agMes:hoje().slice(0,7),agDia:hoje(),tarVer:'pendentes'};

/* ---------- armazenamento: servidor do Hibraw, conta (db) ou navegador ---------- */
// No servidor, cada pessoa entra com e-mail e senha. A sessão fica num cookie que o JavaScript
// não consegue ler (HttpOnly); toda gravação leva também o código anti-falsificação (CSRF).
try{localStorage.removeItem('hibraw-senha');localStorage.removeItem('hibraw-token')}catch(e){} // limpa o que versões antigas guardavam
const idsDe=v=>new Set(Array.isArray(v)?v.map(x=>x&&x.id):[]);
const MSG_BLOQUEIO='Muitas tentativas. Espere 15 minutos e tente de novo.';
const MSG_SEM_REDE='Sem conexão com o Hibraw. Confira a internet e tente de novo.';
async function api(metodo,caminho,corpo){
  const headers={};if(corpo!==undefined)headers['content-type']='application/json';if(metodo!=='GET'&&Store.csrf)headers['x-csrf-token']=Store.csrf;
  let r;try{r=await fetch('/api/'+caminho,{method:metodo,headers,body:corpo!==undefined?JSON.stringify(corpo):undefined,cache:'no-store',credentials:'same-origin'})}
  catch(e){return{status:0,ok:false,json:{mensagem:MSG_SEM_REDE}}}
  let j=null;try{j=await r.json()}catch(e){}
  return{status:r.status,ok:r.ok,json:j||{}};
}
// Mensagem de erro clara para cada resposta do servidor.
function erroApi(r,padrao){
  if(r.status===0)return MSG_SEM_REDE;
  if(r.json&&r.json.mensagem)return r.json.mensagem;
  if(r.status===429)return MSG_BLOQUEIO;
  if(r.status===401)return 'Sua sessão terminou. Entre de novo.';
  return padrao||('Não deu certo (erro '+r.status+'). Tente de novo.');
}
const DICA_SENHA='Pelo menos 10 caracteres. Uma frase com palavras é fácil de lembrar e difícil de adivinhar.';
const campoAuth=(id,rotulo,tipo,auto,extra='')=>{const inp=`<input id="${id}" name="${id}" type="${tipo}" autocomplete="${auto}" required ${extra}>`;
  return `<label class="fld"><span>${rotulo}</span>${tipo==='password'?`<span class="senha-box">${inp}<button type="button" class="ver-senha" aria-pressed="false" aria-label="Mostrar senha">Mostrar</button></span>`:inp}</label>`};
// Mostrar/esconder a senha digitada.
document.addEventListener('click',e=>{const b=e.target.closest('.ver-senha');if(!b)return;e.preventDefault();const i=b.previousElementSibling,ver=i.type==='password';
  i.type=ver?'text':'password';b.textContent=ver?'Esconder':'Mostrar';b.setAttribute('aria-pressed',String(ver));b.setAttribute('aria-label',ver?'Esconder senha':'Mostrar senha');i.focus()});
// Painel ilustrado das telas de entrada: o mesmo W do logo (pontos do logo ampliados).
const ARTE_AUTH=`<aside class="auth-arte" aria-hidden="true">
  <svg class="arte-graf" viewBox="0 0 520 420" preserveAspectRatio="xMidYMid meet">
    <defs><linearGradient id="arte-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cd6f2" stop-opacity=".32"/><stop offset="1" stop-color="#7cd6f2" stop-opacity="0"/></linearGradient>
    <linearGradient id="arte-linha" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#7cd6f2"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs>
    <g class="arte-grade">${[90,170,250,330].map(y=>`<line x1="40" x2="500" y1="${y}" y2="${y}"/>`).join('')}</g>
    <path class="arte-eixo" d="M40 24 V392 H500"/>
    <path class="arte-area" d="M98 112 L191 314 L273 195 L354 314 L465 60 L465 392 L98 392 Z"/>
    <polyline class="arte-traco" pathLength="1" points="98,112 191,314 273,195 354,314 465,60"/>
    <g class="arte-pontos">${[[98,112],[191,314],[273,195],[354,314]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="7"/>`).join('')}<circle class="arte-ponta" cx="465" cy="60" r="16"/></g>
  </svg>
  <div class="arte-texto"><p class="arte-tit">Hora de transformar suas finanças.</p><p>O primeiro passo você já deu. Daqui em diante, o Hibraw acompanha cada conta, cartão e meta junto com você.</p></div>
</aside>`;
// Logo do HIBRAW no topo do formulário: o quadrado com o gráfico, o nome com o W de gráfico e o slogan.
const MARCA_AUTH=()=>`<div class="auth-marca"><svg class="auth-logo" viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="auth-tile" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7cd6f2"/><stop offset=".6" stop-color="#3d74e0"/><stop offset="1" stop-color="#1f3b8c"/></linearGradient></defs><rect x="8" y="8" width="184" height="184" rx="46" fill="url(#auth-tile)"/><path d="M46 48 V154 H158" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><polyline points="62,78 84,130 104,98 124,130 150,66" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><circle cx="150" cy="66" r="12" fill="#fff"/></svg><span class="auth-marca-txt"><span class="auth-nome" role="img" aria-label="HIBRAW">HIBRA${W_GRAFICO}</span><small class="slogan">Organização que transforma.</small></span></div>`;
// Depois de entrar, o logo do formulário desliza até o lugar dele no topo da página (em vez de sumir).
// Chamar antes do render(): copia o logo onde ele está; a função devolvida faz o voo depois do render().
// O quadrado e o nome voam separados, cada um até a sua peça no topo (com o menu aberto o topo mostra só o nome,
// então o quadrado encolhe e se funde no começo do nome). O trajeto é uma curva suave: o movimento na horizontal
// e o na vertical usam acelerações diferentes. No fim a cópia está exatamente sobre o original e só se dissolve.
function vooDaMarca(){
  const orig=document.querySelector('.auth-marca');
  if(!orig||matchMedia('(prefers-reduced-motion: reduce)').matches||!orig.animate)return null;
  const logo=orig.querySelector('.auth-logo'),txt=orig.querySelector('.auth-marca-txt'),nome=orig.querySelector('.auth-nome');
  if(!logo||!txt||!nome)return null;
  const rLogo=logo.getBoundingClientRect(),rTxt=txt.getBoundingClientRect(),rNome=nome.getBoundingClientRect();
  // Cada peça: um invólucro fixo que anda na horizontal, com outro dentro que anda na vertical e muda de tamanho.
  const peca=(el,r,origem)=>{
    const fora=document.createElement('div'),dentro=document.createElement('div'),c=el.cloneNode(true);
    fora.className='auth-marca-voo';fora.setAttribute('aria-hidden','true');
    Object.assign(fora.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
    dentro.style.transformOrigin=origem;c.style.margin='0';
    dentro.appendChild(c);fora.appendChild(dentro);document.body.appendChild(fora);
    return{fora,dentro};
  };
  const pLogo=peca(logo,rLogo,'0 0'),pTxt=peca(txt,rTxt,`${rNome.left-rTxt.left}px ${rNome.top-rTxt.top}px`);
  const visivel=el=>{if(!el)return false;const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>4&&+s.opacity>.5};
  return()=>{
    const marca=document.querySelector('.brand'),alvoLogo=marca&&marca.querySelector('svg.logo'),alvoTxt=marca&&marca.querySelector('.brand-txt'),
      alvoNome=alvoTxt&&alvoTxt.firstElementChild;
    if(!marca){pLogo.fora.remove();pTxt.fora.remove();return}
    marca.style.visibility='hidden';
    const T=900,X='cubic-bezier(.6,0,.3,1)',Y='cubic-bezier(.3,0,.25,1)',fim=[];
    const voar=(p,dx,dy,k,some)=>{
      const o={duration:T,fill:'forwards'};
      fim.push(p.fora.animate([{transform:'translateX(0)'},{transform:`translateX(${dx}px)`}],{...o,easing:X}).finished);
      const quadros=[{transform:'translateY(0) scale(1)',opacity:1},{transform:`translateY(${dy}px) scale(${k})`,opacity:some?0:1}];
      if(some)quadros.splice(1,0,{offset:.45,opacity:1});
      fim.push(p.dentro.animate(quadros,{...o,easing:Y}).finished);
    };
    const nomeNoTopo=visivel(alvoTxt)&&alvoNome,logoNoTopo=visivel(alvoLogo);
    let kTxt=1,destTxt=null;
    if(nomeNoTopo){
      const r=alvoNome.getBoundingClientRect();kTxt=r.height/rNome.height;destTxt={x:r.left,y:r.top};
      voar(pTxt,r.left-rNome.left,r.top-rNome.top,kTxt,false);
    }
    if(logoNoTopo){
      const r=alvoLogo.getBoundingClientRect();
      voar(pLogo,r.left-rLogo.left,r.top-rLogo.top,r.height/rLogo.height,false);
      if(!nomeNoTopo)voar(pTxt,r.left-rNome.left,r.top-rNome.top,.4,true); // menu fechado: o nome se recolhe no quadrado
    }else if(destTxt){
      // Menu aberto: o quadrado acompanha o nome, encolhendo, e some ao encostar no começo dele.
      const k=.5*kTxt,lado=rLogo.height*k;
      voar(pLogo,destTxt.x-lado-rLogo.left,destTxt.y+(rNome.height*kTxt-lado)/2-rLogo.top,k,true);
    }else{pLogo.fora.remove();pTxt.fora.remove();marca.style.visibility='';return}
    // O resto da página aparece com calma enquanto a logo voa, em vez de surgir de uma vez.
    document.querySelectorAll('main,nav').forEach(el=>el.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],
      {duration:520,delay:220,easing:'cubic-bezier(.2,.7,.3,1)',fill:'backwards'}));
    Promise.all(fim).then(()=>{
      marca.style.visibility='';
      [pLogo,pTxt].forEach(p=>p.fora.animate([{opacity:1},{opacity:0}],{duration:240,easing:'ease-out',fill:'forwards'}).onfinish=()=>p.fora.remove());
    });
  };
}
// Tela de entrada/cadastro: o painel ilustrado ao lado do formulário.
function telaAuth(titulo,intro,campos,botao,extras=''){
  $('#nav').innerHTML='';$('#usuario').hidden=true;document.body.classList.add('sem-sessao');
  const el=$('#status');el.className='status fora';el.hidden=false;el.textContent='Desconectado';
  $('#main').innerHTML=`<div class="auth-palco">${ARTE_AUTH}<section class="card auth" aria-labelledby="auth-tit">${MARCA_AUTH()}<h2 id="auth-tit">${titulo}</h2>${intro?`<p class="muted">${intro}</p>`:''}
  <form id="auth-form" class="auth-form" novalidate>${campos}<p class="err" id="auth-err" role="alert" aria-live="assertive"></p>
  <div class="auth-acoes"><button type="submit" class="btn pri">${botao}</button>${extras}</div></form></section></div>`;
}
// Espera o envio do formulário. enviar() devolve um texto (erro, o formulário continua) ou o resultado final.
// Botões com data-ir terminam a tela e devolvem {ir: valor}.
function esperarAuth(enviar){
  const f=$('#auth-form'),err=$('#auth-err'),b=f.querySelector('button[type=submit]');
  const primeiro=f.querySelector('input:not([readonly])');if(primeiro)primeiro.focus();
  return new Promise(ok=>{
    f.addEventListener('click',e=>{const x=e.target.closest('[data-ir]');if(x){e.preventDefault();ok({ir:x.dataset.ir})}});
    f.addEventListener('submit',async e=>{
      e.preventDefault();if(b.disabled)return;
      const vazio=[...f.querySelectorAll('input[required]')].find(i=>!i.value.trim());
      if(vazio){err.textContent='Preencha "'+vazio.closest('label').querySelector('span').textContent+'".';vazio.focus();return}
      b.disabled=true;err.textContent='';const txt=b.textContent;b.textContent='Aguarde…';
      let r;try{r=await enviar()}catch(x){r='Algo deu errado. Tente de novo.'}
      b.disabled=false;b.textContent=txt;
      if(typeof r==='string'){err.textContent=r;const s=f.querySelector('input[type=password]');if(s&&/senha/i.test(r))s.focus();return}
      ok(r);
    });
  });
}
const confereSenhas=(a,b)=>$(a).value!==$(b).value?'As duas senhas não são iguais.':'';
function telaEntrar(msg,cadastroAberto,email){
  telaAuth('Entrar na sua conta','',campoAuth('ent-email','E-mail','email','username','inputmode="email" autocapitalize="off" spellcheck="false"')+campoAuth('ent-senha','Senha','password','current-password'),'Entrar',
    cadastroAberto?'<button type="button" class="btn ghost" data-ir="cadastro">Criar uma conta</button>':'');
  if(email)$('#ent-email').value=email;
  if(msg){$('#auth-err').textContent=msg;if(/criada|definida/i.test(msg))$('#auth-err').classList.add('ok')}
  if(email)setTimeout(()=>$('#ent-senha').focus());
  $('#auth-form').insertAdjacentHTML('beforeend','<p class="muted auth-nota">Esqueceu a senha? Peça ao administrador do Hibraw um link para criar uma nova.</p>');
  return esperarAuth(async()=>{
    const r=await api('POST','entrar',{email:$('#ent-email').value.trim(),senha:$('#ent-senha').value});
    if(r.ok)return r.json;
    $('#ent-senha').value='';
    return erroApi(r);
  });
}
function telaCadastro(){
  telaAuth('Criar sua conta','Seus dados ficam separados dos de qualquer outra pessoa que use este Hibraw.',
    campoAuth('cad-nome','Seu nome','text','name','maxlength="80"')+campoAuth('cad-email','E-mail','email','username','inputmode="email" autocapitalize="off" spellcheck="false"')+
    campoAuth('cad-senha','Senha','password','new-password','aria-describedby="cad-dica"')+`<small class="muted" id="cad-dica">${DICA_SENHA}</small>`+campoAuth('cad-senha2','Repita a senha','password','new-password'),
    'Criar conta','<button type="button" class="btn ghost" data-ir="entrar">Já tenho conta</button>');
  return esperarAuth(async()=>{
    const dif=confereSenhas('#cad-senha','#cad-senha2');if(dif)return dif;
    const r=await api('POST','cadastro',{nome:$('#cad-nome').value.trim(),email:$('#cad-email').value.trim(),senha:$('#cad-senha').value});
    return r.ok?r.json:erroApi(r);
  });
}
function telaPrimeiroAcesso(){
  telaAuth('Primeiro acesso','Crie a conta de administrador. Os dados que já estão no Hibraw passam a ser desta conta. Para confirmar que é você, digite também a senha antiga da instalação (a variável HIBRAW_SENHA).',
    campoAuth('pa-nome','Seu nome','text','name','maxlength="80"')+campoAuth('pa-email','E-mail','email','username','inputmode="email" autocapitalize="off" spellcheck="false"')+
    campoAuth('pa-senha','Nova senha','password','new-password','aria-describedby="pa-dica"')+`<small class="muted" id="pa-dica">${DICA_SENHA}</small>`+campoAuth('pa-senha2','Repita a nova senha','password','new-password')+
    campoAuth('pa-inst','Senha antiga da instalação','password','off'),'Criar administrador');
  return esperarAuth(async()=>{
    const dif=confereSenhas('#pa-senha','#pa-senha2');if(dif)return dif;
    const r=await api('POST','primeiro-acesso',{nome:$('#pa-nome').value.trim(),email:$('#pa-email').value.trim(),senha:$('#pa-senha').value,senhaInstalacao:$('#pa-inst').value});
    return r.ok?r.json:erroApi(r);
  });
}
// Link de convite ou de nova senha (#senha=...): o código fica só no navegador até ser usado.
// Link vencido ou já usado: o servidor responde 410 (e não 404, que o netlify dev tenta servir como página).
async function telaLink(token){
  telaAuth('Abrindo o link…','','','Aguarde');$('#auth-form').hidden=true;
  const v=await api('POST','link/ver',{token});
  if(!v.ok){
    telaAuth('Link indisponível',esc(erroApi(v)),'','Ir para a entrada');
    await esperarAuth(async()=>({}));return{};
  }
  const convite=v.json.tipo==='convite';
  telaAuth(convite?'Boas-vindas ao Hibraw':'Criar uma nova senha',`${esc(v.json.nome)}, ${convite?'crie a senha da sua conta':'escolha uma senha nova'}. Depois é só entrar com o seu e-mail.`,
    `<label class="fld"><span>E-mail</span><input id="lk-email" type="email" autocomplete="username" value="${esc(v.json.email)}" readonly></label>`+
    campoAuth('lk-senha','Nova senha','password','new-password','aria-describedby="lk-dica"')+`<small class="muted" id="lk-dica">${DICA_SENHA}</small>`+campoAuth('lk-senha2','Repita a nova senha','password','new-password'),
    convite?'Criar senha':'Salvar nova senha','<button type="button" class="btn ghost" data-ir="entrar">Cancelar</button>');
  const r=await esperarAuth(async()=>{
    const dif=confereSenhas('#lk-senha','#lk-senha2');if(dif)return dif;
    const u=await api('POST','link/usar',{token,senha:$('#lk-senha').value});
    return u.ok?u.json:erroApi(u);
  });
  return r.ir?{}:{msg:convite?'Senha criada. Entre com seu e-mail e a nova senha.':'Nova senha definida. Entre com ela.',email:r.email};
}
// Confirmação do WhatsApp (obrigatória quando o servidor tem o bot): número -> código de 6 números.
const fmtWhats=n=>{const d=String(n||'').replace(/\D/g,'');return d.length>=12?`+${d.slice(0,2)} ${d.slice(2,4)} ${d.slice(4,-4)}-${d.slice(-4)}`:d};
const CAMPO_WHATS=(id)=>campoAuth(id,'Seu WhatsApp','tel','tel',`inputmode="numeric" placeholder="5511999998888" maxlength="20" aria-describedby="${id}-dica"`)+`<small class="muted" id="${id}-dica">Com DDI (55 no Brasil) e DDD, só números.</small>`;
async function telaWhatsapp(u){
  // Senha redefinida pelo link do administrador: o código vai para o WhatsApp que a pessoa já tinha confirmado
  // (o servidor escolhe o número; aqui só aparecem os 4 últimos dígitos). Não dá para trocar de número nessa hora.
  const reconf=!!u.reconfirmarWhatsapp,final=String(u.whatsappFinal||'').replace(/\D/g,'').slice(-4);
  let numero=String(u.whatsapp||''),msg='',passo=reconf?'reconfirmar':'numero';
  for(;;){
    if(passo==='reconfirmar'){
      telaAuth('Confirme que é você',`Sua senha foi trocada por um link de nova senha. Para proteger suas finanças, o Hibraw manda um código para o WhatsApp que você já tinha confirmado${final?` (final <b>${esc(final)}</b>)`:''}.`,
        '','Enviar código','<button type="button" class="btn ghost" data-ir="sair">Sair</button>');
      if(msg)$('#auth-err').textContent=msg;msg='';
      const r=await esperarAuth(async()=>{const x=await api('POST','whatsapp/codigo',{});return x.ok?{}:erroApi(x)});
      if(r.ir==='sair')return r;
      passo='codigo';continue;
    }
    if(passo==='numero'){
      telaAuth('Confirme seu WhatsApp','Para proteger sua conta, o número do Hibraw manda um código de verificação para o seu WhatsApp. É por esse número também que você vai lançar gastos e receitas pelo WhatsApp.',
        CAMPO_WHATS('wz-num'),'Enviar código','<button type="button" class="btn ghost" data-ir="sair">Sair</button>');
      if(numero)$('#wz-num').value=numero;
      if(msg)$('#auth-err').textContent=msg;msg='';
      const r=await esperarAuth(async()=>{numero=$('#wz-num').value.replace(/\D/g,'');const x=await api('POST','whatsapp/codigo',{numero});return x.ok?{}:erroApi(x)});
      if(r.ir==='sair')return r;
      passo='codigo';continue;
    }
    telaAuth('Digite o código',reconf?`Mandamos um código de 6 números para o seu WhatsApp${final?` de final <b>${esc(final)}</b>`:''}. Ele vale 10 minutos.`:`Mandamos um código de 6 números para <b>${esc(fmtWhats(numero))}</b> no WhatsApp. Ele vale 10 minutos.`,
      campoAuth('wz-cod','Código de verificação','text','one-time-code','inputmode="numeric" maxlength="6" spellcheck="false"'),'Confirmar',
      '<button type="button" class="btn ghost" data-ir="reenviar">Reenviar código</button>'+(reconf?'<button type="button" class="btn ghost" data-ir="sair">Sair</button>':'<button type="button" class="btn ghost" data-ir="numero">Trocar número</button>'));
    if(msg){$('#auth-err').textContent=msg;if(/enviado/i.test(msg))$('#auth-err').classList.add('ok')}msg='';
    const r=await esperarAuth(async()=>{
      const codigo=$('#wz-cod').value.replace(/\D/g,'');if(codigo.length!==6)return 'O código tem 6 números.';
      const x=await api('POST','whatsapp/confirmar',{codigo});return x.ok?x.json:erroApi(x)});
    if(r.ir==='sair')return r;
    if(r.ir==='numero'){passo='numero';continue}
    if(r.ir==='reenviar'){const x=await api('POST','whatsapp/codigo',reconf?{}:{numero});msg=x.ok?'Novo código enviado.':erroApi(x);continue}
    return {ok:true,usuario:r.usuario};
  }
}
function mesclar(id,local,serv,base){
  // Junta o que outra fonte (WhatsApp, outro aparelho) gravou com o que foi alterado aqui.
  if(!Array.isArray(local)||!Array.isArray(serv))return local;
  const meus=idsDe(local),novos=serv.filter(x=>x&&!meus.has(x.id)&&!base.ids.has(x.id));
  if(novos.length){if(id.startsWith('tx-'))S.tx.push(...novos);else if(Array.isArray(S[id]))S[id].push(...novos);precisaRender=true}
  return local.concat(novos);
}
function aplicarFatia(id,v){
  if(id.startsWith('tx-')){const mes=id.slice(3);S.tx=S.tx.filter(t=>!t.data.startsWith(mes)).concat(Array.isArray(v)?v:[])}
  else if(id==='cfg')S.cfg=Object.assign(vazio().cfg,v);
  else if(FATIAS.includes(id))S[id]=Array.isArray(v)?v:[];
}
let precisaRender=false;
const Store={col:null,modo:'navegador',mapa:{},csrf:'',usuario:null,sessaoCaiu:false,base:{},
  async servidor(){
    let msg='',email='',link=null;
    const h=location.hash.match(/^#senha=([A-Za-z0-9_-]{20,100})$/);
    if(h){link=h[1];history.replaceState(null,'',location.pathname+location.search)} // tira o código da barra de endereço
    for(;;){
      if(link){const r=await telaLink(link);link=null;msg=r.msg||'';email=r.email||'';if(r.msg)await api('POST','sair',{});continue} // quem usou o link entra com a conta dele
      const s=await api('GET','sessao');
      if(s.status===404)return this.semServidor();
      if(s.status===0||s.status>=500){await semConexao();continue}
      if(s.status===401){
        if(s.json.primeiroAcesso){await telaPrimeiroAcesso();continue}
        let r=await telaEntrar(msg,s.json.cadastroAberto,email);msg='';email='';
        if(r.ir==='cadastro'){r=await telaCadastro()}
        continue; // entrou (ou voltou): confere a sessão de novo
      }
      if(!s.ok){await semConexao();continue}
      this.csrf=s.json.csrf;this.usuario=s.json.usuario;this.exigeWhatsapp=!!s.json.exigeWhatsapp;
      if(this.usuario.reconfirmarWhatsapp||(this.exigeWhatsapp&&!this.usuario.whatsappVerificado)){ // antes de qualquer dado: confirmar o WhatsApp
        const r=await telaWhatsapp(this.usuario);
        if(r.ir==='sair'){await api('POST','sair',{});this.csrf='';}
        continue;
      }
      const d=await api('GET','dados');
      if(d.status===401){msg='Sua sessão terminou. Entre de novo.';continue}
      if(!d.ok){await semConexao();continue}
      const m={};
      for(const [id,f] of Object.entries(d.json.fatias||{})){m[id]=f.v;this.base[id]={versao:f.versao,ids:idsDe(f.v)}}
      this.modo='servidor';document.body.classList.remove('sem-sessao');
      return m;
    }
  },
  async semServidor(){
    // No site publicado, nunca salvar escondido só no navegador: avisa e para.
    if(/\.netlify\.app$/.test(location.hostname)){$('#main').innerHTML='<section class="card"><h2>Não consegui falar com o servidor do Hibraw</h2><p class="muted">O servidor não respondeu (erro 404). Seus dados não foram carregados, para não salvar nada só neste navegador. Tente recarregar a página em alguns minutos.</p></section>';$('#status').textContent='Sem conexão com o servidor';$('#status').hidden=false;await new Promise(()=>{})}
    return null;
  },
  async putServidor(id,v){
    for(let i=0;i<4;i++){
      const b=this.base[id]||{versao:0,ids:new Set()};
      const r=await api('PUT','fatias/'+encodeURIComponent(id),{v,versao:b.versao});
      if(r.ok){this.base[id]={versao:r.json.versao,ids:idsDe(v)};return}
      if(r.status===409){v=mesclar(id,v,r.json.v,b);this.base[id]={versao:r.json.versao,ids:b.ids};continue}
      if(r.status===401||r.status===403)this.sessaoCaiu=true; // a sessão acabou (saiu em outro aparelho, trocou a senha, foi desativado)
      throw new Error('http '+r.status);
    }
    throw new Error('conflito');
  },
  async init(){
    if(/^https?:$/.test(location.protocol)&&!(window.claude&&typeof window.claude.use==='function')){
      const m=await this.servidor();if(m)return m;
    }
    try{
      if(window.claude&&typeof window.claude.use==='function'){
        const [db,user]=await Promise.all([window.claude.use('db'),window.claude.use('user')]);
        const id=user?await user.id():null;
        if(db&&id){
          const col=db.collection('data/users/'+id);
          const snap=await Promise.race([col.get(),new Promise((_,r)=>setTimeout(()=>r(new Error('tempo')),10000))]);
          this.col=col;this.modo='conta';
          const m={};snap.docs.forEach(d=>{const b=d.data();if(b&&'v' in b)m[d.id]=b.v});
          return m;
        }
      }
    }catch(e){this.falhou=true}
    try{this.mapa=JSON.parse(localStorage.getItem('painel-pessoal-v1')||'{}')||{}}catch(e){this.mapa={}}
    return this.mapa;
  },
  async put(id,v){
    v=JSON.parse(JSON.stringify(v));
    if(this.modo==='servidor')return this.putServidor(id,v);
    if(this.col)return this.col.doc(id).set({v});
    this.mapa[id]=v;localStorage.setItem('painel-pessoal-v1',JSON.stringify(this.mapa));
  }
};
const sujos=new Set();let gravando=false,relogio=null,tudoSalvo=false,erroSalvar=false;
const valorDe=id=>id.startsWith('tx-')?S.tx.filter(t=>t.data.startsWith(id.slice(3))):S[id];
const mesesTx=()=>[...new Set(S.tx.map(t=>'tx-'+t.data.slice(0,7)))];
function salvar(...ids){
  if(!tudoSalvo){ids=ids.concat(FATIAS,mesesTx());tudoSalvo=true}
  ids.forEach(i=>sujos.add(i));clearTimeout(relogio);relogio=setTimeout(gravar,400);status();
}
const salvarTx=(...datas)=>salvar(...datas.filter(Boolean).map(d=>'tx-'+d.slice(0,7)));
const falhas=new Set();let relogioRetry=null;
// O servidor confere se cada lançamento aponta para conta, categoria, pessoa e patrimônio que existem: estes vão antes.
const ORDEM_GRAVAR=['cfg','contas','cats','pessoas','inv'];const ordemGravar=id=>{const i=ORDEM_GRAVAR.indexOf(id);return i<0?9:i};
async function gravar(){
  if(gravando)return;gravando=true;
  while(sujos.size){const ids=[...sujos].sort((a,b)=>ordemGravar(a)-ordemGravar(b));sujos.clear();for(const id of ids){try{await Store.put(id,valorDe(id));falhas.delete(id)}catch(e){falhas.add(id)}}}
  erroSalvar=falhas.size>0;gravando=false;status();
  // O que não salvou tenta de novo sozinho a cada 8 s, sem perder a alteração.
  if(falhas.size){clearTimeout(relogioRetry);relogioRetry=setTimeout(()=>{falhas.forEach(i=>sujos.add(i));gravar()},8000)}
  if(precisaRender&&$('#modal').hidden){precisaRender=false;render()}
}
// Você está no meio de algo (formulário aberto, editor do Planejamento, digitando num campo): a sincronização espera.
function ocupado(){
  if(!$('#modal').hidden||U.editModelo||$('#mais-menu'))return true;
  const a=document.activeElement;return !!(a&&a.closest&&a.closest('#main')&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
}
// Sem internet ao abrir: mostra um aviso com "Tentar de novo" (nunca passa a salvar escondido no navegador).
function semConexao(){
  $('#main').innerHTML='<section class="card" style="max-width:460px;margin:40px auto;width:100%"><h2>Sem conexão com o Hibraw</h2><p class="muted">Não consegui carregar seus dados. Confira a internet e tente de novo.</p><div><button type="button" class="btn pri" id="tentar-de-novo">Tentar de novo</button></div></section>';
  return new Promise(ok=>$('#tentar-de-novo').addEventListener('click',()=>{$('#main').innerHTML='<p class="load">Carregando seus dados…</p>';ok()},{once:true}));
}
// Avisa antes de fechar a página se ainda há alteração que não chegou ao servidor.
window.addEventListener('beforeunload',e=>{if(sujos.size||gravando||falhas.size){e.preventDefault();e.returnValue=''}});
// Busca o que chegou por outro caminho (WhatsApp, outro aparelho) a cada 15 s e ao voltar para a aba.
async function sincronizar(){
  if(Store.modo!=='servidor'||sujos.size||gravando||falhas.size||document.hidden||ocupado())return;
  const r=await api('GET','dados');if(r.status===401){location.reload();return}if(!r.ok)return;const d=r.json;
  if(sujos.size||gravando||falhas.size||ocupado())return;
  let mudou=false;
  for(const [id,f] of Object.entries(d.fatias||{})){
    const b=Store.base[id];if(b&&f.versao<=b.versao)continue;
    aplicarFatia(id,f.v);Store.base[id]={versao:f.versao,ids:idsDe(f.v)};mudou=true;
  }
  if(!mudou)return;
  render();
}
setInterval(sincronizar,15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sincronizar()});
function status(){
  cabecalhoUsuario();
  const el=$('#status');el.className='status';el.hidden=false;
  if(Store.sessaoCaiu){el.classList.add('err');el.innerHTML='Sua sessão terminou. <a href="" class="status-link">Entrar de novo</a>';return}
  if(erroSalvar){el.classList.add('err');el.textContent='Não foi possível salvar. Tentando de novo…';return}
  if(sujos.size||gravando){el.classList.add('busy');el.textContent='Salvando…';return}
  // No servidor, quando está tudo salvo, não mostra nada: só aparece "Salvando…" ou um erro.
  el.hidden=Store.modo==='servidor';
  el.textContent=Store.modo==='servidor'?'':Store.modo==='conta'?'Salvo na sua conta':(Store.falhou?'Sem conexão com sua conta. Salvando só neste navegador':'Salvo neste navegador');
}

/* ---------- regras ---------- */
function gerarRecorrencias(){
  const limite=addMeses(hoje().slice(0,7)+'-01',2);const datas=[];let mudou=false;
  for(const r of S.rec){
    let guard=0;
    while(r.prox<limite&&(!r.fim||r.prox<=r.fim)&&guard++<60){
      const idFixo='r-'+r.id+'-'+r.prox;
      if(!S.tx.some(t=>t.id===idFixo))S.tx.push({id:idFixo,desc:r.desc,valor:r.valor,tipo:r.tipo,catId:r.catId,contaId:r.contaId,pessoaId:r.pessoaId||'',data:r.prox,pago:false,recId:r.id});
      datas.push(r.prox);mudou=true;
      r.prox=r.freq==='semanal'?addDias(r.prox,7):r.freq==='anual'?addMeses(r.prox,12,r.dia):addMeses(r.prox,1,r.dia);
    }
  }
  if(mudou&&tudoSalvo){salvar('rec');salvarTx(...datas)}
}
/* Ajuste único dos dados do cartão para o modelo de compra (roda uma vez por conta, sem mudar nenhum valor nem situação):
   - parcelas ganham o id da compra (grupo), o número (parc/nparc), a data da compra e o nome;
   - a fatura de cada parcela fica a mesma de antes (se a conta nova der outra, guarda a antiga em `fat`);
   - parcela paga sem pagamento registrado fica como "paga à parte".
   Quem nunca rodou o ajuste de 2026 antes: faturas que já venceram contam como pagas (já foram pagas no banco). */
function migrarCartoes(){
  if(S.cfg.cartaoV2||document.body.classList.contains('leitura'))return;
  const h=hoje(),datas=[];
  S.contas.filter(ehCartao).forEach(c=>{
    if(!S.cfg.ajusteFaturas2026)txDeCartao(c).forEach(t=>{if(!t.pago&&faturaDe(c,t.data).vence<h){t.pago=true;t.pagaAntes=true;datas.push(t.data)}});
    comprasDoCartao(c).forEach(x=>{
      // Duas compras com o mesmo nome e número de parcelas (sem grupo): separa pela ordem de data.
      const grupos=[];x.l.slice().sort((a,b)=>a.data.localeCompare(b.data)).forEach(t=>{const i=x.idx(t);let g=grupos.find(g=>!g.has(i));if(!g){g=new Map();grupos.push(g)}g.set(i,t)});
      grupos.forEach((g,gi)=>{const id=(gi===0&&x.l[0].grupo)||uid();
        g.forEach((t,i)=>{const antiga=faturaDe(c,t.data).chave,m=RE_PARC.exec(t.desc||'');
          Object.assign(t,{grupo:id,parc:i,nparc:x.n,nome:t.nome||(m?m[1]:t.desc),compra:t.compra||addMeses(t.data,1-i)});
          delete t.fat;if(fatChave(c,t)!==antiga)t.fat=antiga;
          if(t.pago&&!t.fatPaga)t.pagaAntes=true;if(!t.pago){delete t.pagaAntes;delete t.fatPaga}
          datas.push(t.data)})})})});
  S.cfg.cartaoV2=true;S.cfg.ajusteFaturas2026=true;
  if(tudoSalvo){salvar('cfg');salvarTx(...datas)}
}
// Dias de aviso antes do vencimento: o do item (financiamento, consórcio...) ou o geral dos Ajustes.
const avisoDias=t=>t&&t.lembrete!=null&&t.lembrete!==''?+t.lembrete:S.cfg.antec;
function situacao(t){
  if(t.pago)return t.tipo==='rec'?{c:'ok',t:'Recebido'}:{c:'saida',t:'Pago'};
  const d=difDias(t.data,hoje());
  if(d<0)return{c:'bad',t:'Atrasado '+(-d)+(d===-1?' dia':' dias')};
  if(d===0)return{c:'warn',t:'Vence hoje'};
  if(d<=avisoDias(t))return{c:'warn',t:'Vence em '+d+(d===1?' dia':' dias')};
  return{c:'',t:'Em '+d+' dias'};
}
// Transferências entre contas mexem no saldo de cada conta, mas não são entrada nem saída de dinheiro.
const semTransf=()=>S.tx.filter(t=>!t.transf);
/* Dinheiro que entra e sai das contas (saldo do mês, gráfico e entradas e saídas).
   Compra no cartão não tira dinheiro da conta: ela fica "no cartão" até a fatura ser paga.
   Quem sai da conta é o pagamento (da fatura ou de uma parcela adiantada), na data em que foi pago. Enquanto a fatura
   está em aberto, o que falta dela conta como "a pagar" no dia do vencimento. Parcela marcada como paga sem pagamento
   (compra antiga ou marcada à mão) conta como paga no vencimento da fatura dela. */
const compraCartao=(t,ids)=>t.tipo==='desp'&&!t.transf&&ids.has(t.contaId);
function movCaixa(mes){
  const ids=idsCartoes(),l=[];
  for(const t of S.tx){
    if(compraCartao(t,ids)){ // parcela paga à parte: entra em "Pago" no vencimento da fatura dela
      if(t.pago&&!t.fatPaga){const c=S.contas.find(x=>x.id===t.contaId),v=vencParcela(c,t);if(v.startsWith(mes))l.push({data:v,tipo:'desp',valor:t.valor,pago:true})}continue}
    if(!t.data.startsWith(mes))continue;
    if(t.transf){if(t.fatura&&t.tipo==='desp')l.push({data:t.data,tipo:'desp',valor:t.valor,pago:true});continue}
    l.push({data:t.data,tipo:t.tipo,valor:t.valor,pago:!!t.pago});
  }
  faturasAPagar().forEach(f=>{if(f.vence.startsWith(mes))l.push({data:f.vence,tipo:'desp',valor:f.aberto,pago:false})});
  return l;
}
function resumo(mes){
  const l=movCaixa(mes),som=f=>l.filter(f).reduce((a,t)=>a+t.valor,0);
  return{rec:som(t=>t.tipo==='rec'&&t.pago),pago:som(t=>t.tipo==='desp'&&t.pago),aPagar:som(t=>t.tipo==='desp'&&!t.pago),aReceber:som(t=>t.tipo==='rec'&&!t.pago)};
}
function saldoConta(c){return (c.saldo||0)+S.tx.filter(t=>t.contaId===c.id&&t.pago).reduce((a,t)=>a+(t.tipo==='rec'?t.valor:-t.valor),0)}
function ocorre(ev,dia){
  if(dia<ev.data||(ev.ate&&dia>ev.ate))return false;
  if(ev.freq==='semanal')return difDias(dia,ev.data)%7===0;
  if(ev.freq==='mensal'){const d=dt(dia),ult=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();return d.getDate()===Math.min(dt(ev.data).getDate(),ult)}
  return dia===ev.data;
}
const eventosDo=dia=>S.eventos.filter(e=>ocorre(e,dia)).sort((a,b)=>(a.ini||'').localeCompare(b.ini||''));

/* ---------- pedaços de tela ---------- */
// Categoria com o ícone dela (ex.: Assinaturas = tvzinha), nas linhas de lançamento.
const catTxt=id=>{const c=S.cats.find(x=>x.id===id);return `<span class="cat-mini">${bolhaCat(c)}${esc(nomeCat(id)||'Sem categoria')}</span>`};
function linhaTx(t){
  // Compra no cartão: mostra em qual fatura está; ela é paga pela fatura, não sozinha.
  const cartao=cartaoDe(t);
  if(cartao){const f=faturaInfo(cartao,fatChave(cartao,t)),mesF=dt(f.vence).toLocaleDateString('pt-BR',{month:'short',year:'2-digit'}).replace('.','');
    return `<li class="row tx"><div class="when">${fmtDia(t.data)}</div>
  <div class="what"><b>${esc(t.desc)}</b><span>${catTxt(t.catId)} · ${esc(cartao.nome)} · fatura de ${esc(mesF)}</span></div>
  <span class="pill ${t.pago?'saida':''}">${t.pago?'Paga':'Na fatura'}</span><div class="val desp">− ${brl(t.valor)}</div>
  <div class="acts">${t.pago?'':`<button class="btn sm" data-a="pagarFatura" data-id="${esc(cartao.id)}" data-k="${esc(f.chave)}">Pagar fatura</button>`}<button class="btn sm ghost" data-a="editTx" data-id="${esc(t.id)}">Editar</button></div></li>`}
  if(t.meta){const m=(S.cfg.metas||[]).find(x=>x.id===t.meta);
    return `<li class="row tx"><div class="when">${fmtDia(t.data)}</div>
  <div class="what"><b>${esc(t.desc)}</b><span>Meta ${esc(m?m.nome:'')} · ${esc(nomeDe(S.contas,t.contaId)||'Sem conta')}</span></div>
  <span class="pill">${t.tipo==='desp'?'Guardado':'Resgatado'}</span><div class="val">${t.tipo==='desp'?'−':'+'} ${brl(t.valor)}</div>
  <div class="acts"><button class="btn sm ghost" data-a="editTx" data-id="${esc(t.id)}">Editar</button></div></li>`}
  const s=situacao(t);
  return `<li class="row tx"><div class="when">${fmtDia(t.data)}</div>
  <div class="what"><b>${esc(t.desc)}</b><span>${t.inv&&t.transf?'Transferência':catTxt(t.catId)} · ${esc(nomeDe(S.contas,t.contaId)||'Sem conta')}${t.pessoaId&&nomeDe(S.pessoas,t.pessoaId)?' · '+esc(nomeDe(S.pessoas,t.pessoaId)):''}${t.inv?` · <a href="#patrimonio" data-a="invAbrir" data-id="${esc(t.inv)}">${esc((invDe(t.inv)||{}).nome||t.invOrfao||'item excluído')}</a>`:''}</span></div>
  <span class="pill ${s.c}">${s.t}</span><div class="val ${t.tipo==='rec'?'rec':'desp'}">${t.tipo==='desp'?'−':'+'} ${brl(t.valor)}</div>
  <div class="acts">${t.pago?'':`<button class="btn sm" data-a="pagar" data-id="${esc(t.id)}">${t.tipo==='rec'?'Marcar recebido':'Marcar pago'}</button>`}<button class="btn sm ghost" data-a="editTx" data-id="${esc(t.id)}">Editar</button></div></li>`;
}
const lista=(itens,vazioTxt)=>itens.length?`<ul class="rows">${itens.join('')}</ul>`:`<p class="empty">${vazioTxt}</p>`;
const seletorMes=(k='mes')=>`<div class="mes"><button class="btn sm" data-a="mes" data-k="${k}" data-n="-1" aria-label="Mês anterior">‹</button><b>${fmtMes(U[k])}</b><button class="btn sm" data-a="mes" data-k="${k}" data-n="1" aria-label="Próximo mês">›</button></div>`;
function grafico(mes,W=640){
  const [y,m]=mes.split('-').map(Number),n=new Date(y,m,0).getDate(),real=[],proj=[];let a=0,b=0;
  const mov=movCaixa(mes);
  for(let d=1;d<=n;d++){const dia=mes+'-'+p2(d);for(const t of mov){if(t.data!==dia)continue;const v=t.tipo==='rec'?t.valor:-t.valor;b+=v;if(t.pago)a+=v}real.push(a);proj.push(b)}
  const mn=Math.min(0,...real,...proj),mx=Math.max(0,...real,...proj),H=W<500?170:210,pl=10,pr=10,pt=18,pb=24,span=(mx-mn)||1;
  const X=i=>pl+(W-pl-pr)*i/(n-1),Y=v=>pt+(H-pt-pb)*(1-(v-mn)/span);
  const cam=arr=>arr.map((v,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1)).join(' ');
  const ticks=[1,8,15,22,n].map(d=>`<text x="${X(d-1).toFixed(1)}" y="${H-6}" text-anchor="${d===1?'start':d===n?'end':'middle'}">${d}</text>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Saldo acumulado por dia em ${esc(fmtMes(mes))}">
  <line x1="${pl}" x2="${W-pr}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--line)"/>
  <path d="${cam(real)} L${X(n-1)} ${Y(0)} L${X(0)} ${Y(0)} Z" fill="var(--accent)" opacity=".12"/>
  <path d="${cam(proj)}" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4 4"/>
  <path d="${cam(real)}" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linejoin="round"/>
  <circle cx="${X(n-1)}" cy="${Y(real[n-1])}" r="3.5" fill="var(--accent)"/>
  <text x="${pl}" y="12">máx. ${esc(brl(mx))}</text><text x="${W-pr}" y="12" text-anchor="end">mín. ${esc(brl(mn))}</text>${ticks}</svg>
  <div class="legend"><span><i></i>Já realizado</span><span><i class="d"></i>Contando os pendentes</span></div>`;
}

/* ---------- gráficos do início ---------- */
// A cor segue a categoria (posição dela na lista de despesas), não o ranking do mês.
// Subcategorias: uma categoria com "pai". Os gráficos somam a subcategoria na categoria principal.
const raizCat=id=>{const c=S.cats.find(x=>x.id===id);if(!c)return null;return c.pai?(S.cats.find(x=>x.id===c.pai)||c):c};
const nomeCat=id=>{const c=S.cats.find(x=>x.id===id);if(!c)return '';const p=c.pai&&S.cats.find(x=>x.id===c.pai);return p?p.nome+' › '+c.nome:c.nome};
const principais=tipo=>S.cats.filter(c=>!c.pai&&(!tipo||c.tipo===tipo));
const filhas=id=>S.cats.filter(c=>c.pai===id);
// Lista para os campos de categoria: principal seguida das suas subcategorias.
const opCats=(vazioTxt,tipo)=>[{v:'',t:vazioTxt}].concat(principais(tipo).flatMap(c=>[{v:c.id,t:c.nome+(tipo?'':c.tipo==='rec'?' (receita)':'')}].concat(filhas(c.id).map(f=>({v:f.id,t:'   › '+f.nome})))));
/* ---------- ícones das categorias ----------
   Cada categoria ganha um ícone pelo nome (ex.: "Mercado" → talheres); dá para escolher outro ao editar a categoria. */
const semAcentoG=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const ICONES_CAT={
  casa:['Casa','M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z M9.5 21v-6h5v6'],
  comida:['Comida','M7 3v18 M4.5 3v5a2.5 2.5 0 0 0 5 0V3 M17 21V3c-2.2 0-3.5 2.4-3.5 6s1.3 4.5 3.5 4.5'],
  carro:['Carro','M4 16v-4l2.5-6h11l2.5 6v4z M4 16v3h3v-3 M17 16v3h3v-3 M7.5 12.5h.01 M16.5 12.5h.01'],
  saude:['Saúde','M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z M8 12h2l1.2-2 1.6 4 1.2-2h2'],
  lazer:['Lazer','M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z'],
  luz:['Contas da casa','M13 2L4 14h7l-1 8 9-12h-7z'],
  imposto:['Impostos','M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h5'],
  salario:['Salário','M3 7h18v13H3z M8 7V4h8v3 M3 12.5h18 M11 12.5v2h2v-2'],
  venda:['Vendas','M5 8h14l-1 13H6z M9 8a3 3 0 0 1 6 0'],
  dinheiro:['Dinheiro','M3 6h18v12H3z M12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5 M6.5 9.5v.01 M17.5 14.5v.01'],
  estudo:['Educação','M2 9l10-5 10 5-10 5z M6 11v5c3.5 2.5 8.5 2.5 12 0v-5'],
  roupa:['Roupas','M8 3L3 6l2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0z'],
  investimento:['Investimentos','M4 20V11 M10 20V5 M16 20v-6 M2 20h20'],
  presente:['Presentes','M3 8h18v4H3z M5 12v9h14v-9 M12 8v13 M12 8c-1.5-3.5-5.5-4-5.5-1.5S12 8 12 8s5.5.9 5.5-1.5S13.5 4.5 12 8'],
  pet:['Pet','M5 11a2 2 0 1 0 0-4a2 2 0 0 0 0 4 M9.5 7a2 2 0 1 0 0-4a2 2 0 0 0 0 4 M14.5 7a2 2 0 1 0 0-4a2 2 0 0 0 0 4 M19 11a2 2 0 1 0 0-4a2 2 0 0 0 0 4 M12 11c-3 0-6 4.5-6 7a2.5 2.5 0 0 0 3.5 2.2c1.6-.7 3.4-.7 5 0A2.5 2.5 0 0 0 18 18c0-2.5-3-7-6-7z'],
  assinatura:['Assinaturas','M3 5h18v12H3z M8 21h8 M10 8.5l4.5 2.5-4.5 2.5z'],
  viagem:['Viagem','M3 13l18-8-5 16-4-6z M12 15l9-10'],
  familia:['Família','M9 11a4 4 0 1 0 0-8a4 4 0 0 0 0 8z M2 21a7 7 0 0 1 14 0 M17 11a3 3 0 1 0 0-6 M22 21a6 6 0 0 0-4-5.6'],
  celular:['Celular','M7 2h10v20H7z M11 18h2'],
  carrinho:['Mercado','M3 4h2.5l2.2 11h10.6l2-8H6.6 M8.3 19.5a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0 M15.8 19.5a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0'],
  cafe:['Café','M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M16 11h1.5a2.5 2.5 0 0 1 0 5H16 M8 3.5v2.5 M12 3.5v2.5'],
  pizza:['Pizza','M12 21L3 6.5c5.5-3.3 12.5-3.3 18 0z M4.8 9.4c4.6-2.3 9.8-2.3 14.4 0 M10 11h.01 M14 13h.01 M11.5 16h.01'],
  lanche:['Lanche','M4 10.5C4 7 7.6 4.5 12 4.5S20 7 20 10.5z M3 14h18 M4.5 17.5h15c0 1.4-1 2.5-2.5 2.5h-10c-1.5 0-2.5-1.1-2.5-2.5z'],
  bebida:['Bebidas','M7 3h10c0 5-2 8-5 8s-5-3-5-8z M12 11v9 M8 21h8'],
  cerveja:['Bar','M5 8h10v12H5z M15 11h2.5a2 2 0 0 1 2 2v2.5a2 2 0 0 1-2 2H15 M5 8a2.5 2.5 0 0 1 2-4.3a3 3 0 0 1 5 0a2.5 2.5 0 0 1 3 4.3 M8.5 12v5 M11.5 12v5'],
  fruta:['Feira','M12 7.5c-2-1.5-7-1.5-7 4.5c0 4 2.5 8.5 5 8.5c1 0 1.3-.5 2-.5s1 .5 2 .5c2.5 0 5-4.5 5-8.5c0-6-5-6-7-4.5z M12 7.5c0-2 1-3.5 3-4.5'],
  padaria:['Padaria','M5 11.5a3.5 3.5 0 0 1 1-7h12a3.5 3.5 0 0 1 1 7V19a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z M9.5 9l-1 3 M14 9l-1 3'],
  predio:['Apartamento','M4 21V3h11v18 M15 9h5v12 M2 21h20 M7.5 7h4 M7.5 11h4 M7.5 15h4 M17.5 13v.01 M17.5 17v.01'],
  chave:['Aluguel','M3.5 15.5a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M10.5 12.5L20 3 M16 7l3 3 M13.5 9.5l2 2'],
  ferramenta:['Manutenção','M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z'],
  lampada:['Ideias','M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.5 10.9c.4.4.5 1 .5 1.6V18h6v-2.5c0-.6.1-1.2.5-1.6A6 6 0 0 0 12 3z'],
  agua:['Água','M12 3s-6.5 7-6.5 11.5a6.5 6.5 0 0 0 13 0C18.5 10 12 3 12 3z'],
  gas:['Gás','M8 6h8 M10 6V3h4v3 M6 9a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z M6 12h12'],
  wifi:['Internet','M2 8.5a15 15 0 0 1 20 0 M5 12a10 10 0 0 1 14 0 M8.5 15.5a5 5 0 0 1 7 0 M12 19h.01'],
  cama:['Cama','M3 19V6 M3 13h18v6 M21 13a3 3 0 0 0-3-3h-8v3 M5 10.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0'],
  sofa:['Móveis','M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3 M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3z M5 18v2 M19 18v2'],
  limpeza:['Limpeza','M7 9h7v12H7z M9 9V6h3v3 M12 6h3l2-2 M18 7h.01 M20 5h.01 M20 9h.01'],
  onibus:['Ônibus','M5 4h14a1 1 0 0 1 1 1v12H4V5a1 1 0 0 1 1-1z M4 11h16 M7 17v3 M17 17v3 M7.5 14h.01 M16.5 14h.01 M8 7.5h8'],
  moto:['Moto','M2.5 16a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0 M14.5 16a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0 M6 16h6l3-6h-4 M15 10l3 6 M13.5 6H16l-1 4'],
  bicicleta:['Bicicleta','M2.5 16a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0 M14.5 16a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0 M6 16l3.5-7h6L18 16 M12 16L9 9 M7.5 6h3 M15.5 9l-1-3h2'],
  combustivel:['Combustível','M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16 M3 21h12 M4 10h10 M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3'],
  aviao:['Avião','M21 15.5v-2L13.5 9V4a1.5 1.5 0 0 0-3 0v5L3 13.5v2l7.5-2.5v5L8 19.5V21l4-1 4 1v-1.5L13.5 18v-5z'],
  mala:['Mala','M4 7h16v13H4z M9 7V4h6v3 M8 7v13 M16 7v13'],
  local:['Passeio','M12 21s-7-6-7-11.5a7 7 0 0 1 14 0C19 15 12 21 12 21z M9.5 9.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0'],
  estacionamento:['Estacionamento','M4 3h16v18H4z M9.5 17V7H13a3 3 0 0 1 0 6H9.5'],
  remedio:['Remédios','M10.5 20.5a5 5 0 0 1-7-7l6.5-6.5a5 5 0 0 1 7 7z M8.5 8.5l7 7'],
  academia:['Academia','M5 7h3v10H5z M16 7h3v10h-3z M8 12h8 M2 10h3v4H2z M19 10h3v4h-3z'],
  dente:['Dentista','M7 3c-2.5 0-4 2-4 4.5c0 3 1.5 4 2 7S6 21 7.5 21c2 0 1.5-6 4.5-6s2.5 6 4.5 6c1.5 0 2-3.5 2.5-6.5s2-4 2-7C21 5 19.5 3 17 3c-2 0-3 1-5 1S9 3 7 3z'],
  oculos:['Óculos','M2.5 15a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0 M14.5 15a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0 M9.5 14.5a3 3 0 0 1 5 0 M2.5 14l2-7 M21.5 14l-2-7'],
  coracao:['Amor','M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z'],
  cinema:['Cinema','M5 9l2 12h10l2-12z M9.5 9l.5 12 M14.5 9L14 21 M5 9a2.5 2.5 0 0 1 2-4a2.5 2.5 0 0 1 4.5-1.5a2.5 2.5 0 0 1 4 .5a2.5 2.5 0 0 1 3.5 5'],
  ingresso:['Ingressos','M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z M15 7v2 M15 11v2 M15 15v2'],
  musica:['Música','M9 18V5l11-2v13 M3 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M14 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0'],
  jogo:['Games','M6 8h12a4 4 0 0 1 4 4.5l-.6 4a2.5 2.5 0 0 1-4.4 1.2L15 15.5H9l-2 2.2a2.5 2.5 0 0 1-4.4-1.2l-.6-4A4 4 0 0 1 6 8z M7.5 10.5v3 M6 12h3 M15.5 11.5h.01 M17.5 13h.01'],
  livro:['Livros','M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5z M4 19.5A1.5 1.5 0 0 0 5.5 21H20v-3 M8 7h8'],
  bola:['Esportes','M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M12 8l3.5 2.5-1.3 4H9.8l-1.3-4z M12 8V3.5 M15.5 10.5l4.8-1.5 M14.2 14.5l2.8 4 M9.8 14.5l-2.8 4 M8.5 10.5L3.7 9'],
  praia:['Praia','M3 12a9 8.5 0 0 1 18 0z M12 12v8.5 M7.5 12c0-4 2-7.5 4.5-8.5 M16.5 12c0-4-2-7.5-4.5-8.5 M8 21h8'],
  festa:['Festa','M12 2.5a6 6.5 0 0 0-6 6.5c0 4 3.2 7 6 7s6-3 6-7a6 6.5 0 0 0-6-6.5z M12 16l-1.2 1.8h2.4z M12 17.8c0 1.8-2 2.2-2 3.7 M9 7a3 3 0 0 1 2-2'],
  camera:['Fotos','M3 8h4l2-3h6l2 3h4v12H3z M8.5 13.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0'],
  cartao:['Cartão','M3 6h18v12H3z M3 10h18 M7 15h4'],
  cofre:['Poupança','M5 11c0-3 3-5.5 7.5-5.5S20 8 20 11.5c0 2-1 3.5-2.5 4.5V20H15v-2h-4.5v2H8v-3.5C6 15.5 5 13.5 5 11z M5 11c-1 0-2-.5-2-2 M15.5 10h.01 M10.5 5.7V4h3v1.6'],
  banco:['Banco','M3 10l9-6 9 6 M5 10v8 M9.5 10v8 M14.5 10v8 M19 10v8 M3 20h18'],
  moeda:['Moedas','M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M14.5 9a2.5 2 0 0 0-2.5-1.5c-1.5 0-2.5.8-2.5 2s1 1.8 2.5 2 2.5.8 2.5 2-1 2-2.5 2a2.5 2 0 0 1-2.5-1.5 M12 6v1.5 M12 16.5V18'],
  carteira:['Carteira','M3 7a2 2 0 0 1 2-2h12v3 M3 7v11a2 2 0 0 0 2 2h15V8H5a2 2 0 0 1-2-1z M16 14h.01'],
  recibo:['Boletos','M5 3h14v18l-2.3-1.5L14.3 21 12 19.5 9.7 21l-2.4-1.5L5 21z M8.5 8h7 M8.5 12h7 M8.5 16h4'],
  alta:['Rendimentos','M3 17l6-6 4 4 8-8 M15 7h6v6'],
  beleza:['Beleza','M3 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M3 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M8.2 7.8L20 19 M8.2 16.2L20 5'],
  joia:['Joias','M6 3h12l4 6-10 12L2 9z M2 9h20 M9 3L7.5 9 12 21l4.5-12L15 3'],
  relogio:['Relógio','M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M12 7v5l3 2'],
  computador:['Computador','M3 4h18v12H3z M8 20h8 M12 16v4'],
  tv:['TV','M3 7h18v13H3z M8 3l4 4 4-4'],
  globo:['Mundo','M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M3 12h18 M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z'],
  correio:['Correio','M3 5h18v14H3z M3 6l9 7 9-7'],
  planta:['Jardim','M12 21v-9 M12 12c0-4 3-7 8-7 0 5-3 7-8 7z M12 15c0-3-2.5-5.5-7-5.5 0 4 2.5 5.5 7 5.5z M7 21h10'],
  sol:['Sol','M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4'],
  seguro:['Seguros','M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4'],
  guardachuva:['Proteção','M3 12a9 9 0 0 1 18 0z M12 12v6.5a2 2 0 0 1-4 0 M12 3v0'],
  trofeu:['Conquistas','M8 4h8v6a4 4 0 0 1-8 0z M8 6H5a3 3 0 0 0 3.2 3.8 M16 6h3a3 3 0 0 1-3.2 3.8 M12 14v4 M8 21h8 M9.5 18h5'],
  doacao:['Doações','M12 10.5s-4-2.4-4-5.2A2.2 2.2 0 0 1 12 4a2.2 2.2 0 0 1 4 1.3c0 2.8-4 5.2-4 5.2z M3 13v8 M3 14h3l3.5-1.5H13a1.5 1.5 0 0 1 0 3h-3 M13 15.5l4.5-2a1.5 1.5 0 0 1 1.5 2.6L13 19.5H6.5L3 21'],
  igreja:['Igreja','M12 2v4 M10 4h4 M12 6l-6 5v10h12V11z M10 21v-4a2 2 0 0 1 4 0v4 M3 21h18'],
  calendario:['Mensalidades','M4 5h16v15H4z M4 9h16 M8 3v4 M16 3v4 M8 13h2 M14 13h2 M8 16.5h2'],
  outros:['Etiqueta','M3 12V4h8l10 10-8 8z M7.5 7.5h.01']};
const PALAVRAS_CAT=[[/morad|casa|alugu|condom|reforma/,'casa'],[/aliment|mercad|restaur|comida|lanch|padar|ifood|delivery/,'comida'],[/transp|carro|combust|gasol|uber|onibus|estacion|moto/,'carro'],[/saud|farmac|medic|hospital|dent|academ/,'saude'],[/viag|ferias|passag|hotel/,'viagem'],[/lazer|divers|cinema|festa|hobby|jogo/,'lazer'],[/conta|servic|luz|energ|agua|internet/,'luz'],[/impost|taxa|tribut|iptu|ipva/,'imposto'],[/salar|labore|holerite/,'salario'],[/venda|loja|comerc/,'venda'],[/educa|escola|curso|faculd|livro/,'estudo'],[/roupa|vestu|moda|calcad/,'roupa'],[/invest|aplica|poupan|reserva/,'investimento'],[/presen|doac/,'presente'],[/\bpet|cachorr|gato|veterin/,'pet'],[/assinat|stream|netflix|spotify/,'assinatura'],[/famil|filh|crianc/,'familia'],[/celular|telefon/,'celular'],[/receita|dinheiro|extra|reembols/,'dinheiro']];
function icoCat(c){
  if(!c)return 'outros';if(c.ico&&ICONES_CAT[c.ico])return c.ico;
  const p=PALAVRAS_CAT.find(([re])=>re.test(semAcentoG(c.nome)));if(p)return p[1];
  const pai=c.pai&&S.cats.find(x=>x.id===c.pai);return pai?icoCat(pai):'outros';
}
const svgIco=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
// Cor escolhida pela pessoa (só na categoria principal; as subcategorias seguem a principal). Sem cor: vem da paleta.
const CORES_CAT=[['#2a78d6','Azul'],['#0b93b0','Turquesa'],['#1baf7a','Verde'],['#6d8f1f','Oliva'],['#e0a000','Amarelo'],['#eb6834','Laranja'],
  ['#e34948','Vermelho'],['#d1497b','Rosa'],['#a03fd6','Roxo'],['#6250d6','Anil'],['#8b5e3c','Marrom'],['#6b7a80','Cinza']];
const corPropria=id=>{const r=raizCat(id);return r&&/^#[0-9a-f]{6}$/i.test(r.cor||'')?r.cor:''};
const bolhaCat=c=>`<span class="cat-ico" style="--cc:${c?(corPropria(c.id)||(c.tipo==='rec'?'var(--pos)':corCat(c.id))):'var(--muted)'}">${svgIco(ICONES_CAT[icoCat(c)][1])}</span>`;
/* Bancos: nome, iniciais, cor do cartão, cor do texto e se tem logo em /bancos/<chave>.svg
   (logos do acervo público github.com/Tgentil/Bancos-em-SVG; sem logo, mostra as iniciais na cor do banco). */
const BANCOS={nubank:['Nubank','Nu','#820ad1','#fff',1],banestes:['Banestes','Bs','#004b8d','#fff',1],itau:['Itaú','It','#ec7000','#fff',1],bradesco:['Bradesco','Br','#cc092f','#fff',1],
  bb:['Banco do Brasil','BB','#f8d117','#0038a8',1],caixa:['Caixa','Cx','#005ca9','#fff',1],santander:['Santander','St','#ec0000','#fff',1],inter:['Inter','In','#ff7a00','#fff',1],
  c6:['C6 Bank','C6','#242424','#fff',1],btg:['BTG Pactual','BTG','#0b2240','#fff',1],picpay:['PicPay','Pp','#21c25e','#fff',1],mercadopago:['Mercado Pago','MP','#00b1ea','#fff',1],
  pagbank:['PagBank','Pb','#1bb99a','#fff',1],sicoob:['Sicoob','Sc','#003641','#7db61c',1],sicredi:['Sicredi','Si','#3fa110','#fff',1],neon:['Neon','Ne','#00a5c4','#fff',1],
  original:['Banco Original','Or','#00a857','#fff',1],banrisul:['Banrisul','Bri','#0055a4','#fff',1],brb:['BRB','BRB','#0a3d7a','#fff',1],safra:['Safra','Sf','#0f2240','#d8b46a',1],
  pan:['Banco Pan','Pan','#0090d0','#fff',1],bnb:['Banco do Nordeste','BNB','#a6192e','#fff',1],xp:['XP','XP','#111111','#f4c400',1],
  carteira:['Dinheiro / carteira','R$','#1c7548','#fff',0]};
const BANDEIRAS={visa:'Visa',master:'Mastercard',elo:'Elo',amex:'American Express',hiper:'Hipercard',outra:'Outra'};
function bancoDe(c){
  if(c.banco&&BANCOS[c.banco])return c.banco;
  // Reconhece pelo nome como palavra inteira ("Nubank Visa" → Nubank), sem confundir "internet" com Inter.
  const n=' '+semAcentoG(c.nome).replace(/[^a-z0-9]+/g,' ')+' ',tem=s=>n.includes(' '+s+' ');
  const k=Object.keys(BANCOS).find(k=>k!=='carteira'&&(tem(k)||tem(semAcentoG(BANCOS[k][0]))||(k==='nubank'&&tem('nu'))||(k==='mercadopago'&&tem('mercado pago'))||(k==='itau'&&tem('itau'))));
  return k||(c.tipo==='Dinheiro'?'carteira':'');
}
function seloBanco(c,grande){
  const k=bancoDe(c),b=BANCOS[k];
  if(!b)return `<span class="banco-selo${grande?' g':''}" style="--bc:var(--soft);--bt:var(--muted)">${svgIco(ehCartao(c)?ICONES.cartoes:ICONES.contas)}</span>`;
  if(b[4])return `<span class="banco-selo logo${grande?' g':''}" title="${esc(b[0])}"><img src="/bancos/${k}.svg" alt="${esc(b[0])}" loading="lazy"></span>`;
  return `<span class="banco-selo${grande?' g':''}" style="--bc:${b[2]};--bt:${b[3]}" title="${esc(b[0])}">${esc(b[1])}</span>`;
}
// Marca da bandeira desenhada em SVG simples (sem logotipos oficiais).
function marcaBandeira(k){
  if(k==='master')return '<svg class="bandeira" viewBox="0 0 38 24" aria-label="Mastercard"><circle cx="14" cy="12" r="9" fill="#eb001b"/><circle cx="24" cy="12" r="9" fill="#f79e1b" fill-opacity=".9"/></svg>';
  if(k==='visa')return '<span class="bandeira txt visa" aria-label="Visa">VISA</span>';
  if(k==='elo')return '<span class="bandeira txt elo" aria-label="Elo">elo</span>';
  if(k==='amex')return '<span class="bandeira txt amex" aria-label="American Express">AMEX</span>';
  if(k==='hiper')return '<span class="bandeira txt hiper" aria-label="Hipercard">Hiper</span>';
  return '';
}
function corCat(id){const cp=corPropria(id);if(cp)return cp;const r=raizCat(id),i=r?principais('desp').findIndex(c=>c.id===r.id):-1;return i>=0&&i<7?`var(--c${i+1})`:'var(--c-outras)'}
function gastosPorCat(mes){
  // Todas as despesas do mês, pagas e a pagar: o que você lança aparece na hora.
  const m={};semTransf().filter(t=>t.tipo==='desp'&&t.data.startsWith(mes)).forEach(t=>{
    const r=raizCat(t.catId),cor=corCat(t.catId),k=!r?'_sem':cor==='var(--c-outras)'?'_outras':r.id;
    if(!m[k])m[k]={nome:k==='_sem'?'Sem categoria':k==='_outras'?'Outras':r.nome,cor:k==='_sem'?'var(--c-outras)':cor,valor:0,pago:0};m[k].valor+=t.valor;if(t.pago)m[k].pago+=t.valor});
  return Object.values(m).sort((a,b)=>b.valor-a.valor);
}
function pizza(mes){
  const l=gastosPorCat(mes),tot=l.reduce((s,x)=>s+x.valor,0);
  if(!tot)return '<p class="empty">Nenhum gasto lançado neste mês.</p>';
  const R=58,C=2*Math.PI*R,gap=l.length>1?2:0;let ac=0;
  const fatias=l.map(x=>{const len=x.valor/tot*C,s=`<circle class="fatia" cx="75" cy="75" r="${R}" fill="none" stroke="${x.cor}" stroke-width="26" stroke-dasharray="${Math.max(0,len-gap).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-ac).toFixed(2)}" transform="rotate(-90 75 75)" data-dica="${esc(x.nome)}: ${esc(brl(x.valor))} (${Math.round(x.valor/tot*100)}%)"/>`;ac+=len;return s}).join('');
  return `<div class="pizza"><svg viewBox="0 0 150 150" role="img" aria-label="Gastos por categoria, total ${esc(brl(tot))}">${fatias}<text class="rot" x="75" y="70" text-anchor="middle">Gastos do mês</text><text class="total" x="75" y="89" text-anchor="middle">${esc(brl(tot))}</text></svg>
  <ul class="leg-cat">${l.map(x=>`<li><i style="background:${x.cor}"></i><span>${esc(x.nome)}</span><b>${esc(brl(x.valor))}</b><small>${Math.round(x.valor/tot*100)}%</small></li>`).join('')}</ul></div>`;
}
function entradasSaidas(mesFim,W=340){
  const meses=[5,4,3,2,1,0].map(n=>mesMais(mesFim,-n)).map(m=>{const r=resumo(m);return{m,ent:r.rec+r.aReceber,sai:r.pago+r.aPagar}});
  const mx=Math.max(1,...meses.map(x=>Math.max(x.ent,x.sai)));
  const H=200,pl=4,pb=22,pt=8,larg=(W-pl*2)/6,bw=Math.min(28,larg*.3),Y=v=>pt+(H-pt-pb)*(1-v/mx);
  const nomeMes=m=>dt(m+'-01').toLocaleDateString('pt-BR',{month:'short'}).replace('.','');
  // barra com topo arredondado (4px) e base reta no eixo
  const barra=(x,v,cor,dica)=>{const y=Y(v),h=H-pb-y;if(h<1)return `<rect x="${x}" y="${H-pb-1}" width="${bw}" height="1" fill="${cor}"/>`;const r=Math.min(4,h,bw/2);
    return `<path class="barra" d="M${x} ${H-pb}V${y+r}Q${x} ${y} ${x+r} ${y}H${x+bw-r}Q${x+bw} ${y} ${x+bw} ${y+r}V${H-pb}Z" fill="${cor}" data-dica="${dica}"/>`};
  const cols=meses.map((x,i)=>{const cx=pl+larg*i+larg/2,nm=fmtMes(x.m);
    return `<rect class="alvo" x="${pl+larg*i}" y="${pt}" width="${larg}" height="${H-pt-pb}" fill="transparent" data-dica="${esc(nm)}: entradas ${esc(brl(x.ent))}, saídas ${esc(brl(x.sai))}"/>`+
      barra(cx-bw-1,x.ent,'var(--c1)',`${esc(nm)}: entradas ${esc(brl(x.ent))}`)+barra(cx+1,x.sai,'var(--c2)',`${esc(nm)}: saídas ${esc(brl(x.sai))}`)+
      `<text x="${cx}" y="${H-6}" text-anchor="middle">${esc(nomeMes(x.m))}</text>`}).join('');
  return `<div class="es"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Entradas e saídas nos últimos 6 meses"><line x1="${pl}" x2="${W-pl}" y1="${H-pb}" y2="${H-pb}" stroke="var(--line)"/>${cols}</svg></div>
  <div class="leg-es"><span><i style="background:var(--c1)"></i>Entradas</span><span><i style="background:var(--c2)"></i>Saídas</span><span class="sp"></span>${mx>1?`<span>maior mês: ${esc(brl(mx))}</span>`:''}</div>`;
}
/* ---------- radar por categoria: este mês × média dos 3 meses anteriores ---------- */
function somaPorCat(tipo,mes){
  const m={};semTransf().filter(t=>t.tipo===tipo&&t.data.startsWith(mes)).forEach(t=>{const r=raizCat(t.catId);const k=r?r.id:'_sem';m[k]=(m[k]||0)+t.valor});return m;
}
function radarCats(tipo,mes){
  const ant=[1,2,3].map(n=>somaPorCat(tipo,mesMais(mes,-n))),atual=somaPorCat(tipo,mes);
  const cats=principais(tipo).map(c=>({id:c.id,nome:c.nome}));
  if(atual._sem||ant.some(a=>a._sem))cats.push({id:'_sem',nome:'Sem categoria'});
  // Eixos: categorias com algum valor no período, até 8 (as maiores).
  const eixos=cats.map(c=>({...c,a:atual[c.id]||0,m:Math.round(ant.reduce((s,x)=>s+(x[c.id]||0),0)/3)})).filter(c=>c.a||c.m).sort((x,y)=>(y.a+y.m)-(x.a+x.m)).slice(0,8);
  const rot=tipo==='desp'?'gastos':'receitas';
  if(eixos.length<3)return `<p class="empty">O radar precisa de pelo menos 3 categorias com ${rot} neste mês ou nos 3 anteriores.</p>`;
  const mx=Math.max(...eixos.map(e=>Math.max(e.a,e.m)))||1,W=360,H=320,cx=W/2,cy=H/2+4,R=110,n=eixos.length;
  const pt=(i,f)=>{const ang=-Math.PI/2+i*2*Math.PI/n;return[cx+Math.cos(ang)*R*f,cy+Math.sin(ang)*R*f]};
  const aneis=[.25,.5,.75,1].map(f=>`<polygon points="${eixos.map((_,i)=>pt(i,f).map(v=>v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="var(--line)"/>`).join('');
  const raios=eixos.map((_,i)=>{const [x,y]=pt(i,1);return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--line)"/>`}).join('');
  const rotulos=eixos.map((e,i)=>{const [x,y]=pt(i,1.17),anc=Math.abs(x-cx)<8?'middle':x>cx?'start':'end';const nome=e.nome.length>16?e.nome.slice(0,15)+'…':e.nome;
    return `<text x="${x.toFixed(1)}" y="${(y+4).toFixed(1)}" text-anchor="${anc}">${esc(nome)}</text>`}).join('');
  // Escala por raiz quadrada: uma categoria muito grande (ex.: Moradia) não esmaga as outras no centro.
  const serie=(k,cor,nomeSerie)=>{const pts=eixos.map((e,i)=>pt(i,Math.sqrt(e[k]/mx)));
    return `<polygon points="${pts.map(p=>p.map(v=>v.toFixed(1)).join(',')).join(' ')}" fill="${cor}" fill-opacity=".16" stroke="${cor}" stroke-width="2" stroke-linejoin="round"/>`+
      pts.map((p,i)=>`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4" fill="${cor}" stroke="var(--surface)" stroke-width="2"/><circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="11" fill="transparent" data-dica="${esc(eixos[i].nome)} · ${nomeSerie}: ${esc(brl(eixos[i][k]))}"/>`).join('')};
  return `<div class="radar"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Radar de ${rot} por categoria: este mês comparado à média dos 3 meses anteriores">${aneis}${raios}${serie('m','var(--c2)','média 3 meses')}${serie('a','var(--c1)','este mês')}${rotulos}</svg></div>
  <div class="leg-es"><span><i style="background:var(--c1)"></i>Este mês</span><span><i style="background:var(--c2)"></i>Média dos 3 meses anteriores</span><span class="sp"></span><span>borda = ${esc(brl(mx))}</span></div>`;
}
function maioresGastos(mes){
  const l=gastosPorCat(mes),tot=l.reduce((s,x)=>s+x.valor,0);if(!tot)return '<p class="empty">Nenhum gasto lançado neste mês.</p>';
  const mx=l[0].valor;
  return `<div class="bars cat-bars">${l.slice(0,8).map(x=>`<div class="bar" data-dica="${esc(x.nome)}: ${esc(brl(x.valor))}, ${Math.round(x.valor/tot*100)}% dos gastos"><span>${esc(x.nome)}</span><div><i style="width:${(x.valor/mx*100).toFixed(1)}%;background:${x.cor}"></i></div><b>${esc(brl(x.valor))}</b></div>`).join('')}</div>`;
}
// Redesenha os gráficos com a largura real do quadro, para o texto não crescer nem encolher com a tela.
function ajustarGraficos(){
  document.querySelectorAll('.graf').forEach(el=>{const w=Math.max(260,Math.round(el.clientWidth));
    el.innerHTML=el.dataset.g==='saldo'?grafico(U.mes,w):entradasSaidas(U.mes,w)});
}
let relogioTela;window.addEventListener('resize',()=>{clearTimeout(relogioTela);relogioTela=setTimeout(ajustarGraficos,150)});
// dica ao passar o mouse em qualquer elemento com data-dica
document.addEventListener('mousemove',e=>{
  const el=e.target.closest&&e.target.closest('[data-dica]'),d=$('#dica');if(!d)return;
  if(!el){d.hidden=true;return}
  d.textContent=el.dataset.dica;d.hidden=false;
  const w=d.offsetWidth,h=d.offsetHeight;d.style.left=Math.min(innerWidth-w-8,e.clientX+14)+'px';d.style.top=Math.max(8,e.clientY-h-12)+'px';
});
// mesma dica pelo teclado (Tab) ou toque: aparece acima do elemento focado
document.addEventListener('focusin',e=>{
  const el=e.target.closest&&e.target.closest('[data-dica][tabindex]'),d=$('#dica');if(!d||!el)return;
  d.textContent=el.dataset.dica;d.hidden=false;
  const r=el.getBoundingClientRect(),w=d.offsetWidth,h=d.offsetHeight;
  d.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px';d.style.top=Math.max(8,r.top-h-8)+'px';
});
document.addEventListener('focusout',e=>{if(e.target.closest&&e.target.closest('[data-dica][tabindex]')){const d=$('#dica');if(d)d.hidden=true}});

// Resumo de cada conta e cartão cadastrado, logo abaixo do saldo do mês.
function resumoContas(){
  if(!S.contas.length)return `<section class="card"><div class="head"><h2>Suas contas</h2><span class="sp"></span><a class="btn sm" href="#contas">Cadastrar conta</a></div><p class="empty">Cadastre suas contas e cartões para ver o valor de cada um aqui.</p></section>`;
  const mes=hoje().slice(0,7),contas=S.contas.filter(c=>c.tipo!=='Cartão de crédito'),cartoes=S.contas.filter(c=>c.tipo==='Cartão de crédito');
  const total=contas.reduce((a,c)=>a+saldoConta(c),0);
  const item=(c,cartao)=>{const v=cartao?S.tx.filter(t=>t.contaId===c.id&&t.tipo==='desp'&&t.data.startsWith(mes)).reduce((a,t)=>a+t.valor,0):saldoConta(c);
    return `<a class="mini-conta" href="#${cartao?'cartoes':'contas'}"><span>${esc(c.nome)}</span><b class="${!cartao&&v<0?'neg':''}">${brl(v)}</b><small>${cartao?'Gasto no mês'+(c.limite>0?' · disponível '+brl(c.limite-limiteUsado(c)):(c.venc?' · vence dia '+esc(c.venc):'')):esc(c.tipo)}</small></a>`};
  return `<section class="card"><div class="head"><h2>Suas contas</h2><span class="sp"></span>${contas.length?`<span class="muted">Saldo somado: <b class="${total<0?'neg':''}" style="color:var(--ink)">${brl(total)}</b></span>`:''}</div>
  <div class="mini-contas">${contas.map(c=>item(c,false)).join('')}${cartoes.map(c=>item(c,true)).join('')}</div></section>`;
}

// Tudo o que falta pagar ou receber, numa lista só: lançamentos pendentes (fora do cartão) e faturas de cartão em aberto.
// As compras do cartão não aparecem soltas: elas estão dentro da fatura.
function pendencias(){
  const cartoes=idsCartoes();
  const tx=S.tx.filter(t=>!t.pago&&!(t.tipo==='desp'&&cartoes.has(t.contaId))).map(t=>({data:t.data,valor:t.valor,desp:t.tipo==='desp',nome:t.desc,html:linhaTx(t),t}));
  const fat=faturasAPagar().map(f=>({data:f.vence,valor:f.aberto,desp:true,nome:'Fatura '+f.cartao.nome,html:linhaFatura(f),f}));
  return tx.concat(fat).sort((a,b)=>a.data.localeCompare(b.data));
}

/* ---------- telas ---------- */
const V={};
V.inicio=()=>{
  const r=resumo(U.mes),saldo=r.rec-r.pago,h=hoje();
  const pend=pendencias();
  const atras=pend.filter(p=>p.data<h&&p.desp),logo=pend.filter(p=>p.desp&&p.data>=h&&difDias(p.data,h)<=avisoDias(p.t));
  const tar=S.tarefas.filter(t=>!t.feito).sort((a,b)=>(a.prazo||'9').localeCompare(b.prazo||'9')).slice(0,5);
  return `${S.cfg.exemplo?`<div class="banner"><div><b>Você está vendo dados de exemplo.</b> Eles mostram como o painel funciona.</div><span class="sp"></span><button class="btn pri" data-a="zerar">Apagar exemplos e começar</button></div>`:''}
  ${atras.length?`<div class="banner alert"><div><b>${atras.length} ${atras.length===1?'pagamento atrasado':'pagamentos atrasados'}</b>, somando ${brl(atras.reduce((a,p)=>a+p.valor,0))}.</div><span class="sp"></span><a class="btn" href="#pagamentos">Ver pagamentos</a></div>`:''}
  ${logo.length?`<div class="banner soon"><div><b>${logo.length} ${logo.length===1?'conta vence':'contas vencem'} em breve</b>: ${logo.slice(0,3).map(p=>esc(p.nome)).join(', ')}${logo.length>3?'…':''}</div><span class="sp"></span><a class="btn" href="#pagamentos">Ver pagamentos</a></div>`:''}
  <div class="dash">
  <section class="card d-saldo"><div class="head"><h3>Saldo do mês</h3><span class="sp"></span>${seletorMes()}</div>
    <div class="big ${saldo<0?'neg':''}">${brl(saldo)}</div>
    <div class="kpis"><div class="kpi"><span>Recebido</span><b class="pos">${brl(r.rec)}</b></div><div class="kpi"><span>Pago</span><b>${brl(r.pago)}</b></div>${(()=>{
      // Compras deste mês que ainda estão no cartão (fatura não paga), com o detalhe de cada cartão ao passar o mouse.
      // Ao pagar a fatura, elas saem daqui e o pagamento entra em "Pago".
      const cartoes=S.contas.filter(c=>c.tipo==='Cartão de crédito');if(!cartoes.length)return '';
      const por=cartoes.map(c=>({c,v:txDeCartao(c).filter(t=>!t.pago&&t.data.startsWith(U.mes)).reduce((a,t)=>a+t.valor,0)}));
      const tot=por.reduce((a,x)=>a+x.v,0),dica=por.map(x=>`${x.c.nome}: ${brl(x.v)}`).join(' · ');
      return `<a class="kpi kpi-link" href="#transacoes" data-a="verCartao" data-dica="${esc(dica)}"><span>No cartão de crédito</span><b>${brl(tot)}</b></a>`})()}<div class="kpi"><span>A pagar</span><b class="${r.aPagar?'neg':''}">${brl(r.aPagar)}</b></div><div class="kpi"><span>A receber</span><b>${brl(r.aReceber)}</b></div><div class="kpi"><span>Previsto no fim do mês</span><b>${brl(saldo+r.aReceber-r.aPagar)}</b></div></div>
    <div class="graf" data-g="saldo">${grafico(U.mes)}</div></section>
  <div class="d-contas">${resumoContas()}</div>
  <section class="card d-pizza"><h2>Gastos por categoria</h2>${pizza(U.mes)}</section>
  <section class="card d-es"><h2>Entradas e saídas, 6 meses</h2><div class="graf" data-g="es">${entradasSaidas(U.mes)}</div></section>
  <section class="card d-maiores"><h2>Maiores gastos por categoria</h2>${maioresGastos(U.mes)}</section>
  <section class="card d-radar"><h2>Radar de gastos por categoria</h2>${radarCats('desp',U.mes)}</section>
  <section class="card d-radar"><h2>Radar de receitas por categoria</h2>${radarCats('rec',U.mes)}</section>
  <section class="card d-pag"><div class="head"><h2>Próximos pagamentos</h2><span class="sp"></span><button class="btn sm pri" data-a="novaTx">Novo lançamento</button></div>${lista(pend.slice(0,6).map(p=>p.html),'Nenhum pagamento pendente.')}</section>
  <section class="card d-hoje"><div class="head"><h2>Hoje</h2><span class="sp"></span><a class="btn sm" href="#agenda">Agenda</a></div>
    ${lista(eventosDo(h).map(e=>`<li class="row"><div class="when">${esc(e.ini||'')}</div><div class="what"><b>${esc(e.titulo)}</b><span>${esc(e.local||'')}</span></div></li>`),'Nenhum compromisso hoje.')}
    <h3>Tarefas pendentes</h3>${lista(tar.map(linhaTarefa),'Nenhuma tarefa pendente.')}</section>
  <div class="d-resumo">${resumoDoMes(U.mes)}</div>
  ${(S.inv||[]).length?(()=>{const p=HI.patrimonio(S,h,idxInv()),m=HI.doMes(S,U.mes);
    return `<section class="card d-patrimonio"><div class="head"><h2>Patrimônio</h2><span class="sp"></span><a class="btn sm ghost" href="#patrimonio">Ver patrimônio</a></div>
    <div class="kpis"><div class="kpi"><span>Patrimônio líquido</span><b class="${p.total<0?'neg':'pos'}">${brl(p.total)}</b></div><div class="kpi"><span>Investimentos e previdência</span><b>${brl(p.investimentos+p.previdencia)}</b></div><div class="kpi"><span>Dívidas</span><b class="${p.dividas?'neg':''}">${brl(p.dividas)}</b></div><div class="kpi"><span>Parcelas no mês</span><b>${brl(m.parcelas)}</b></div><div class="kpi"><span>Aportes no mês</span><b>${brl(m.aportes)}</b></div></div></section>`})():''}
  ${(S.cfg.metas||[]).length?`<section class="card d-metas"><div class="head"><h2>Metas</h2><span class="sp"></span><button class="btn sm" data-a="guardarMeta">Guardar dinheiro</button><a class="btn sm ghost" href="#metas">Ver metas</a></div><div class="metas-mini">${S.cfg.metas.map(m=>cardMeta(m,true)).join('')}</div></section>`:''}
  </div>`;
};
V.pagamentos=()=>{
  const h=hoje(),pend=pendencias();
  const g=[['Atrasados',pend.filter(p=>p.data<h)],['Próximos 7 dias',pend.filter(p=>p.data>=h&&difDias(p.data,h)<=7)],['Mais adiante',pend.filter(p=>difDias(p.data,h)>7)]];
  const fq={mensal:'Todo mês',semanal:'Toda semana',anual:'Todo ano'};
  return `<div class="head"><h1>Pagamentos</h1><span class="sp"></span><button class="btn" data-a="novaRec">Nova conta recorrente</button><button class="btn pri" data-a="novaTx">Novo lançamento</button></div>
  ${pend.length?'':'<section class="card"><p class="empty">Nada pendente. Lance uma conta a pagar ou crie uma conta recorrente.</p></section>'}
  ${g.filter(x=>x[1].length).map(x=>`<section class="card"><div class="head"><h2>${x[0]}</h2><span class="sp"></span><b>${brl(x[1].reduce((a,p)=>a+(p.desp?p.valor:0),0))} a pagar</b></div>${lista(x[1].map(p=>p.html),'')}</section>`).join('')}
  <section class="card"><h2>Contas recorrentes</h2><p class="muted">O painel lança sozinho as próximas ocorrências, até o fim do mês que vem.</p>
  ${lista(S.rec.map(r=>`<li class="row"><div class="what"><b>${esc(r.desc)}</b><span>${fq[r.freq]||''} · próxima a lançar: ${fmtDia(r.prox)}${r.fim?' · até '+fmtDia(r.fim):''}</span></div><div class="val ${r.tipo==='rec'?'rec':'desp'}">${r.tipo==='desp'?'−':'+'} ${brl(r.valor)}</div><div class="acts"><button class="btn sm ghost" data-a="editRec" data-id="${esc(r.id)}">Editar</button></div></li>`),'Nenhuma conta recorrente.')}</section>`;
};
V.transacoes=()=>{
  // Filtro por conta: '' = todas, 'cartoes' = todos os cartões de crédito, ou o id de uma conta/cartão.
  const cartoes=S.contas.filter(ehCartao),f=U.filtroConta||'';
  const passa=t=>!f||(f==='cartoes'?cartoes.some(c=>c.id===t.contaId)&&t.tipo==='desp':t.contaId===f);
  // Busca sem diferenciar acento nem maiúscula: "tenis" acha "Tênis".
  const semAcento=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  const q=semAcento(U.busca),l=S.tx.filter(t=>t.data.startsWith(U.mes)&&passa(t)&&(!q||semAcento(t.desc).includes(q))).sort((a,b)=>b.data.localeCompare(a.data)),r=resumo(U.mes);
  const nomeFiltro=f==='cartoes'?'cartões de crédito':(S.contas.find(c=>c.id===f)||{}).nome;
  const kpis=f?`<div class="kpi"><span>Total ${f==='cartoes'?'gasto nos cartões':'em '+esc(nomeFiltro||'')}</span><b>${brl(l.filter(t=>t.tipo==='desp'&&!t.transf).reduce((a,t)=>a+t.valor,0))}</b></div><div class="kpi"><span>Lançamentos</span><b>${l.length}</b></div>`
    :`<div class="kpi"><span>Receita</span><b class="pos">${brl(r.rec)}</b></div><div class="kpi"><span>Despesas</span><b>${brl(r.pago)}</b></div><div class="kpi"><span>Pendente</span><b>${brl(r.aPagar)}</b></div>`;
  // Modo "Selecionar para excluir": cada linha ganha uma caixinha; só vale o que está visível na lista.
  const sel=U.selTx;if(sel)[...sel].forEach(id=>{if(!l.some(t=>t.id===id))sel.delete(id)});
  const linhas=l.map(t=>sel?linhaTx(t).replace(/<li class="row( tx)?">/,`<li class="row$1"><label class="chk"><input type="checkbox" data-a="selTx" data-id="${esc(t.id)}"${sel.has(t.id)?' checked':''} aria-label="Selecionar ${esc(t.desc)}"></label>`):linhaTx(t));
  const barraSel=sel?`<div class="tools sel-barra"><b>${sel.size} ${sel.size===1?'selecionado':'selecionados'}</b><button class="btn sm ghost" data-a="selTodos">${l.length&&sel.size===l.length?'Desmarcar todos':'Selecionar todos'}</button><span class="sp"></span><button class="btn sm ghost" data-a="selSair">Cancelar</button><button class="btn sm danger" data-a="selExcluir"${sel.size?'':' disabled'}>Excluir selecionados</button></div>`:'';
  return `<div class="head"><h1>Transações</h1><span class="sp"></span><button class="btn" data-a="importar">Importar extrato do banco</button><button class="btn pri" data-a="novaTx">Novo lançamento</button></div>
  <section class="card"><div class="tools">${seletorMes()}<select id="filtro-conta" aria-label="Filtrar por conta ou cartão"><option value="">Todas as contas</option>${cartoes.length?`<option value="cartoes"${f==='cartoes'?' selected':''}>Só cartões de crédito</option>`:''}${S.contas.map(c=>`<option value="${esc(c.id)}"${f===c.id?' selected':''}>${esc(c.nome)}</option>`).join('')}</select>
    ${f?`<button class="btn sm ghost" data-a="limparFiltro">Limpar filtro ✕</button>`:''}<span class="sp"></span>${sel||!l.length?'':'<button class="btn sm ghost" data-a="selEntrar">Selecionar para excluir</button>'}<input type="search" id="busca" placeholder="Buscar descrição" value="${esc(U.busca)}" aria-label="Buscar descrição"></div>
  <div class="kpis">${kpis}</div>${barraSel}
  ${lista(linhas,f?`Nenhum lançamento em ${esc(nomeFiltro||'')} neste mês.`:'Nenhum lançamento neste mês.').replace('<ul class="rows">',sel?'<ul class="rows selecionando">':'<ul class="rows">')}</section>
  <p class="muted">Para trazer os lançamentos do banco, baixe o extrato em OFX ou CSV no site do seu banco e use o botão de importar. Contas pendentes com o mesmo valor são dadas como pagas.</p>`;
};
const ehCartao=c=>c.tipo==='Cartão de crédito';
/* ---------- cartão de crédito ----------
   Um modelo só, usado em todas as telas (e o robô do WhatsApp segue a mesma regra):
   1. COMPRA: valor total, data, número de parcelas e categoria. Vira uma parcela por fatura em S.tx, todas ligadas
      pelo `grupo` (id da compra), com `parc` (1..n), `nparc` (n), `compra` (data da compra) e `nome`.
   2. FATURA: a 1ª parcela cai na fatura da data da compra (pelo dia de fechamento), a 2ª na seguinte, e assim por diante.
      A fatura é a soma das parcelas que caem nela.
   3. SITUAÇÃO: cada parcela é paga ou não (t.pago), e dá para mudar uma por uma.
      Paga por um pagamento (fatura inteira ou parcela adiantada): t.fatPaga = id do pagamento.
      Paga à parte (compra antiga, ou marcada à mão): t.pagaAntes.
   4. LIMITE usado = soma das parcelas não pagas.
   5. DINHEIRO: o pagamento sai da conta escolhida e entra em "Pago" na data do pagamento.
      Parcela paga à parte entra em "Pago" na data de vencimento da fatura dela.
   Editar ou remover a compra refaz as parcelas, e fatura, limite e gráficos se recalculam. */
const diaFecha=c=>{const f=+c.fecha;if(f>=1&&f<=31)return f;const v=+c.venc||10;return v>7?v-7:v+21}; // sem fechamento: 7 dias antes do vencimento
const diaVence=c=>{const v=+c.venc;return v>=1&&v<=31?v:10};
const naData=(y,m,d)=>iso(new Date(y,m,Math.min(d,new Date(y,m+1,0).getDate()))); // m começa em 0; dia 31 vira o último dia do mês
// Fatura em que cai uma compra feita nesta data: comprou até o fechamento, entra na que vence logo depois; depois, na seguinte.
function faturaDe(c,data){
  const [y,m,d]=data.split('-').map(Number),F=diaFecha(c),V=diaVence(c);
  const fecha=naData(y,d>Math.min(F,new Date(y,m,0).getDate())?m:m-1,F);
  const [fy,fm]=fecha.split('-').map(Number),vence=V>F?naData(fy,fm-1,V):naData(fy,fm,V);
  return {chave:vence.slice(0,7),fecha,vence};
}
// Fechamento e vencimento de uma fatura pelo mês do vencimento (chave AAAA-MM).
function faturaInfo(c,chave){const [y,m]=chave.split('-').map(Number),V=diaVence(c),F=diaFecha(c),vence=naData(y,m-1,V),fecha=V>F?naData(y,m-1,F):naData(y,m-2,F);return{chave,fecha,vence}}
const txDeCartao=c=>S.tx.filter(t=>t.contaId===c.id&&t.tipo==='desp'&&!t.transf);
const cartaoDe=t=>!!t&&t.tipo==='desp'&&!t.transf&&!t.inv&&!t.meta&&S.contas.find(c=>c.id===t.contaId&&ehCartao(c));
// Fatura de uma parcela: a da compra mais (parcela − 1) meses. Lançamento antigo sem esses campos: pela data dele.
const fatChave=(c,t)=>t.fat||(t.compra&&t.parc?mesMais(faturaDe(c,t.compra).chave,t.parc-1):faturaDe(c,t.data).chave);
const vencParcela=(c,t)=>faturaInfo(c,fatChave(c,t)).vence;
function faturas(c){
  const m={};txDeCartao(c).forEach(t=>{const k=fatChave(c,t),x=m[k]||(m[k]={...faturaInfo(c,k),cartao:c,itens:[],total:0,aberto:0});x.itens.push(t);x.total+=t.valor;if(!t.pago)x.aberto+=t.valor});
  return Object.values(m).sort((a,b)=>a.vence.localeCompare(b.vence));
}
// Fatura de um mês, mesmo sem compras.
function faturaNoMes(c,chave){return faturas(c).find(x=>x.chave===chave)||{...faturaInfo(c,chave),cartao:c,itens:[],total:0,aberto:0}}
// Compra antiga: as parcelas que caem em faturas que já venceram já foram pagas no banco.
function parcelasVencidas(c,data,n){if(!c||!data)return 0;const k1=faturaDe(c,data).chave,h=hoje();let q=0;for(let i=0;i<n;i++)if(faturaInfo(c,mesMais(k1,i)).vence<h)q++;return q}
const RE_PARC=/^(.*) \((\d+)\/(\d+)\)$/;
// Outras parcelas do mesmo lançamento parcelado fora do cartão (receitas e despesas em conta).
function parcelasDaCompra(t){const m=RE_PARC.exec(t.desc||'');if(!m)return[];
  return S.tx.filter(x=>{if(x.tipo!==t.tipo||x.contaId!==t.contaId||x.transf||x.inv||x.meta)return false;if(t.grupo)return x.grupo===t.grupo;const k=RE_PARC.exec(x.desc||'');return k&&k[1]===m[1]&&k[3]===m[3]})}
const faturasAPagar=()=>S.contas.filter(ehCartao).flatMap(faturas).filter(f=>f.aberto>0);
const limiteUsado=c=>txDeCartao(c).filter(t=>!t.pago).reduce((a,t)=>a+t.valor,0);
const idsCartoes=()=>new Set(S.contas.filter(ehCartao).map(c=>c.id));
const clampN=(v,a,b)=>Math.min(b,Math.max(a,v));
/* Compras do cartão, cada uma com as suas parcelas em ordem. */
function comprasDoCartao(c){
  const g={};txDeCartao(c).forEach(t=>{const m=RE_PARC.exec(t.desc||''),k=t.grupo||(m?'d:'+m[1]+'|'+m[3]:'u:'+t.id);(g[k]=g[k]||{k,l:[]}).l.push(t)});
  return Object.values(g).map(x=>{
    const idx=t=>t.parc||(RE_PARC.exec(t.desc||'')||[])[2]*1||1;x.l.sort((a,b)=>idx(a)-idx(b)||a.data.localeCompare(b.data));
    const p=x.l[0],m=RE_PARC.exec(p.desc||'');
    x.c=c;x.nome=p.nome||(m?m[1]:p.desc);x.n=p.nparc||(m?+m[3]:x.l.length);x.data=p.compra||(idx(p)>1?addMeses(p.data,1-idx(p)):p.data);
    x.total=x.l.reduce((a,t)=>a+t.valor,0);x.pagas=x.l.filter(t=>t.pago).length;x.catId=p.catId;x.idx=idx;return x})
    .sort((a,b)=>b.data.localeCompare(a.data));
}
const compraDaParcela=(c,t)=>comprasDoCartao(c).find(x=>x.l.includes(t));
/* Grava a compra: cria as parcelas, ou refaz as de uma compra existente (x).
   o = {desc, valor (total), data, catId, parc (quantas), pagas (quantas das primeiras já foram pagas)}.
   Parcela que foi paga por um pagamento (fatura ou adiantamento) continua paga, com o valor que foi pago. */
function gravarCompra(c,o,x){
  const n=clampN(parseInt(o.parc)||1,1,48),pagas=clampN(parseInt(o.pagas)||0,0,n),cada=Math.round(o.valor/n),dia=dt(o.data).getDate();
  const velhas=x?x.l:[],datas=velhas.map(t=>t.data),grupo=(velhas.find(t=>t.grupo)||{}).grupo||uid();
  const mesmas=!!x&&o.data===x.data&&n===x.l.length&&pagas===x.pagas;
  for(let i=1;i<=n;i++){
    const v=velhas[i-1],t=v||{id:uid(),tipo:'desp',pessoaId:''},valor=i===n?o.valor-cada*(n-1):cada;
    const pelaFatura=!!(v&&v.pago&&v.fatPaga&&v.contaId===c.id),igual=!!(v&&mesmas&&v.contaId===c.id);
    Object.assign(t,{contaId:c.id,grupo,parc:i,nparc:n,compra:o.data,nome:o.desc,desc:n>1?`${o.desc} (${i}/${n})`:o.desc,data:addMeses(o.data,i-1,dia),catId:o.catId||''});
    delete t.fat;
    if(pelaFatura){if(t.valorOrig)t.valorOrig=valor;else t.valor=valor} // adiantada com desconto guarda o valor pago
    else if(igual)t.valor=valor; // mesma data, parcelas e quantidade paga: cada parcela fica como estava
    else{t.valor=valor;delete t.fatPaga;delete t.valorOrig;t.pago=i<=pagas;if(t.pago)t.pagaAntes=true;else delete t.pagaAntes}
    if(!v)S.tx.push(t);datas.push(t.data)}
  const sobra=velhas.slice(n);if(sobra.length)datas.push(...removerParcelas(sobra));
  salvarTx(...datas);
}
// Tira parcelas (compra removida ou com menos parcelas). Pagamento que pagava só elas sai junto.
function removerParcelas(l){
  const s=new Set(l),datas=l.map(t=>t.data),pags=new Set(l.filter(t=>t.fatPaga).map(t=>t.fatPaga));
  S.tx=S.tx.filter(t=>!s.has(t));
  pags.forEach(p=>{if(!S.tx.some(t=>t.fatPaga===p&&!t.transf)){S.tx.filter(t=>t.transf===p).forEach(t=>datas.push(t.data));S.tx=S.tx.filter(t=>t.transf!==p)}});
  return datas;
}
function removerCompra(x){salvarTx(...removerParcelas(x.l))}
// Parcela que deixa de estar paga sai do pagamento que a pagou: o valor dele diminui (ou ele some, se era só ela).
function tirarDoPagamento(t){
  const p=t.fatPaga,par=S.tx.filter(x=>x.transf&&x.transf===p),datas=par.map(x=>x.data);
  if(par.length){if(S.tx.some(x=>x!==t&&x.fatPaga===p&&!x.transf))par.forEach(x=>x.valor=Math.max(0,x.valor-t.valor));else S.tx=S.tx.filter(x=>x.transf!==p)}
  if(t.valorOrig){t.valor=t.valorOrig;delete t.valorOrig}
  delete t.fatPaga;return datas;
}
// Desfaz um pagamento inteiro (fatura ou adiantamento): as parcelas que ele pagou voltam a ficar a pagar.
function desfazerPagamento(p){
  const datas=[];S.tx.forEach(x=>{if(x.fatPaga===p&&!x.transf){x.pago=false;delete x.fatPaga;if(x.valorOrig){x.valor=x.valorOrig;delete x.valorOrig}datas.push(x.data)}});
  S.tx.filter(x=>x.transf===p).forEach(x=>datas.push(x.data));S.tx=S.tx.filter(x=>x.transf!==p);return datas;
}
// Marca uma parcela como paga (à parte, sem pagamento) ou como não paga.
function marcarParcela(t,paga){
  if(!!t.pago===paga)return;const datas=[t.data];
  if(paga){t.pago=true;t.pagaAntes=true;delete t.fatPaga}
  else{if(t.fatPaga)datas.push(...tirarDoPagamento(t));t.pago=false;delete t.pagaAntes}
  salvarTx(...datas);
}
function estadoFatura(f){const h=hoje();if(!f.total)return{c:'',t:'Sem compras'};if(!f.aberto)return{c:'ok',t:'Paga'};if(f.aberto<f.total)return{c:'warn',t:f.vence<h?'Vencida, paga em parte':'Paga em parte'};if(f.vence<h)return{c:'bad',t:'Vencida'};if(f.fecha<h)return{c:'warn',t:'Fechada'};if(f.vence===h)return{c:'warn',t:'Vence hoje'};return{c:'',t:'Aberta'}}
function linhaFatura(f){
  const s=estadoFatura(f),n=f.itens.filter(t=>!t.pago).length;
  return `<li class="row"><div class="when">${fmtDia(f.vence)}</div>
  <div class="what"><b>Fatura ${esc(f.cartao.nome)} · ${esc(fmtMes(f.chave))}</b><span>fecha ${fmtDia(f.fecha)} · vence ${fmtDia(f.vence)} · ${n} ${n===1?'parcela a pagar':'parcelas a pagar'}</span></div>
  <span class="pill ${s.c}">${s.t}</span><div class="val desp">− ${brl(f.aberto)}</div>
  <div class="acts">${f.aberto?`<button class="btn sm" data-a="pagarFatura" data-id="${esc(f.cartao.id)}" data-k="${esc(f.chave)}">Pagar fatura</button>`:''}</div></li>`;
}
const contasPagadoras=()=>S.contas.filter(x=>!ehCartao(x));
function semContaParaPagar(){abrirForm({titulo:'Cadastre uma conta primeiro',campos:[],botao:'Cadastrar conta',salvar(){setTimeout(()=>formConta(),0)}});$('#f-err').style.color='var(--ink)';$('#f-err').textContent='O cartão é pago com o dinheiro de uma conta (corrente, poupança ou dinheiro).'}
// Registra um pagamento ao cartão: sai da conta (entra em "Pago"), entra no cartão (não conta como gasto de novo).
function lancarPagamento(c,chave,contaId,data,valor,desc,extra){
  const id=uid();
  S.tx.push({id:uid(),transf:id,fatura:{cartao:c.id,chave,...(extra||{})},tipo:'desp',desc,valor,data,contaId,catId:'',pessoaId:'',pago:true},
            {id:uid(),transf:id,fatura:{cartao:c.id,chave,...(extra||{})},tipo:'rec',desc:'Pagamento: '+desc,valor,data,contaId:c.id,catId:'',pessoaId:'',pago:true});
  return id;
}
// Pagar a fatura: paga todas as parcelas dela que ainda estão a pagar e libera o limite.
function formPagarFatura(cId,chave){
  const c=S.contas.find(x=>x.id===cId),f=c&&faturaNoMes(c,chave);if(!f||!f.aberto)return;
  const contas=contasPagadoras();if(!contas.length)return semContaParaPagar();
  abrirForm({titulo:`Pagar fatura ${c.nome} · ${fmtMes(chave)}`,botao:'Pagar fatura',valores:{contaId:contas[0].id,data:hoje()},
    campos:[{k:'contaId',l:'Pagar com qual conta',t:'select',o:contas.map(x=>({v:x.id,t:x.nome}))},{k:'data',l:'Data do pagamento',t:'date',req:true}],
    salvar(o){
      const itens=f.itens.filter(t=>!t.pago),valor=itens.reduce((a,t)=>a+t.valor,0),id=lancarPagamento(c,chave,o.contaId,o.data,valor,`Fatura ${c.nome} (${fmtMes(chave)})`);
      itens.forEach(t=>{t.pago=true;t.fatPaga=id;delete t.pagaAntes});
      salvarTx(o.data,...itens.map(t=>t.data))}});
  const n=f.itens.filter(t=>!t.pago).length;
  $('#f-err').style.color='var(--ink)';$('#f-err').textContent=`A pagar: ${brl(f.aberto)} em ${n} ${n===1?'parcela':'parcelas'} (fecha ${fmtDia(f.fecha)}, vence ${fmtDia(f.vence)}). O limite volta assim que pagar.`;
}
/* Adiantar (ou pagar sozinha) uma parcela: informa o valor realmente pago, que pode ter desconto dos juros,
   ou marca "sem desconto" para pagar o valor normal. Com desconto, a parcela passa a valer o que foi pago. */
function formAdiantar(t){
  const c=cartaoDe(t);if(!c||t.pago)return;const contas=contasPagadoras();if(!contas.length)return semContaParaPagar();
  const chave=fatChave(c,t),futura=faturaInfo(c,chave).fecha>=hoje();
  abrirForm({titulo:`${futura?'Adiantar':'Pagar'} parcela · ${t.desc}`,botao:futura?'Adiantar parcela':'Pagar parcela',valores:{contaId:contas[0].id,data:hoje(),normal:true,valor:t.valor},
    campos:[{k:'contaId',l:'Pagar com qual conta',t:'select',o:contas.map(x=>({v:x.id,t:x.nome}))},{k:'data',l:'Data do pagamento',t:'date',req:true},
      {k:'normal',l:`Sem juros: pagar o valor normal da parcela (${brl(t.valor)})`,t:'check'},{k:'valor',l:'Valor realmente pago (com o desconto)',t:'money',req:false}],
    salvar(o){
      const v=o.normal?t.valor:o.valor;if(!(v>0))return 'Informe o valor pago.';if(v>t.valor)return `O valor pago não pode passar do valor da parcela (${brl(t.valor)}).`;
      const id=lancarPagamento(c,chave,o.contaId,o.data,v,`Parcela ${futura?'adiantada':'paga'}: ${t.desc}`,{parcela:t.id});
      if(v<t.valor){t.valorOrig=t.valor;t.valor=v}
      t.pago=true;t.fatPaga=id;delete t.pagaAntes;salvarTx(o.data,t.data)},
    aoAbrir(){const ch=$('#f-normal'),l=$('#f-valor').closest('label');const ver=()=>{l.hidden=ch.checked;l.style.display=ch.checked?'none':''};ch.addEventListener('change',ver);ver()}});
  $('#f-err').style.color='var(--muted)';$('#f-err').textContent=`Parcela da fatura de ${fmtMes(chave)} (vence ${fmtDia(faturaInfo(c,chave).vence)}). Pagou menos por desconto de juros? Desmarque "Sem juros" e informe o valor.`;
}
// Abrir um pagamento já feito (fatura ou parcela adiantada): mostra o que foi pago e permite desfazer.
function formPagamentoFatura(t){
  const par=S.tx.filter(x=>x.transf===t.transf),saida=par.find(x=>x.tipo==='desp')||t,n=S.tx.filter(x=>x.fatPaga===t.transf&&!x.transf).length;
  abrirForm({titulo:t.fatura&&t.fatura.parcela?'Parcela adiantada':'Pagamento de fatura',campos:[],botao:'Fechar',salvar(){},
    excluir:()=>{salvarTx(...desfazerPagamento(t.transf))}});
  $('#f-err').style.color='var(--ink)';$('#f-err').textContent=`${saida.desc}: ${brl(saida.valor)} pago em ${fmtDia(saida.data)} com ${nomeDe(S.contas,saida.contaId)||'uma conta'}${n?`, ${n} ${n===1?'parcela':'parcelas'}`:''}. Excluir desfaz o pagamento: as parcelas voltam a ficar a pagar.`;
}
V.contas=()=>{
  const l=S.contas.filter(c=>!ehCartao(c)),total=l.reduce((a,c)=>a+saldoConta(c),0);
  return `<div class="head"><h1>Contas</h1><span class="sp"></span><button class="btn pri" data-a="novaConta">Nova conta</button></div>
  ${l.length?`<section class="card"><div class="kpis"><div class="kpi"><span>Saldo somado das contas</span><b class="${total<0?'neg':''}">${brl(total)}</b></div><div class="kpi"><span>Contas</span><b>${l.length}</b></div></div></section>`:'<section class="card"><p class="empty">Cadastre suas contas bancárias, poupança e dinheiro para acompanhar o saldo de cada uma.</p></section>'}
  <div class="grid2">${l.map(c=>{const s=saldoConta(c);
    return `<section class="card"><div class="head">${seloBanco(c,true)}<div><h2>${esc(c.nome)}</h2><span class="muted">${esc(c.tipo)}${BANCOS[bancoDe(c)]&&bancoDe(c)!=='carteira'?' · '+esc(BANCOS[bancoDe(c)][0]):''}</span></div><span class="sp"></span><button class="btn sm ghost" data-a="editConta" data-id="${esc(c.id)}">Editar</button></div>
    <div class="big ${s<0?'neg':''}" style="font-size:30px">${brl(s)}</div><span class="muted">Saldo atual, contando só o que já foi pago ou recebido</span>${vinculadosConta(c)}</section>`}).join('')}</div>`;
};
/* Cartão desenhado: cor do banco, bandeira e vencimento. Clicar abre a fatura do cartão. */
function bandeiraDe(c){if(c.bandeira&&BANDEIRAS[c.bandeira])return c.bandeira;const n=semAcentoG(c.nome);return /visa/.test(n)?'visa':/master/.test(n)?'master':/\belo\b/.test(n)?'elo':/amex|american/.test(n)?'amex':/hiper/.test(n)?'hiper':''}
function cartaoVisual(c,mini){
  const b=BANCOS[bancoDe(c)];
  return `<button type="button" class="cartao-vis${mini?' mini':''}" data-a="abrirCartao" data-id="${esc(c.id)}" style="--cv:${b?b[2]:'var(--accent)'};--ct:${b?b[3]:'var(--accent-ink)'}" aria-label="Abrir a fatura do cartão ${esc(c.nome)}">
    <span class="cv-topo"><span class="cv-banco">${b&&b[4]?seloBanco(c):''}<b>${esc(b?b[0]:c.nome)}</b></span>${marcaBandeira(bandeiraDe(c))}</span>
    <span class="cv-chip" aria-hidden="true"></span>
    <span class="cv-num" aria-hidden="true">•••• •••• •••• ••••</span>
    <span class="cv-rod"><span>${esc(c.nome)}</span><span>vence dia ${diaVence(c)}</span></span></button>`;
}
// Botão de situação de uma parcela: clicar troca entre paga e a pagar.
function botaoParcela(t){
  if(document.body.classList.contains('leitura'))return `<span class="pill ${t.pago?'ok':''}">${t.pago?'Paga':'A pagar'}</span>`;
  const tit=t.pago?(t.fatPaga?'Paga pelo pagamento da fatura. Clique para marcar como não paga':'Paga. Clique para marcar como não paga'):'A pagar. Clique para marcar como paga';
  return `<button type="button" class="parc-sit${t.pago?' paga':''}" data-a="parcPaga" data-id="${esc(t.id)}"${t.pago&&t.fatPaga?' data-duplo="1"':''} title="${esc(tit)}" aria-pressed="${!!t.pago}">${t.pago?'✓ Paga':'A pagar'}</button>`;
}
const botaoAdiantar=(c,t)=>t.pago?'':`<button class="btn sm ghost" data-a="adiantar" data-id="${esc(t.id)}">${faturaInfo(c,fatChave(c,t)).fecha>=hoje()?'Adiantar':'Pagar'}</button>`;
const descontoTxt=t=>t.valorOrig?`<br><span class="muted" style="white-space:nowrap">era ${brl(t.valorOrig)}</span>`:'';
function detalheCartao(c){
  if(!U.fatChave){const ab=faturas(c).find(f=>f.aberto>0);U.fatChave=ab?ab.chave:faturaDe(c,hoje()).chave}
  const f=faturaNoMes(c,U.fatChave),s=estadoFatura(f),itens=[...f.itens].sort((a,b)=>(a.compra||a.data).localeCompare(b.compra||b.data));
  const usado=limiteUsado(c),disp=(c.limite||0)-usado,pagoF=f.total-f.aberto;
  // Gastos da fatura por categoria (subcategoria soma na principal).
  const porCat={};itens.forEach(t=>{const r=raizCat(t.catId),k=r?r.id:'';(porCat[k]=porCat[k]||{c:r,v:0,n:0}).v+=t.valor;porCat[k].n++});
  const cats=Object.values(porCat).sort((a,b)=>b.v-a.v);
  return `<div class="head"><button class="btn sm ghost" data-a="cartaoVoltar">‹ Cartões</button><h1>${esc(c.nome)}</h1><span class="sp"></span><button class="btn" data-a="editConta" data-id="${esc(c.id)}">Editar cartão</button><button class="btn pri" data-a="maisCartao" data-id="${esc(c.id)}">Nova compra</button></div>
  <div class="fat-topo">${cartaoVisual(c)}
    <section class="card"><div class="mes fat-mes"><button class="btn sm" data-a="fatMes" data-n="-1" aria-label="Fatura anterior">‹</button><b>Fatura de ${esc(fmtMes(f.chave))}</b><button class="btn sm" data-a="fatMes" data-n="1" aria-label="Próxima fatura">›</button></div>
      <div class="kpis"><div class="kpi"><span>Total da fatura</span><b>${brl(f.total)}</b></div><div class="kpi"><span>Já pago</span><b class="${pagoF?'pos':''}">${brl(pagoF)}</b></div><div class="kpi"><span>A pagar</span><b class="${f.aberto?'neg':''}">${brl(f.aberto)}</b></div>${c.limite>0?`<div class="kpi"><span>Limite disponível</span><b class="${disp<0?'neg':''}">${brl(disp)}</b></div>`:''}</div>
      <div class="tools"><span class="pill ${s.c}">${s.t}</span><span class="muted">fecha ${fmtDia(f.fecha)} · vence ${fmtDia(f.vence)}</span><span class="sp"></span>${f.aberto?`<button class="btn pri sm" data-a="pagarFatura" data-id="${esc(c.id)}" data-k="${esc(f.chave)}">Pagar fatura</button>`:''}</div>${vinculadosConta(c)}</section></div>
  ${cats.length?`<section class="card"><h2>Gastos por categoria</h2><div class="fat-cats">${cats.map(x=>`<div class="fat-cat">${bolhaCat(x.c)}<div><b>${esc(x.c?x.c.nome:'Sem categoria')}</b><span class="muted">${x.n} ${x.n===1?'parcela':'parcelas'} · ${Math.round(x.v/f.total*100)}%</span></div><b class="fat-cat-v">${brl(x.v)}</b><i style="--p:${(x.v/f.total*100).toFixed(1)}%;--cc:${x.c?corCat(x.c.id):'var(--muted)'}"></i></div>`).join('')}</div></section>`:''}
  <section class="card"><h2>Parcelas desta fatura</h2>${itens.length?`<p class="muted">Clique na situação para marcar uma parcela como paga ou não paga, sem mexer no resto da fatura.</p><div class="tab-wrap"><table class="tab-fat"><thead><tr><th>Situação</th><th>Compra em</th><th>Descrição</th><th>Categoria</th><th class="num">Valor</th><th class="num">Ações</th></tr></thead><tbody>
    ${itens.map(t=>{const cat=S.cats.find(x=>x.id===t.catId);return `<tr class="${t.pago?'paga':''}"><td>${botaoParcela(t)}</td><td>${fmtDia(t.compra||t.data)}</td><td><b>${esc(t.desc)}</b></td><td><span class="tab-cat">${bolhaCat(cat)}${esc(cat?nomeCat(cat.id):'Sem categoria')}</span></td><td class="num neg">− ${brl(t.valor)}${descontoTxt(t)}</td>
      <td class="num acoes"><div>${botaoAdiantar(c,t)}<button class="btn sm ghost" data-a="editTx" data-id="${esc(t.id)}">Editar compra</button></div></td></tr>`}).join('')}
    </tbody></table></div>`:'<p class="empty">Nenhuma parcela nesta fatura.</p>'}</section>
  ${listaCompras(c)}`;
}
/* Data de compra no cartão: qualquer data é aceita, mas uma muito antiga ou muito à frente (ex.: 1980, erro de digitação)
   aparece marcada para conferir. */
const LIM_COMPRA={atras:5,frente:1}; // anos
const limitesCompra=()=>{const h=hoje();return{min:addMeses(h,-12*LIM_COMPRA.atras),max:addMeses(h,12*LIM_COMPRA.frente)}};
const dataCompraOk=d=>{const l=limitesCompra();return !!d&&d>=l.min&&d<=l.max};
const mesCurto=m=>dt(m+'-01').toLocaleDateString('pt-BR',{month:'short',year:'numeric'}).replace('.','').replace(' de ','/');
/* Compras: histórico de todas as compras do cartão (parcelada aparece uma vez), com as parcelas de cada uma.
   Editar ou remover aqui já muda as faturas, o limite e os gráficos. */
function listaCompras(c){
  const todas=comprasDoCartao(c);if(!todas.length)return '';
  const q=semAcentoG(U.buscaCompras||''),l=todas.filter(x=>!q||semAcentoG(x.nome).includes(q)),lim=U.comprasLim||20,estranhas=todas.filter(x=>!dataCompraOk(x.data)).length;
  const andamento=todas.filter(x=>x.pagas<x.l.length).length;
  const linha=x=>{const cat=S.cats.find(y=>y.id===x.catId),f1=fatChave(c,x.l[0]),f2=fatChave(c,x.l[x.l.length-1]),ok=dataCompraOk(x.data),aberta=U.parcVer===x.k,falta=x.l.filter(t=>!t.pago).reduce((a,t)=>a+t.valor,0);
    const sit=x.pagas===x.l.length?'<span class="pill ok">Quitada</span>':`${x.l.length>1?regua(x.pagas,x.l.length,''):''}<span class="muted">${x.pagas} de ${x.l.length} ${x.l.length===1?'paga':'pagas'}</span>`;
    return `<tr${ok?'':' class="estranha"'}><td>${ok?'':'<span class="pill bad" title="Data muito antiga ou muito à frente">Confira a data</span><br>'}${esc(fmtData(x.data))}</td><td><b>${esc(x.nome)}</b>${x.l.length>1?`<br><span class="muted" style="white-space:nowrap">${x.l.length}× de ${brl(x.l[0].valor)}</span>`:''}</td>
      <td><span class="tab-cat">${bolhaCat(cat)}${esc(cat?nomeCat(cat.id):'Sem categoria')}</span></td><td style="white-space:nowrap">${esc(mesCurto(f1))}${f2!==f1?` a ${esc(mesCurto(f2))}`:''}</td><td style="min-width:130px">${sit}</td><td class="num">${brl(x.total)}${falta&&x.pagas?`<br><span class="muted">falta ${brl(falta)}</span>`:''}</td>
      <td class="num acoes"><div><button class="btn sm ghost" data-a="parcVer" data-k="${esc(x.k)}" aria-expanded="${aberta}">${aberta?'Esconder':'Parcelas'}</button><button class="btn sm ghost" data-a="editCompra" data-id="${esc(c.id)}" data-k="${esc(x.k)}">Editar</button><button class="btn sm ghost danger" data-a="excluirCompra" data-id="${esc(c.id)}" data-k="${esc(x.k)}" data-duplo="1">Remover</button></div></td></tr>`+
      (aberta?x.l.map(t=>`<tr class="parc-linha${t.pago?' paga':''}"><td>${botaoParcela(t)}</td><td>Parcela ${x.idx(t)}/${x.n}</td><td></td><td>fatura de ${esc(mesCurto(fatChave(c,t)))}</td><td class="muted">vence ${fmtDia(vencParcela(c,t))}</td><td class="num">${brl(t.valor)}${descontoTxt(t)}</td><td class="num">${botaoAdiantar(c,t)}</td></tr>`).join(''):'')};
  return `<section class="card"><div class="head"><h2>Compras</h2><span class="sp"></span><span class="muted">${todas.length} ${todas.length===1?'compra':'compras'} · ${andamento} em andamento${estranhas?` · <b class="neg">${estranhas} com data para conferir</b>`:''}</span></div>
    <p class="muted">Histórico de todas as compras deste cartão. Abra "Parcelas" para ver cada parcela, marcar como paga ou não paga, ou adiantar. Ao editar ou remover uma compra, as faturas e o limite se ajustam sozinhos.</p>
    <div class="tools"><input type="search" id="busca-compras" placeholder="Buscar compra" value="${esc(U.buscaCompras||'')}" aria-label="Buscar compra"></div>
    ${l.length?`<div class="tab-wrap"><table class="tab-fat"><thead><tr><th>Data da compra</th><th>Compra</th><th>Categoria</th><th>Faturas</th><th>Situação</th><th class="num">Valor total</th><th class="num">Ações</th></tr></thead><tbody>
    ${l.slice(0,lim).map(linha).join('')}</tbody></table></div>${l.length>lim?`<div class="tools"><button class="btn sm ghost" data-a="comprasMais">Mostrar mais (${l.length-lim})</button></div>`:''}`:'<p class="empty">Nenhuma compra encontrada.</p>'}</section>`;
}
/* Formulário único de compra no cartão: nova (pelo + de Início, dentro do cartão ou vindo de "Nova despesa") ou editar.
   fixo: id do cartão quando a compra é lançada de dentro da tela dele (o cartão já vem certo e não se escolhe).
   pre: valores já digitados em outro formulário. x: compra existente, para editar. */
function formCartao(fixo,pre,x){
  const cartoes=S.contas.filter(ehCartao),cf=fixo&&cartoes.find(c=>c.id===fixo);
  if(!cartoes.length){abrirForm({titulo:'Nenhum cartão cadastrado',campos:[],botao:'Cadastrar cartão',salvar(){setTimeout(()=>formConta(null,true),0)}});$('#f-err').style.color='var(--ink)';$('#f-err').textContent='Cadastre um cartão de crédito primeiro para lançar compras nele.';return}
  const ini=x?{desc:x.nome,valor:x.total,contaId:x.c.id,data:x.data,catId:x.catId,parc:x.n,pagas:x.pagas}
    :{contaId:(cf||cartoes[0]).id,data:hoje(),parc:1,...(pre||{})};
  if(!x)ini.pagas=parcelasVencidas(S.contas.find(c=>c.id===ini.contaId),ini.data,parseInt(ini.parc)||1);
  const titulo=x?'Editar compra':cf?`Nova compra no ${cf.nome}`:'Nova compra no cartão',v=ini;
  // Mesmo modelo do "Novo lançamento": valor grande no topo, data em botões, categoria e cartão com ícone.
  const corpo=`<div class="tx-topo"><h2 id="cc-tit">${esc(titulo)}</h2><span class="sp"></span><button type="button" class="tx-x" data-a="fechar" aria-label="Fechar">×</button></div>
    <input type="hidden" id="f-tipo" value="desp">
    ${txLinha(ICO_TX.valor,`<span class="tx-rs">R$</span><input id="f-valor" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-label="Valor total da compra" value="${v.valor?esc((v.valor/100).toFixed(2).replace('.',',')):''}"><small class="tx-dica">valor total</small>`,'tx-valor')}
    ${txDataLinha('f-data',v.data)}
    ${txLinha(ICO_TX.desc,`<input id="f-desc" placeholder="Descrição" autocomplete="off" aria-label="Descrição" value="${esc(v.desc||'')}">`)}
    ${txPickLinha('catId',v.catId)}
    ${cf&&!x?`<input type="hidden" id="f-contaId" value="${esc(v.contaId)}">`:txPickLinha('contaId',v.contaId)}
    ${txLinha(ICO_TX.parc,`<label class="tx-rot" for="f-parc">Parcelas</label><input type="number" class="tx-num" id="f-parc" min="1" max="48" value="${esc(v.parc||1)}">`)}
    ${txLinha(ICO_TX.pago,`<label class="tx-sw" for="f-pagas"><span>Parcelas já pagas</span><small>As de faturas que já venceram já vêm contadas. Depois dá para mudar parcela por parcela.</small></label><input type="number" class="tx-num" id="f-pagas" min="0" value="${esc(v.pagas||0)}">`,'tx-pagas')}`;
  let ult='';
  // Mudou data, parcelas ou cartão: refaz a conta das parcelas que caem em faturas já vencidas.
  const ver=mudou=>{const el=$('#f-pagas'),lab=el.closest('.tx-linha'),d=$('#f-data').value,n=clampN(parseInt($('#f-parc').value)||1,1,48),c=cartoes.find(y=>y.id===$('#f-contaId').value),q=parcelasVencidas(c,d,n);
    if(mudou)el.value=q;el.max=n;const mostra=q>0||(parseInt(el.value)||0)>0;lab.hidden=!mostra;lab.style.display=mostra?'':'none';
    const e=$('#f-err');if(d&&!dataCompraOk(d)){e.style.color='var(--neg)';e.textContent=`Confira a data: ${fmtData(d)} parece muito ${d<hoje()?'antiga':'à frente'}.`}
    else if(e.dataset.fixo){e.style.color='var(--muted)';e.textContent=e.dataset.fixo}else if(e.style.color!=='var(--pos)')e.textContent=''};
  abrirForm({titulo:'',classe:'tx-form',corpo,editando:!!x,foco:'#f-valor',contasPick:cartoes,
    rodape:x?'<button type="button" class="btn ghost" data-a="fechar">Cancelar</button><button class="btn pri">Salvar</button>':'<button type="button" class="btn ghost" data-a="salvarNova">Salvar e criar nova</button><button class="btn pri">Salvar</button>',
    criarNova:o=>{formCartao(fixo,{contaId:o.contaId,data:o.data,catId:o.catId});const e=$('#f-err');e.style.color='var(--pos)';e.textContent='Salvo! Pode lançar a próxima.'},
    atualizar(){txLinhasAtualizar();const k=[$('#f-data').value,$('#f-parc').value,$('#f-contaId').value].join('|');if(k!==ult){const pri=!ult;ult=k;ver(!pri)}},
    campos:[{k:'valor',l:'Valor',t:'money'},{k:'data',l:'Data da compra',req:true},{k:'desc',l:'Descrição',req:true},{k:'catId'},{k:'contaId'},{k:'parc'},{k:'pagas'}],
    salvar(o){const c=cartoes.find(y=>y.id===o.contaId);if(!c)return 'Escolha o cartão.';
      const n=clampN(parseInt(o.parc)||1,1,48);if(parseInt(o.pagas)>n)return `São ${n} parcelas: no máximo ${n} já pagas.`;
      gravarCompra(c,o,x)},
    excluir:x?()=>removerCompra(x):null,
    aoAbrir(){if(![hoje(),addDias(hoje(),-1)].includes(v.data))$('#f-data').dataset.outro='1';txAtualizar()}});
  if(x){const pp=x.l.filter(t=>t.fatPaga).length,e=$('#f-err');e.style.color='var(--muted)';
    e.textContent=e.dataset.fixo=(x.n>1?`Compra em ${x.n} parcelas. Ao salvar, as parcelas são refeitas.`:'')+(pp?` ${pp===1?'1 parcela foi paga':pp+' parcelas foram pagas'} por pagamento e continua${pp===1?'':'m'} paga${pp===1?'':'s'}.`:'');}
}
function formCompra(c,k){const x=comprasDoCartao(c).find(y=>y.k===k);if(x)formCartao(null,null,x)}
V.cartoes=()=>{
  const aberto=U.cartaoVer&&S.contas.find(c=>c.id===U.cartaoVer&&ehCartao(c));if(aberto)return detalheCartao(aberto);
  const mes=hoje().slice(0,7),l=S.contas.filter(ehCartao);
  const totMes=l.reduce((a,c)=>a+txDeCartao(c).filter(t=>t.data.startsWith(mes)).reduce((s,t)=>s+t.valor,0),0);
  const totFut=l.reduce((a,c)=>a+txDeCartao(c).filter(t=>t.data.slice(0,7)>mes).reduce((s,t)=>s+t.valor,0),0);
  const comLimite=l.filter(c=>c.limite>0),dispTotal=comLimite.reduce((a,c)=>a+c.limite-limiteUsado(c),0),aPagarTotal=faturasAPagar().reduce((a,f)=>a+f.aberto,0);
  return `<div class="head"><h1>Cartões</h1><span class="sp"></span><button class="btn pri" data-a="novoCartao">Novo cartão</button></div>
  ${l.length?`<section class="card"><div class="kpis"><div class="kpi"><span>Gasto nos cartões neste mês</span><b>${brl(totMes)}</b></div><div class="kpi"><span>Já lançado para os próximos meses</span><b>${brl(totFut)}</b></div><div class="kpi"><span>Faturas a pagar</span><b class="${aPagarTotal?'neg':''}">${brl(aPagarTotal)}</b></div>${comLimite.length?`<div class="kpi"><span>Limite disponível</span><b>${brl(dispTotal)}</b></div>`:''}</div></section>`:'<section class="card"><p class="empty">Cadastre seus cartões de crédito para acompanhar o gasto, o limite e as faturas de cada um.</p></section>'}
  <div class="grid2">${l.map(c=>{const tx=txDeCartao(c),gasto=tx.filter(t=>t.data.startsWith(mes)).reduce((a,t)=>a+t.valor,0),fut=tx.filter(t=>t.data.slice(0,7)>mes),futV=fut.reduce((a,t)=>a+t.valor,0);
    const usado=limiteUsado(c),disp=(c.limite||0)-usado,pct=c.limite>0?Math.min(100,usado/c.limite*100):0,abertas=faturas(c).filter(f=>f.aberto>0);
    return `<section class="card">${cartaoVisual(c,true)}<div class="head"><div><h2>${esc(c.nome)}</h2><span class="muted">Cartão de crédito · fecha dia ${diaFecha(c)} · vence dia ${diaVence(c)}${c.fecha?'':' (fechamento estimado)'}</span></div><span class="sp"></span><button class="btn sm ghost" data-a="editConta" data-id="${esc(c.id)}">Editar</button></div>
    ${c.limite>0?`<div class="lim"><div class="lim-top"><span>Limite disponível</span><b class="${disp<0?'neg':''}">${brl(disp)}</b></div><div class="lim-barra" data-dica="Usado ${esc(brl(usado))} de ${esc(brl(c.limite))}"><i class="${pct>=90?'alto':''}" style="width:${pct.toFixed(1)}%"></i></div><span class="muted">Usado ${brl(usado)} de ${brl(c.limite)}</span></div>`:`<span class="muted">Sem limite cadastrado. <button class="btn sm ghost" data-a="editConta" data-id="${esc(c.id)}">Cadastrar limite</button></span>`}
    <div class="kpis"><div class="kpi"><span>Gasto neste mês</span><b>${brl(gasto)}</b></div>${fut.length?`<div class="kpi"><span>Próximos meses</span><b>${brl(futV)}</b></div>`:''}</div>
    ${fut.length?`<span class="muted">Próximos meses: ${brl(futV)} em ${fut.length} ${fut.length===1?'parcela':'parcelas'}</span>`:''}
    <h3>Faturas a pagar</h3>${lista(abertas.slice(0,4).map(linhaFatura),'Nenhuma fatura em aberto.')}</section>`}).join('')}</div>`;
};
V.agenda=()=>{
  const [y,m]=U.agMes.split('-').map(Number),ini=new Date(y,m-1,1).getDay(),n=new Date(y,m,0).getDate(),h=hoje();let cel='';
  // A agenda junta compromissos, contas a pagar e a receber (inclui faturas) e tarefas com prazo.
  const pend=pendencias(),tars=S.tarefas.filter(t=>t.prazo);
  const doDia=dia=>({ev:eventosDo(dia),pag:pend.filter(p=>p.data===dia&&p.desp),rec:pend.filter(p=>p.data===dia&&!p.desp),tar:tars.filter(t=>t.prazo===dia)});
  for(let i=0;i<ini;i++)cel+='<span></span>';
  for(let d=1;d<=n;d++){const dia=U.agMes+'-'+p2(d),x=doDia(dia),tarAb=x.tar.filter(t=>!t.feito).length;
    const pontos=[x.ev.length?'<i class="p-ev"></i>':'',x.pag.length?'<i class="p-pag"></i>':'',x.rec.length?'<i class="p-rec"></i>':'',tarAb?'<i class="p-tar"></i>':''].join('');
    const fala=[x.ev.length&&x.ev.length+' compromissos',x.pag.length&&x.pag.length+' a pagar',x.rec.length&&x.rec.length+' a receber',tarAb&&tarAb+' tarefas'].filter(Boolean).join(', ')||'nada marcado';
    cel+=`<button class="${dia===h?'hoje ':''}${dia===U.agDia?'sel':''}" data-a="dia" data-d="${dia}" aria-label="${d}: ${fala}">${d}<em>${pontos}</em></button>`}
  const x=doDia(U.agDia),fq={semanal:'toda semana',mensal:'todo mês'},nada=!x.ev.length&&!x.pag.length&&!x.rec.length&&!x.tar.length;
  const soma=l=>brl(l.reduce((a,p)=>a+p.valor,0));
  return `<div class="head"><h1>Agenda</h1><span class="sp"></span><button class="btn" data-a="novaTar">Nova tarefa</button><button class="btn pri" data-a="novoEv">Novo compromisso</button></div>
  <div class="grid2"><section class="card"><div class="head">${seletorMes('agMes')}<span class="sp"></span><button class="btn sm" data-a="agHoje">Hoje</button></div>
  <div class="cal">${['D','S','T','Q','Q','S','S'].map(x=>`<span class="dow">${x}</span>`).join('')}${cel}</div>
  <div class="cal-leg"><span><i class="p-ev"></i>Compromisso</span><span><i class="p-pag"></i>A pagar</span><span><i class="p-rec"></i>A receber</span><span><i class="p-tar"></i>Tarefa</span></div></section>
  <section class="card"><h2>${dt(U.agDia).toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'})}</h2>
  ${nada?'<p class="empty">Nada marcado para este dia. Use “Novo compromisso” ou “Nova tarefa” para planejar.</p>':''}
  ${x.ev.length?`<h3>Compromissos</h3>${lista(x.ev.map(e=>`<li class="row"><div class="when">${esc(e.ini||'')}</div><div class="what"><b>${esc(e.titulo)}</b><span>${[e.fim?'até '+e.fim:'',e.local,fq[e.freq]?'repete '+fq[e.freq]:'',nomeDe(S.pessoas,e.pessoaId)].filter(Boolean).map(esc).join(' · ')}</span></div><div class="acts"><button class="btn sm ghost" data-a="editEv" data-id="${esc(e.id)}">Editar</button></div></li>`),'')}`:''}
  ${x.pag.length?`<h3>A pagar · ${soma(x.pag)}</h3>${lista(x.pag.map(p=>p.html),'')}`:''}
  ${x.rec.length?`<h3>A receber · ${soma(x.rec)}</h3>${lista(x.rec.map(p=>p.html),'')}`:''}
  ${x.tar.length?`<h3>Tarefas</h3>${lista(x.tar.map(linhaTarefa),'')}`:''}</section></div>`;
};
function linhaTarefa(t){
  const d=t.prazo&&!t.feito?difDias(t.prazo,hoje()):null;
  return `<li class="row task"><label class="chk"><input type="checkbox" data-a="feito" data-id="${esc(t.id)}"${t.feito?' checked':''} aria-label="Concluir ${esc(t.titulo)}"></label>
  <div class="what"><b class="${t.feito?'done':''}">${esc(t.titulo)}</b><span>${[t.proj,t.prazo?'prazo '+fmtDia(t.prazo):''].filter(Boolean).map(esc).join(' · ')}</span></div>
  ${d!==null&&d<0?'<span class="pill bad">Atrasada</span>':d===0?'<span class="pill warn">Hoje</span>':''}${t.prio&&t.prio!=='Normal'?`<span class="pill ${t.prio==='Urgente'?'bad':'warn'}">${esc(t.prio)}</span>`:''}
  <div class="acts"><button class="btn sm ghost" data-a="editTar" data-id="${esc(t.id)}">Editar</button></div></li>`;
}
// Contas e faturas que vencem nos próximos 30 dias (ou já venceram) viram tarefas. Elas vêm direto do financeiro:
// marcar aqui paga a conta, e pagar em Pagamentos tira daqui.
const contasComoTarefa=()=>{const lim=addDias(hoje(),30);return pendencias().filter(p=>p.desp&&p.data<=lim)};
function linhaContaTarefa(p){
  const d=difDias(p.data,hoje()),chk=p.f?`data-a="pagarFaturaChk" data-id="${esc(p.f.cartao.id)}" data-k="${esc(p.f.chave)}"`:`data-a="pagarConta" data-id="${esc(p.t.id)}"`;
  return `<li class="row task"><label class="chk"><input type="checkbox" ${chk} aria-label="Marcar como paga: ${esc(p.nome)}"></label>
  <div class="what"><b>Pagar ${esc(p.nome)}</b><span>${brl(p.valor)} · vence ${fmtDia(p.data)}</span></div>
  ${d<0?'<span class="pill bad">Atrasada</span>':d===0?'<span class="pill warn">Hoje</span>':''}<div class="acts"><a class="btn sm ghost" href="#pagamentos">Ver</a></div></li>`;
}
V.tarefas=()=>{
  const l=S.tarefas.filter(t=>U.tarVer==='pendentes'?!t.feito:t.feito).sort((a,b)=>(a.prazo||'9').localeCompare(b.prazo||'9'));
  const contas=U.tarVer==='pendentes'?contasComoTarefa():[];
  return `<div class="head"><h1>Tarefas</h1><span class="sp"></span><button class="btn pri" data-a="novaTar">Nova tarefa</button></div>
  <section class="card"><div class="tools"><button class="btn sm ${U.tarVer==='pendentes'?'pri':''}" data-a="tarVer" data-v="pendentes">Pendentes (${S.tarefas.filter(t=>!t.feito).length})</button><button class="btn sm ${U.tarVer==='feitas'?'pri':''}" data-a="tarVer" data-v="feitas">Concluídas (${S.tarefas.filter(t=>t.feito).length})</button></div>
  ${lista(l.map(linhaTarefa),U.tarVer==='pendentes'?'Nenhuma tarefa pendente.':'Nenhuma tarefa concluída.')}</section>
  ${contas.length?`<section class="card"><div class="head"><h2>Contas a pagar</h2><span class="sp"></span><span class="muted">${brl(contas.reduce((a,p)=>a+p.valor,0))} nos próximos 30 dias</span></div>
  <p class="muted" style="margin:0">Vêm do financeiro. Marcar como feita paga a conta.</p>${lista(contas.map(linhaContaTarefa),'')}</section>`:''}`;
};
V.pessoas=()=>`<div class="head"><h1>Pessoas</h1><span class="sp"></span><button class="btn pri" data-a="novaPes">Nova pessoa</button></div>
  <section class="card">${lista(S.pessoas.map(p=>`<li class="row"><div class="what"><b>${esc(p.nome)}</b><span>${[p.tipo,p.contato].filter(Boolean).map(esc).join(' · ')}</span></div><div class="acts"><button class="btn sm ghost" data-a="editPes" data-id="${esc(p.id)}">Editar</button></div></li>`),'Cadastre pagadores, recebedores e contatos para usar nos lançamentos e compromissos.')}</section>`;
// Números do mês que não aparecem nos gráficos do início (vieram da antiga aba Relatórios).
function resumoDoMes(mes){
  const l=S.tx.filter(t=>t.data.startsWith(mes)),parc=l.filter(t=>/\(\d+\/\d+\)$/.test(t.desc)).length;
  const evs=(()=>{let c=0;const [y,m]=mes.split('-').map(Number),n=new Date(y,m,0).getDate();for(let d=1;d<=n;d++)c+=eventosDo(mes+'-'+p2(d)).length;return c})();
  const prio={};S.tarefas.filter(t=>!t.feito).forEach(t=>prio[t.prio||'Normal']=(prio[t.prio||'Normal']||0)+1);
  return `<section class="card"><h2>Resumo do mês</h2><div class="kpis"><div class="kpi"><span>Parcelas no mês</span><b>${parc}</b></div><div class="kpi"><span>Lançamentos recorrentes</span><b>${l.filter(t=>t.recId).length}</b></div><div class="kpi"><span>Compromissos no mês</span><b>${evs}</b></div><div class="kpi"><span>Tarefas pendentes</span><b>${S.tarefas.filter(t=>!t.feito).length}</b></div><div class="kpi"><span>Tarefas concluídas</span><b>${S.tarefas.filter(t=>t.feito).length}</b></div>${Object.entries(prio).map(p=>`<div class="kpi"><span>Prioridade ${esc(p[0].toLowerCase())}</span><b>${p[1]}</b></div>`).join('')}</div></section>`;
}
V.ajustes=()=>`<div class="head"><h1>Ajustes</h1></div>
  <div class="grid2"><section class="card"><h2>Seu painel</h2>
    <label class="fld"><span>Avisar quantos dias antes do vencimento</span><input id="cfg-antec" type="number" min="0" max="30" value="${esc(S.cfg.antec)}"></label>
    <div><button class="btn pri" data-a="salvarCfg">Salvar ajustes</button></div>
    <h3>Cores dos gráficos</h3>
    ${(()=>{const atual=S.cfg.paleta&&PALETAS[S.cfg.paleta]?S.cfg.paleta:'profissional';
      // Paletas de um tom só aparecem do escuro para o claro na amostra (nos gráficos a ordem é alternada).
      const ORDEM_TOM=[1,4,0,5,2,6,3],amostra=p=>{const l=temaAtual()==='dark'?p.escuro:p.claro;return p.tom?[0,1,2,3,4,5,6].map(i=>l[ORDEM_TOM.indexOf(i)]):l};
      const cores=p=>amostra(p).map(c=>`<i style="background:${c}"></i>`).join('');
      const botoes=lista=>lista.map(([id,p])=>`<button type="button" class="paleta" data-a="paleta" data-id="${id}" aria-pressed="${atual===id}"><span>${esc(p.nome)}</span><span class="cores">${cores(p)}</span></button>`).join('');
      const todas=Object.entries(PALETAS);
      return `<div class="pal-box${U.palAberta?' aberta':''}"><button type="button" class="pal-cab" data-a="palToggle" aria-expanded="${!!U.palAberta}"><span class="pal-atual"><b>${esc(PALETAS[atual].nome)}</b><span class="cores">${cores(PALETAS[atual])}</span></span><span class="pal-trocar">Trocar paleta</span></button><div class="pal-corpo"><div>
      <p class="pal-grupo" id="pal-g1">Coloridas</p><div class="paletas" role="group" aria-labelledby="pal-g1">${botoes(todas.filter(([,p])=>!p.tom))}</div>
      <p class="pal-grupo" id="pal-g2">Um tom só</p><div class="paletas" role="group" aria-labelledby="pal-g2">${botoes(todas.filter(([,p])=>p.tom))}</div></div></div></div>`})()}
    <p class="muted" style="margin:0">Clique em "Trocar paleta" para ver as ${Object.keys(PALETAS).length} opções. As coloridas foram conferidas para quem tem daltonismo; nas de um tom só, cada cor se diferencia pela claridade, o que também funciona para quem tem daltonismo.</p></section>
  <section class="card"><h2>Categorias</h2><p class="muted">Suas categorias e subcategorias ficam na aba Categorias.</p><div><a class="btn" href="#categorias">Abrir categorias</a></div></section>
  <section class="card"><h2>Backup</h2><p class="muted">Guarde uma cópia dos seus dados ou traga uma cópia de volta.</p><div class="tools"><button class="btn" data-a="backup">Baixar backup</button><button class="btn" data-a="restaurar">Restaurar backup</button></div></section>
  ${Store.modo==='servidor'?`<section class="card"><h2>WhatsApp e conta</h2><p class="muted">Mande gastos, receitas, tarefas, compromissos e cartões pelo WhatsApp. Mande "ajuda" para ver exemplos. Cadastre seu número em Minha conta para que as mensagens entrem nas suas finanças. O que chegar por lá aparece aqui em até 15 segundos.</p><div class="tools"><a class="btn" href="#conta">Minha conta</a><button class="btn" data-a="sair">Sair deste aparelho</button></div></section>`:''}
  <section class="card"><h2>Recomeçar</h2><p class="muted">Apaga lançamentos, contas, agenda, tarefas e pessoas. As categorias voltam ao padrão.</p><div><button class="btn danger" data-a="zerar" data-duplo="1">Apagar todos os dados</button></div></section></div>`;

/* ---------- atalhos do WhatsApp: respondidos na hora, sem IA ---------- */
const RESPOSTAS_ATALHO=[['ajuda','Lista de exemplos (ajuda)'],['resumo','Resumo do mês'],['pagar','Contas a pagar nos próximos 7 dias'],['tarefas','Tarefas pendentes'],['agenda','Compromissos de hoje'],['texto','Uma resposta que eu escrever']];
const ATALHOS_PADRAO=[{palavras:'ajuda, help, oi, ola, menu, inicio, comandos, ?',resposta:'ajuda'},{palavras:'resumo, saldo, extrato, resumo do mes',resposta:'resumo'}];
const limparAtalho=s=>{const t=String(s||'').trim();return t==='?'?'?':t.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[!.,;:]+/g,' ').replace(/\s+/g,' ').trim()};
const palavrasDe=a=>String(a.palavras||'').split(',').map(limparAtalho).filter(Boolean);
function atalhos(){if(!Array.isArray(S.cfg.atalhos))S.cfg.atalhos=ATALHOS_PADRAO.map(a=>({...a,id:uid()}));return S.cfg.atalhos}
V.atalhos=()=>`<div class="head"><h1>Atalhos</h1><span class="sp"></span><button class="btn pri" data-a="novoAtalho">Novo atalho</button></div>
  <section class="card"><p class="muted">Quando a mensagem no WhatsApp for exatamente uma destas palavras, o Hibraw responde na hora, sem usar a IA, então não gasta créditos. Maiúsculas, acentos e pontuação no fim não importam. Qualquer outra mensagem segue para a IA normalmente.</p>
  ${lista(atalhos().map(a=>`<li class="row"><div class="what"><b>${palavrasDe(a).map(esc).join(' · ')||'(sem palavras)'}</b><span>${esc((RESPOSTAS_ATALHO.find(r=>r[0]===a.resposta)||['','Resumo do mês'])[1])}${a.resposta==='texto'&&a.texto?': '+esc(a.texto.length>60?a.texto.slice(0,60)+'…':a.texto):''}</span></div><div class="acts"><button class="btn sm ghost" data-a="editAtalho" data-id="${esc(a.id)}">Editar</button></div></li>`),'Nenhum atalho. Todas as mensagens vão para a IA.')}
  <div class="tools"><button class="btn ghost" data-a="atalhosPadrao" data-duplo="1">Voltar aos atalhos padrão</button></div></section>`;
function formAtalho(a){
  abrirForm({titulo:a?'Editar atalho':'Novo atalho',valores:a||{resposta:'resumo'},
    campos:[{k:'palavras',l:'Palavras que ativam (separe com vírgula)',req:true},{k:'resposta',l:'O que responder',t:'select',o:RESPOSTAS_ATALHO.map(r=>({v:r[0],t:r[1]}))},{k:'texto',l:'Texto da resposta (só para "Uma resposta que eu escrever")',t:'area'}],
    salvar(o){
      const novas=palavrasDe(o);if(!novas.length)return 'Escreva pelo menos uma palavra.';
      for(const b of atalhos()){if(b===a)continue;const rep=novas.find(p=>palavrasDe(b).includes(p));if(rep)return `"${rep}" já está em outro atalho.`}
      if(o.resposta==='texto'&&!o.texto)return 'Escreva o texto da resposta.';
      o.palavras=o.palavras.split(',').map(p=>p.trim()).filter(Boolean).join(', ');o.texto=o.resposta==='texto'?o.texto.slice(0,1000):'';
      if(a)Object.assign(a,o);else atalhos().push({...o,id:uid()});salvar('cfg')},
    excluir:a?()=>{S.cfg.atalhos=atalhos().filter(x=>x!==a);salvar('cfg')}:null});
}

/* ---------- planejamento: renda + modelo de distribuição ---------- */
// Padrões a partir de referências de educação financeira: teto de 30% para moradia e 15% para
// transporte (Gustavo Cerbasi) e a regra 50/30/20 (Elizabeth Warren). Servem de ponto de partida.
const MODELOS_PADRAO=[
  {nome:'Recomendado (detalhado)',itens:[['Moradia',30,['Moradia']],['Alimentação',15,['Alimentação']],['Transporte',10,['Transporte']],['Saúde',8,['Saúde']],['Contas e serviços',7,['Contas e serviços']],['Educação',5,[]],['Lazer',5,['Lazer']],['Investimentos e reserva',15,[]],['Imprevistos e outros',5,['Impostos']]]},
  {nome:'Regra 50/30/20',itens:[['Necessidades',50,['Moradia','Alimentação','Transporte','Saúde','Contas e serviços','Impostos']],['Desejos',30,['Lazer']],['Poupança e investimentos',20,[]]]}];
const TIPOS_RENDA=['Salário','Ajuda de custo','Renda extra','Outra'];
function criarModelo(m){return{id:uid(),nome:m.nome,itens:m.itens.map(([nome,pct,cats])=>({id:uid(),nome,pct,cats:cats.map(n=>(S.cats.find(c=>c.nome===n&&c.tipo==='desp')||{}).id).filter(Boolean)}))}}
function plano(){
  let p=S.cfg.plano;
  if(!p||!Array.isArray(p.modelos)||!p.modelos.length){p=S.cfg.plano={rendas:(p&&p.rendas)||[],modelos:MODELOS_PADRAO.map(criarModelo),ativo:''}}
  if(!Array.isArray(p.rendas))p.rendas=[];
  if(!p.modelos.some(m=>m.id===p.ativo))p.ativo=p.modelos[0].id;
  return p;
}
V.planejamento=()=>{
  const p=plano(),m=p.modelos.find(x=>x.id===p.ativo),renda=p.rendas.reduce((a,r)=>a+r.valor,0);
  const somaPct=m.itens.reduce((a,i)=>a+(+i.pct||0),0);
  const gastos=semTransf().filter(t=>t.tipo==='desp'&&t.data.startsWith(U.mes));
  const usadas=new Set(m.itens.flatMap(i=>i.cats));
  const linhas=m.itens.map((it,k)=>{
    const plan=Math.round(renda*(+it.pct||0)/100),real=gastos.filter(t=>it.cats.includes(t.catId)||it.cats.includes((raizCat(t.catId)||{}).id)).reduce((a,t)=>a+t.valor,0),semCat=!it.cats.length;
    const frac=plan?real/plan:0,acima=!semCat&&real>plan&&plan>0;
    return `<div class="pl-item"><div class="pl-top"><i style="background:var(--c${k%7+1})"></i><b>${esc(it.nome)}</b><span class="pl-pct">${esc(String(it.pct))}%</span><span class="sp"></span><b class="pl-val">${brl(plan)}</b></div>
      ${semCat?`<span class="muted pl-sub">Separe ${brl(plan)} por mês${it.nome.match(/invest|reserva|poupan/i)?' e guarde ou invista':''}</span>`
      :`<div class="pl-barra" data-dica="${esc(it.nome)}: gasto ${esc(brl(real))} de ${esc(brl(plan))} planejados"><i class="${acima?'acima':''}" style="width:${Math.min(100,frac*100).toFixed(1)}%"></i></div>
      <span class="pl-sub ${acima?'neg':'muted'}">${acima?`Passou ${brl(real-plan)} do planejado`:`Gasto ${brl(real)} · sobra ${brl(Math.max(0,plan-real))}`} · ${it.cats.map(id=>esc(nomeCat(id))).join(', ')}</span>`}</div>`}).join('');
  const fora=gastos.filter(t=>!usadas.has(t.catId)&&!usadas.has((raizCat(t.catId)||{}).id)).reduce((a,t)=>a+t.valor,0);
  const ed=U.editModelo;
  return `<div class="head"><h1>Planejamento</h1><span class="sp"></span>${seletorMes()}</div>
  <div class="grid2">
  <section class="card"><div class="head"><h2>Sua renda mensal</h2><span class="sp"></span><button class="btn sm pri" data-a="novaRenda">Adicionar renda</button></div>
    ${lista(p.rendas.map(r=>`<li class="row"><div class="what"><b>${esc(r.nome)}</b><span>${esc(r.tipo||'')}</span></div><b>${brl(r.valor)}</b><div class="acts"><button class="btn sm ghost" data-a="editRenda" data-id="${esc(r.id)}">Editar</button></div></li>`),'Cadastre seu salário, ajudas de custo e outras rendas do mês.')}
    <div class="kpis"><div class="kpi"><span>Renda total do mês</span><b class="pos">${brl(renda)}</b></div><div class="kpi"><span>Gasto até agora em ${esc(fmtMes(U.mes))}</span><b>${brl(gastos.reduce((a,t)=>a+t.valor,0))}</b></div></div></section>
  <section class="card"><h2>Modelo de distribuição</h2>
    <div class="tools">${p.modelos.map(x=>`<button class="btn sm ${x.id===p.ativo?'pri':''}" data-a="modeloAtivo" data-id="${esc(x.id)}">${esc(x.nome)}</button>`).join('')}</div>
    <div class="tools"><button class="btn sm" data-a="editModelo">Editar este modelo</button><button class="btn sm" data-a="novoModelo">Criar meu modelo</button>${p.modelos.length>1?`<button class="btn sm ghost danger" data-a="excluirModelo" data-duplo="1">Excluir este modelo</button>`:''}<button class="btn sm ghost" data-a="modelosPadrao" data-duplo="1">Restaurar modelos padrão</button></div>
    <p class="muted" style="margin:0">Os percentuais padrão vêm de referências de educação financeira (teto de 30% para moradia e a regra 50/30/20). Não existe divisão perfeita para todo mundo: ajuste ao seu custo de vida.</p></section>
  </div>
  ${ed?editorModelo(ed.rascunho||p.modelos.find(x=>x.id===ed.id)||ed.novo):`<section class="card"><div class="head"><h2>Quanto gastar em cada coisa</h2><span class="sp"></span><span class="muted">${esc(m.nome)}</span></div>
    ${somaPct!==100?`<div class="banner soon"><div>Os percentuais deste modelo somam <b>${somaPct}%</b>. O ideal é fechar em 100%.</div></div>`:''}
    ${renda?'':`<p class="empty">Adicione sua renda acima para ver os valores de cada item.</p>`}
    <div class="pl-lista">${linhas}</div>
    ${fora?`<p class="muted" style="margin:0">${brl(fora)} em gastos deste mês estão em categorias fora deste modelo. Ligue essas categorias a um item em "Editar este modelo".</p>`:''}</section>`}`;
};
function editorModelo(m){
  const cats=principais('desp');
  return `<section class="card" id="pm"><div class="head"><h2>${U.editModelo.novo?'Novo modelo':'Editar modelo'}</h2></div>
    <label class="fld"><span>Nome do modelo</span><input id="pm-nome" value="${esc(m.nome)}" maxlength="40"></label>
    <div class="pm-linhas">${m.itens.map(it=>`<div class="pm-linha" data-id="${esc(it.id)}">
      <input class="pm-n" value="${esc(it.nome)}" aria-label="Item" placeholder="Ex.: Moradia" maxlength="40">
      <label class="pm-p"><input class="pm-pct" type="number" min="0" max="100" step="1" value="${esc(String(it.pct))}" aria-label="Percentual de ${esc(it.nome)}"><span>%</span></label>
      <details class="pm-cats"><summary>Categorias (${it.cats.length})</summary><div>${cats.map(c=>`<label class="chk"><input type="checkbox" value="${esc(c.id)}"${it.cats.includes(c.id)?' checked':''}> ${esc(c.nome)}</label>`).join('')}</div></details>
      <button type="button" class="btn sm ghost" data-a="pmRemover" aria-label="Remover ${esc(it.nome)}">Remover</button></div>`).join('')}</div>
    <div class="tools"><button type="button" class="btn sm" data-a="pmAdicionar">Adicionar item</button><span class="sp"></span><span>Total: <b id="pm-total">${m.itens.reduce((a,i)=>a+(+i.pct||0),0)}%</b></span></div>
    <p class="err" id="pm-err" role="alert"></p>
    <div class="tools"><span class="sp"></span><button type="button" class="btn ghost" data-a="pmCancelar">Cancelar</button><button type="button" class="btn pri" data-a="pmSalvar">Salvar modelo</button></div></section>`;
}
function lerEditor(){
  return{nome:$('#pm-nome').value.trim(),itens:[...document.querySelectorAll('.pm-linha')].map(l=>({id:l.dataset.id,nome:l.querySelector('.pm-n').value.trim(),pct:Math.max(0,Math.min(100,parseFloat(l.querySelector('.pm-pct').value)||0)),cats:[...l.querySelectorAll('.pm-cats input:checked')].map(i=>i.value)}))};
}
// Guarda o que já foi digitado no editor antes de redesenhar (adicionar/remover linhas).
function guardarRascunho(d){U.editModelo.rascunho=d}
document.addEventListener('input',e=>{if(e.target.classList&&e.target.classList.contains('pm-pct')){const t=lerEditor().itens.reduce((a,i)=>a+i.pct,0),el=$('#pm-total');el.textContent=t+'%';el.className=t===100?'pos':'neg'}});
document.addEventListener('change',e=>{const d=e.target.closest&&e.target.closest('.pm-cats');if(d)d.querySelector('summary').textContent=`Categorias (${d.querySelectorAll('input:checked').length})`});
function formRenda(r){
  abrirForm({titulo:r?'Editar renda':'Nova renda',valores:r||{tipo:'Salário'},
    campos:[{k:'nome',l:'Descrição',req:true},{k:'tipo',l:'Tipo',t:'select',o:TIPOS_RENDA.map(x=>({v:x,t:x}))},{k:'valor',l:'Valor por mês (R$)',t:'money'}],
    salvar(o){const p=plano();if(r)Object.assign(r,o);else p.rendas.push({...o,id:uid()});salvar('cfg')},
    excluir:r?()=>{const p=plano();p.rendas=p.rendas.filter(x=>x!==r);salvar('cfg')}:null});
}

/* ---------- metas ----------
   Cada meta (ex.: carro, 10 mil) guarda dinheiro. "Guardar" tira o valor de uma conta e deixa dentro da meta;
   "Resgatar" devolve para uma conta. São movimentos internos: não contam como gasto nem como receita. */
const metas=()=>S.cfg.metas||(S.cfg.metas=[]);
const movsMeta=id=>S.tx.filter(t=>t.meta===id);
const guardadoMeta=m=>(m.inicial||0)+movsMeta(m.id).reduce((a,t)=>a+(t.tipo==='desp'?t.valor:-t.valor),0);
function infoMeta(m){
  const g=guardadoMeta(m),falta=Math.max(0,(m.alvo||0)-g),pct=m.alvo>0?Math.min(100,g/m.alvo*100):0,h=hoje();
  let porMes=0,meses=0;if(m.data&&falta>0&&m.data>h){const [y1,m1]=h.split('-').map(Number),[y2,m2]=m.data.split('-').map(Number);meses=Math.max(1,(y2-y1)*12+(m2-m1));porMes=Math.ceil(falta/meses)}
  return {g,falta,pct,porMes,meses,atrasada:m.data&&m.data<h&&falta>0};
}
const metaIco=m=>`<span class="cat-ico g" style="--cc:var(--c${(metas().indexOf(m)%7)+1})">${svgIco(ICONES_CAT[m.ico&&ICONES_CAT[m.ico]?m.ico:icoCat({nome:m.nome})][1])}</span>`;
function cardMeta(m,curto){
  const i=infoMeta(m),mv=movsMeta(m.id).sort((a,b)=>b.data.localeCompare(a.data)).slice(0,3);
  return `<section class="card meta"><div class="head">${metaIco(m)}<div><h2>${esc(m.nome)}</h2><span class="muted">${m.data?'até '+esc(fmtMes(m.data.slice(0,7))):'sem prazo'}</span></div><span class="sp"></span>${curto?'':`<button class="btn sm ghost" data-a="editMeta" data-id="${esc(m.id)}">Editar</button>`}</div>
    <div class="meta-val"><b>${brl(i.g)}</b><span class="muted">de ${brl(m.alvo||0)}</span><span class="sp"></span><b class="${i.pct>=100?'pos':''}">${Math.floor(i.pct)}%</b></div>
    <div class="lim-barra meta-barra" data-dica="Guardado ${esc(brl(i.g))} de ${esc(brl(m.alvo||0))}"><i style="width:${i.pct.toFixed(1)}%"></i></div>
    <span class="${i.atrasada?'neg':'muted'}">${i.pct>=100?'Meta alcançada! 🎉':i.atrasada?`Prazo passou · faltam ${brl(i.falta)}`:`Faltam ${brl(i.falta)}${i.porMes?` · guarde ${brl(i.porMes)} por mês durante ${i.meses} ${i.meses===1?'mês':'meses'}`:''}`}</span>
    ${curto?'':`<div class="tools"><button class="btn sm pri" data-a="guardarMeta" data-id="${esc(m.id)}">Guardar</button>${i.g>0?`<button class="btn sm" data-a="resgatarMeta" data-id="${esc(m.id)}">Resgatar</button>`:''}</div>
    ${mv.length?`<h3>Últimos movimentos</h3>${lista(mv.map(t=>`<li class="row"><div class="when">${fmtDia(t.data)}</div><div class="what"><b>${t.tipo==='desp'?'Guardado':'Resgatado'}</b><span>${t.tipo==='desp'?'saiu de':'voltou para'} ${esc(nomeDe(S.contas,t.contaId)||'sem conta')}</span></div><div class="val ${t.tipo==='desp'?'rec':'desp'}">${t.tipo==='desp'?'+':'−'} ${brl(t.valor)}</div><div class="acts"><button class="btn sm ghost" data-a="editTx" data-id="${esc(t.id)}">Editar</button></div></li>`),'')}`:''}`}</section>`;
}
V.metas=()=>{
  const l=metas(),tot=l.reduce((a,m)=>a+guardadoMeta(m),0),alvo=l.reduce((a,m)=>a+(m.alvo||0),0);
  return `<div class="head"><h1>Metas</h1><span class="sp"></span>${l.length?'<button class="btn" data-a="guardarMeta">Guardar dinheiro</button>':''}<button class="btn pri" data-a="novaMeta">Nova meta</button></div>
  ${l.length?`<section class="card"><div class="kpis"><div class="kpi"><span>Guardado nas metas</span><b class="pos">${brl(tot)}</b></div><div class="kpi"><span>Somando todas as metas</span><b>${brl(alvo)}</b></div><div class="kpi"><span>Falta</span><b>${brl(Math.max(0,alvo-tot))}</b></div></div>
    <p class="muted" style="margin:0">Ao guardar, o dinheiro sai da conta escolhida e fica dentro da meta. Ao resgatar, volta para uma conta. Isso não conta como gasto nem como receita.</p></section>
  <div class="grid2">${l.map(m=>cardMeta(m)).join('')}</div>`
  :`<section class="card"><p class="empty">Crie uma meta, como "Carro" de R$ 10.000, e vá guardando dinheiro nela. O Hibraw mostra quanto falta e quanto guardar por mês para chegar no prazo.</p><div class="tools"><button class="btn pri" data-a="novaMeta">Criar minha primeira meta</button></div></section>`}`;
};
function formMeta(m){
  abrirForm({titulo:m?'Editar meta':'Nova meta',valores:m||{ico:''},
    campos:[{k:'nome',l:'O que você quer conquistar',req:true},{k:'alvo',l:'Valor da meta (R$)',t:'money'},{k:'data',l:'Quero alcançar até (opcional)',t:'date'},
      {k:'ico',l:'Ícone',t:'icones'}].concat(m?[]:[{k:'inicial',l:'Já tenho guardado (R$, opcional)',t:'money',req:false}]),
    salvar(o){if(m)Object.assign(m,o);else metas().push({...o,id:uid()});salvar('cfg')},
    excluir:m?()=>{const mv=movsMeta(m.id);S.tx=S.tx.filter(t=>t.meta!==m.id);S.cfg.metas=metas().filter(x=>x!==m);salvar('cfg');if(mv.length)salvarTx(...mv.map(t=>t.data))}:null});
  if(m){$('#f-err').style.color='var(--muted)';$('#f-err').textContent='Excluir a meta devolve para as contas o dinheiro que foi guardado nela.'}
}
// Guardar (tipo desp: sai da conta) ou resgatar (tipo rec: volta para a conta). t = movimento já feito, para editar.
function formGuardar(metaId,tipo,t,pre){
  const l=metas();
  if(!l.length){abrirForm({titulo:'Crie uma meta primeiro',campos:[],botao:'Criar meta',salvar(){setTimeout(()=>formMeta(),0)}});$('#f-err').style.color='var(--ink)';$('#f-err').textContent='Por exemplo: "Carro", meta de R$ 10.000.';return}
  const contas=S.contas.filter(c=>!ehCartao(c)),tp=t?t.tipo:tipo||'desp';
  abrirForm({titulo:t?'Editar movimento da meta':tp==='desp'?'Guardar na meta':'Resgatar da meta',
    valores:t?{...t}:{meta:metaId||l[0].id,tipo:tp,contaId:(pre&&pre.contaId)||(contas[0]||{}).id||'',valor:pre&&pre.valor,data:(pre&&pre.data)||hoje()},
    campos:[{k:'meta',l:'Meta',t:'select',o:l.map(m=>({v:m.id,t:`${m.nome} (guardado ${brl(guardadoMeta(m))})`}))},{k:'tipo',l:'Movimento',t:'select',o:[{v:'desp',t:'Guardar: tirar da conta e pôr na meta'},{v:'rec',t:'Resgatar: tirar da meta e pôr na conta'}]},
      {k:'contaId',l:'Conta',t:'select',o:op(contas,'Sem conta')},{k:'valor',l:'Valor (R$)',t:'money'},{k:'data',l:'Data',t:'date',req:true}],
    salvar(o){
      const m=l.find(x=>x.id===o.meta);if(!m)return 'Escolha a meta.';
      const disp=guardadoMeta(m)+(t&&t.meta===m.id?(t.tipo==='desp'?-t.valor:t.valor):0); // sem contar o próprio movimento ao editar
      if(o.tipo==='rec'&&o.valor>disp)return `A meta tem ${brl(disp)} guardados. Não dá para resgatar mais que isso.`;
      const desc=(o.tipo==='desp'?'Guardado na meta ':'Resgatado da meta ')+m.nome;
      if(t){const ant=t.data;Object.assign(t,{meta:m.id,tipo:o.tipo,contaId:o.contaId,valor:o.valor,data:o.data,desc});salvarTx(ant,t.data)}
      else{S.tx.push({id:uid(),transf:'meta-'+uid(),meta:m.id,tipo:o.tipo,desc,valor:o.valor,data:o.data,contaId:o.contaId,catId:'',pessoaId:'',pago:true});salvarTx(o.data)}},
    excluir:t?()=>{S.tx=S.tx.filter(x=>x!==t);salvarTx(t.data)}:null});
}

/* ---------- desempenho: relatório do dia, da semana, do mês ou do ano ----------
   Conta receitas e despesas com data no período (pagas e a pagar); transferências e metas ficam de fora. */
const PERIODOS={dia:'Dia',semana:'Semana',mes:'Mês',ano:'Ano'};
function faixaPeriodo(tipo,ref){
  const d=dt(ref);
  if(tipo==='dia')return [ref,ref];
  if(tipo==='semana'){const seg=addDias(ref,-((d.getDay()+6)%7));return [seg,addDias(seg,6)]} // segunda a domingo
  if(tipo==='mes'){const m=ref.slice(0,7);return [m+'-01',m+'-'+p2(new Date(d.getFullYear(),d.getMonth()+1,0).getDate())]}
  const y=ref.slice(0,4);return [y+'-01-01',y+'-12-31'];
}
const moverPeriodo=(tipo,ref,n)=>tipo==='dia'?addDias(ref,n):tipo==='semana'?addDias(ref,7*n):tipo==='mes'?addMeses(ref.slice(0,7)+'-01',n,1):addMeses(ref.slice(0,4)+'-01-01',12*n,1);
function nomePeriodo(tipo,[a,b]){
  if(tipo==='dia')return dt(a).toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  if(tipo==='semana')return `${fmtDia(a)} a ${fmtDia(b)} de ${b.slice(0,4)}`;
  if(tipo==='mes')return fmtMes(a.slice(0,7));
  return a.slice(0,4);
}
function numerosPeriodo([a,b]){
  const l=semTransf().filter(t=>t.data>=a&&t.data<=b),rec=l.filter(t=>t.tipo==='rec').reduce((s,t)=>s+t.valor,0),desp=l.filter(t=>t.tipo==='desp').reduce((s,t)=>s+t.valor,0);
  return {l,rec,desp,saldo:rec-desp,dias:difDias(b,a)+1};
}
const varPct=(agora,antes)=>antes?Math.round((agora-antes)/Math.abs(antes)*100):null;
function barrasPeriodo(tipo,[a,b]){
  // Entradas e saídas em pedaços: semana e mês por dia, ano por mês.
  if(tipo==='dia')return '';
  const baldes=[];
  if(tipo==='ano')for(let m=0;m<12;m++){const ini=a.slice(0,4)+'-'+p2(m+1);baldes.push({r:'Jan Fev Mar Abr Mai Jun Jul Ago Set Out Nov Dez'.split(' ')[m],f:t=>t.data.startsWith(ini)})}
  else for(let d=a;d<=b;d=addDias(d,1)){const dd=d;baldes.push({r:tipo==='semana'?dt(dd).toLocaleDateString('pt-BR',{weekday:'short'}).replace('.',''):String(+dd.slice(8)),f:t=>t.data===dd})}
  const tx=semTransf().filter(t=>t.data>=a&&t.data<=b);
  baldes.forEach(x=>{const l=tx.filter(x.f);x.e=l.filter(t=>t.tipo==='rec').reduce((s,t)=>s+t.valor,0);x.s=l.filter(t=>t.tipo==='desp').reduce((s,t)=>s+t.valor,0)});
  const max=Math.max(1,...baldes.map(x=>Math.max(x.e,x.s))),W=720,H=170,n=baldes.length,bw=W/n,mostra=n<=12?1:n<=16?2:5;
  return `<svg class="des-barras" viewBox="0 0 ${W} ${H+22}" role="img" aria-label="Entradas e saídas no período">${baldes.map((x,i)=>{const he=x.e/max*H,hs=x.s/max*H,w=Math.max(2,bw*.34),cx=i*bw+bw/2;
    return `<g><title>${esc(x.r)}: entradas ${brl(x.e)}, saídas ${brl(x.s)}</title><rect x="${cx-w-1}" y="${H-he}" width="${w}" height="${he}" rx="2" class="b-e"/><rect x="${cx+1}" y="${H-hs}" width="${w}" height="${hs}" rx="2" class="b-s"/>${i%mostra===0||i===n-1?`<text x="${cx}" y="${H+16}" text-anchor="middle">${esc(x.r)}</text>`:''}</g>`}).join('')}<line x1="0" y1="${H}" x2="${W}" y2="${H}" class="b-base"/></svg>
    <div class="cal-leg"><span><i class="p-rec"></i>Entradas</span><span><i class="p-pag"></i>Saídas</span></div>`;
}
V.desempenho=()=>{
  const tipo=U.desPer||'mes',ref=U.desRef||hoje(),f=faixaPeriodo(tipo,ref),fa=faixaPeriodo(tipo,moverPeriodo(tipo,ref,-1));
  const n=numerosPeriodo(f),na=numerosPeriodo(fa),palavra={dia:'dia',semana:'semana',mes:'mês',ano:'ano'}[tipo],anterior={dia:'ontem',semana:'na semana anterior',mes:'no mês anterior',ano:'no ano anterior'}[tipo];
  const econ=n.rec?Math.round(n.saldo/n.rec*100):null,vSaldo=varPct(n.saldo,na.saldo),vDesp=varPct(n.desp,na.desp);
  // Categorias de despesa (subcategoria soma na principal).
  const porCat={};n.l.filter(t=>t.tipo==='desp').forEach(t=>{const r=raizCat(t.catId),k=r?r.id:'';(porCat[k]=porCat[k]||{c:r,v:0,q:0}).v+=t.valor;porCat[k].q++});
  const cats=Object.values(porCat).sort((a,b)=>b.v-a.v),top=cats[0];
  const antesTop=top?na.l.filter(t=>t.tipo==='desp'&&((raizCat(t.catId)||{}).id||'')===(top.c?top.c.id:'')).reduce((s,t)=>s+t.valor,0):0;
  const maior=n.l.filter(t=>t.tipo==='desp').sort((a,b)=>b.valor-a.valor)[0];
  const guardado=S.tx.filter(t=>t.meta&&t.data>=f[0]&&t.data<=f[1]).reduce((s,t)=>s+(t.tipo==='desp'?t.valor:-t.valor),0);
  const feitos=S.eventos?S.eventos.reduce((s,e)=>{let q=0;for(let d=f[0];d<=f[1]&&q<400;d=addDias(d,1))if(ocorre(e,d))q++;return s+q},0):0;
  const seta=v=>v==null?'':`<span class="${v>0?'sobe':v<0?'desce':''}">${v>0?'▲':v<0?'▼':'='} ${Math.abs(v)}%</span>`;
  const bloco=(titulo,corpo)=>`<section class="card des-bloco"><h2><i></i>${titulo}</h2>${corpo}</section>`;
  return `<div class="head"><h1>Desempenho</h1><span class="sp"></span><div class="seg" role="group" aria-label="Período">${Object.entries(PERIODOS).map(([k,t])=>`<button type="button" data-a="desPer" data-v="${k}" class="${k===tipo?'on':''}" aria-pressed="${k===tipo}">${t}</button>`).join('')}</div></div>
  <section class="card"><div class="mes des-nav"><button class="btn sm" data-a="desMover" data-n="-1" aria-label="Período anterior">‹</button><b>${esc(nomePeriodo(tipo,f))}</b><button class="btn sm" data-a="desMover" data-n="1" aria-label="Próximo período">›</button><span class="sp"></span><button class="btn sm" data-a="desHoje">Hoje</button></div>
    <p class="muted" style="margin:0">Com base nas receitas e despesas com data neste período (pagas e a pagar). Transferências e dinheiro guardado em metas não entram.</p>
    <div class="kpis"><div class="kpi"><span>Receitas</span><b class="pos">${brl(n.rec)}</b></div><div class="kpi"><span>Despesas</span><b class="neg">${brl(n.desp)}</b></div><div class="kpi"><span>Balanço</span><b class="${n.saldo<0?'neg':'pos'}">${brl(n.saldo)}</b></div>${tipo!=='dia'?`<div class="kpi"><span>Gasto médio por dia</span><b>${brl(Math.round(n.desp/n.dias))}</b></div>`:''}</div>
    ${barrasPeriodo(tipo,f)}</section>
  <div class="grid2">
  ${bloco('Economia',econ==null?`<p>Nenhuma receita neste ${palavra}.${n.desp?` Você gastou ${brl(n.desp)}.`:''}</p>`:econ>=0?`<p class="des-frase">Você economizou <b>${econ}%</b> dos seus ganhos neste ${palavra}.</p><p class="muted">Sobraram ${brl(n.saldo)} de ${brl(n.rec)} recebidos.${econ>=20?' Ótimo: acima dos 20% recomendados para poupar.':' A recomendação é guardar pelo menos 20%.'}</p>`:`<p class="des-frase">Você gastou <b>${brl(-n.saldo)}</b> a mais do que ganhou neste ${palavra}.</p><p class="muted">As despesas foram ${Math.round(n.desp/n.rec*100)}% das receitas.</p>`)}
  ${bloco('Balanço',`<p class="des-frase">Seu balanço foi de <b class="${n.saldo<0?'neg':''}">${brl(n.saldo)}</b> ${seta(vSaldo)}</p><p class="muted">${anterior[0].toUpperCase()+anterior.slice(1)}: ${brl(na.saldo)}. ${vDesp==null?'Sem despesas para comparar.':`Despesas ${vDesp>0?`${vDesp}% maiores`:vDesp<0?`${-vDesp}% menores`:'iguais'} que ${{dia:'ontem',semana:'a semana anterior',mes:'o mês anterior',ano:'o ano anterior'}[tipo]}.`}</p>`)}
  ${bloco('Categorias',top?`<p class="des-frase">Onde você mais gastou: ${bolhaCat(top.c)} <b>${esc(top.c?top.c.nome:'Sem categoria')}</b></p><p class="muted">${brl(top.v)} em ${top.q} ${top.q===1?'lançamento':'lançamentos'}${n.rec?`, ${Math.round(top.v/n.rec*100)}% das suas receitas`:''}. ${anterior[0].toUpperCase()+anterior.slice(1)}: ${brl(antesTop)} ${seta(varPct(top.v,antesTop))}</p>
    <div class="des-cats">${cats.slice(0,6).map(x=>`<div class="des-cat">${bolhaCat(x.c)}<span>${esc(x.c?x.c.nome:'Sem categoria')}</span><b>${brl(x.v)}</b><i style="--p:${(x.v/n.desp*100).toFixed(1)}%;--cc:${x.c?corCat(x.c.id):'var(--muted)'}"></i></div>`).join('')}</div>`:`<p>Nenhuma despesa neste ${palavra}.</p>`)}
  ${bloco('Destaques',`<ul class="des-lista">${maior?`<li>Maior gasto: <b>${esc(maior.desc)}</b>, ${brl(maior.valor)} em ${fmtDia(maior.data)}</li>`:''}<li>${n.l.length} ${n.l.length===1?'lançamento':'lançamentos'} no período</li>${guardado?`<li>Guardado em metas: <b class="${guardado>0?'pos':'neg'}">${brl(guardado)}</b></li>`:''}<li>${feitos} ${feitos===1?'compromisso':'compromissos'} na agenda</li></ul>`)}
  </div>
  ${tipo==='dia'?`<section class="card"><h2>Lançamentos do dia</h2>${lista(n.l.sort((a,b)=>a.tipo.localeCompare(b.tipo)).map(linhaTx),'Nada lançado neste dia.')}</section>`:''}`;
};

/* ---------- Patrimônio: financiamentos, consórcios, previdência privada e investimentos ----------
   Cálculos em public/calc.js (HCalc); ligação com os lançamentos em public/investimentos.js (HInv). Aqui só a tela. */
const HC=window.HCalc,HI=window.HInv;
const ABAS_INV=[['resumo','Resumo'],['fin','Financiamentos'],['cons','Consórcios'],['prev','Previdência'],['inv','Investimentos'],['cripto','Cripto'],['calc','Calculadoras'],['hist','Histórico']];
const NOVO_DA_ABA={fin:['financiamento','Novo financiamento'],cons:['consorcio','Novo consórcio'],prev:['previdencia','Nova previdência'],inv:['cdb','Novo investimento'],cripto:['cripto','Nova cripto']};
// Os índices (CDI, IPCA) são informados por você; as cotações de cripto vêm sozinhas (veja atualizarCotacoes).
const idxInv=()=>({...(S.cfg.indices||{}),cotacoes:COT.precos});

/* Cripto: preço de mercado em reais, buscado pelo servidor do Hibraw no CoinGecko a cada minuto enquanto o painel está aberto.
   O último preço fica guardado neste navegador, para o valor aparecer na hora ao abrir (e sem internet). */
const MOEDAS=[['bitcoin','BTC','Bitcoin'],['ethereum','ETH','Ethereum'],['tether','USDT','Tether (dólar digital)'],['usd-coin','USDC','USD Coin'],['solana','SOL','Solana'],
  ['ripple','XRP','XRP'],['binancecoin','BNB','BNB'],['cardano','ADA','Cardano'],['dogecoin','DOGE','Dogecoin'],['tron','TRX','TRON'],['the-open-network','TON','Toncoin'],
  ['avalanche-2','AVAX','Avalanche'],['chainlink','LINK','Chainlink'],['polkadot','DOT','Polkadot'],['litecoin','LTC','Litecoin'],['bitcoin-cash','BCH','Bitcoin Cash'],
  ['shiba-inu','SHIB','Shiba Inu'],['pepe','PEPE','Pepe'],['sui','SUI','Sui'],['stellar','XLM','Stellar'],['near','NEAR','NEAR'],['uniswap','UNI','Uniswap'],
  ['polygon-ecosystem-token','POL','Polygon (POL)'],['cosmos','ATOM','Cosmos'],['monero','XMR','Monero']];
const COT_KEY='hibraw-cotacoes';
const COT={precos:{},lido:0,erro:'',buscando:false};
try{const c=JSON.parse(localStorage.getItem(COT_KEY)||'{}');if(c&&typeof c==='object')COT.precos=c}catch(e){}
const idsCripto=()=>[...new Set((S&&S.inv||[]).filter(x=>x.cripto&&x.cripto.id&&!['resgatado','cancelado'].includes(x.status)).map(x=>x.cripto.id))];
async function atualizarCotacoes(forcar){
  const ids=idsCripto();if(!ids.length||COT.buscando||(!forcar&&document.hidden))return;
  COT.buscando=true;
  try{
    const r=await api('GET','cripto/cotacoes?ids='+encodeURIComponent(ids.join(',')));
    if(!r.ok){COT.erro='Não consegui buscar as cotações agora; mostrando o último preço conhecido.';return}
    const novos=r.json.cotacoes||{};let mudou=false;
    for(const [id,c] of Object.entries(novos)){const a=COT.precos[id];if(!a||a.brl!==c.brl||a.em!==c.em){COT.precos[id]=c;mudou=true}}
    COT.erro=r.json.erro||'';COT.lido=Date.now();
    try{localStorage.setItem(COT_KEY,JSON.stringify(COT.precos))}catch(e){}
    if(mudou){if(ocupado())precisaRenderCot=true;else render()}
  }finally{COT.buscando=false}
}
let precisaRenderCot=false;
setInterval(()=>{if(precisaRenderCot&&!ocupado()){precisaRenderCot=false;render()}atualizarCotacoes()},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-COT.lido>60000)atualizarCotacoes()});
const qtdBR=q=>(+q||0).toLocaleString('pt-BR',{maximumFractionDigits:10});
const precoBR=v=>(+v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL',minimumFractionDigits:2,maximumFractionDigits:v<1?8:2});
const horaCot=c=>c&&c.em?new Date(c.em).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
const simboloDe=inv=>inv.cripto?(inv.cripto.simbolo||(MOEDAS.find(m=>m[0]===inv.cripto.id)||[])[1]||inv.cripto.id.toUpperCase()):'';
const lerPct=s=>{const n=parseFloat(String(s??'').trim().replace('%','').replace(/\s/g,'').replace(',','.'));return isNaN(n)?0:n};
const fmtPct=(v,d=2)=>(+v||0).toLocaleString('pt-BR',{maximumFractionDigits:d})+'%';
const pctCampo=v=>v===''||v==null?'':String(+(+v).toFixed(6)).replace('.',',');
const fmtData=s=>s?dt(s).toLocaleDateString('pt-BR'):'';
function garantirCat(nome,tipo){let c=S.cats.find(x=>!x.pai&&x.nome===nome&&x.tipo===tipo);if(!c){c={id:uid(),nome,tipo};S.cats.push(c);salvar('cats')}return c.id}
const ctxInv=()=>({hoje:hoje(),catId:g=>g==='fin'?garantirCat('Financiamentos','desp'):g==='cons'?garantirCat('Consórcios','desp'):''});
const invDe=id=>(S.inv||[]).find(x=>x.id===id);
const NOMES_REGRA={irRendaFixa:'IR de renda fixa (tabela regressiva)',irPrevRegressivo:'IR da previdência, tabela regressiva',irPrevProgressivo:'IR da previdência, tabela progressiva (retenção)',deducaoPGBL:'Dedução do PGBL no IR anual',iofCredito:'IOF sobre crédito de pessoa física',isencoes:'Isenções (LCI, LCA, poupança)'};
const avisoRegra=k=>HC.REGRAS[k]&&HC.REGRAS[k].verificar?` <small class="aviso-regra" title="${esc(HC.REGRAS[k].fonte)}">(valor a confirmar: ${esc(HC.REGRAS[k].fonte)})</small>`:'';
// Toda mudança num item passa por aqui: refaz as parcelas, atualiza a situação, registra no histórico e salva os meses mexidos.
function mudarInv(inv,acao,detalhe,fn){
  const datas=S.tx.filter(t=>t.inv===inv.id).map(t=>t.data);
  const r=fn?fn():null;if(Array.isArray(r))datas.push(...r);
  if((S.inv||[]).includes(inv)){datas.push(...HI.sincronizar(S,inv,ctxInv()));if(HI.atualizarStatus(S,inv))datas.push(...HI.sincronizar(S,inv,ctxInv()));inv.atualizado=new Date().toISOString()}
  S.tx.filter(t=>t.inv===inv.id).forEach(t=>datas.push(t.data));
  if(acao)HI.registrar(S,acao,inv,detalhe);
  salvar('inv','invlog');salvarTx(...datas);
}
// Ao abrir o painel: lança as próximas parcelas e aportes programados (igual às contas recorrentes).
function gerarInvest(){
  const datas=[];let mudou=false;
  for(const inv of S.inv||[]){const d=HI.sincronizar(S,inv,ctxInv());if(d.length){datas.push(...d);mudou=true}if(HI.atualizarStatus(S,inv)){mudou=true;datas.push(...HI.sincronizar(S,inv,ctxInv()))}}
  if(mudou&&tudoSalvo){salvar('inv');salvarTx(...datas)}
}
const tiposDaAba=aba=>aba==='fin'?['financiamento']:aba==='cons'?['consorcio']:aba==='prev'?['previdencia']:aba==='cripto'?['cripto']:Object.keys(HI.TIPOS).filter(k=>HI.grupo(k)==='inv'&&k!=='cripto');
const abaDoTipo=tipo=>tipo==='cripto'?'cripto':({fin:'fin',cons:'cons',prev:'prev',inv:'inv'})[HI.grupo(tipo)];
function pillInv(inv){const s=HI.statusDe(inv,hoje());return `<span class="pill ${s==='cancelado'||s==='vencido'?'bad':s==='quitado'||s==='resgatado'?'ok':s==='contemplado'?'warn':''}">${HI.STATUS[s]||s}</span>`}
function numerosInv(inv){
  const g=HI.grupo(inv.tipo),h=hoje(),idx=idxInv();
  if(g==='fin'||g==='cons'){const cr=HI.cronograma(inv),p=HI.pagas(S,inv),prox=inv.status==='cancelado'?null:cr.linhas[p];
    return {g,cr,pagas:p,total:cr.linhas.length,devedor:HI.saldoDevedor(S,inv),prox,proxData:prox?HI.dataParcela(cr,prox.n):''}}
  const atual=HI.valorAtual(S,inv,h,idx),investido=HI.investido(S,inv);
  // Cripto sem o valor pago informado: não dá para saber o ganho, então não mostra (em vez de mostrar tudo como lucro).
  const resultado=inv.cripto&&!investido&&!HI.resgatado(inv)?null:HI.resultado(S,inv,h,idx);
  return {g,atual,investido,resultado,pct:investido&&resultado!=null?resultado/investido*100:0};
}
// Valores curtos para frases ("R$ 97,5 mil"); a tabela e a legenda mostram o valor exato.
const brlCurto=v=>Math.abs(v)<10000000?brl(v):new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',notation:'compact',maximumFractionDigits:1}).format(v/100);
const mesAno=d=>d?new Date(d+'T12:00').toLocaleDateString('pt-BR',{month:'short',year:'numeric'}).replace(' de ',' '):'';
// Régua de parcelas: cada traço é uma parcela (até 72); acima disso, faixa contínua.
function regua(pagas,total,g,grande){const pc=total?Math.min(100,pagas/total*100):0;
  return `<span class="pat-regua${g==='cons'?' cons':''}${total<=72?' tracos':''}${grande?' g':''}" style="--pago:${pc.toFixed(2)}%;--n:${total||1}" role="img" aria-label="${pagas} de ${total} parcelas pagas"><i></i></span>`}
const origemInv=inv=>[inv.instituicao,inv.inicio?'desde '+mesAno(inv.inicio):''].filter(Boolean).join(', ');
function linhaInv(inv){
  const n=numerosInv(inv),g=n.g,id=esc(inv.id);let valor,baixo;
  if(g==='fin'||g==='cons'){
    valor=`<b class="${n.devedor?'neg':''}">${brl(n.devedor)}</b><small>${g==='cons'&&!inv.cons.contemplacao?'falta pagar':'saldo devedor'}</small>`;
    baixo=regua(n.pagas,n.total,g)+`<span class="pat-rodape">${pillInv(inv)}<span>${n.pagas} de ${n.total} pagas</span><span>${n.prox?`próxima: ${brl(n.prox.parcela)} em ${fmtData(n.proxData)}`:'nenhuma parcela a pagar'}</span>${g==='cons'?`<span>carta de ${brl(inv.cons.carta)}</span>`:''}</span>`}
  else{valor=`<b>${brl(n.atual)}</b>${n.resultado==null?'<small>informe quanto pagou para ver o ganho</small>':`<small class="${n.resultado<0?'neg':'pos'}">${n.resultado>=0?'+':'−'} ${brl(Math.abs(n.resultado))}${n.investido?` (${n.resultado>=0?'+':''}${fmtPct(n.pct)})`:''}</small>`}`;
    const cot=HI.precoCripto(inv,idxInv());
    baixo=inv.cripto?`<span class="pat-rodape">${pillInv(inv)}<span>${qtdBR(HI.qtdCripto(inv))} ${esc(simboloDe(inv))}</span>${cot?`<span>${precoBR(cot.brl)} cada</span>${cot.var24h!=null?`<span class="${cot.var24h<0?'neg':'pos'}">${cot.var24h>=0?'+':''}${fmtPct(cot.var24h)} em 24 h</span>`:''}`:'<span>sem cotação ainda</span>'}${n.investido?`<span>pago ${brl(n.investido)}</span>`:''}</span>`
      :`<span class="pat-rodape">${pillInv(inv)}<span>aplicado ${brl(n.investido)}</span>${inv.apl&&inv.apl.vencimento?`<span>vence em ${fmtData(inv.apl.vencimento)}</span>`:''}</span>`}
  return `<li><button type="button" class="pat-item" data-a="invVer" data-id="${id}"><span class="pat-nome"><b>${esc(inv.nome)}</b><small>${esc([g==='inv'||g==='prev'?HI.TIPOS[inv.tipo]+(inv.prev&&inv.prev.plano?' '+inv.prev.plano:''):'',origemInv(inv)].filter(Boolean).join(', '))}</small></span><span class="pat-valor">${valor}</span>${baixo}</button></li>`;
}
V.patrimonio=()=>{
  const ver=U.invVer&&invDe(U.invVer);if(ver)return detalheInv(ver);
  const aba=U.invAba||'resumo',novo=NOVO_DA_ABA[aba];
  const abas=`<div class="seg inv-abas" role="group" aria-label="Seções do patrimônio">${ABAS_INV.map(([k,t])=>`<button type="button" data-a="invAba" data-v="${k}" class="${k===aba?'on':''}" aria-pressed="${k===aba}">${t}</button>`).join('')}</div>`;
  const corpo=aba==='resumo'?resumoInv():aba==='calc'?calculadoras():aba==='hist'?historicoInv():listaInv(aba);
  return `<div class="head"><h1>Patrimônio</h1><span class="sp"></span><button class="btn pri" data-a="invNovo" data-v="${novo?novo[0]:''}">${novo?novo[1]:'Cadastrar'}</button></div>${abas}${corpo}`;
};
function listaInv(aba){
  const tipos=tiposDaAba(aba),q=semAcentoG(U.invBusca||''),f=U.invFiltro||'',h=hoje(),mes=h.slice(0,7);
  const todos=(S.inv||[]).filter(x=>tipos.includes(x.tipo));
  const l=todos.filter(x=>(!f||HI.statusDe(x,h)===f)&&(!q||semAcentoG(x.nome+' '+(x.instituicao||'')+' '+HI.TIPOS[x.tipo]).includes(q)));
  const ns=todos.map(numerosInv),soma=k=>ns.reduce((a,n)=>a+(n[k]||0),0);
  const vazioTxt={fin:'Cadastre financiamentos de imóvel, carro ou empréstimos. O Hibraw monta a tabela SAC ou PRICE, lança as parcelas na conta, mostra na agenda e avisa antes do vencimento.',
    cons:'Cadastre seus consórcios. As parcelas entram na agenda e nos gastos do mês, e você registra lances e a contemplação.',
    prev:'Cadastre seus planos PGBL ou VGBL para acompanhar saldo, aportes, taxas e o imposto estimado no resgate.',
    inv:'Cadastre CDB, LCI, LCA, Tesouro Direto, fundos, ações, FIIs ou poupança. O aporte sai da conta e o resgate volta, com o IR estimado.',
    cripto:'Cadastre suas criptomoedas (Bitcoin, Ethereum, Solana e outras) com a quantidade que você tem. O valor em reais se atualiza sozinho pelo preço de mercado.'}[aba];
  const parcMes=S.tx.filter(t=>t.invTipo==='parcela'&&t.data.startsWith(mes)&&todos.some(x=>x.id===t.inv)).reduce((a,t)=>a+t.valor,0);
  const ativos=todos.filter(x=>['ativo','contemplado'].includes(x.status||'ativo')).length;
  const aportesMes=parcMes+S.tx.filter(t=>t.invTipo==='aporte'&&t.data.startsWith(mes)&&todos.some(x=>x.id===t.inv)).reduce((a,t)=>a+t.valor,0);
  const qtd=(k,um,v)=>`${k} ${k===1?um:v}`,res=soma('resultado');
  // Os totais da aba viram uma frase; os detalhes ficam em cada linha do livro.
  const frase=aba==='fin'||aba==='cons'
    ?`${aba==='fin'?'Você deve':'Faltam pagar'} <b class="deve">${brlCurto(soma('devedor'))}</b> em ${qtd(ativos,aba==='fin'?'financiamento ativo':'consórcio ativo',aba==='fin'?'financiamentos ativos':'consórcios ativos')}.`
    :`Você tem <b class="tem">${brlCurto(soma('atual'))}</b> ${aba==='prev'?'em previdência':aba==='cripto'?'em cripto':'investidos'}${soma('investido')?`, <span class="${res<0?'deve':'tem'}">${res>=0?'+':'−'}${brlCurto(Math.abs(res))}</span> sobre o que aplicou`:''}.`;
  const mesTxt=aba==='fin'||aba==='cons'?(parcMes?`Neste mês saem <b>${brl(parcMes)}</b> em parcelas.`:''):(aportesMes?`Neste mês você aporta <b>${brl(aportesMes)}</b>.`:'');
  const sts=[...new Set(todos.map(x=>HI.statusDe(x,h)))],nv=NOVO_DA_ABA[aba][0];
  const barra=`<div class="pat-barra-ferr"><input type="search" id="inv-busca" placeholder="Buscar por nome ou instituição" value="${esc(U.invBusca||'')}" aria-label="Buscar por nome ou instituição">
    ${sts.length>1?`<select id="inv-filtro" aria-label="Filtrar por situação"><option value="">Todas as situações</option>${sts.map(s=>`<option value="${s}"${f===s?' selected':''}>${HI.STATUS[s]}</option>`).join('')}</select>`:''}
    ${aba==='inv'?'<button class="btn sm ghost" data-a="invImportar">Importar CSV</button>':''}<button class="btn sm ghost" data-a="invExportar" data-v="${aba}">Exportar CSV</button></div>`;
  if(!todos.length)return `<section class="card"><p class="empty">${vazioTxt}</p><div class="tools"><button class="btn pri" data-a="invNovo" data-v="${nv}">${NOVO_DA_ABA[aba][1]}</button>${aba==='inv'?'<button class="btn" data-a="invImportar">Importar CSV</button>':''}${(S.inv||[]).length?'':'<button class="btn" data-a="invExemplos">Ver com dados de exemplo</button>'}</div></section>`;
  return `<section class="card pat-balanco"><p class="pat-frase">${frase}</p>${mesTxt?`<p class="pat-mes">${mesTxt}</p>`:''}
    ${aba==='cripto'?`<p class="pat-mes">Preço de mercado em reais, atualizado sozinho a cada minuto${(()=>{const c=todos.map(x=>x.cripto&&COT.precos[x.cripto.id]).filter(Boolean).sort((a,b)=>b.em.localeCompare(a.em))[0];return c?` (última cotação: ${horaCot(c)})`:''})()}.${COT.erro?` <span class="neg">${esc(COT.erro)}</span>`:''}</p>
      <details><summary>De onde vem o preço</summary><p>Do CoinGecko, que junta os preços das principais corretoras. O valor de cada moeda é a quantidade que você tem vezes o preço de agora. "Pago" é o que você informou ter gastado na compra (e nos aportes), para mostrar o ganho ou a perda.</p></details>`:''}
    ${aba==='inv'||aba==='prev'?`<details><summary>De onde vem o valor atual</summary><p>Da última atualização de valor que você informar. Sem ela, da estimativa pela taxa contratada (renda fixa, usando o CDI e o IPCA do Resumo) ou do valor aplicado.</p></details>`:''}</section>
  <section class="card">${barra}${l.length?`<ul class="pat-livro">${l.map(linhaInv).join('')}</ul>`:'<p class="empty">Nada encontrado com essa busca ou situação.</p>'}</section>`;
}
function resumoInv(){
  const h=hoje(),idx=idxInv(),p=HI.patrimonio(S,h,idx),m=HI.doMes(S,h.slice(0,7)),l=S.inv||[];
  // Conta no vermelho é dívida, não bem: muda de lado só na exibição (o total não muda).
  const ativos=[['Contas',Math.max(0,p.contas),'--pa1'],['Metas',p.metas,'--pa2'],['Investimentos',p.investimentos,'--pa3'],['Previdência privada',p.previdencia,'--pa4'],['Consórcio pago antes da contemplação',p.consorcios,'--pa5']].filter(x=>x[1]>0);
  const dividas=[['Financiamentos',p.financiamentos,'--neg'],['Consórcios contemplados',p.consorciosDevidos,'--neg'],['Cartões de crédito',p.cartao,'--neg'],['Contas no negativo',Math.max(0,-p.contas),'--neg']].filter(x=>x[1]>0);
  const tem=ativos.reduce((a,x)=>a+x[1],0),devo=dividas.reduce((a,x)=>a+x[1],0),esc_=Math.max(tem,devo,1);
  // Cada pedaço da barra mostra o que é ao passar o cursor, ao focar com Tab ou ao tocar.
  const trilho=(l,tot,cls)=>`<div class="pat-trilho ${cls}"><div style="width:${(tot/esc_*100).toFixed(2)}%">${l.map(x=>{const d=`${x[0]}: ${cls==='deve'?'− ':''}${brl(x[1])} (${Math.round(x[1]/tot*100)}% do que você ${cls==='deve'?'deve':'tem'})`;
    return `<i style="flex:${x[1]} 0 0;--cor:var(${x[2]})" tabindex="0" role="img" aria-label="${esc(d)}" data-dica="${esc(d)}"></i>`}).join('')}</div></div>`;
  const frase=!tem&&!devo?'Cadastre o que você tem e o que deve para ver seu balanço.':!devo?`Você tem <b class="tem">${brlCurto(tem)}</b> e nenhuma dívida registrada.`:!tem?`Você deve <b class="deve">${brlCurto(devo)}</b>.`:`Você tem <b class="tem">${brlCurto(tem)}</b> e deve <b class="deve">${brlCurto(devo)}</b>.`;
  const porTipo=Object.entries(p.porTipo).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]),tot=porTipo.reduce((a,x)=>a+x[1],0);
  const comRes=l.filter(x=>['inv','prev'].includes(HI.grupo(x.tipo))&&x.status!=='cancelado');
  const deve=l.filter(x=>['fin','cons'].includes(HI.grupo(x.tipo))&&HI.saldoDevedor(S,x)>0);
  return `<section class="card pat-balanco" aria-label="Balanço do patrimônio">
    <p class="pat-frase">${frase}</p>
    ${tem||devo?`<div class="pat-barras"><span>Tem</span>${trilho(ativos,tem,'tem')}<span>Deve</span>${trilho(dividas,devo,'deve')}</div>`:''}
    <p class="pat-liq">Patrimônio líquido <b class="${p.total<0?'neg':''}">${brl(p.total)}</b></p>
    <ul class="pat-legenda">${ativos.map(x=>`<li><i style="--cor:var(${x[2]})"></i><span>${esc(x[0])}</span><b>${brl(x[1])}</b></li>`).join('')}${dividas.map(x=>`<li class="deve"><i style="--cor:var(${x[2]})"></i><span>${esc(x[0])}</span><b>− ${brl(x[1])}</b></li>`).join('')}</ul>
    ${m.parcelas||m.aportes?`<p class="pat-mes">Neste mês saem <b>${brl(m.parcelas)}</b> em parcelas${m.aportes?` e <b>${brl(m.aportes)}</b> em aportes`:''}.</p>`:''}
    <details><summary>Como o patrimônio líquido é calculado</summary><p>Somo contas, metas, investimentos, previdência e o que já foi pago a consórcios ainda não contemplados. Desconto o saldo devedor dos financiamentos, o que falta pagar dos consórcios contemplados, as compras no cartão ainda não pagas e contas no negativo.</p></details></section>
  ${l.length?'':`<section class="card"><p class="empty">Nada cadastrado ainda. Comece por um financiamento, consórcio, previdência ou investimento, ou veja como fica com dados de exemplo.</p><div class="tools"><button class="btn pri" data-a="invNovo" data-v="">Cadastrar</button><button class="btn" data-a="invExemplos">Ver com dados de exemplo</button></div></section>`}
  ${porTipo.length?`<section class="card"><h2>Onde está o dinheiro investido</h2><div class="des-cats">${porTipo.map(([k,v],i)=>`<div class="des-cat pat-aloc"><span>${esc(HI.TIPOS[k]||k)} <small>${Math.round(v/tot*100)}%</small></span><b>${brl(v)}</b><i style="--p:${(v/tot*100).toFixed(1)}%;--cc:var(--pa${(i%5)+1})"></i></div>`).join('')}</div></section>`:''}
  ${comRes.length?`<section class="card"><h2>Ganhos e perdas</h2><div class="tab-wrap"><table class="tab-fat"><thead><tr><th>Item</th><th class="num">Aplicado</th><th class="num">Resgatado</th><th class="num">Valor atual</th><th class="num">Resultado</th></tr></thead><tbody>
    ${comRes.map(x=>{const n=numerosInv(x);return `<tr><td><button class="btn sm ghost" data-a="invVer" data-id="${esc(x.id)}">${esc(x.nome)}</button></td><td class="num">${brl(n.investido)}</td><td class="num">${brl(HI.resgatado(x))}</td><td class="num">${brl(n.atual)}</td>${n.resultado==null?'<td class="num">—</td>':`<td class="num ${n.resultado<0?'neg':'pos'}">${n.resultado>=0?'+':'−'} ${brl(Math.abs(n.resultado))}${n.investido?` (${fmtPct(n.pct,1)})`:''}</td>`}</tr>`}).join('')}</tbody></table></div></section>`:''}
  ${deve.length?`<section class="card"><h2>Dívidas</h2><div class="tab-wrap"><table class="tab-fat"><thead><tr><th>Item</th><th class="num">Saldo devedor</th><th class="num">Parcelas que faltam</th><th>Próxima</th></tr></thead><tbody>
    ${deve.map(x=>{const n=numerosInv(x);return `<tr><td><button class="btn sm ghost" data-a="invVer" data-id="${esc(x.id)}">${esc(x.nome)}</button></td><td class="num neg">${brl(n.devedor)}</td><td class="num">${n.total-n.pagas}</td><td>${n.prox?`${brl(n.prox.parcela)} em ${fmtData(n.proxData)}`:'—'}</td></tr>`}).join('')}</tbody></table></div></section>`:''}
  <section class="card"><h2>Índices para as estimativas</h2><p class="muted" style="margin:0">O Hibraw não busca índices na internet. Informe o CDI e o IPCA anuais atuais (por exemplo, do site do Banco Central) para estimar renda fixa pós-fixada e comparar rendimentos.</p>
    <div class="tools"><label class="fld"><span>CDI (% ao ano)</span><input id="idx-cdi" inputmode="decimal" value="${esc(pctCampo(idx.cdiAa))}" placeholder="ex.: 14,9"></label><label class="fld"><span>IPCA (% ao ano)</span><input id="idx-ipca" inputmode="decimal" value="${esc(pctCampo(idx.ipcaAa))}" placeholder="ex.: 4,5"></label><button class="btn" data-a="invIndices">Salvar índices</button></div></section>
  <section class="card"><h2>Regras de imposto usadas</h2><p class="muted" style="margin:0">Estimativas para acompanhar, não orientação fiscal. Os valores marcados "a confirmar" não foram conferidos no texto oficial em vigor.</p>
    ${lista(Object.entries(HC.REGRAS).map(([k,r])=>`<li class="row"><div class="what"><b>${esc(NOMES_REGRA[k]||k)}</b><span>${esc(r.fonte)}</span></div>${r.verificar?'<span class="pill warn">A confirmar</span>':'<span class="pill ok">Conferida</span>'}</li>`),'')}</section>`;
}
function historicoInv(){
  const l=S.invlog||[],nomes={criou:'Cadastrou',editou:'Editou',excluiu:'Excluiu',antecipou:'Antecipou',lance:'Registrou lance',contemplou:'Registrou contemplação',descontemplou:'Desfez contemplação',aporte:'Aportou',resgate:'Resgatou',valor:'Atualizou o valor',desfez:'Desfez',cancelou:'Cancelou',reativou:'Reativou',importou:'Importou',credito:'Crédito utilizado'};
  return `<section class="card"><h2>Histórico de alterações</h2><p class="muted" style="margin:0">Tudo o que foi cadastrado, editado ou excluído em Patrimônio (últimas 300 alterações).</p>
  ${lista(l.map(x=>`<li class="row"><div class="when">${fmtDia(x.quando.slice(0,10))}</div><div class="what"><b>${esc(nomes[x.acao]||x.acao)}: ${esc(x.nome)}</b><span>${esc(HI.TIPOS[x.tipo]||'')}${x.detalhe?' · '+esc(x.detalhe):''} · ${new Date(x.quando).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</span></div></li>`),'Nenhuma alteração registrada ainda.')}</section>`;
}

/* detalhe de um item */
const kvs=l=>`<div class="inv-kv">${l.filter(Boolean).map(([k,v,c])=>`<div><span>${k}</span><b class="${c||''}">${v}</b></div>`).join('')}</div>`;
function tabelaInv(inv,n){
  const g=n.g,todas=U.invTudo===inv.id,ini=Math.max(0,n.pagas-2),linhas=todas?n.cr.linhas:n.cr.linhas.slice(ini,ini+14);
  const cab=g==='fin'?'<th>Nº</th><th>Vencimento</th><th class="num">Parcela</th><th class="num">Juros</th><th class="num">Amortização</th><th class="num">Antecipação</th><th class="num">Saldo devedor</th>'
    :'<th>Nº</th><th>Vencimento</th><th class="num">Parcela</th><th class="num">Fundo comum</th><th class="num">Lance</th><th class="num">Saldo devedor</th>';
  const tr=l=>{const paga=l.n<=n.pagas;return `<tr class="${paga?'paga':''}"><td>${l.n}${paga?' <span class="pill ok">Paga</span>':''}</td><td>${fmtData(HI.dataParcela(n.cr,l.n))}</td><td class="num">${brl(l.parcela)}</td>${g==='fin'?`<td class="num">${brl(l.juros)}</td><td class="num">${brl(l.amort)}</td><td class="num">${l.extra?brl(l.extra):''}</td>`:`<td class="num">${brl(l.fundo)}</td><td class="num">${l.lance?brl(l.lance):''}</td>`}<td class="num">${brl(l.saldo)}</td></tr>`};
  return `<section class="card"><div class="head"><h2>${g==='fin'?'Tabela de amortização':'Parcelas do consórcio'}</h2><span class="sp"></span><button class="btn sm" data-a="invTabela" data-id="${esc(inv.id)}">Exportar CSV</button>${n.cr.linhas.length>14?`<button class="btn sm ghost" data-a="invTudo" data-id="${esc(inv.id)}">${todas?'Mostrar menos':`Ver as ${n.cr.linhas.length} parcelas`}</button>`:''}</div>
    <div class="tab-wrap"><table class="tab-fat"><thead><tr>${cab}</tr></thead><tbody>${linhas.map(tr).join('')}</tbody></table></div></section>`;
}
function detalheInv(inv){
  const g=HI.grupo(inv.tipo),h=hoje(),idx=idxInv(),n=numerosInv(inv),id=esc(inv.id),fechado=['cancelado','resgatado','quitado'].includes(inv.status);
  const tx=HI.vinculados(S,inv.id).sort((a,b)=>b.data.localeCompare(a.data));
  const log=(S.invlog||[]).filter(x=>x.item===inv.id).slice(0,8);
  let kv=[],acoes='',extra='';
  if(g==='fin'){
    const f=inv.fin,res=HC.resumoTabela(n.cr.linhas),jurosFalta=n.cr.linhas.slice(n.pagas).reduce((a,l)=>a+l.juros,0),c=HC.cet(f.principal,HC.tabelaFinanciamento({principal:f.principal,taxaMes:f.taxaMes,n:f.n,sistema:f.sistema}),(f.iof||0)+(f.tarifas||0),f.seguroMensal||0); // CET do contrato original, sem antecipações
    kv=[['Saldo devedor',brl(n.devedor),'neg'],['Parcelas pagas',`${n.pagas} de ${n.total}`],['Próxima parcela',n.prox?`${brl(n.prox.parcela)} em ${fmtData(n.proxData)}`:'—'],['Juros que faltam pagar',brl(jurosFalta)],['Juros no contrato todo',brl(res.juros)],
      ['Valor financiado',brl(f.principal)],['Sistema',f.sistema==='SAC'?'SAC (parcelas decrescentes)':'PRICE (parcelas iguais)'],['Taxa de juros',`${fmtPct(f.taxaMes,4)} ao mês · ${fmtPct(HC.anualDeMensal(f.taxaMes))} ao ano`],
      ['CET estimado',`${fmtPct(c.mensal)} ao mês · ${fmtPct(c.anual)} ao ano`],['IOF',f.imovel?'Isento (crédito habitacional)':brl(f.iof||0)+(f.iofEstimado?' (estimado)':'')],['Tarifas iniciais',brl(f.tarifas||0)],f.seguroMensal?['Seguro mensal',brl(f.seguroMensal)]:null];
    acoes=fechado?'':`<button class="btn pri" data-a="invAntecipar" data-id="${id}"${n.devedor?'':' disabled'}>Antecipar parcelas</button>`;
    const ex=(f.extras||[]).slice().sort((a,b)=>b.data.localeCompare(a.data));
    extra=(ex.length?`<section class="card"><h2>Antecipações</h2>${lista(ex.map(e=>`<li class="row"><div class="when">${fmtDia(e.data)}</div><div class="what"><b>${brl(e.valor)}</b><span>depois da parcela ${e.apos} · ${e.modo==='parcela'?'reduziu o valor das parcelas':'reduziu o prazo'}</span></div><div class="acts"><button class="btn sm ghost danger" data-a="invExtraDel" data-id="${id}" data-e="${esc(e.id)}" data-duplo="1">Desfazer</button></div></li>`),'')}</section>`:'')+tabelaInv(inv,n)+
      (f.iofEstimado?`<p class="muted">IOF estimado: 0,38% sobre o valor + 0,0082% ao dia sobre cada amortização, até 365 dias.${avisoRegra('iofCredito')}</p>`:'');
  }else if(g==='cons'){
    const c=inv.cons,ct=c.contemplacao,cred={aguardando:'Aguardando contemplação',disponivel:'Disponível para usar',utilizado:'Utilizado'}[c.credito||'aguardando'];
    kv=[['Carta de crédito',brl(c.carta)],['Crédito líquido',brl(n.cr.creditoLiquido)+(n.cr.embutido?` (lance embutido de ${brl(n.cr.embutido)})`:'')],['Parcelas pagas',`${n.pagas} de ${n.total}`],['Próxima parcela',n.prox?`${brl(n.prox.parcela)} em ${fmtData(n.proxData)}`:'—'],
      ['Falta pagar',brl(n.devedor),'neg'],['Pago ao fundo comum',brl(HI.fundoPago(S,inv))],['Taxa de administração',fmtPct(c.taxaAdm)+(c.fundoReserva?` + fundo de reserva ${fmtPct(c.fundoReserva)}`:'')],['Grupo e cota',[c.grupo,c.cota].filter(Boolean).join(' / ')||'—'],
      ['Contemplação',ct?`${ct.tipo==='lance'?'Por lance':'Por sorteio'} em ${fmtData(ct.data)}`:'Ainda não'],['Carta de crédito',cred]];
    acoes=fechado?'':`<button class="btn" data-a="invLance" data-id="${id}"${n.devedor?'':' disabled'}>Registrar lance</button>${ct?`<button class="btn ghost danger" data-a="invDesContemplar" data-id="${id}" data-duplo="1">Desfazer contemplação</button>${c.credito==='disponivel'?`<button class="btn" data-a="invCreditoUsado" data-id="${id}">Marcar crédito como usado</button>`:''}`:`<button class="btn pri" data-a="invContemplar" data-id="${id}">Registrar contemplação</button>`}`;
    const ls=(c.lances||[]).slice().sort((a,b)=>b.data.localeCompare(a.data));
    extra=(ls.length?`<section class="card"><h2>Lances</h2>${lista(ls.map(l=>`<li class="row"><div class="when">${fmtDia(l.data)}</div><div class="what"><b>${brl(l.valor)}</b><span>${l.embutido?'embutido na carta':'com dinheiro da conta'} · ${l.modo==='parcela'?'reduziu as parcelas':'reduziu o prazo'}</span></div><div class="acts"><button class="btn sm ghost danger" data-a="invExtraDel" data-id="${id}" data-e="${esc(l.id)}" data-duplo="1">Desfazer</button></div></li>`),'')}</section>`:'')+tabelaInv(inv,n)+
      '<p class="muted">Reajustes anuais da parcela (INCC, IPCA) não são automáticos: quando a administradora reajustar, informe a parcela nova em Editar.</p>';
  }else{
    const ap=inv.apl||{},pv=inv.prev||{},sim=n.atual>0?HI.simularResgate(S,inv,n.atual,h,idx):null,regra=sim&&sim.regra;
    const cmp=idx.cdiAa&&n.investido>0?HC.comparar({valorInicial:n.investido,valorAtual:n.atual+HI.resgatado(inv),inicio:inv.inicio,data:h,cdiAa:idx.cdiAa,ipcaAa:idx.ipcaAa}):null;
    const idxTxt={pre:'Prefixado',pos:'Pós-fixado (% do CDI)',ipca:'IPCA +'}[ap.indexador]||'';
    kv=[['Valor atual',brl(n.atual),'pos'],[inv.cripto?'Pago':'Aplicado',brl(n.investido)],[inv.cripto?'Vendido':'Resgatado',brl(HI.resgatado(inv))],
      n.resultado==null?['Resultado','informe quanto pagou (em Editar)']:['Resultado',`${n.resultado>=0?'+':'−'} ${brl(Math.abs(n.resultado))}${n.investido?` (${fmtPct(n.pct,2)})`:''}`,n.resultado<0?'neg':'pos'],
      g==='prev'?['Plano',`${pv.plano} · tabela ${pv.regime}`]:idxTxt?['Rentabilidade',`${idxTxt} ${ap.indexador==='pos'?fmtPct(ap.taxa)+' do CDI':fmtPct(ap.taxa)+' ao ano'}`]:null,
      g==='prev'?['Taxa de administração',fmtPct(pv.taxaAdm||0)+' ao ano'+(pv.taxaPerf?` · performance ${fmtPct(pv.taxaPerf)}`:'')]:null,
      g==='prev'&&pv.aporteMensal?['Aporte mensal',`${brl(pv.aporteMensal)} (lançado na conta todo mês)`]:null,
      ...(inv.cripto?(()=>{const c=HI.precoCripto(inv,idx);return [['Quantidade',`${qtdBR(HI.qtdCripto(inv))} ${esc(simboloDe(inv))}`],
        ['Preço agora',c?`${precoBR(c.brl)} por ${esc(simboloDe(inv))}`:'ainda sem cotação'],c&&c.var24h!=null?['Variação em 24 horas',`${c.var24h>=0?'+':''}${fmtPct(c.var24h)}`,c.var24h<0?'neg':'pos']:null,c?['Cotação de',horaCot(c)+' (CoinGecko)']:null]})():[]),
      ap.vencimento?['Vencimento',fmtData(ap.vencimento)]:null,!inv.cripto&&ap.liquidez?['Liquidez',{diaria:'Diária',vencimento:'No vencimento',d30:'D+30',outra:'Outra'}[ap.liquidez]||ap.liquidez]:null,
      sim&&!inv.cripto?['IR se resgatar tudo hoje',`${brl(sim.ir)}${regra==='manual'?' (informe no resgate)':regra==='isencoes'?' (isento)':''}`]:null,
      cmp?['Comparado ao CDI',[`${fmtPct(cmp.aa)} ao ano`,cmp.pctCdi!=null?fmtPct(cmp.pctCdi,0)+' do CDI':'',cmp.acimaIpca!=null?`${fmtPct(cmp.acimaIpca)} acima do IPCA`:''].filter(Boolean).join(' · ')]:null];
    acoes=fechado?'':`<button class="btn pri" data-a="invAporte" data-id="${id}">${inv.cripto?'Comprei mais':'Aportar'}</button>${inv.cripto?'':`<button class="btn" data-a="invValor" data-id="${id}">Atualizar valor</button>`}<button class="btn" data-a="invResgatar" data-id="${id}"${n.atual>0?'':' disabled'}>${inv.cripto?'Vendi':'Resgatar'}</button>`;
    const vs=(inv.valores||[]).slice().sort((a,b)=>b.data.localeCompare(a.data)),rs=(inv.resgates||[]).slice().sort((a,b)=>b.data.localeCompare(a.data));
    const anoAportes=g==='prev'&&pv.plano==='PGBL'?HI.vinculados(S,inv.id).filter(t=>t.pago&&t.transf&&t.tipo==='desp'&&t.data.startsWith(h.slice(0,4))).reduce((a,t)=>a+t.valor,0):0;
    extra=(g==='prev'&&pv.plano==='PGBL'?`<section class="card"><h2>PGBL no Imposto de Renda</h2><p>Aportes neste ano: <b>${brl(anoAportes)}</b>. No PGBL, os aportes podem ser deduzidos até ${HC.REGRAS.deducaoPGBL.limitePct}% da renda bruta tributável, só na declaração completa; em troca, o resgate é tributado sobre o valor todo.${avisoRegra('deducaoPGBL')}</p><p class="muted">Use a calculadora de previdência (aba Calculadoras) para ver quanto ainda dá para deduzir.</p></section>`:'')+
      (regra&&regra!=='manual'?`<p class="muted">Imposto no resgate: ${regra==='irRendaFixa'?'tabela regressiva de renda fixa pelo tempo de cada aporte (22,5% até 180 dias; 20% até 360; 17,5% até 720; 15% depois)':regra==='irPrevRegressivo'?'tabela regressiva da previdência pelo tempo de cada aporte (35% até 2 anos, caindo 5 pontos a cada 2 anos, até 10% acima de 10 anos)':regra==='irPrevProgressivo'?'15% retidos na fonte; o valor final é acertado na declaração anual pela tabela progressiva':'isento para pessoa física'}.${avisoRegra(regra)}${g==='prev'&&inv.valorInicial?' O saldo informado no cadastro conta como um aporte feito na data de início do plano.':''}</p>`:'')+
      `<div class="grid2">${inv.cripto?'':`<section class="card"><h2>Atualizações de valor</h2>${lista(vs.map(v=>`<li class="row"><div class="when">${fmtDia(v.data)}</div><div class="what"><b>${brl(v.valor)}</b><span>${fmtData(v.data)}</span></div><div class="acts"><button class="btn sm ghost danger" data-a="invValorDel" data-id="${id}" data-e="${esc(v.id)}" data-duplo="1">Excluir</button></div></li>`),'Nenhuma ainda. Use "Atualizar valor" com o saldo do extrato.')}</section>`}
      <section class="card"><h2>${inv.cripto?'Vendas':'Resgates'}</h2>${lista(rs.map(r=>`<li class="row"><div class="when">${fmtDia(r.data)}</div><div class="what"><b>${brl(r.bruto)} bruto${r.qtd?` (${qtdBR(r.qtd)} ${esc(simboloDe(inv))})`:''}</b><span>IR ${brl(r.ir)} · líquido ${brl(r.bruto-r.ir)} · rendimento ${brl(r.ganho)}</span></div><div class="acts"><button class="btn sm ghost danger" data-a="invResgateDel" data-id="${id}" data-e="${esc(r.id)}" data-duplo="1">Desfazer</button></div></li>`),inv.cripto?'Nenhuma venda.':'Nenhum resgate.')}</section></div>`;
  }
  const conta=S.contas.find(c=>c.id===inv.contaId),parc=g==='fin'||g==='cons';
  // O número principal sai da grade e vai para o topo, com a régua de parcelas logo abaixo.
  const topo=kv.shift();
  const ficha=[['Tipo',HI.TIPOS[inv.tipo]],inv.instituicao?['Instituição',inv.instituicao]:null,['Início',fmtData(inv.inicio)],inv.fim?['Fim',fmtData(inv.fim)]:null,['Conta ligada',conta?conta.nome:'nenhuma (nada é lançado nas contas)']].filter(Boolean);
  return `<div class="head"><button class="btn sm ghost" data-a="invVoltar">‹ ${esc(ABAS_INV.find(a=>a[0]===abaDoTipo(inv.tipo))[1])}</button><h1>${esc(inv.nome)}</h1>${pillInv(inv)}<span class="sp"></span><button class="btn" data-a="invEditar" data-id="${id}">Editar</button></div>
  <section class="card pat-topo"><div class="pat-topo-num"><b class="${topo[2]||''}">${topo[1]}</b><span>${topo[0].toLowerCase()}${parc?`, ${n.pagas} de ${n.total} parcelas pagas`:''}</span></div>
    ${parc?regua(n.pagas,n.total,g,true):''}
    <dl class="pat-ficha">${ficha.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${kvs(parc?kv.filter(x=>x&&x[0]!=='Parcelas pagas'):kv)}<div class="tools">${acoes}<span class="sp"></span>${fechado?`<button class="btn ghost" data-a="invReativar" data-id="${id}">Reativar</button>`:`<button class="btn ghost" data-a="invEncerrar" data-id="${id}">Cancelar ${g==='inv'||g==='prev'?'plano':'contrato'}</button>`}<button class="btn ghost danger" data-a="invExcluir" data-id="${id}">Excluir</button></div></section>
  ${extra}
  <section class="card"><div class="head"><h2>Lançamentos ligados</h2><span class="sp"></span><span class="muted">${tx.length} ${tx.length===1?'lançamento':'lançamentos'}</span></div><p class="muted" style="margin:0">Parcelas futuras são lançadas aos poucos, até o fim do mês que vem. Elas aparecem em Pagamentos, na Agenda e nas Tarefas.</p>${lista(tx.slice(0,15).map(linhaTx),'Nenhum lançamento ainda.')}</section>
  ${(inv.anexos||[]).length||inv.notas?`<section class="card"><h2>Anexos e observações</h2>${(inv.anexos||[]).length?`<ul class="inv-anexos">${inv.anexos.map(a=>`<li>${a.link?`<a href="${esc(a.link)}" target="_blank" rel="noopener noreferrer">${esc(a.nome||a.link)}</a>`:esc(a.nome)}</li>`).join('')}</ul>`:''}${inv.notas?`<p>${esc(inv.notas)}</p>`:''}</section>`:''}
  ${log.length?`<section class="card"><h2>Histórico deste item</h2>${lista(log.map(x=>`<li class="row"><div class="when">${fmtDia(x.quando.slice(0,10))}</div><div class="what"><b>${esc(x.acao)}</b><span>${esc(x.detalhe||'')}</span></div></li>`),'')}</section>`:''}`;
}

/* calculadoras (não gravam nada) */
const calcV=(k,c,pad)=>{const v=(U.calc&&U.calc[k]||{})[c];return v==null?pad:v};
const campoCalc=(k,c,rot,pad,tipo)=>tipo==='sel'?`<label class="fld"><span>${rot}</span><select data-c="${c}">${pad.map(([v,t])=>`<option value="${v}"${calcV(k,c,pad[0][0])===v?' selected':''}>${t}</option>`).join('')}</select></label>`
  :`<label class="fld"><span>${rot}</span><input data-c="${c}" inputmode="decimal" value="${esc(calcV(k,c,pad))}"></label>`;
function calculadoras(){
  const idx=idxInv(),din=s=>{const n=numBR(s);return isNaN(n)?0:Math.round(n*100)}; // "250.000,00" -> centavos
  // 1. Amortização
  const a=k=>calcV('am',k,{valor:'250.000,00',taxa:'0,9',un:'am',n:'360',sis:'PRICE'}[k]);
  const P=din(a('valor')),tx=lerPct(a('taxa')),im=a('un')==='aa'?HC.mensalDeAnual(tx):tx,nn=Math.min(600,Math.max(1,parseInt(a('n'))||1));
  const sac=HC.tabelaFinanciamento({principal:P,taxaMes:im,n:nn,sistema:'SAC'}),pr=HC.tabelaFinanciamento({principal:P,taxaMes:im,n:nn,sistema:'PRICE'});
  const rs=HC.resumoTabela(sac),rp=HC.resumoTabela(pr),mostra=a('sis')==='SAC'?sac:pr;
  const resAm=s=>`<b>${s===sac?'SAC':'PRICE'}</b><span class="muted">1ª parcela ${brl(s[0]?s[0].parcela:0)} · última ${brl(s.length?s[s.length-1].parcela:0)} · juros ${brl(HC.resumoTabela(s).juros)} · total ${brl(HC.resumoTabela(s).totalPago)}</span>`;
  // 2. Consórcio
  const c=k=>calcV('co',k,{carta:'100.000,00',adm:'18',n:'120',part:'240',cont:'2',lance:'25',cdi:pctCampo(idx.cdiAa)||'0',benef:'1.500,00'}[k]);
  const sc=HC.simularConsorcio({carta:din(c('carta')),taxaAdm:lerPct(c('adm')),n:parseInt(c('n'))||1,participantes:parseInt(c('part'))||1,contemplacoesMes:lerPct(c('cont'))||1,lancePct:lerPct(c('lance')),cdiAa:lerPct(c('cdi')),beneficioMensal:din(c('benef'))});
  // 3. Previdência
  const p=k=>calcV('pv',k,{saldo:'10.000,00',aporte:'500,00',anos:'20',rent:'10',adm:'1',plano:'VGBL',regime:'regressivo',renda:'120.000,00',aportesAno:'6.000,00',marg:'27,5'}[k]);
  const pj=HC.projecaoPrevidencia({saldo:din(p('saldo')),aporteMensal:din(p('aporte')),anos:lerPct(p('anos')),rentAa:lerPct(p('rent')),taxaAdmAa:lerPct(p('adm')),plano:p('plano'),regime:p('regime')});
  const dd=HC.deducaoPGBL(din(p('renda')),din(p('aportesAno')),lerPct(p('marg')));
  // 4. Comparação
  const b=k=>calcV('cp',k,{ini:'10.000,00',atual:'11.200,00',de:addMeses(hoje(),-12),ate:hoje(),cdi:pctCampo(idx.cdiAa)||'',ipca:pctCampo(idx.ipcaAa)||''}[k]);
  const cp=/^\d{4}-\d{2}-\d{2}$/.test(b('de'))&&/^\d{4}-\d{2}-\d{2}$/.test(b('ate'))?HC.comparar({valorInicial:din(b('ini')),valorAtual:din(b('atual')),inicio:b('de'),data:b('ate'),cdiAa:lerPct(b('cdi')),ipcaAa:String(b('ipca')).trim()?lerPct(b('ipca')):''}):null;
  const botao=k=>`<div class="tools"><button class="btn pri" data-a="calcular" data-k="${k}">Calcular</button></div>`;
  return `<p class="muted">Simulações para comparar cenários. Nada aqui é gravado nem vira lançamento.</p>
  <section class="card" data-calc="am"><h2>Tabela de amortização: SAC ou PRICE</h2><div class="calc-grid">${campoCalc('am','valor','Valor financiado (R$)',a('valor'))}${campoCalc('am','taxa','Taxa de juros (%)',a('taxa'))}${campoCalc('am','un','A taxa é',[['am','ao mês'],['aa','ao ano']],'sel')}${campoCalc('am','n','Parcelas',a('n'))}${campoCalc('am','sis','Mostrar a tabela do',[['PRICE','PRICE'],['SAC','SAC']],'sel')}</div>${botao('am')}
    <div class="inv-kv"><div>${resAm(sac)}</div><div>${resAm(pr)}</div><div><span>Diferença de juros</span><b>${brl(Math.abs(rp.juros-rs.juros))} a menos no ${rs.juros<=rp.juros?'SAC':'PRICE'}</b></div><div><span>Taxa equivalente</span><b>${fmtPct(im,4)} ao mês · ${fmtPct(HC.anualDeMensal(im))} ao ano</b></div></div>
    <div class="tab-wrap"><table class="tab-fat"><thead><tr><th>Nº</th><th class="num">Parcela</th><th class="num">Juros</th><th class="num">Amortização</th><th class="num">Saldo devedor</th></tr></thead><tbody>${mostra.slice(0,12).concat(mostra.length>12?[mostra[mostra.length-1]]:[]).map(l=>`<tr><td>${l.n}</td><td class="num">${brl(l.parcela)}</td><td class="num">${brl(l.juros)}</td><td class="num">${brl(l.amort)}</td><td class="num">${brl(l.saldo)}</td></tr>`).join('')}</tbody></table></div>
    <p class="muted">Mostra as 12 primeiras parcelas e a última. SAC: amortização fixa e parcelas que caem; PRICE: parcelas iguais.</p></section>
  <section class="card" data-calc="co"><h2>Consórcio: esperar o sorteio ou dar lance</h2><div class="calc-grid">${campoCalc('co','carta','Carta de crédito (R$)',c('carta'))}${campoCalc('co','adm','Taxa de administração (%)',c('adm'))}${campoCalc('co','n','Prazo (meses)',c('n'))}${campoCalc('co','part','Participantes no grupo',c('part'))}${campoCalc('co','cont','Contemplações por mês',c('cont'))}${campoCalc('co','lance','Lance (% da carta)',c('lance'))}${campoCalc('co','cdi','CDI (% ao ano)',c('cdi'))}${campoCalc('co','benef','Quanto ter o bem antes vale por mês (R$)',c('benef'))}</div>${botao('co')}
    <div class="inv-kv"><div><span>Parcela estimada</span><b>${brl(sc.parcela)}</b></div><div><span>Total a pagar</span><b>${brl(sc.total)}</b></div><div><span>Espera média pelo sorteio</span><b>${sc.esperaSorteio} meses</b></div><div><span>Lance</span><b>${brl(sc.lance)}</b></div><div><span>Rendimento perdido do lance nesse tempo</span><b class="neg">${brl(sc.rendaPerdida)}</b></div><div><span>Ganho de ter o bem antes</span><b class="pos">${brl(sc.ganhoAntecipar)}</b></div><div><span>Parcelas que faltariam após o lance</span><b>${sc.restanteComLance}</b></div></div>
    <p class="${sc.ganhoAntecipar>sc.rendaPerdida?'pos':'muted'}">${sc.lance?sc.ganhoAntecipar>sc.rendaPerdida?'Nesta simulação, dar o lance compensa: ter o bem antes vale mais que o rendimento que o dinheiro do lance deixaria de render.':'Nesta simulação, esperar o sorteio compensa: o rendimento do dinheiro do lance supera o ganho de ter o bem antes.':'Informe um lance para comparar.'} A espera média é uma estimativa simples (metade do tempo para todos serem contemplados); lance vencedor depende da disputa no grupo.</p></section>
  <section class="card" data-calc="pv"><h2>Previdência: projeção e dedução do PGBL</h2><div class="calc-grid">${campoCalc('pv','saldo','Saldo atual (R$)',p('saldo'))}${campoCalc('pv','aporte','Aporte mensal (R$)',p('aporte'))}${campoCalc('pv','anos','Anos até o resgate',p('anos'))}${campoCalc('pv','rent','Rentabilidade (% ao ano)',p('rent'))}${campoCalc('pv','adm','Taxa de administração (% ao ano)',p('adm'))}${campoCalc('pv','plano','Plano',[['VGBL','VGBL'],['PGBL','PGBL']],'sel')}${campoCalc('pv','regime','Tabela de IR',[['regressivo','Regressiva'],['progressivo','Progressiva']],'sel')}</div>${botao('pv')}
    <div class="inv-kv"><div><span>Saldo projetado</span><b class="pos">${brl(pj.saldo)}</b></div><div><span>Total aportado</span><b>${brl(pj.aportado)}</b></div><div><span>Rendimento</span><b>${brl(pj.rendimento)}</b></div><div><span>Rentabilidade líquida da taxa</span><b>${fmtPct(pj.rentLiquidaAa)} ao ano</b></div><div><span>IR estimado no resgate total</span><b>${brl(pj.irEstimado)} (${fmtPct(pj.aliquota,1)})</b></div></div>
    <p class="muted">IR: ${p('regime')==='progressivo'?'15% retidos na fonte; o acerto final depende da sua declaração.':'alíquota pelo tempo de acumulação; a projeção usa o tempo total (os aportes mais recentes, na prática, pagam mais).'} ${p('plano')==='PGBL'?'PGBL: imposto sobre o valor todo.':'VGBL: imposto só sobre o rendimento.'}${avisoRegra(p('regime')==='progressivo'?'irPrevProgressivo':'irPrevRegressivo')}</p>
    <h3>Dedução do PGBL na declaração completa</h3><div class="calc-grid">${campoCalc('pv','renda','Renda bruta tributável no ano (R$)',p('renda'))}${campoCalc('pv','aportesAno','Aportes no PGBL no ano (R$)',p('aportesAno'))}${campoCalc('pv','marg','Sua alíquota marginal de IR (%)',p('marg'))}</div>${botao('pv')}
    <div class="inv-kv"><div><span>Limite de dedução (${HC.REGRAS.deducaoPGBL.limitePct}%)</span><b>${brl(dd.limite)}</b></div><div><span>Você deduz</span><b>${brl(dd.deduz)}</b></div><div><span>Ainda dá para aportar</span><b>${brl(dd.falta)}</b></div><div><span>Imposto adiado (estimado)</span><b class="pos">${brl(dd.economia)}</b></div></div>
    <p class="muted">A alíquota marginal é a faixa mais alta da tabela progressiva em que sua renda cai; confira na tabela do ano no site da Receita Federal.${avisoRegra('deducaoPGBL')}</p></section>
  <section class="card" data-calc="cp"><h2>Comparar com CDI e IPCA</h2><div class="calc-grid">${campoCalc('cp','ini','Valor aplicado (R$)',b('ini'))}${campoCalc('cp','atual','Valor atual (R$)',b('atual'))}<label class="fld"><span>Data da aplicação</span><input type="date" data-c="de" value="${esc(b('de'))}"></label><label class="fld"><span>Data do valor atual</span><input type="date" data-c="ate" value="${esc(b('ate'))}"></label>${campoCalc('cp','cdi','CDI (% ao ano)',b('cdi'))}${campoCalc('cp','ipca','IPCA (% ao ano)',b('ipca'))}</div>${botao('cp')}
    ${cp?`<div class="inv-kv"><div><span>Rendeu no período</span><b>${fmtPct(cp.periodo)}</b></div><div><span>Equivale a</span><b>${fmtPct(cp.aa)} ao ano</b></div><div><span>Em relação ao CDI</span><b>${cp.pctCdi!=null?fmtPct(cp.pctCdi,0)+' do CDI':'informe o CDI'}</b></div><div><span>Acima da inflação</span>${cp.acimaIpca!=null?`<b class="${cp.acimaIpca<0?'neg':'pos'}">${fmtPct(cp.acimaIpca)} ao ano</b>`:'<b>informe o IPCA</b>'}</div></div>`:'<p class="err">Informe as duas datas.</p>'}</section>`;
}

/* formulários */
const anexosTexto=l=>(l||[]).map(a=>a.link?`${a.nome||''} | ${a.link}`:a.nome).join('\n');
const lerAnexos=s=>String(s||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean).slice(0,50).map(l=>{const [nome,...r]=l.split('|'),link=r.join('|').trim();return /^https?:\/\//i.test(link)?{nome:nome.trim().slice(0,200),link:link.slice(0,1000)}:/^https?:\/\//i.test(nome.trim())?{nome:'',link:nome.trim().slice(0,1000)}:{nome:l.slice(0,200),link:''}});
const STATUS_DO_GRUPO={fin:['ativo','quitado','cancelado'],cons:['ativo','contemplado','quitado','cancelado'],prev:['ativo','resgatado','cancelado'],inv:['ativo','resgatado','cancelado']};
function formInvTipo(){
  abrirForm({titulo:'O que você quer cadastrar?',valores:{tipo:'financiamento'},botao:'Continuar',
    campos:[{k:'tipo',l:'Tipo',t:'select',o:Object.entries(HI.TIPOS).map(([v,t])=>({v,t}))}],
    salvar(o){setTimeout(()=>formInv(o.tipo),0)}});
}
function valoresInv(inv){
  const v={...inv,anexos:anexosTexto(inv.anexos),lembrete:inv.lembrete==null?'':inv.lembrete};
  if(inv.fin)Object.assign(v,inv.fin,{taxa:pctCampo(inv.fin.taxaMes),unidade:'am',iof:inv.fin.iofEstimado?null:inv.fin.iof});
  if(inv.cons)Object.assign(v,inv.cons,{taxaAdm:pctCampo(inv.cons.taxaAdm),fundoReserva:pctCampo(inv.cons.fundoReserva)});
  if(inv.prev)Object.assign(v,inv.prev,{taxaAdm:pctCampo(inv.prev.taxaAdm),taxaPerf:pctCampo(inv.prev.taxaPerf),primeiraAporte:inv.prev.primeira});
  if(inv.apl)Object.assign(v,inv.apl,{taxa:pctCampo(inv.apl.taxa)});
  if(inv.tipo==='cripto'){const k=inv.cripto||{},pop=MOEDAS.some(m=>m[0]===k.id);Object.assign(v,{moeda:k.id?(pop?k.id:'outra'):'bitcoin',outraMoeda:pop?'':(k.nomeMoeda||k.id||''),qtd:k.qtd!=null?String(HI.arredQtd(k.qtd)).replace('.',','):''})}
  return v;
}
function camposInv(g,editando,tipo){
  const contas=op(S.contas,'Nenhuma: não lançar nas contas');
  const ini=[{k:'nome',l:'Nome',req:true},{k:'instituicao',l:g==='cons'?'Administradora':g==='prev'?'Seguradora ou banco':g==='fin'?'Banco ou financeira':'Instituição ou corretora'}];
  const fim=[{k:'contaId',l:g==='fin'||g==='cons'?'Conta de onde saem as parcelas':'Conta ligada (de onde sai e para onde volta o dinheiro)',t:'select',o:contas}]
    .concat(g==='inv'?[]:[{k:'lembrete',l:'Avisar quantos dias antes do vencimento',t:'int',dica:`Vazio: ${S.cfg.antec} dias, como em Ajustes`}])
    .concat(editando?[{k:'status',l:'Situação',t:'select',o:STATUS_DO_GRUPO[g].map(s=>({v:s,t:HI.STATUS[s]}))}]:[])
    .concat([{k:'notas',l:'Observações',t:'area'},{k:'anexos',l:'Anexos: um por linha, no formato "nome | link"',t:'area',dica:'Ex.: Contrato | https://drive.google.com/... (o arquivo fica onde você guardou; aqui só o link)'}]);
  if(g==='fin')return ini.concat([{k:'inicio',l:'Data do contrato',t:'date',req:true},{k:'principal',l:'Valor financiado (R$)',t:'money'},{k:'taxa',l:'Taxa de juros (%)',t:'pct',req:true},{k:'unidade',l:'A taxa informada é',t:'select',o:[{v:'am',t:'ao mês'},{v:'aa',t:'ao ano'}]},
    {k:'sistema',l:'Sistema de amortização',t:'select',o:[{v:'PRICE',t:'PRICE: parcelas iguais'},{v:'SAC',t:'SAC: parcelas que diminuem'}]},{k:'n',l:'Número de parcelas',t:'int',req:true},{k:'primeira',l:'Vencimento da 1ª parcela',t:'date',req:true},
    {k:'pagasAntes',l:'Parcelas já pagas antes de cadastrar aqui',t:'int',dica:'Essas não viram lançamento'},{k:'imovel',l:'Crédito habitacional (sem IOF)',t:'check'},{k:'iof',l:'IOF cobrado (R$)',t:'money',req:false,dica:'Vazio: estimar pela regra do Decreto 6.306/2007'},
    {k:'tarifas',l:'Tarifas e custos na contratação (R$)',t:'money',req:false},{k:'seguroMensal',l:'Seguro mensal cobrado à parte (R$)',t:'money',req:false}],fim);
  if(g==='cons')return ini.concat([{k:'grupo',l:'Grupo'},{k:'cota',l:'Cota'},{k:'inicio',l:'Data da adesão',t:'date',req:true},{k:'carta',l:'Valor da carta de crédito (R$)',t:'money'},{k:'taxaAdm',l:'Taxa de administração no prazo todo (%)',t:'pct',req:true},
    {k:'fundoReserva',l:'Fundo de reserva (%)',t:'pct'},{k:'seguroMensal',l:'Seguro mensal (R$)',t:'money',req:false},{k:'n',l:'Prazo (meses)',t:'int',req:true},{k:'primeira',l:'Vencimento da 1ª parcela',t:'date',req:true},
    {k:'pagasAntes',l:'Parcelas já pagas antes de cadastrar aqui',t:'int'},{k:'parcelaManual',l:'Parcela atual, se for diferente do cálculo (R$)',t:'money',req:false,dica:'Use quando houver reajuste. Vazio: carta × (1 + taxas) ÷ prazo'}],fim);
  if(g==='prev')return ini.concat([{k:'plano',l:'Plano',t:'select',o:[{v:'PGBL',t:'PGBL: deduz no IR, imposto sobre o valor todo'},{v:'VGBL',t:'VGBL: imposto só sobre o rendimento'}]},{k:'regime',l:'Tabela de IR',t:'select',o:[{v:'regressivo',t:'Regressiva (35% a 10% pelo tempo)'},{v:'progressivo',t:'Progressiva (15% retidos, ajuste na declaração)'}]},
    {k:'inicio',l:'Início do plano',t:'date',req:true},{k:'valorInicial',l:'Saldo já acumulado (R$)',t:'money',req:false,dica:'Conta como aporte na data de início'},{k:'taxaAdm',l:'Taxa de administração (% ao ano)',t:'pct'},{k:'taxaPerf',l:'Taxa de performance (%)',t:'pct'},
    {k:'aporteMensal',l:'Aporte mensal programado (R$)',t:'money',req:false},{k:'primeiraAporte',l:'Data do próximo aporte mensal',t:'date'},{k:'fim',l:'Aportar até (opcional)',t:'date'}],fim);
  if(tipo==='cripto')return [{k:'moeda',l:'Moeda',t:'select',o:MOEDAS.map(([v,s,n])=>({v,t:`${n} (${s})`})).concat([{v:'outra',t:'Outra moeda…'}])},
    {k:'outraMoeda',l:'Outra moeda: nome ou símbolo',dica:'Só se escolheu "Outra moeda". Ex.: Render, ARB, Bonk'},
    {k:'qtd',l:'Quantidade que você tem',t:'pct',req:true,dica:'Ex.: 0,0523 (use vírgula para as casas decimais)'},
    {k:'nome',l:'Nome (opcional)',dica:'Vazio: o nome da moeda'},{k:'instituicao',l:'Corretora ou carteira',dica:'Ex.: Binance, Mercado Bitcoin, carteira própria'},
    {k:'inicio',l:'Data da compra',t:'date',req:true},{k:'valorInicial',l:'Quanto você pagou no total (R$)',t:'money',req:false,dica:'Opcional. Serve para mostrar quanto você ganhou ou perdeu'},
    ...(editando?[]:[{k:'debitar',l:'Tirar este valor da conta ligada agora',t:'check'}]),
    {k:'contaId',l:'Conta ligada (de onde sai e para onde volta o dinheiro)',t:'select',o:contas}]
    .concat(editando?[{k:'status',l:'Situação',t:'select',o:STATUS_DO_GRUPO.inv.map(s=>({v:s,t:HI.STATUS[s]}))}]:[]).concat([{k:'notas',l:'Observações',t:'area'}]);
  return [{k:'tipo',l:'Tipo',t:'select',o:Object.keys(HI.TIPOS).filter(k=>HI.grupo(k)==='inv'&&k!=='cripto').map(k=>({v:k,t:HI.TIPOS[k]}))}].concat(ini,[{k:'inicio',l:'Data da aplicação',t:'date',req:true},{k:'valorInicial',l:'Valor aplicado (R$)',t:'money',req:!editando},
    ...(editando?[]:[{k:'debitar',l:'Tirar este valor da conta ligada agora (lança o aporte)',t:'check'}]),
    {k:'indexador',l:'Rentabilidade',t:'select',o:[{v:'',t:'Variável (ações, FII, cripto) ou não sei'},{v:'pre',t:'Prefixada (% ao ano)'},{v:'pos',t:'Pós-fixada (% do CDI)'},{v:'ipca',t:'IPCA + taxa ao ano'}]},{k:'taxa',l:'Taxa (%)',t:'pct',dica:'Ex.: 110 para 110% do CDI; 6,2 para IPCA + 6,2%'},
    {k:'vencimento',l:'Vencimento',t:'date'},{k:'liquidez',l:'Liquidez',t:'select',o:[{v:'diaria',t:'Diária'},{v:'vencimento',t:'Só no vencimento'},{v:'d30',t:'D+30'},{v:'outra',t:'Outra'}]}],fim);
}
function montarInv(g,tipo,o,base){
  const x=base?JSON.parse(JSON.stringify(base)):{id:uid(),tipo,status:'ativo',valores:[],resgates:[],criado:new Date().toISOString()};
  const int=s=>{const n=parseInt(s);return isNaN(n)?0:n};
  Object.assign(x,{nome:o.nome,instituicao:o.instituicao||'',inicio:o.inicio,fim:o.fim||'',contaId:o.contaId||'',notas:(o.notas||'').slice(0,2000),anexos:lerAnexos(o.anexos),
    lembrete:o.lembrete===''||o.lembrete==null?null:Math.max(0,Math.min(60,int(o.lembrete)))});
  if(o.status)x.status=o.status;
  if(g==='fin'){const t=lerPct(o.taxa),am=o.unidade==='aa'?HC.mensalDeAnual(t):t;
    x.fin={extras:[],...(x.fin||{}),principal:o.principal,taxaMes:+am.toFixed(6),taxaAno:+HC.anualDeMensal(am).toFixed(4),sistema:o.sistema==='SAC'?'SAC':'PRICE',n:int(o.n),primeira:o.primeira,pagasAntes:int(o.pagasAntes),imovel:!!o.imovel,tarifas:o.tarifas||0,seguroMensal:o.seguroMensal||0};
    x.fin.iofEstimado=!x.fin.imovel&&!(o.iof>0);
    if(x.fin.imovel)x.fin.iof=0;else if(o.iof>0)x.fin.iof=o.iof;
    else{const l=HC.tabelaFinanciamento(x.fin),cr={primeira:x.fin.primeira||x.inicio};x.fin.iof=x.fin.primeira&&x.inicio?HC.iofCredito(x.fin.principal,l,x.inicio,l.map(r=>HI.dataParcela(cr,r.n))):0}}
  if(g==='cons')x.cons={lances:[],contemplacao:null,credito:'aguardando',...(x.cons||{}),carta:o.carta,taxaAdm:lerPct(o.taxaAdm),fundoReserva:lerPct(o.fundoReserva),seguroMensal:o.seguroMensal||0,n:int(o.n),primeira:o.primeira,pagasAntes:int(o.pagasAntes),parcelaManual:o.parcelaManual||0,grupo:(o.grupo||'').slice(0,40),cota:(o.cota||'').slice(0,40)};
  if(g==='prev'){x.prev={...(x.prev||{}),plano:o.plano,regime:o.regime,taxaAdm:lerPct(o.taxaAdm),taxaPerf:lerPct(o.taxaPerf),aporteMensal:o.aporteMensal||0,primeira:o.primeiraAporte||''};x.valorInicial=o.valorInicial||0}
  if(tipo==='cripto'){
    const m=MOEDAS.find(z=>z[0]===o.moeda),achada=o.moeda==='outra'?o.achada:null,k=x.cripto||{};
    x.tipo='cripto';x.cripto={...k,id:m?m[0]:achada?achada.id:k.id||'',simbolo:m?m[1]:achada?achada.simbolo:k.simbolo||'',nomeMoeda:m?m[2]:achada?achada.nome:k.nomeMoeda||'',qtd:HI.arredQtd(lerPct(o.qtd))};
    if(!x.nome)x.nome=x.cripto.nomeMoeda||x.cripto.simbolo||'Cripto';
    x.apl={indexador:'',taxa:0,vencimento:'',liquidez:'diaria'};x.anexos=base&&base.anexos||[];
    if(o.valorInicial!=null)x.valorInicial=o.debitar?0:(o.valorInicial||0);
    return x;
  }
  if(g==='inv'){x.tipo=o.tipo||x.tipo;x.apl={...(x.apl||{}),indexador:o.indexador||'',taxa:lerPct(o.taxa),vencimento:o.vencimento||'',liquidez:o.liquidez||''};if(o.valorInicial!=null)x.valorInicial=o.debitar?0:(o.valorInicial||0)}
  return x;
}
function formInv(tipo,inv){
  const g=HI.grupo(tipo),editando=!!inv,nomes={fin:'financiamento',cons:'consórcio',prev:'previdência',inv:'investimento'};
  const pad={nome:'',inicio:hoje(),contaId:(S.contas.find(c=>!ehCartao(c))||{}).id||'',lembrete:'',sistema:'PRICE',unidade:'am',primeira:addMeses(hoje(),1),plano:'VGBL',regime:'regressivo',indexador:'pos',liquidez:'diaria',tipo,primeiraAporte:addMeses(hoje(),1),debitar:true};
  abrirForm({titulo:tipo==='cripto'?(editando?'Editar cripto':'Nova cripto'):(editando?'Editar ':g==='prev'?'Nova ':'Novo ')+nomes[g],valores:editando?valoresInv(inv):{...pad,moeda:'bitcoin',debitar:tipo!=='cripto'},campos:camposInv(g,editando,tipo),
    salvar(o){
      if(tipo==='cripto'){
        if(!(lerPct(o.qtd)>0)&&!editando)return 'Informe a quantidade de moedas que você tem.';
        if(o.moeda==='outra'){const r=acharOutraMoeda(o.outraMoeda,inv);if(typeof r==='string')return r;o.achada=r}
      }
      if(g==='prev'&&o.aporteMensal>0&&!o.primeiraAporte)return 'Informe a data do próximo aporte mensal.';
      if(g==='inv'&&o.debitar&&!o.contaId)return 'Escolha a conta de onde sai o dinheiro, ou desmarque "Tirar este valor da conta".';
      const x=montarInv(g,editando?inv.tipo:tipo,o,inv),erro=HI.validar(x);if(erro)return erro;
      if(x.cripto)setTimeout(()=>atualizarCotacoes(true),0);
      if(editando){Object.assign(inv,x);mudarInv(inv,'editou','')}
      else{(S.inv||(S.inv=[])).push(x);mudarInv(x,'criou',HI.TIPOS[x.tipo],()=>{if(g==='inv'&&o.debitar&&o.valorInicial>0)HI.aporte(S,x,{valor:o.valorInicial,data:x.inicio,contaId:x.contaId})});
        U.invVer=x.id;U.invAba=abaDoTipo(x.tipo)}
    }});
}
// Movimentos: cada formulário cria lançamentos de verdade pela camada HInv.
const contasOp=()=>op(S.contas.filter(c=>!ehCartao(c)),'Sem conta');
function formMovInv(inv,cfg){
  abrirForm({titulo:cfg.titulo,botao:cfg.botao,valores:{data:hoje(),contaId:inv.contaId||'',...(cfg.valores||{})},campos:cfg.campos,salvar:cfg.salvar});
  if(cfg.nota){const e=$('#f-err');e.style.color='var(--muted)';e.textContent=cfg.nota}
}
function formAntecipar(inv){
  const dev=HI.saldoDevedor(S,inv);
  formMovInv(inv,{titulo:'Antecipar parcelas',botao:'Antecipar',nota:`Saldo devedor hoje: ${brl(dev)}. O valor sai da conta como despesa e abate o saldo devedor.`,valores:{modo:'prazo'},
    campos:[{k:'valor',l:'Valor a antecipar (R$)',t:'money'},{k:'modo',l:'Com a antecipação, reduzir',t:'select',o:[{v:'prazo',t:'O prazo (mantém a parcela, termina antes)'},{v:'parcela',t:'O valor das parcelas (mantém o prazo)'}]},{k:'data',l:'Data',t:'date',req:true},{k:'contaId',l:'Conta',t:'select',o:contasOp()}],
    salvar(o){if(o.valor>dev)return `O saldo devedor é ${brl(dev)}. Para quitar, antecipe no máximo esse valor.`;
      mudarInv(inv,'antecipou',`${brl(o.valor)}, ${o.modo==='parcela'?'reduzindo a parcela':'reduzindo o prazo'}`,()=>{HI.antecipar(S,inv,o,garantirCat('Financiamentos','desp'))})}});
}
function formLance(inv){
  const dev=HI.saldoDevedor(S,inv);
  formMovInv(inv,{titulo:'Registrar lance',botao:'Registrar',nota:`Falta pagar: ${brl(dev)}. O lance abate esse saldo.`,valores:{modo:'prazo',venceu:true,creditar:false},
    campos:[{k:'valor',l:'Valor do lance (R$)',t:'money'},{k:'embutido',l:'Lance embutido (sai da própria carta, não da conta)',t:'check'},{k:'modo',l:'O lance reduz',t:'select',o:[{v:'prazo',t:'O prazo (tira parcelas do fim)'},{v:'parcela',t:'O valor das parcelas que faltam'}]},
      {k:'data',l:'Data',t:'date',req:true},{k:'contaId',l:'Conta (lance com dinheiro)',t:'select',o:contasOp()},{k:'venceu',l:'Lance vencedor: registrar a contemplação',t:'check'},{k:'creditar',l:'Creditar o valor da carta na conta',t:'check'}],
    salvar(o){if(o.valor>dev)return `Falta pagar ${brl(dev)}. O lance não pode passar disso.`;
      mudarInv(inv,'lance',`${brl(o.valor)}${o.embutido?' embutido':''}`,()=>{HI.lance(S,inv,o,garantirCat('Consórcios','desp'));if(o.venceu&&!inv.cons.contemplacao)HI.contemplar(S,inv,{data:o.data,tipo:'lance',creditar:o.creditar,contaId:o.contaId})})}});
}
function formContemplar(inv){
  formMovInv(inv,{titulo:'Registrar contemplação',botao:'Registrar',nota:`Crédito líquido: ${brl(HI.cronograma(inv).creditoLiquido)}. As parcelas continuam até o fim do prazo.`,valores:{tipo:'sorteio',creditar:false},
    campos:[{k:'tipo',l:'Contemplado por',t:'select',o:[{v:'sorteio',t:'Sorteio'},{v:'lance',t:'Lance'}]},{k:'data',l:'Data',t:'date',req:true},{k:'creditar',l:'Creditar o valor da carta na conta (entra como transferência, não como receita)',t:'check'},{k:'contaId',l:'Conta',t:'select',o:contasOp()}],
    salvar(o){if(o.creditar&&!o.contaId)return 'Escolha a conta que recebe o crédito.';mudarInv(inv,'contemplou',o.tipo==='lance'?'por lance':'por sorteio',()=>{HI.contemplar(S,inv,o)})}});
}
function formAporteInv(inv){
  if(inv.cripto){
    formMovInv(inv,{titulo:'Comprei mais '+simboloDe(inv),botao:'Salvar',nota:'A quantidade entra no que você tem. Se escolher uma conta, o valor sai dela como transferência (não conta como gasto).',
      campos:[{k:'qtd',l:`Quantidade comprada (${simboloDe(inv)})`,t:'pct',req:true},{k:'valor',l:'Quanto pagou (R$)',t:'money'},{k:'data',l:'Data',t:'date',req:true},{k:'contaId',l:'Sai de qual conta',t:'select',o:contasOp()}],
      salvar(o){const q=lerPct(o.qtd);if(!(q>0))return 'Informe a quantidade comprada.';
        mudarInv(inv,'aporte',`${qtdBR(q)} ${simboloDe(inv)} por ${brl(o.valor)}`,()=>{HI.aporte(S,inv,{...o,qtd:q})})}});
    return;
  }
  formMovInv(inv,{titulo:'Aportar em '+inv.nome,botao:'Aportar',nota:'O valor sai da conta como transferência: não conta como gasto.',
    campos:[{k:'valor',l:'Valor (R$)',t:'money'},{k:'data',l:'Data',t:'date',req:true},{k:'contaId',l:'Sai de qual conta',t:'select',o:contasOp()}],
    salvar(o){if(!o.contaId)return 'Escolha a conta de onde sai o dinheiro.';mudarInv(inv,'aporte',brl(o.valor),()=>{HI.aporte(S,inv,o)})}});
}
// "Outra moeda": procura pelo nome ou símbolo no servidor. Enquanto procura, o formulário fica aberto com o aviso;
// quando acha, mostra qual é e pede para clicar em Salvar de novo (assim você confere antes).
const BUSCA_MOEDA={};
function acharOutraMoeda(texto,inv){
  const t=String(texto||'').trim();
  if(!t)return inv&&inv.cripto&&inv.cripto.id&&!MOEDAS.some(m=>m[0]===inv.cripto.id)?{id:inv.cripto.id,simbolo:inv.cripto.simbolo,nome:inv.cripto.nomeMoeda}:'Escreva o nome ou o símbolo da moeda.';
  if(inv&&inv.cripto&&[inv.cripto.nomeMoeda,inv.cripto.id,inv.cripto.simbolo].some(x=>x&&x.toLowerCase()===t.toLowerCase()))return {id:inv.cripto.id,simbolo:inv.cripto.simbolo,nome:inv.cripto.nomeMoeda};
  const chave=t.toLowerCase(),b=BUSCA_MOEDA[chave];
  if(b&&b.moeda&&b.confirmada)return b.moeda;
  if(b&&b.moeda){b.confirmada=true;return `Encontrei: ${b.moeda.nome} (${b.moeda.simbolo}). Clique em Salvar de novo para confirmar.`}
  if(b&&b.buscando)return 'Procurando a moeda…';
  BUSCA_MOEDA[chave]={buscando:true};
  api('GET','cripto/busca?q='+encodeURIComponent(t)).then(r=>{
    const l=r.ok&&r.json.moedas||[],e=$('#f-err'),m=l.find(x=>x.simbolo.toLowerCase()===chave||x.nome.toLowerCase()===chave||x.id===chave)||l[0];
    if(m){BUSCA_MOEDA[chave]={moeda:m,confirmada:true};if(e)e.textContent=`Encontrei: ${m.nome} (${m.simbolo}). Clique em Salvar para confirmar.`}
    else{delete BUSCA_MOEDA[chave];if(e)e.textContent=r.ok&&!r.json.erro?`Não achei nenhuma moeda chamada "${t}". Confira o nome ou o símbolo.`:erroApi(r,r.json.erro||'Não consegui procurar agora. Tente de novo.')}
  });
  return 'Procurando a moeda…';
}
function formValorInv(inv){
  formMovInv(inv,{titulo:'Atualizar valor',botao:'Salvar',nota:'Informe o saldo do extrato da instituição. Aportes e resgates depois desta data entram por cima.',
    campos:[{k:'valor',l:'Valor na data (R$)',t:'money'},{k:'data',l:'Data do extrato',t:'date',req:true}],
    salvar(o){if(o.data>hoje())return 'A data não pode ser no futuro.';mudarInv(inv,'valor',`${brl(o.valor)} em ${fmtData(o.data)}`,()=>{(inv.valores||(inv.valores=[])).push({id:uid(),data:o.data,valor:o.valor})})}});
}
function formResgateInv(inv){
  const h=hoje(),atual=HI.valorAtual(S,inv,h,idxInv()),manual=HI.SEM_IR_AUTO.has(inv.tipo);let previa='';
  formMovInv(inv,{titulo:(inv.cripto?'Vender ':'Resgatar de ')+(inv.cripto?simboloDe(inv):inv.nome),botao:'Ver o imposto',valores:{valor:atual},nota:`Valor atual: ${brl(atual)}.${inv.cripto?` A quantidade de ${simboloDe(inv)} diminui na mesma proporção do valor vendido.`:''} Antes de confirmar, o Hibraw mostra o IR estimado.`,
    campos:[{k:'valor',l:inv.cripto?'Valor da venda (R$)':'Valor bruto a resgatar (R$)',t:'money'},{k:'data',l:'Data',t:'date',req:true},{k:'contaId',l:'Volta para qual conta',t:'select',o:contasOp()}].concat(manual?[{k:'ir',l:'Imposto pago neste resgate (R$)',t:'money',req:false,dica:'Ações, FII e cripto: o Hibraw não calcula; informe se houver'}]:[]),
    salvar(o){
      if(!o.contaId)return 'Escolha a conta que recebe o dinheiro.';if(o.valor>atual)return `O valor atual é ${brl(atual)}.`;
      const chave=JSON.stringify(o);
      if(previa!==chave){previa=chave;const r=HI.simularResgate(S,inv,o.valor,o.data,idxInv(),o.ir);$('#f-err').style.color='var(--ink)';
        const b=document.querySelector('#form .sheet-foot .btn.pri');if(b)b.textContent='Confirmar resgate';
        return `Bruto ${brl(r.bruto)} · rendimento ${brl(r.ganho)} · IR estimado ${brl(r.ir)} · líquido ${brl(r.liquido)}. O principal volta como transferência e o rendimento líquido entra como receita em "Rendimentos". Clique em "Confirmar resgate".`}
      mudarInv(inv,'resgate',brl(o.valor),()=>{HI.resgate(S,inv,o,idxInv(),garantirCat('Rendimentos','rec'))})}});
}
function formExcluirInv(inv){
  const c=HI.contarVinculos(S,inv);
  abrirForm({titulo:`Excluir ${inv.nome}?`,botao:'Excluir',perigo:true,valores:{pagos:false},
    campos:c.pagos?[{k:'pagos',l:`Apagar também os ${c.pagos} lançamentos já pagos (${brl(c.valorPago)}). O saldo das contas volta ao que era antes deles.`,t:'check'}]:[],
    salvar(o){const tipo=inv.tipo;mudarInv(inv,'excluiu',o.pagos?'com os lançamentos pagos':'',()=>HI.remover(S,inv,!!o.pagos));U.invVer=null;U.invAba=abaDoTipo(tipo)}});
  $('#f-err').textContent=`${c.pendentes} ${c.pendentes===1?'lançamento pendente sai':'lançamentos pendentes saem'} junto.${c.pagos?' Sem marcar a opção, os pagos ficam no histórico das contas.':''} Não dá para desfazer.`;
}
function formEncerrarInv(inv){
  const c=HI.contarVinculos(S,inv),g=HI.grupo(inv.tipo);
  const botao=g==='inv'?'Marcar como cancelado':g==='prev'?'Cancelar plano':'Cancelar contrato';
  abrirForm({titulo:`Cancelar ${inv.nome}?`,botao,perigo:true,campos:[],salvar(){mudarInv(inv,'cancelou','',()=>{inv.status='cancelado'})}});
  $('#f-err').textContent=(g==='inv'?'Use isto só se a aplicação não aconteceu. Para tirar o dinheiro, use "Resgatar". ':'')+(c.pendentes?`${c.pendentes} ${c.pendentes===1?'lançamento pendente sai':'lançamentos pendentes saem'} da agenda e dos pagamentos. `:'')+'O que já foi pago fica. Dá para reativar depois.';
}
// Lançamento ligado (parcela, aporte, lance...): edita valor, data, conta e se foi pago; o resto se muda no item.
function formTxInv(t){
  const inv=invDe(t.inv),parcela=t.invTipo==='parcela';
  abrirForm({titulo:'Editar '+(parcela?'parcela':'lançamento ligado'),valores:{...t},
    campos:[{k:'valor',l:'Valor (R$)',t:'money'},{k:'data',l:'Data',t:'date',req:true},{k:'contaId',l:'Conta',t:'select',o:op(S.contas,'Sem conta')},{k:'pago',l:t.tipo==='rec'?'Recebido':'Pago',t:'check'}],
    salvar(o){
      if(t.tipo==='desp'&&!t.transf&&idsCartoes().has(o.contaId))o.pago=false;
      const ant=t.data;if(parcela&&!o.pago&&(o.valor!==t.valor||o.data!==t.data))t.ajustado=true;Object.assign(t,o);salvarTx(ant,t.data);
      if(inv){if(HI.atualizarStatus(S,inv))salvar('inv')}},
    excluir:inv?null:()=>{S.tx=S.tx.filter(x=>x!==t);salvarTx(t.data)}});
  const e=$('#f-err');e.style.color='var(--muted)';
  e.innerHTML=inv?`Ligado a <b>${esc(inv.nome)}</b>. Para mudar o cronograma, edite o item em Patrimônio; antecipações, lances e resgates se desfazem na página dele.`:`Ligado a um item que foi excluído${t.invOrfao?' ('+esc(t.invOrfao)+')':''}.`;
}
// Contas e cartões: itens ligados a eles.
function vinculadosConta(c){
  const l=(S.inv||[]).filter(x=>x.contaId===c.id&&!['cancelado','resgatado','quitado'].includes(x.status));if(!l.length)return '';
  return `<div class="inv-ligados"><span class="muted">Ligado a:</span> ${l.map(x=>`<button class="btn sm ghost" data-a="invAbrir" data-id="${esc(x.id)}">${esc(x.nome)}</button>`).join('')}</div>`;
}
function baixarArquivo(nome,texto){
  try{const b=new Blob(['﻿'+texto],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=nome;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}
  catch(e){abrirForm({titulo:'Copie o conteúdo',campos:[],botao:'Fechar',salvar(){}});const ta=document.createElement('textarea');ta.readOnly=true;ta.value=texto;$('#f-err').before(ta);ta.select()}
}
const acharInv=el=>invDe(el.dataset.id);
function importarInv(texto){
  const r=HI.lerCSVItens(texto);
  if(!r.itens.length){abrirForm({titulo:'Nada para importar',campos:[],botao:'Entendi',salvar(){}});$('#f-err').textContent=(r.erros.slice(0,5).join(' ')||'')+' Colunas aceitas: tipo; nome; instituição; início; valor; taxa; indexador (pre, pos, ipca); vencimento.';return}
  abrirForm({titulo:`Importar ${r.itens.length} ${r.itens.length===1?'investimento':'investimentos'}`,botao:'Importar',campos:[],salvar(){
    r.itens.forEach(x=>{(S.inv||(S.inv=[])).push(x);HI.registrar(S,'importou',x,'CSV')});salvar('inv','invlog');U.invAba='inv'}});
  $('#f-err').style.color='var(--ink)';$('#f-err').textContent=`${r.itens.map(x=>x.nome).slice(0,5).join(', ')}${r.itens.length>5?'…':''}. Entram como posições que você já tinha (nenhum dinheiro sai das contas).${r.erros.length?' Ignoradas: '+r.erros.slice(0,3).join(' '):''}`;
}

const ROTAS=[['inicio','Início'],['pagamentos','Pagamentos'],['transacoes','Transações'],['contas','Contas'],['cartoes','Cartões'],['agenda','Agenda'],['tarefas','Tarefas'],['planejamento','Planejamento'],['metas','Metas'],['patrimonio','Patrimônio'],['desempenho','Desempenho'],['categorias','Categorias'],['pessoas','Pessoas'],['ajustes','Ajustes'],['atalhos','Atalhos']];
const rota=()=>{const h=location.hash.slice(1);if(h==='usuarios'&&!ehAdmin()||h==='conta'&&Store.modo!=='servidor')return 'inicio';return V[h]?h:'inicio'};
// Nome no topo: se terminar em W (ex.: HIBRAW), o W vira o mesmo gráfico do logo.
const W_GRAFICO='<svg class="w-grafico" viewBox="0 0 100 70.5" role="img" aria-label="W"><polyline points="8.5,8.5 29,62 50,27 71,62 92,-4" fill="none" stroke="currentColor" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/><circle cx="92" cy="-4" r="11" fill="currentColor"/></svg>';
function marca(nome){
  const el=$('#marca'),n=String(nome);
  if(/w$/i.test(n)&&n.length>1){el.innerHTML=esc(n.slice(0,-1))+W_GRAFICO;el.setAttribute('aria-label',n)}
  else{el.textContent=n;el.removeAttribute('aria-label')}
}
function render(){
  if(document.body.classList.contains('sem-sessao'))return; // na tela de entrada nada desenha o painel por cima
  // O nome no topo é sempre HIBRAW (a marca não muda).
  const r=rota();marca('Hibraw');aplicarPaleta(S.cfg.paleta||'profissional');
  const fechado=document.querySelector('.shell').classList.contains('nav-fechada');
  const movelAberto=document.body.classList.contains('menu-movel');
  // No celular: botão de três tracinhos que abre o menu lateral (no computador fica escondido).
  $('#nav').innerHTML=`<button type="button" class="nav-hamb" data-a="menuMovel" aria-controls="nav" aria-expanded="${movelAberto}" aria-label="${movelAberto?'Fechar o menu':'Abrir o menu'}"><svg class="hamb-abrir" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16 M4 12h16 M4 17h16"/></svg><svg class="hamb-fechar" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12 M18 6L6 18"/></svg></button>`+
    `<button type="button" class="nav-seta" data-a="menu" aria-expanded="${!fechado}" aria-label="${fechado?'Mostrar o menu':'Esconder o menu'}" title="${fechado?'Mostrar o menu':'Esconder o menu'}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`+
    `<button type="button" class="nav-mais" data-a="mais" aria-haspopup="menu" aria-expanded="false" aria-label="Novo lançamento"${fechado?' data-dica="Novo lançamento"':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14 M5 12h14"/></svg><span class="nav-txt">Novo lançamento</span></button>`+
    menuAgrupado(r,fechado);
  $('#main').innerHTML=V[r]();ajustarGraficos();
}
// Menu em grupos: o Início fica sozinho no topo; "Conta" vai para o pé do menu.
const GRUPOS_MENU=[
  {t:'Dia a dia',r:['pagamentos','transacoes','agenda','tarefas']},
  {t:'Seu dinheiro',r:['contas','cartoes','patrimonio']},
  {t:'Planejar',r:['planejamento','metas','desempenho']},
  {t:'Organizar',r:['categorias','pessoas','atalhos']},
  {t:'Conta',r:['conta','ajustes','usuarios'],pe:true}];
function menuAgrupado(r,fechado){
  const vis=new Map(rotasVisiveis());
  const link=id=>{const n=vis.get(id);return n?`<a href="#${id}"${id===r?' aria-current="page"':''}${fechado?` data-dica="${n}"`:''} aria-label="${n}"><svg class="nav-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONES[id]||''}"/></svg><span class="nav-txt">${n}</span></a>`:''};
  const usados=new Set(['inicio',...GRUPOS_MENU.flatMap(g=>g.r)]);
  const sobra=[...vis.keys()].filter(id=>!usados.has(id)); // tela nova que ainda não tem grupo: entra em "Organizar"
  return link('inicio')+GRUPOS_MENU.map((g,i)=>{
    const ids=g.t==='Organizar'?g.r.concat(sobra):g.r,itens=ids.map(link).join('');if(!itens)return '';
    return `<div class="nav-grupo${g.pe?' nav-pe':''}" role="group" aria-labelledby="ng-${i}"><span class="nav-grupo-tit" id="ng-${i}">${g.t}</span>${itens}</div>`}).join('');
}

/* ---------- minha conta e usuários (só no servidor) ---------- */
const ehAdmin=()=>Store.modo==='servidor'&&!!Store.usuario&&Store.usuario.papel==='admin';
const rotasVisiveis=()=>ROTAS.concat(Store.modo==='servidor'?[['conta','Minha conta']]:[]).concat(ehAdmin()?[['usuarios','Usuários']]:[]);
function cabecalhoUsuario(){
  const u=Store.modo==='servidor'&&Store.usuario;$('#usuario').hidden=!u;if(!u)return;
  $('#u-nome').textContent=u.nome;$('#papel').textContent=u.papel==='admin'?'Administrador':u.email;
  $('#u-avatar').textContent=(String(u.nome).trim()[0]||'?').toUpperCase();$('#u-link').setAttribute('aria-label','Minha conta: '+u.nome);
}
const dataHora=d=>d?new Date(d).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'nunca';
V.conta=()=>{const u=Store.usuario||{};return `<div class="head"><h1>Minha conta</h1></div>
  <div class="grid2"><section class="card"><h2>Seu perfil</h2><form id="form-perfil" class="auth-form" novalidate>
    <label class="fld"><span>Nome</span><input id="pf-nome" value="${esc(u.nome||'')}" maxlength="80" autocomplete="name" required></label>
    <label class="fld"><span>E-mail (usado para entrar)</span><input value="${esc(u.email||'')}" readonly aria-readonly="true"></label>
    ${Store.exigeWhatsapp?`<div class="fld"><span>WhatsApp</span><div class="whats-linha"><input value="${esc(fmtWhats(u.whatsapp))}" readonly aria-readonly="true" aria-label="WhatsApp confirmado"><span class="pill ok">Confirmado</span><button type="button" class="btn sm" data-a="trocarWhats">Trocar número</button></div><small>As mensagens que chegarem deste número entram na sua conta. Para trocar, o número novo recebe um código.</small></div>`
    :`<div class="fld"><span>WhatsApp</span><small>${u.whatsappVerificado?`Confirmado: <b>${esc(fmtWhats(u.whatsapp))}</b>. `:''}A confirmação do WhatsApp por código está desligada neste servidor, então não dá para cadastrar ou trocar o número agora. Fale com o administrador.</small></div>`}
    <p class="err" id="pf-err" role="alert"></p><div><button type="submit" class="btn pri" id="pf-btn">Salvar perfil</button></div></form></section>
  <section class="card"><h2>Trocar senha</h2><form id="form-senha" class="auth-form" novalidate>
    <input type="email" autocomplete="username" value="${esc(u.email||'')}" hidden>
    <label class="fld"><span>Senha atual</span><input id="ts-atual" type="password" autocomplete="current-password" required></label>
    <label class="fld"><span>Nova senha</span><input id="ts-nova" type="password" autocomplete="new-password" required aria-describedby="ts-dica"><small id="ts-dica">${DICA_SENHA}</small></label>
    <label class="fld"><span>Repita a nova senha</span><input id="ts-nova2" type="password" autocomplete="new-password" required></label>
    <p class="err" id="ts-err" role="alert"></p><div><button type="submit" class="btn pri" id="ts-btn">Trocar senha</button></div></form></section>
  <section class="card"><h2>Trocar de conta</h2><p class="muted">Você está conectado como <b>${esc(u.nome||'')}</b> (${esc(u.email||'')}). Saia para que outra pessoa entre com a conta dela neste aparelho. Os dados de cada conta ficam separados.</p>
    <div><button type="button" class="btn" data-a="sair">Sair e entrar com outra conta</button></div></section></div>`};
document.addEventListener('submit',e=>{if(e.target.id==='form-perfil')A.salvarPerfil();else if(e.target.id==='form-senha')A.trocarSenha()});

const ACOES_AUD={login:'entrou',logout:'saiu',login_falhou:'errou a senha ao entrar',login_conta_desativada:'tentou entrar com a conta desativada',cadastro:'criou a própria conta',
  primeiro_acesso:'fez o primeiro acesso (administrador)',convite_aceito:'aceitou o convite',senha_redefinida:'definiu nova senha pelo link',senha_trocada:'trocou a senha',
  admin_criou_usuario:'criou a conta de',admin_gerou_link_senha:'gerou um link de senha para',admin_ativou_usuario:'reativou',admin_desativou_usuario:'desativou',admin_mudou_ajuste:'mudou quem pode criar conta'};
function carregarAdm(){
  if(U.admCarregando)return;U.admCarregando=true;
  Promise.all([api('GET','admin/usuarios'),api('GET','admin/auditoria'),api('GET','admin/ajustes')]).then(([u,a,j])=>{
    U.admCarregando=false;
    U.adm=u.ok?{usuarios:u.json.usuarios||[],eventos:a.ok?a.json.eventos||[]:[],cadastroAberto:!!(j.ok&&j.json.cadastroAberto)}:{erro:erroApi(u)};
    if(rota()==='usuarios')render();
  });
}
V.usuarios=()=>{
  const cab=`<div class="head"><h1>Usuários</h1><span class="sp"></span>${U.adm&&!U.adm.erro?'<button class="btn pri" data-a="admNovo">Novo usuário</button>':''}</div>`;
  if(!U.adm){carregarAdm();return cab+'<p class="load">Carregando…</p>'}
  if(U.adm.erro)return cab+`<section class="card"><p class="err" role="alert">${esc(U.adm.erro)}</p><div><button class="btn" data-a="admRecarregar">Tentar de novo</button></div></section>`;
  const eu=Store.usuario.id;
  const linhas=U.adm.usuarios.map(x=>`<li class="row"><div class="what"><b>${esc(x.nome)}${x.id===eu?' <span class="pill">você</span>':''}</b><span>${esc(x.email)} · último acesso: ${dataHora(x.ultimoAcesso)}</span></div>
    <div class="acts"><span class="pill${x.papel==='admin'?' ok':''}">${x.papel==='admin'?'Administrador':'Usuário'}</span>${!x.ativo?'<span class="pill bad">Desativado</span>':!x.senhaDefinida?'<span class="pill warn">Convite pendente</span>':''}
    ${x.ativo?`<button class="btn sm ghost" data-a="admLink" data-id="${esc(x.id)}">${x.senhaDefinida?'Link de nova senha':'Novo convite'}</button>`:''}
    ${x.id!==eu?`<button class="btn sm${x.ativo?' danger':''}" data-a="admAtivo" data-id="${esc(x.id)}" data-ativo="${x.ativo?'0':'1'}"${x.ativo?' data-duplo="1"':''}>${x.ativo?'Desativar':'Reativar'}</button>`:''}</div></li>`);
  const evs=U.adm.eventos.slice(0,60).map(e=>`<li class="row"><div class="what"><b>${esc(e.ator||'Alguém')} ${esc(ACOES_AUD[e.acao]||e.acao)}${e.alvo&&e.acao.startsWith('admin_')?' '+esc(e.alvo):''}</b><span>${dataHora(e.quando)}${e.acao==='admin_mudou_ajuste'&&e.detalhe?' · '+(e.detalhe.cadastroAberto?'cadastro aberto':'só o administrador cria contas'):''}</span></div></li>`);
  return cab+`<div class="banner"><div>Aqui você gerencia quem usa o Hibraw. Como administrador, você vê nome, e-mail e acessos, <b>nunca as finanças de outra pessoa</b>.</div></div>
  <section class="card"><h2>Contas</h2>${lista(linhas,'Nenhuma conta ainda.')}
    <p class="muted" style="margin:0">Sem envio de e-mail: ao criar uma conta ou pedir nova senha, o Hibraw mostra um link uma única vez. Envie para a pessoa por um canal de confiança.</p></section>
  <div class="grid2"><section class="card"><h2>Quem pode criar conta</h2>
    <label class="chk"><input type="checkbox" id="adm-cadastro"${U.adm.cadastroAberto?' checked':''}> Qualquer pessoa pode criar a própria conta na tela de entrada</label>
    <p class="muted" style="margin:0">Desligado (recomendado): só o administrador cria contas, por convite.</p></section>
  <section class="card"><h2>Registro de atividades</h2><div class="aud">${lista(evs,'Nada registrado ainda.')}</div></section></div>`;
};
document.addEventListener('change',async e=>{
  if(e.target.id!=='adm-cadastro')return;const el=e.target;el.disabled=true;
  const r=await api('PUT','admin/ajustes',{cadastroAberto:el.checked});el.disabled=false;
  if(!r.ok){el.checked=!el.checked;avisar('Não foi possível mudar',erroApi(r));return}
  U.adm=null;render();
});
function avisar(titulo,texto){abrirForm({titulo,campos:[],botao:'Entendi',salvar(){}});const e=$('#f-err');e.style.color='var(--ink)';e.textContent=texto}
function mostrarLink(d,nome){
  const convite=d.tipo!=='redefinir';
  abrirForm({titulo:convite?'Convite pronto':'Link de nova senha pronto',campos:[],botao:'Já enviei',salvar(){}});
  $('#f-err').insertAdjacentHTML('beforebegin',`<p>Envie este link para <b>${esc(nome)}</b> por um canal de confiança (pessoalmente ou por mensagem). Ele vale ${esc(d.horas)} horas e só funciona uma vez.</p>
    <p><b>Ele não aparece de novo.</b> Se perder, gere outro: o anterior deixa de valer.</p>
    <div class="link-box"><input id="lk-copiar" readonly value="${esc(d.link)}" aria-label="Link para ${esc(nome)}"><button type="button" class="btn" data-a="copiarLink">Copiar</button></div>`);
  $('#lk-copiar').select();
}
// Trocar o WhatsApp em Minha conta: o número novo só vale depois do código (o antigo continua até lá).
async function trocaWhatsEnviar(o){
  const numero=String(o.numero||'').replace(/\D/g,'');
  const r=await api('POST','whatsapp/codigo',{numero});
  if(!r.ok){A.trocarWhats(null,o);$('#f-err').textContent=erroApi(r);return}
  trocaWhatsCodigo(numero,'');
}
function trocaWhatsCodigo(numero,erro){
  abrirForm({titulo:'Digite o código',botao:'Confirmar',campos:[{k:'codigo',l:'Código de verificação',req:true}],
    aoAbrir(){const i=$('#f-codigo');i.setAttribute('inputmode','numeric');i.setAttribute('autocomplete','one-time-code');i.maxLength=6;
      $('#f-err').insertAdjacentHTML('beforebegin',`<p class="muted">Mandamos um código de 6 números para <b>${esc(fmtWhats(numero))}</b> no WhatsApp. Ele vale 10 minutos.</p>`);if(erro)$('#f-err').textContent=erro},
    salvar(o){const c=o.codigo.replace(/\D/g,'');if(c.length!==6)return 'O código tem 6 números.';trocaWhatsConfirmar(numero,c)}});
}
async function trocaWhatsConfirmar(numero,codigo){
  const r=await api('POST','whatsapp/confirmar',{codigo});
  if(!r.ok){trocaWhatsCodigo(numero,erroApi(r));return}
  Store.usuario=r.json.usuario;cabecalhoUsuario();render();
  avisar('WhatsApp confirmado','Pronto: as mensagens de '+fmtWhats(numero)+' agora entram na sua conta.');
}
async function admCriar(o){
  const r=await api('POST','admin/usuarios',{nome:o.nome,email:o.email,papel:o.papel});
  if(!r.ok){A.admNovo(null,o);$('#f-err').textContent=erroApi(r);return}
  U.adm=null;render();mostrarLink({...r.json,tipo:'convite'},o.nome);
}

/* ---------- formulário genérico ---------- */
let F=null;
function abrirForm(cfg){
  F=cfg;const v=cfg.valores||{};
  const campos=cfg.campos.map(c=>{const id='f-'+c.k,val=v[c.k];let inp;
    if(c.t==='check')return `<label class="chk"><input type="checkbox" id="${id}"${val?' checked':''}> ${esc(c.l)}</label>`;
    if(c.t==='icones'||c.t==='cores')return gradeEscolha(c,id,val);
    if(c.t==='select')inp=`<select id="${id}">${c.o.map(o=>`<option value="${esc(o.v)}"${String(val??'')===String(o.v)?' selected':''}>${esc(o.t)}</option>`).join('')}</select>`;
    else if(c.t==='area')inp=`<textarea id="${id}" rows="4">${esc(val??'')}</textarea>`;
    else if(c.t==='money')inp=`<input id="${id}" inputmode="decimal" placeholder="0,00" value="${val!=null&&val!==''?esc((val/100).toFixed(2).replace('.',',')):''}">`;
    else if(c.t==='pct')inp=`<input id="${id}" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${esc(val??'')}">`; // percentual com vírgula
    else if(c.t==='int')inp=`<input id="${id}" inputmode="numeric" pattern="[0-9]*" autocomplete="off" value="${esc(val??'')}">`;
    else inp=`<input id="${id}" type="${c.t||'text'}" value="${esc(val??'')}">`;
    return `<label class="fld"><span>${esc(c.l)}</span>${inp}${c.dica?`<small>${esc(c.dica)}</small>`:''}</label>`}).join('');
  const m=$('#modal');
  // cfg.corpo / cfg.rodape: formulário com layout próprio (ex.: novo lançamento); os campos seguem com id "f-<chave>".
  m.innerHTML=`<div class="scrim" data-a="fechar"></div><form class="sheet ${cfg.classe||''}" id="form" novalidate>${cfg.corpo!=null?cfg.corpo:`<h2>${esc(cfg.titulo)}</h2>${campos}`}<p class="err" id="f-err" role="alert"></p>
  <div class="sheet-foot">${cfg.excluir?'<button type="button" class="btn danger" data-a="excluirForm" data-duplo="1">Excluir</button>':''}<span class="sp"></span>${cfg.rodape!=null?cfg.rodape:`<button type="button" class="btn ghost" data-a="fechar">Cancelar</button><button class="btn ${cfg.perigo?'danger':'pri'}">${esc(cfg.botao||'Salvar')}</button>`}</div></form>`;
  m.hidden=false;const p=m.querySelector(cfg.foco||'input:not([type=hidden]),select');if(p)p.focus();
  atualizarEscolha();
  if(cfg.aoAbrir)cfg.aoAbrir();
}
function fechar(){$('#modal').hidden=true;$('#modal').innerHTML='';F=null}
document.addEventListener('submit',e=>{
  e.preventDefault();if(!F||e.target.id!=='form')return;const o={};
  const querNova=F._nova;F._nova=false;
  for(const c of F.campos){const el=$('#f-'+c.k);
    if(c.t==='check')o[c.k]=el.checked;
    else if(c.t==='money'){const n=parseMoney(el.value);if(!(n>0)&&c.req!==false){$('#f-err').textContent='Informe um valor maior que zero em "'+c.l+'".';el.focus();return}o[c.k]=isNaN(n)?0:n}
    else{o[c.k]=el.value.trim();if(c.req&&!o[c.k]){$('#f-err').textContent='Preencha "'+c.l+'".';el.focus();return}
      if(c.t==='int'&&o[c.k]&&!/^\d+$/.test(o[c.k])){$('#f-err').textContent='Use só números inteiros em "'+c.l+'".';el.focus();return}
      if(c.t==='pct'&&o[c.k]&&!/^-?\d+([.,]\d+)?%?$/.test(o[c.k])){$('#f-err').textContent='Use um número, como 1,25, em "'+c.l+'".';el.focus();return}}}
  const erro=F.salvar(o);if(erro){$('#f-err').textContent=erro;return}
  const cfg=F,denovo=querNova&&cfg.criarNova;
  fechar();render();
  if(denovo)cfg.criarNova(o); // "Salvar e criar nova"
});
const op=(l,vazioTxt)=>[{v:'',t:vazioTxt}].concat(l.map(x=>({v:x.id,t:x.nome})));
/* Escolha de ícone (desenhos) e de cor (bolinhas) nos formulários: o valor fica num campo escondido "f-<chave>". */
function gradeEscolha(c,id,val){
  val=val||'';const ico=c.t==='icones';
  const bt=(v,titulo,dentro,extra)=>`<button type="button" class="esc-op${extra||''}" role="radio" aria-checked="${val===v}" data-v="${esc(v)}" title="${esc(titulo)}" aria-label="${esc(titulo)}">${dentro}</button>`;
  const ops=ico?bt('','Automático (pelo nome)',`${svgIco(ICONES_CAT.outros[1])}<small>Auto</small>`,' auto')+Object.entries(ICONES_CAT).map(([k,x])=>bt(k,x[0],svgIco(x[1]))).join('')
    :bt('','Automática (paleta dos gráficos)','<i class="cor-auto"></i>')+CORES_CAT.map(([h,n])=>bt(h,n,`<i style="background:${h}"></i>`)).join('');
  return `<div class="fld"><span>${esc(c.l)}</span><input type="hidden" id="${id}" value="${esc(val)}"><div class="esc-grade ${ico?'icos':'cores'}" role="radiogroup" aria-label="${esc(c.l)}" data-campo="${id}">${ops}</div>${c.dica?`<small>${esc(c.dica)}</small>`:''}</div>`;
}
// Mostra no botão "Auto" o ícone que o nome escolheria, e pinta os ícones com a cor escolhida.
function atualizarEscolha(){
  const g=$('.esc-grade.icos');if(!g)return;const nome=$('#f-nome'),cor=$('#f-cor');
  const a=g.querySelector('.auto svg path');if(a&&nome)a.setAttribute('d',ICONES_CAT[icoCat({nome:nome.value})][1]);
  g.style.setProperty('--cc',cor&&cor.value?cor.value:'var(--marca)');
}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.esc-op');if(!b)return;
  const g=b.parentElement;g.querySelectorAll('.esc-op').forEach(x=>x.setAttribute('aria-checked',x===b));$('#'+g.dataset.campo).value=b.dataset.v;atualizarEscolha()});
document.addEventListener('input',e=>{if(e.target.id==='f-nome')atualizarEscolha()});

/* ---------- formulários de cada coisa ---------- */
// Novo lançamento: ícones das linhas e as listas de categoria/conta com ícone.
const ICO_TX={valor:'M5 3h14v18H5z M8 6.5h8v3.5H8z M8.5 14h.01 M12 14h.01 M15.5 14h.01 M8.5 17.5h.01 M12 17.5h.01 M15.5 17.5h.01',
  pago:'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M8 12.5l2.7 2.7L16 9.5',data:ICONES.agenda,desc:'M6 3h9l4 4v14H6z M14 3v5h5 M9 13h7 M9 17h5',
  cat:'M6 3h12v18l-6-4-6 4z',parc:'M3 6h18v12H3z M3 10h18 M7 15h4',repete:'M17 2l4 4-4 4 M3 11V9a3 3 0 0 1 3-3h15 M7 22l-4-4 4-4 M21 13v2a3 3 0 0 1-3 3H3',fim:'M5 21V4 M5 4h12l-2.5 4L17 12H5',conta:ICONES.contas,seta:'M6 9l6 6 6-6'};
function chipPick(k,id){
  if(k==='catId'){const c=S.cats.find(x=>x.id===id);return `<span class="chip-sel">${bolhaCat(c)}<b>${esc(c?nomeCat(c.id):'Sem categoria')}</b></span>`}
  const c=S.contas.find(x=>x.id===id);
  return `<span class="chip-sel">${c?seloBanco(c):`<span class="banco-selo" style="--bc:var(--soft);--bt:var(--muted)">${svgIco(ICONES.contas)}</span>`}<b>${esc(c?c.nome:'Sem conta')}</b></span>`;
}
function opcoesPick(k,tipo){
  const b=(id,html,sub)=>`<button type="button" role="option" class="pick-op${sub?' sub':''}" data-a="txEsc" data-k="${k}" data-id="${esc(id)}">${html}</button>`;
  if(k==='catId')return [b('',chipPick('catId',''))].concat(principais(tipo).flatMap(c=>[b(c.id,`${bolhaCat(c)}<span>${esc(c.nome)}</span>`)].concat(filhas(c.id).map(f=>b(f.id,`${bolhaCat(f)}<span>${esc(f.nome)}</span>`,true))))).join('');
  const contas=(F&&F.contasPick)||S.contas;
  return (F&&F.contasPick&&!F.semConta?[]:[b('',chipPick('contaId',''))]).concat(contas.map(c=>b(c.id,`${seloBanco(c)}<span>${esc(c.nome)}<small>${esc(c.tipo)}</small></span>`))).join('');
}
// Linhas do modelo "Novo lançamento" (ícone à esquerda + conteúdo), usadas também na compra no cartão e na conta recorrente.
const txLinha=(ico,html,cls='')=>`<div class="tx-linha ${cls}"><span class="tx-i">${svgIco(ico)}</span>${html}</div>`;
const txPickLinha=(k,val)=>txLinha(k==='catId'?ICO_TX.cat:ICO_TX.conta,`<input type="hidden" id="f-${k}" value="${esc(val||'')}"><button type="button" class="pick-btn" data-a="txPick" data-k="${k}" aria-haspopup="listbox" aria-expanded="false" aria-label="${k==='catId'?'Categoria':'Conta ou cartão'}">${chipPick(k,val)}<span class="sp"></span>${svgIco(ICO_TX.seta)}</button><div class="pick-lista" id="pl-${k}" role="listbox" hidden></div>`,'pick');
const txDataLinha=(id,val,rotulo)=>txLinha(ICO_TX.data,`${rotulo?`<span class="tx-rot">${esc(rotulo)}</span>`:''}<div class="chips" role="group" aria-label="${esc(rotulo||'Data')}"><button type="button" class="chip" data-a="txData" data-d="0">Hoje</button><button type="button" class="chip" data-a="txData" data-d="-1">Ontem</button><button type="button" class="chip" data-a="txData" data-d="outro">Outros…</button></div><input type="date" id="${id}" value="${esc(val||'')}" aria-label="${esc(rotulo||'Data')}">`);
// Atualiza os botões de categoria/conta e os chips de data do formulário aberto.
function txLinhasAtualizar(){
  ['catId','contaId'].forEach(k=>{const b=document.querySelector(`.pick-btn[data-k="${k}"]`);if(b)b.innerHTML=chipPick(k,$('#f-'+k).value)+'<span class="sp"></span>'+svgIco(ICO_TX.seta)});
  const i=$('#f-data');if(!i)return;const d=i.value,h=hoje(),kd=i.dataset.outro?'outro':d===h?'0':d===addDias(h,-1)?'-1':'outro';
  document.querySelectorAll('[data-a="txData"]').forEach(b=>b.classList.toggle('on',b.dataset.d===kd));
  i.hidden=kd!=='outro';
}
function fecharPicks(){document.querySelectorAll('.pick-lista').forEach(l=>l.hidden=true);document.querySelectorAll('.pick-btn').forEach(b=>b.setAttribute('aria-expanded','false'))}
function txAtualizar(){
  if(F&&F.atualizar)return F.atualizar(); // formulários no mesmo modelo (compra no cartão, conta recorrente)
  if(!$('#f-tipo')||!$('#tx-tit'))return;
  const tipo=$('#f-tipo').value,rec=tipo==='rec',conta=S.contas.find(c=>c.id===$('#f-contaId').value),noCartao=!rec&&conta&&ehCartao(conta);
  $('#tx-tit').textContent=(F&&F.editando?'Editar ':'Nova ')+(rec?'receita':'despesa');
  document.querySelectorAll('[data-a="txTipo"]').forEach(b=>{b.classList.toggle('on',b.dataset.v===tipo);b.setAttribute('aria-pressed',String(b.dataset.v===tipo))});
  $('#f-valor').classList.toggle('rec',rec);
  const pg=$('#f-pago');$('#tx-pago-l').textContent=rec?'Foi recebida':'Foi paga';
  pg.disabled=!!noCartao;if(noCartao)pg.checked=false;$('#tx-pago-d').textContent=noCartao?'Compra no cartão fica na fatura até ela ser paga':'';
  const cat=S.cats.find(c=>c.id===$('#f-catId').value);if(cat&&cat.tipo!==tipo)$('#f-catId').value=''; // categoria tem que ser do mesmo tipo
  txLinhasAtualizar();const d=$('#f-data').value,h=hoje();
  // Compra antiga parcelada: oferece marcar as parcelas das faturas anteriores como pagas.
  // (No cartão isso fica no formulário da compra.)
  const la=$('#tx-antes');if(la){let qtd=0,tot=0;const nc=false;
    if(F&&F.editando){const t=F.tx;qtd=t?parcelasDaCompra(t).filter(x=>!x.pago&&x.data<h).length:0}
    else if(tipo!=='meta'&&d){tot=Math.min(48,Math.max(1,parseInt(($('#f-parc')||{}).value)||1));const dia=dt(d).getDate();if(tot>1)for(let k=0;k<tot;k++)if(addMeses(d,k,dia)<h)qtd++}
    la.hidden=!qtd;$('#tx-antes-l').textContent=tot===1&&!(F&&F.editando)?'Fatura já paga':rec?'Parcelas anteriores já recebidas':'Parcelas anteriores já pagas';
    $('#tx-antes-d').textContent=!qtd?'':F&&F.editando?`Marca ${qtd===1?'1 parcela':qtd+' parcelas'} desta compra ${nc?'de faturas anteriores':'com data passada'} como ${rec?'recebidas':'pagas'}`
      :tot===1?'A fatura desta compra já venceu':`${qtd} de ${tot} parcelas ${nc?'caem em faturas anteriores à atual':'têm data que já passou'}`}
}
document.addEventListener('change',e=>{if(e.target.id!=='f-data'||!(F&&F.atualizar)&&!$('#tx-tit'))return;const p=$('#f-pago');if(p&&e.target.value>hoje()&&!p.disabled)p.checked=false;txAtualizar()}); // data futura = ainda vai pagar
document.addEventListener('click',e=>{if(!e.target.closest('.pick'))fecharPicks()});
document.addEventListener('input',e=>{if(e.target.id==='f-parc'&&(F&&F.atualizar||$('#tx-tit')))txAtualizar()});
function formTx(t,padrao,titulo){
  if(t&&t.inv)return formTxInv(t); // parcela, aporte, lance... ligado a Patrimônio
  if(t&&t.meta)return formGuardar(t.meta,t.tipo,t); // dinheiro guardado ou resgatado de uma meta
  if(t&&t.fatura)return formPagamentoFatura(t); // pagamento de fatura
  if(t&&t.transf)return formTransf(t); // transferência tem formulário próprio
  const cc=cartaoDe(t);if(cc){const x=compraDaParcela(cc,t);if(x)return formCartao(null,null,x)} // compra no cartão: edita a compra inteira
  const novo=!t,v=t?{...t}:{tipo:'desp',data:hoje(),pago:true,parc:1,catId:'',contaId:'',pessoaId:'',...(padrao||{})};
  const linha=txLinha,pick=k=>txPickLinha(k,v[k]);
  const corpo=`<div class="tx-topo"><h2 id="tx-tit">${novo?'Nova despesa':'Editar despesa'}</h2><div class="seg" role="group" aria-label="Tipo de lançamento"><button type="button" data-a="txTipo" data-v="desp">Despesa</button><button type="button" data-a="txTipo" data-v="rec">Receita</button>${novo?'<button type="button" data-a="txTipo" data-v="meta">Meta</button>':''}</div><span class="sp"></span><button type="button" class="tx-x" data-a="fechar" aria-label="Fechar">×</button></div>
    <input type="hidden" id="f-tipo" value="${esc(v.tipo)}">
    ${linha(ICO_TX.valor,`<span class="tx-rs">R$</span><input id="f-valor" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-label="Valor" value="${v.valor?esc((v.valor/100).toFixed(2).replace('.',',')):''}">`,'tx-valor')}
    ${linha(ICO_TX.pago,`<label class="tx-sw" for="f-pago"><span id="tx-pago-l">Foi paga</span><small id="tx-pago-d"></small></label><span class="sp"></span><input type="checkbox" class="switch" id="f-pago"${v.pago?' checked':''}>`)}
    ${txDataLinha('f-data',v.data)}
    ${linha(ICO_TX.pago,`<label class="tx-sw" for="f-antes"><span id="tx-antes-l">Parcelas anteriores já pagas</span><small id="tx-antes-d"></small></label><span class="sp"></span><input type="checkbox" class="switch" id="f-antes"${novo?' checked':''}>`,'tx-antes" id="tx-antes" hidden data-x="')}
    ${linha(ICO_TX.desc,`<input id="f-desc" placeholder="Descrição" autocomplete="off" aria-label="Descrição" value="${esc(v.desc||'')}">`)}
    ${pick('catId')}${pick('contaId')}
    <details class="tx-mais"${v.pessoaId?' open':''}><summary>Mais detalhes</summary><div class="tx-mais-c">
      <label class="fld"><span>Pessoa</span><select id="f-pessoaId">${op(S.pessoas,'Ninguém').map(o=>`<option value="${esc(o.v)}"${o.v===(v.pessoaId||'')?' selected':''}>${esc(o.t)}</option>`).join('')}</select></label>
      ${novo?`<label class="fld"><span>Número de parcelas mensais</span><input type="number" id="f-parc" min="1" max="48" value="${esc(v.parc||1)}"></label>`:''}</div>
    </details>`;
  abrirForm({titulo:'',classe:'tx-form',corpo,editando:!novo,tx:t,foco:'#f-valor',aoAbrir:()=>{if(![hoje(),addDias(hoje(),-1)].includes(v.data))$('#f-data').dataset.outro='1';txAtualizar()},
    rodape:novo?'<button type="button" class="btn ghost" data-a="salvarNova">Salvar e criar nova</button><button class="btn pri">Salvar</button>':'<button type="button" class="btn ghost" data-a="fechar">Cancelar</button><button class="btn pri">Salvar</button>',
    criarNova:o=>{formTx(null,{tipo:o.tipo,data:o.data,contaId:o.contaId,catId:o.catId,pago:o.pago});const e=$('#f-err');e.style.color='var(--pos)';e.textContent='Salvo! Pode lançar o próximo.'},
    campos:[{k:'tipo'},{k:'valor',l:'Valor',t:'money'},{k:'pago',t:'check'},{k:'data',l:'Data',req:true},{k:'desc',l:'Descrição',req:true},{k:'catId'},{k:'contaId'},{k:'pessoaId'},{k:'antes',t:'check'}].concat(novo?[{k:'parc'}]:[]),
    salvar(o){
      // Despesa no cartão de crédito vira compra no cartão (mesma regra do formulário de compra: o valor é o total).
      const c=o.tipo==='desp'&&S.contas.find(x=>x.id===o.contaId&&ehCartao(x));
      if(c){const n=novo?clampN(parseInt(o.parc)||1,1,48):1;if(!novo){S.tx=S.tx.filter(x=>x!==t);salvarTx(t.data)}
        gravarCompra(c,{desc:o.desc,valor:o.valor,data:o.data,catId:o.catId,parc:n,pagas:parcelasVencidas(c,o.data,n)});return}
      const antes=o.antes;delete o.antes;
      if(novo){const n=Math.min(48,Math.max(1,parseInt(o.parc)||1)),dia=dt(o.data).getDate(),datas=[],grupo=n>1?uid():'';delete o.parc;
        for(let i=0;i<n;i++){const d=addMeses(o.data,i,dia),velha=antes&&n>1&&d<hoje(),x={...o,id:uid(),data:d,desc:n>1?`${o.desc} (${i+1}/${n})`:o.desc,pago:(i===0&&o.pago)||velha};
          if(grupo)x.grupo=grupo;
          S.tx.push(x);datas.push(d)}
        salvarTx(...datas)}
      else{const ant=t.data,datas=[ant];Object.assign(t,o);datas.push(t.data);
        if(antes)parcelasDaCompra(t).forEach(x=>{if(!x.pago&&x.data<hoje()){x.pago=true;datas.push(x.data)}});
        salvarTx(...datas)}
    },
    excluir:novo?null:()=>{S.tx=S.tx.filter(x=>x!==t);salvarTx(t.data)}});
}
/* ---------- botão + : atalhos de lançamento ---------- */
// Transferência: sai de uma conta e entra em outra. Gera dois lançamentos ligados (não contam como gasto nem receita).
function formTransf(t){
  const contas=S.contas.filter(c=>c.tipo!=='Cartão de crédito');
  if(!t&&contas.length<2){abrirForm({titulo:'Precisa de duas contas',campos:[],botao:'Cadastrar conta',salvar(){setTimeout(()=>formConta(),0)}});$('#f-err').style.color='var(--ink)';$('#f-err').textContent='Para transferir, cadastre pelo menos duas contas (corrente, poupança ou dinheiro).';return}
  const par=t?S.tx.filter(x=>x.transf===t.transf):[],saida=par.find(x=>x.tipo==='desp'),entrada=par.find(x=>x.tipo==='rec');
  const ops=contas.map(c=>({v:c.id,t:c.nome}));
  abrirForm({titulo:t?'Editar transferência':'Transferência entre contas',
    valores:t?{de:saida&&saida.contaId,para:entrada&&entrada.contaId,valor:(saida||t).valor,data:(saida||t).data,obs:(saida||t).obs||''}:{de:contas[0].id,para:contas[1].id,data:hoje()},
    campos:[{k:'de',l:'Sai de',t:'select',o:ops},{k:'para',l:'Entra em',t:'select',o:ops},{k:'valor',l:'Valor (R$)',t:'money'},{k:'data',l:'Data',t:'date',req:true},{k:'obs',l:'Observação (opcional)'}],
    salvar(o){
      if(o.de===o.para)return 'Escolha contas diferentes para saída e entrada.';
      const id=t?t.transf:uid(),antes=par.map(x=>x.data);S.tx=S.tx.filter(x=>!(t&&x.transf===t.transf));
      const nomeDe=c=>(S.contas.find(x=>x.id===c)||{}).nome||'conta';
      S.tx.push({id:uid(),transf:id,tipo:'desp',desc:`Transferência para ${nomeDe(o.para)}`,valor:o.valor,data:o.data,contaId:o.de,catId:'',pessoaId:'',pago:true,obs:o.obs},
                {id:uid(),transf:id,tipo:'rec',desc:`Transferência de ${nomeDe(o.de)}`,valor:o.valor,data:o.data,contaId:o.para,catId:'',pessoaId:'',pago:true,obs:o.obs});
      salvarTx(o.data,...antes)},
    excluir:t?()=>{const datas=par.map(x=>x.data);S.tx=S.tx.filter(x=>x.transf!==t.transf);salvarTx(...datas)}:null});
}
function abrirMaisMenu(btn){
  fecharMaisMenu();
  const m=document.createElement('div');m.id='mais-menu';m.setAttribute('role','menu');
  m.innerHTML=[['maisDesp','Despesa','M12 5v14 M5 12h14','var(--neg)'],['maisRec','Receita','M12 19V5 M5 12l7-7 7 7','var(--pos)'],['maisCartao','Despesa no cartão','M3 6h18v12H3z M3 10h18 M7 15h4','var(--c1)'],['maisTransf','Transferência','M4 8h14 M14 4l4 4-4 4 M20 16H6 M10 12l-4 4 4 4','var(--c4)'],['maisMeta','Guardar na meta','M5 21V4 M5 4h12l-2.5 4L17 12H5','var(--c5)']]
    .map(([a,n,d,cor])=>`<button type="button" role="menuitem" data-a="${a}"><span class="mm-ic" style="color:${cor}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></span>${n}</button>`).join('');
  document.body.appendChild(m);
  const r=btn.getBoundingClientRect();
  m.style.left=Math.min(innerWidth-m.offsetWidth-8,r.right+8)+'px';m.style.top=Math.max(8,r.top)+'px';
  btn.setAttribute('aria-expanded','true');m.querySelector('button').focus();
}
function fecharMaisMenu(){const m=$('#mais-menu');if(m)m.remove();const b=document.querySelector('.nav-mais');if(b)b.setAttribute('aria-expanded','false')}
document.addEventListener('click',e=>{if($('#mais-menu')&&!e.target.closest('#mais-menu')&&!e.target.closest('.nav-mais'))fecharMaisMenu()},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')fecharMaisMenu()});
function formRec(r){
  // Mesmo modelo do "Novo lançamento": Despesa/Receita no topo, valor grande, repetição em botões, categoria e conta com ícone.
  const v=r?{...r}:{tipo:'desp',freq:'mensal',prox:hoje(),catId:'',contaId:''};
  if(S.contas.some(c=>c.id===v.contaId&&ehCartao(c)))v.contaId=''; // recorrente antiga ligada a cartão: pede uma conta
  const FQ=[['mensal','Todo mês'],['semanal','Toda semana'],['anual','Todo ano']];
  const corpo=`<div class="tx-topo"><h2 id="rec-tit">${r?'Editar conta recorrente':'Nova conta recorrente'}</h2><div class="seg" role="group" aria-label="Tipo"><button type="button" data-a="txTipo" data-v="desp">Despesa</button><button type="button" data-a="txTipo" data-v="rec">Receita</button></div><span class="sp"></span><button type="button" class="tx-x" data-a="fechar" aria-label="Fechar">×</button></div>
    <input type="hidden" id="f-tipo" value="${esc(v.tipo)}"><input type="hidden" id="f-freq" value="${esc(v.freq||'mensal')}">
    ${txLinha(ICO_TX.valor,`<span class="tx-rs">R$</span><input id="f-valor" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-label="Valor" value="${v.valor?esc((v.valor/100).toFixed(2).replace('.',',')):''}">`,'tx-valor')}
    ${txLinha(ICO_TX.repete,`<div class="chips" role="group" aria-label="Repete">${FQ.map(([k,n])=>`<button type="button" class="chip" data-a="recFreq" data-v="${k}">${n}</button>`).join('')}</div>`)}
    ${txLinha(ICO_TX.data,`<label class="tx-rot" for="f-prox">${r?'Próximo vencimento a lançar':'Primeiro vencimento'}</label><input type="date" class="tx-dt" id="f-prox" value="${esc(v.prox||'')}">`)}
    ${txLinha(ICO_TX.fim,`<label class="tx-rot" for="f-fim">Termina em <small>(opcional)</small></label><input type="date" class="tx-dt" id="f-fim" value="${esc(v.fim||'')}">`)}
    ${txLinha(ICO_TX.desc,`<input id="f-desc" placeholder="Descrição" autocomplete="off" aria-label="Descrição" value="${esc(v.desc||'')}">`)}
    ${txPickLinha('catId',v.catId)}${txPickLinha('contaId',v.contaId)}`;
  // Conta recorrente não vai para cartão de crédito: só contas (corrente, poupança, dinheiro) ou "Sem conta".
  abrirForm({titulo:'',classe:'tx-form',corpo,editando:!!r,foco:'#f-valor',contasPick:S.contas.filter(c=>!ehCartao(c)),semConta:true,
    rodape:'<button type="button" class="btn ghost" data-a="fechar">Cancelar</button><button class="btn pri">Salvar</button>',
    atualizar(){const tipo=$('#f-tipo').value,rec=tipo==='rec';
      $('#rec-tit').textContent=(r?'Editar ':'Nova ')+(rec?'receita recorrente':'conta recorrente');
      document.querySelectorAll('[data-a="txTipo"]').forEach(b=>{b.classList.toggle('on',b.dataset.v===tipo);b.setAttribute('aria-pressed',String(b.dataset.v===tipo))});
      document.querySelectorAll('[data-a="recFreq"]').forEach(b=>{b.classList.toggle('on',b.dataset.v===$('#f-freq').value);b.setAttribute('aria-pressed',String(b.dataset.v===$('#f-freq').value))});
      $('#f-valor').classList.toggle('rec',rec);
      const cat=S.cats.find(c=>c.id===$('#f-catId').value);if(cat&&cat.tipo!==tipo)$('#f-catId').value=''; // categoria tem que ser do mesmo tipo
      txLinhasAtualizar()},
    aoAbrir:()=>txAtualizar(),
    campos:[{k:'tipo'},{k:'valor',l:'Valor',t:'money'},{k:'freq'},{k:'prox',l:r?'Próximo vencimento a lançar':'Primeiro vencimento',req:true},{k:'fim'},{k:'desc',l:'Descrição',req:true},{k:'catId'},{k:'contaId'}],
    salvar(o){if(S.contas.some(c=>c.id===o.contaId&&ehCartao(c)))return 'Conta recorrente não pode ir para cartão de crédito. Escolha uma conta.';
      if(o.fim&&o.fim<o.prox)return 'A data de término tem que ser depois do primeiro vencimento.';
      o.dia=dt(o.prox).getDate();if(r)Object.assign(r,o);else S.rec.push({...o,id:uid()});salvar('rec');gerarRecorrencias()},
    excluir:r?()=>{const fora=S.tx.filter(t=>t.recId===r.id&&!t.pago);S.tx=S.tx.filter(t=>!fora.includes(t));S.rec=S.rec.filter(x=>x!==r);salvar('rec');salvarTx(...fora.map(t=>t.data))}:null});
}
function formConta(c,cartao){
  const eCartao=c?ehCartao(c):!!cartao,diaOk=v=>v===''||v==null||(Number.isInteger(+v)&&+v>=1&&+v<=31);
  abrirForm({titulo:c?(eCartao?'Editar cartão':'Editar conta'):eCartao?'Novo cartão':'Nova conta',valores:c||{tipo:eCartao?'Cartão de crédito':'Conta corrente',saldo:0},
    // Cartão é sempre "Cartão de crédito": o campo Tipo só aparece em contas.
    campos:[{k:'nome',l:'Nome',req:true}].concat(eCartao?[]:[{k:'tipo',l:'Tipo',t:'select',o:['Conta corrente','Poupança','Cartão de crédito','Dinheiro'].map(x=>({v:x,t:x}))}],[
      {k:'banco',l:'Banco (cor e ícone)',t:'select',o:[{v:'',t:'Reconhecer pelo nome'}].concat(Object.entries(BANCOS).map(([k,b])=>({v:k,t:b[0]})))}].concat(eCartao
      ?[{k:'bandeira',l:'Bandeira',t:'select',o:[{v:'',t:'Não informar'}].concat(Object.entries(BANDEIRAS).map(([k,n])=>({v:k,t:n})))},{k:'limite',l:'Limite do cartão (R$)',t:'money',req:false},{k:'fecha',l:'Dia de fechamento da fatura',t:'number'},{k:'venc',l:'Dia do vencimento da fatura',t:'number'}]
      :[{k:'saldo',l:'Saldo inicial (R$)',t:'money',req:false}])),
    salvar(o){
      if(eCartao)o.tipo='Cartão de crédito';
      if(!diaOk(o.venc))return 'O dia do vencimento precisa ser um número de 1 a 31.';
      if(!diaOk(o.fecha))return 'O dia de fechamento precisa ser um número de 1 a 31.';
      if(o.fecha&&o.venc&&+o.fecha===+o.venc)return 'O fechamento e o vencimento não podem ser no mesmo dia.';
      if(c)Object.assign(c,o);else S.contas.push({...o,id:uid()});salvar('contas')},
    excluir:c?()=>{S.contas=S.contas.filter(x=>x!==c);salvar('contas')}:null});
}
function formEv(e){
  abrirForm({titulo:e?'Editar compromisso':'Novo compromisso',valores:e||{data:U.agDia,ini:'09:00',fim:'10:00',freq:''},
    campos:[{k:'titulo',l:'Título',req:true},{k:'data',l:'Data',t:'date',req:true},{k:'ini',l:'Início',t:'time'},{k:'fim',l:'Fim',t:'time'},{k:'local',l:'Local ou link'},{k:'freq',l:'Repete',t:'select',o:[{v:'',t:'Não repete'},{v:'semanal',t:'Toda semana'},{v:'mensal',t:'Todo mês'}]},{k:'ate',l:'Repete até (opcional)',t:'date'},{k:'pessoaId',l:'Pessoa',t:'select',o:op(S.pessoas,'Ninguém')}],
    salvar(o){if(e)Object.assign(e,o);else S.eventos.push({...o,id:uid()});U.agDia=o.data;U.agMes=o.data.slice(0,7);salvar('eventos')},
    excluir:e?()=>{S.eventos=S.eventos.filter(x=>x!==e);salvar('eventos')}:null});
}
function formTar(t){
  abrirForm({titulo:t?'Editar tarefa':'Nova tarefa',valores:t||{prio:'Normal',prazo:location.hash==='#agenda'?U.agDia:''}, // criada na agenda: prazo no dia escolhido
    campos:[{k:'titulo',l:'Tarefa',req:true},{k:'prazo',l:'Prazo (opcional)',t:'date'},{k:'prio',l:'Prioridade',t:'select',o:['Normal','Alta','Urgente'].map(x=>({v:x,t:x}))},{k:'proj',l:'Projeto ou área'}],
    salvar(o){if(t)Object.assign(t,o);else S.tarefas.push({...o,id:uid(),feito:false});salvar('tarefas')},
    excluir:t?()=>{S.tarefas=S.tarefas.filter(x=>x!==t);salvar('tarefas')}:null});
}
function formPes(p){
  abrirForm({titulo:p?'Editar pessoa':'Nova pessoa',valores:p||{tipo:'Contato'},
    campos:[{k:'nome',l:'Nome',req:true},{k:'tipo',l:'Tipo',t:'select',o:['Contato','Pagador','Recebedor'].map(x=>({v:x,t:x}))},{k:'contato',l:'Telefone ou e-mail'}],
    salvar(o){if(p)Object.assign(p,o);else S.pessoas.push({...o,id:uid()});salvar('pessoas')},
    excluir:p?()=>{S.pessoas=S.pessoas.filter(x=>x!==p);salvar('pessoas')}:null});
}
function formCat(c,paiId){
  const temFilhas=c&&filhas(c.id).length>0,pai=paiId&&S.cats.find(x=>x.id===paiId);
  const opPai=[{v:'',t:'Nenhuma (é uma categoria principal)'}].concat(principais().filter(x=>!c||x.id!==c.id).map(x=>({v:x.id,t:x.nome+(x.tipo==='rec'?' (receita)':' (despesa)')})));
  abrirForm({titulo:c?(c.pai?'Editar subcategoria':'Editar categoria'):pai?'Nova subcategoria em '+pai.nome:'Nova categoria',valores:c||{tipo:pai?pai.tipo:'desp',pai:paiId||''},
    campos:[{k:'nome',l:'Nome',req:true},{k:'tipo',l:'Tipo',t:'select',o:[{v:'desp',t:'Despesa'},{v:'rec',t:'Receita'}]},
      {k:'ico',l:'Ícone',t:'icones'}].concat((c&&c.pai)||pai?[]:[{k:'cor',l:'Cor do ícone',t:'cores',dica:'Vale também nos gráficos. As subcategorias usam a cor da categoria principal.'}]).concat(temFilhas?[]:[{k:'pai',l:'Dentro de qual categoria (para subcategoria)',t:'select',o:opPai}]),
    salvar(o){
      if(o.pai){const p=S.cats.find(x=>x.id===o.pai);if(p)o.tipo=p.tipo}else o.pai='';
      const dup=S.cats.some(x=>x!==c&&(x.pai||'')===(o.pai||'')&&x.nome.toLowerCase()===o.nome.toLowerCase()); /* categorias de fábrica não têm "pai" */if(dup)return 'Já existe uma categoria com esse nome aqui.';
      if(c){Object.assign(c,o);filhas(c.id).forEach(f=>f.tipo=c.tipo)}else S.cats.push({...o,id:uid()});salvar('cats')},
    excluir:c?()=>{filhas(c.id).forEach(f=>f.pai='');S.cats=S.cats.filter(x=>x!==c);salvar('cats')}:null});
}
V.categorias=()=>{
  const usoDe=id=>S.tx.filter(t=>t.catId===id).length;
  const bloco=tipo=>{const l=principais(tipo);return lista(l.map(c=>{const fs=filhas(c.id);
    return `<li class="row cat-pai">${bolhaCat(c)}<div class="what"><b>${esc(c.nome)}</b><span>${fs.length?fs.length+(fs.length===1?' subcategoria':' subcategorias'):'Sem subcategorias'} · ${usoDe(c.id)} lançamentos</span></div>
      <div class="acts"><button class="btn sm ghost" data-a="novaSub" data-id="${esc(c.id)}">+ Subcategoria</button><button class="btn sm ghost" data-a="editCat" data-id="${esc(c.id)}">Editar</button></div></li>`+
      fs.map(f=>`<li class="row cat-sub">${bolhaCat(f)}<div class="what"><b>› ${esc(f.nome)}</b><span>${usoDe(f.id)} lançamentos</span></div><div class="acts"><button class="btn sm ghost" data-a="editCat" data-id="${esc(f.id)}">Editar</button></div></li>`).join('')}),'Nenhuma categoria.')};
  return `<div class="head"><h1>Categorias</h1><span class="sp"></span><button class="btn pri" data-a="novaCat">Nova categoria</button></div>
  <section class="card"><p class="muted" style="margin:0">Crie categorias principais e, dentro delas, subcategorias (ex.: Alimentação › Mercado, Alimentação › Restaurante). Nos gráficos, as subcategorias somam na categoria principal. A cor de cada categoria vem da paleta escolhida em Ajustes, a não ser que você escolha uma cor ao editar a categoria.</p></section>
  <div class="grid2"><section class="card"><h2>Despesas</h2>${bloco('desp')}</section><section class="card"><h2>Receitas</h2>${bloco('rec')}</section></div>`;
};

/* ---------- importar extrato ---------- */
function splitCSV(l,sep){const out=[];let cur='',q=false;for(const ch of l){if(ch==='"')q=!q;else if(ch===sep&&!q){out.push(cur);cur=''}else cur+=ch}out.push(cur);return out}
function lerExtrato(txt){
  const out=[];
  if(/<STMTTRN>/i.test(txt)){
    for(const b of txt.split(/<STMTTRN>/i).slice(1)){const g=k=>{const m=b.match(new RegExp('<'+k+'>([^<\\r\\n]+)','i'));return m?m[1].trim():''},d=g('DTPOSTED'),v=parseFloat(g('TRNAMT').replace(',','.'));
      if(d.length<8||isNaN(v)||!v)continue;out.push({data:d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8),valor:Math.round(Math.abs(v)*100),tipo:v<0?'desp':'rec',desc:(g('MEMO')||g('NAME')||'Lançamento importado').slice(0,80)})}
    return out;
  }
  const linhas=txt.split(/\r?\n/).filter(l=>l.trim());if(!linhas.length)return out;
  const sep=linhas[0].split(';').length>linhas[0].split(',').length?';':(linhas[0].includes('\t')?'\t':',');
  for(const l of linhas){let data=null,valor=null,desc='';
    for(const c0 of splitCSV(l,sep)){const c=c0.trim();let m;
      if(!data&&(m=c.match(/^(\d{2})\/(\d{2})\/(\d{4})/))){data=`${m[3]}-${m[2]}-${m[1]}`;continue}
      if(!data&&(m=c.match(/^(\d{4})-(\d{2})-(\d{2})/))){data=`${m[1]}-${m[2]}-${m[3]}`;continue}
      if(valor===null&&/^-?\s*(R\$)?\s*-?[\d.,]*[.,]\d{2}$/.test(c)){valor=numBR(c);continue}
      if(c.length>desc.length&&/[A-Za-zÀ-ú]/.test(c))desc=c}
    if(data&&valor&&!isNaN(valor)&&!isNaN(dt(data)))out.push({data,valor:Math.round(Math.abs(valor)*100),tipo:valor<0?'desp':'rec',desc:(desc||'Lançamento importado').slice(0,80)})}
  return out;
}
function importar(itens){
  if(!itens.length){abrirForm({titulo:'Não encontrei lançamentos neste arquivo',campos:[],botao:'Entendi',salvar(){}});$('#f-err').textContent='Use um extrato em OFX ou em CSV com colunas de data, descrição e valor.';return}
  abrirForm({titulo:`Importar ${itens.length} ${itens.length===1?'lançamento':'lançamentos'}`,botao:'Importar',valores:{contaId:(S.contas[0]||{}).id||''},campos:[{k:'contaId',l:'Lançar em qual conta',t:'select',o:op(S.contas,'Sem conta')}],
    salvar(o){const datas=[];let novos=0,conc=0;
      for(const i of itens){const chave=i.data+'|'+i.valor+'|'+i.desc;if(S.tx.some(t=>t.imp===chave))continue;
        const p=S.tx.find(t=>!t.pago&&t.tipo===i.tipo&&t.valor===i.valor&&Math.abs(difDias(t.data,i.data))<=5);
        if(p){datas.push(p.data,i.data);p.pago=true;p.data=i.data;p.imp=chave;if(!p.contaId)p.contaId=o.contaId;conc++}
        else{S.tx.push({id:uid(),...i,catId:'',contaId:o.contaId,pago:true,imp:chave});datas.push(i.data);novos++}}
      salvarTx(...datas);U.mes=(itens[0].data||hoje()).slice(0,7);
      setTimeout(()=>{abrirForm({titulo:'Extrato importado',campos:[],botao:'Fechar',salvar(){}});$('#f-err').style.color='var(--ink)';$('#f-err').textContent=`${novos} novos lançamentos e ${conc} contas pendentes dadas como pagas.`},0)}});
}
$('#arq-extrato').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>importar(lerExtrato(String(r.result)));r.readAsText(f,'ISO-8859-1');e.target.value=''});
$('#arq-backup').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(String(r.result));if(!d||!Array.isArray(d.tx)||!d.cfg)throw 0;const antes=mesesTx();S=Object.assign(vazio(),d);salvar(...FATIAS,...antes,...mesesTx());render()}catch(x){abrirForm({titulo:'Arquivo de backup inválido',campos:[],botao:'Entendi',salvar(){}});$('#f-err').textContent='Escolha um arquivo .json gerado pelo botão Baixar backup.'}};r.readAsText(f);e.target.value=''});

/* ---------- ações ---------- */
const achar=(l,id)=>l.find(x=>x.id===id);
const A={
  fechar,novaTx:()=>formTx(),editTx:el=>formTx(achar(S.tx,el.dataset.id)),
  pagar(el){const t=achar(S.tx,el.dataset.id);if(t){t.pago=true;salvarTx(t.data);const inv=t.inv&&invDe(t.inv);if(inv&&HI.atualizarStatus(S,inv)){HI.registrar(S,'editou',inv,'todas as parcelas pagas');salvar('inv','invlog')}render()}},
  novaRec:()=>formRec(),editRec:el=>formRec(achar(S.rec,el.dataset.id)),
  novaConta:()=>formConta(),novoCartao:()=>formConta(null,true),editConta:el=>formConta(achar(S.contas,el.dataset.id)),
  novoEv:()=>formEv(),editEv:el=>formEv(achar(S.eventos,el.dataset.id)),
  novaTar:()=>formTar(),editTar:el=>formTar(achar(S.tarefas,el.dataset.id)),
  novaPes:()=>formPes(),editPes:el=>formPes(achar(S.pessoas,el.dataset.id)),
  novaCat:()=>formCat(),novaSub:el=>formCat(null,el.dataset.id),editCat:el=>formCat(achar(S.cats,el.dataset.id)),
  novoAtalho:()=>formAtalho(),editAtalho:el=>formAtalho(achar(atalhos(),el.dataset.id)),
  atalhosPadrao(){S.cfg.atalhos=ATALHOS_PADRAO.map(a=>({...a,id:uid()}));salvar('cfg');render()},
  mes(el){U[el.dataset.k]=mesMais(U[el.dataset.k],+el.dataset.n);render()},
  dia(el){U.agDia=el.dataset.d;render()},agHoje(){U.agDia=hoje();U.agMes=hoje().slice(0,7);render()},
  tarVer(el){U.tarVer=el.dataset.v;render()},
  importar:()=>$('#arq-extrato').click(),restaurar:()=>$('#arq-backup').click(),
  excluirForm(){if(F&&F.excluir){F.excluir();fechar();render()}},
  async salvarPerfil(){
    const err=$('#pf-err'),b=$('#pf-btn');err.className='err';err.textContent='';b.disabled=true;
    const r=await api('PUT','perfil',{nome:$('#pf-nome').value.trim()});b.disabled=false;
    if(!r.ok){err.textContent=erroApi(r);return}
    Store.usuario=r.json.usuario;cabecalhoUsuario();err.classList.add('ok');err.textContent='Perfil salvo.';
  },
  async trocarSenha(){
    const err=$('#ts-err'),b=$('#ts-btn');err.className='err';err.textContent='';
    const atual=$('#ts-atual').value,nova=$('#ts-nova').value;
    if(!atual){err.textContent='Digite a senha atual.';$('#ts-atual').focus();return}
    if(!nova){err.textContent='Digite a nova senha.';$('#ts-nova').focus();return}
    if(nova!==$('#ts-nova2').value){err.textContent='As duas senhas novas não são iguais.';$('#ts-nova2').focus();return}
    b.disabled=true;const r=await api('POST','senha',{atual,nova});b.disabled=false;
    if(!r.ok){err.textContent=erroApi(r);(r.json.erro==='atual'?$('#ts-atual'):$('#ts-nova')).focus();return}
    ['#ts-atual','#ts-nova','#ts-nova2'].forEach(s=>$(s).value='');err.classList.add('ok');err.textContent='Senha trocada. Os outros aparelhos em que você estava conectado foram desconectados.';
  },
  trocarWhats(el,valores){abrirForm({titulo:'Trocar o WhatsApp',botao:'Enviar código',valores:valores||{},
    campos:[{k:'numero',l:'Número novo (DDI + DDD, só números)',t:'tel',req:true}],
    aoAbrir(){$('#f-numero').setAttribute('inputmode','numeric');$('#f-numero').placeholder='5511999998888'},
    salvar(o){if(!/^\d{10,15}$/.test(o.numero.replace(/\D/g,'')))return 'Use o número com DDI e DDD, só números (ex.: 5511999998888).';trocaWhatsEnviar(o)}})},
  admRecarregar(){U.adm=null;render()},
  admNovo(el,valores){abrirForm({titulo:'Novo usuário',valores:valores||{papel:'usuario'},botao:'Criar e gerar convite',
    campos:[{k:'nome',l:'Nome',req:true},{k:'email',l:'E-mail',t:'email',req:true},{k:'papel',l:'Tipo de conta',t:'select',o:[{v:'usuario',t:'Usuário (só as próprias finanças)'},{v:'admin',t:'Administrador (também gerencia as contas)'}]}],
    salvar(o){if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email))return 'Digite um e-mail válido.';admCriar(o)}})},
  async admLink(el){
    const x=(U.adm&&U.adm.usuarios||[]).find(u=>u.id===el.dataset.id);if(!x)return;el.disabled=true;
    const r=await api('POST','admin/usuarios/'+encodeURIComponent(x.id)+'/link',{});el.disabled=false;
    if(!r.ok){avisar('Não foi possível gerar o link',erroApi(r));return}
    mostrarLink(r.json,x.nome);
  },
  async admAtivo(el){
    el.disabled=true;const r=await api('PUT','admin/usuarios/'+encodeURIComponent(el.dataset.id)+'/ativo',{ativo:el.dataset.ativo==='1'});
    if(!r.ok){el.disabled=false;avisar('Não foi possível mudar',erroApi(r));return}
    U.adm=null;render();
  },
  copiarLink(el){const i=$('#lk-copiar');i.select();
    (navigator.clipboard?navigator.clipboard.writeText(i.value):Promise.reject()).then(()=>{el.textContent='Copiado'},()=>{try{document.execCommand('copy');el.textContent='Copiado'}catch(e){el.textContent='Copie com Ctrl+C'}})},
  async sair(){if(sujos.size||gravando)await gravar();await api('POST','sair',{});Store.csrf='';history.replaceState(null,'',location.pathname);location.reload()},
  novaRenda:()=>formRenda(),editRenda:el=>formRenda(achar(plano().rendas,el.dataset.id)),
  modeloAtivo(el){plano().ativo=el.dataset.id;U.editModelo=null;salvar('cfg');render()},
  editModelo(){U.editModelo={id:plano().ativo};render()},
  novoModelo(){const m=plano().modelos.find(x=>x.id===plano().ativo);U.editModelo={novo:{id:uid(),nome:'Meu modelo',itens:m.itens.map(i=>({...i,id:uid(),cats:[...i.cats]}))}};render()},
  excluirModelo(){const p=plano();p.modelos=p.modelos.filter(x=>x.id!==p.ativo);p.ativo=p.modelos[0].id;U.editModelo=null;salvar('cfg');render()},
  modelosPadrao(){const p=plano(),meus=p.modelos.filter(m=>!MODELOS_PADRAO.some(d=>d.nome===m.nome));p.modelos=MODELOS_PADRAO.map(criarModelo).concat(meus);p.ativo=p.modelos[0].id;U.editModelo=null;salvar('cfg');render()},
  pmAdicionar(){const d=lerEditor();d.itens.push({id:uid(),nome:'',pct:0,cats:[]});guardarRascunho(d);render()},
  pmRemover(el){const d=lerEditor(),id=el.closest('.pm-linha').dataset.id;d.itens=d.itens.filter(i=>i.id!==id);guardarRascunho(d);render()},
  pmCancelar(){U.editModelo=null;render()},
  pmSalvar(){
    const d=lerEditor();d.itens=d.itens.filter(i=>i.nome);
    if(!d.nome){$('#pm-err').textContent='Dê um nome ao modelo.';return}
    if(!d.itens.length){$('#pm-err').textContent='Adicione pelo menos um item.';return}
    const p=plano(),ed=U.editModelo;
    if(ed.novo){p.modelos.push({id:ed.novo.id,...d});p.ativo=ed.novo.id}else Object.assign(p.modelos.find(x=>x.id===ed.id),d);
    U.editModelo=null;salvar('cfg');render()},
  verCartao(){U.filtroConta='cartoes';U.busca=''},
  pagarFatura(el){formPagarFatura(el.dataset.id,el.dataset.k)},
  limparFiltro(){U.filtroConta='';render()},
  abrirCartao(el){U.cartaoVer=el.dataset.id;U.fatChave='';U.buscaCompras='';U.comprasLim=0;render();scrollTo(0,0)},
  cartaoVoltar(){U.cartaoVer=null;render()},
  fatMes(el){U.fatChave=mesMais(U.fatChave,+el.dataset.n);render()},
  parcVer(el){U.parcVer=U.parcVer===el.dataset.k?'':el.dataset.k;render()},
  editCompra(el){const c=achar(S.contas,el.dataset.id);if(c)formCompra(c,el.dataset.k)},
  excluirCompra(el){const c=achar(S.contas,el.dataset.id),x=c&&comprasDoCartao(c).find(y=>y.k===el.dataset.k);if(x){removerCompra(x);render()}},
  parcPaga(el){const t=achar(S.tx,el.dataset.id);if(t&&cartaoDe(t)){marcarParcela(t,!t.pago);render()}},
  adiantar(el){const t=achar(S.tx,el.dataset.id);if(t)formAdiantar(t)},
  comprasMais(){U.comprasLim=(U.comprasLim||20)+20;render()},
  excluirTx(el){const t=achar(S.tx,el.dataset.id);if(t){S.tx=S.tx.filter(x=>x!==t);salvarTx(t.data);render()}},
  txTipo(el){
    // "Meta": leva o valor, a conta e a data digitados para o "Guardar na meta".
    if(el.dataset.v==='meta'){const c=S.contas.find(x=>x.id===$('#f-contaId').value),pre={valor:parseMoney($('#f-valor').value)||null,data:$('#f-data').value,contaId:c&&!ehCartao(c)?c.id:''};fechar();formGuardar(null,'desp',null,pre);return}
    $('#f-tipo').value=el.dataset.v;fecharPicks();txAtualizar()},
  desPer(el){U.desPer=el.dataset.v;render()},
  desMover(el){U.desRef=moverPeriodo(U.desPer||'mes',U.desRef||hoje(),+el.dataset.n);render()},
  desHoje(){U.desRef=hoje();render()},
  novaMeta:()=>formMeta(),editMeta:el=>formMeta(achar(metas(),el.dataset.id)),
  guardarMeta:el=>formGuardar(el.dataset.id,'desp'),resgatarMeta:el=>formGuardar(el.dataset.id,'rec'),
  maisMeta(){fecharMaisMenu();formGuardar(null,'desp')},
  txData(el){const i=$('#f-data');if(el.dataset.d==='outro'){i.dataset.outro='1';txAtualizar();i.focus();try{i.showPicker()}catch(e){}}else{delete i.dataset.outro;i.value=addDias(hoje(),+el.dataset.d);txAtualizar()}},
  txPick(el){const l=$('#pl-'+el.dataset.k),abrir=l.hidden;fecharPicks();if(abrir){l.innerHTML=opcoesPick(el.dataset.k,$('#f-tipo').value);l.hidden=false;el.setAttribute('aria-expanded','true')}},
  txEsc(el){$('#f-'+el.dataset.k).value=el.dataset.id;fecharPicks();
    // Escolheu um cartão numa despesa nova: segue no formulário de compra no cartão, com o que já foi digitado.
    const c=el.dataset.k==='contaId'&&F&&!F.editando&&!F.atualizar&&$('#f-tipo').value==='desp'&&S.contas.find(x=>x.id===el.dataset.id&&ehCartao(x));
    if(c){const v=parseMoney($('#f-valor').value),pre={contaId:c.id,desc:$('#f-desc').value.trim(),data:$('#f-data').value||hoje(),catId:$('#f-catId').value,parc:($('#f-parc')||{}).value||1};if(v>0)pre.valor=v;fechar();formCartao(null,pre);return}
    txAtualizar()},
  recFreq(el){$('#f-freq').value=el.dataset.v;txAtualizar()},
  salvarNova(){if(F){F._nova=true;$('#form').requestSubmit()}},
  selEntrar(){U.selTx=new Set();render()},
  selSair(){U.selTx=null;render()},
  selTodos(){const ids=[...document.querySelectorAll('[data-a="selTx"]')].map(x=>x.dataset.id);if(U.selTx.size===ids.length)U.selTx.clear();else ids.forEach(id=>U.selTx.add(id));render()},
  selExcluir(){
    const l=S.tx.filter(t=>U.selTx&&U.selTx.has(t.id));if(!l.length)return;
    const total=l.reduce((a,t)=>a+(t.tipo==='desp'?t.valor:0),0),pares=l.filter(t=>t.transf).length;
    abrirForm({titulo:`Excluir ${l.length} ${l.length===1?'lançamento':'lançamentos'}?`,campos:[],botao:'Excluir',perigo:true,salvar(){
      const datas=[],transfs=new Set(l.filter(t=>t.transf).map(t=>t.transf));
      // Pagamento de fatura excluído: as compras daquela fatura voltam a ficar a pagar (igual a excluir um por um).
      transfs.forEach(p=>{if(S.tx.some(x=>x.fatPaga===p))datas.push(...desfazerPagamento(p))});
      S.tx=S.tx.filter(x=>{const sai=U.selTx.has(x.id)||(x.transf&&transfs.has(x.transf));if(sai)datas.push(x.data);return !sai});
      U.selTx=null;salvarTx(...datas)}});
    $('#f-err').textContent=`${l.slice(0,5).map(t=>t.desc).join(', ')}${l.length>5?` e mais ${l.length-5}`:''}. Saídas somando ${brl(total)}.${pares?' Transferências e pagamentos de fatura saem junto com o outro lado (pagamento de fatura excluído faz as compras voltarem a ficar a pagar).':''} Não dá para desfazer.`;
  },
  mais(el){$('#mais-menu')?fecharMaisMenu():abrirMaisMenu(el)},
  maisDesp(){fecharMaisMenu();formTx(null,{tipo:'desp',pago:true},'Nova despesa')},
  maisRec(){fecharMaisMenu();formTx(null,{tipo:'rec',pago:true},'Nova receita')},
  maisCartao(el){fecharMaisMenu();formCartao(el&&el.dataset.id)},
  maisTransf(){fecharMaisMenu();formTransf()},
  menuMovel(){document.body.classList.contains("menu-movel")?fecharMenuMovel():abrirMenuMovel()},
  menu(el){
    // Só troca a classe (sem redesenhar) para a cortina animar; os gráficos se ajustam no fim do movimento.
    const s=document.querySelector('.shell'),f=s.classList.toggle('nav-fechada'),txt=f?'Mostrar o menu':'Esconder o menu';
    document.body.classList.toggle('menu-fechado',f); // logo gira e o nome some
    el.setAttribute('aria-expanded',String(!f));el.setAttribute('aria-label',txt);el.title=txt;
    // Menu recolhido: o nome de cada ícone aparece ao passar o mouse.
    document.querySelectorAll('#nav a,#nav .nav-mais').forEach(a=>{if(f)a.dataset.dica=a.getAttribute('aria-label');else delete a.dataset.dica});fecharMaisMenu();
    try{localStorage.setItem('hibraw-menu',f?'fechado':'')}catch(e){}
    clearTimeout(relogioTela);relogioTela=setTimeout(ajustarGraficos,360)},
  palToggle(el){const b=el.closest('.pal-box'),a=b.classList.toggle('aberta');U.palAberta=a;el.setAttribute('aria-expanded',String(a))},
  paleta(el){S.cfg.paleta=el.dataset.id;U.palAberta=true;salvar('cfg');render()},
  tema(){const novo=temaAtual()==='dark'?'light':'dark';aplicarTema(novo);render();try{localStorage.setItem(TEMA_KEY,novo)}catch(e){}},
  zerar(){const antes=mesesTx();S=vazio();tudoSalvo=true;salvar(...FATIAS,...antes);render()},
  salvarCfg(){S.cfg.antec=Math.min(30,Math.max(0,parseInt($('#cfg-antec').value)||0));salvar('cfg');render()},
  invAba(el){U.invAba=el.dataset.v;U.invVer=null;U.invBusca='';U.invFiltro='';render()},
  invVer(el){U.invVer=el.dataset.id;render();scrollTo(0,0)},
  invAbrir(el){const inv=invDe(el.dataset.id);if(!inv)return;U.invVer=inv.id;U.invAba=abaDoTipo(inv.tipo);fechar();if(location.hash!=='#patrimonio'){U.invManter=true;location.hash='patrimonio'}else{render();scrollTo(0,0)}},
  invVoltar(){U.invVer=null;render()},
  invTudo(el){U.invTudo=U.invTudo===el.dataset.id?null:el.dataset.id;render()},
  invNovo(el){el.dataset.v?formInv(el.dataset.v):formInvTipo()},
  invEditar(el){const inv=acharInv(el);if(inv)formInv(inv.tipo,inv)},
  invExemplos(){const c=(S.contas.find(x=>!ehCartao(x))||{}).id||'';HI.exemplos(hoje(),c).forEach(x=>{(S.inv||(S.inv=[])).push(x);mudarInv(x,'criou','exemplo')});render()},
  invExportar(el){const aba=el.dataset.v,tipos=tiposDaAba(aba),sub={...S,inv:(S.inv||[]).filter(x=>tipos.includes(x.tipo))};baixarArquivo(`hibraw-${aba==='fin'?'financiamentos':aba==='cons'?'consorcios':aba==='prev'?'previdencia':'investimentos'}-${hoje()}.csv`,HI.csvItens(sub,hoje(),idxInv()))},
  invImportar:()=>$('#arq-inv').click(),
  invTabela(el){const inv=acharInv(el);if(inv)baixarArquivo(`hibraw-tabela-${semAcentoG(inv.nome).replace(/[^a-z0-9]+/g,'-')}.csv`,HI.csvCronograma(inv))},
  invAntecipar(el){const inv=acharInv(el);if(inv)formAntecipar(inv)},
  invExtraDel(el){const inv=acharInv(el);if(inv){mudarInv(inv,'desfez',inv.tipo==='financiamento'?'antecipação':'lance',()=>HI.desfazerExtra(S,inv,el.dataset.e));render()}},
  invLance(el){const inv=acharInv(el);if(inv)formLance(inv)},
  invContemplar(el){const inv=acharInv(el);if(inv)formContemplar(inv)},
  invDesContemplar(el){const inv=acharInv(el);if(inv){mudarInv(inv,'descontemplou','',()=>HI.desfazerContemplacao(S,inv));render()}},
  invCreditoUsado(el){const inv=acharInv(el);if(inv){mudarInv(inv,'credito','',()=>{inv.cons.credito='utilizado'});render()}},
  invAporte(el){const inv=acharInv(el);if(inv)formAporteInv(inv)},
  invValor(el){const inv=acharInv(el);if(inv)formValorInv(inv)},
  invValorDel(el){const inv=acharInv(el);if(inv){mudarInv(inv,'desfez','atualização de valor',()=>{inv.valores=(inv.valores||[]).filter(v=>v.id!==el.dataset.e)});render()}},
  invResgatar(el){const inv=acharInv(el);if(inv)formResgateInv(inv)},
  invResgateDel(el){const inv=acharInv(el);if(inv){mudarInv(inv,'desfez','resgate',()=>HI.desfazerResgate(S,inv,el.dataset.e));render()}},
  invEncerrar(el){const inv=acharInv(el);if(inv)formEncerrarInv(inv)},
  invReativar(el){const inv=acharInv(el);if(inv){mudarInv(inv,'reativou','',()=>{inv.status=inv.cons&&inv.cons.contemplacao?'contemplado':'ativo'});render()}},
  invExcluir(el){const inv=acharInv(el);if(inv)formExcluirInv(inv)},
  invIndices(){const i=idxInv(),c=$('#idx-cdi').value.trim(),p=$('#idx-ipca').value.trim();S.cfg.indices={...i,cdiAa:c?lerPct(c):'',ipcaAa:p?lerPct(p):''};salvar('cfg');render()},
  calcular(el){const k=el.dataset.k,box=el.closest('[data-calc]');U.calc=U.calc||{};U.calc[k]={...(U.calc[k]||{})};box.querySelectorAll('[data-c]').forEach(i=>U.calc[k][i.dataset.c]=i.value);render();const nb=document.querySelector(`[data-calc="${k}"]`);if(nb)nb.scrollIntoView({block:'nearest'})},
  async backup(){
    const dados=JSON.stringify({cfg:S.cfg,contas:S.contas,cats:S.cats,rec:S.rec,eventos:S.eventos,tarefas:S.tarefas,pessoas:S.pessoas,inv:S.inv,invlog:S.invlog,tx:S.tx},null,1);let ok=false;
    try{const d=window.claude&&await window.claude.use('downloads');if(d){await d.save({filename:'backup-painel-'+hoje()+'.json',data:dados});ok=true}}catch(e){if(e&&e.code==='declined')return}
    if(!ok){abrirForm({titulo:'Copie seu backup',campos:[],botao:'Fechar',salvar(){}});const ta=document.createElement('textarea');ta.readOnly=true;ta.value=dados;ta.id='bk-texto';$('#f-err').before(ta);const p=document.createElement('p');p.className='muted';p.textContent='Selecione tudo, copie e salve em um arquivo .json.';ta.before(p);ta.select()}
  }
};
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-a]');if(!el||el.tagName==='INPUT')return;
  // Acesso só de leitura: deixa navegar e olhar, mas nenhuma ação de editar.
  if(document.body.classList.contains('leitura')&&!LEITURA_OK.has(el.dataset.a))return;
  if(el.dataset.duplo==='1'){el.dataset.duplo='2';el.textContent='Clique de novo para confirmar';return}
  const f=A[el.dataset.a];if(f)f(el);
});
const LEITURA_OK=new Set(['invAba','invVer','invAbrir','invVoltar','invTudo','invExportar','invTabela','calcular','desPer','desMover','desHoje','abrirCartao','cartaoVoltar','fatMes','parcVer','verCartao','limparFiltro','mes','dia','agHoje','tarVer','tema','sair','menu','palToggle','paleta','fechar','modeloAtivo']);
document.addEventListener('change',e=>{if(e.target.id==='filtro-conta'){U.filtroConta=e.target.value;render();return}});
document.addEventListener('change',e=>{const el=e.target;if(!(el.dataset&&el.dataset.a==='selTx'&&U.selTx))return;if(el.checked)U.selTx.add(el.dataset.id);else U.selTx.delete(el.dataset.id);render()});
// Tarefas que vêm das contas: marcar paga a conta; numa fatura, abre o "Pagar fatura" para escolher a conta.
document.addEventListener('change',e=>{const el=e.target,a=el.dataset&&el.dataset.a;if(a!=='pagarConta'&&a!=='pagarFaturaChk')return;
  if(document.body.classList.contains('leitura')){el.checked=false;return}
  if(a==='pagarConta'){A.pagar({dataset:{id:el.dataset.id}});return}
  el.checked=false;formPagarFatura(el.dataset.id,el.dataset.k)});
document.addEventListener('change',e=>{const el=e.target;if(el.dataset&&el.dataset.a==='feito'){if(document.body.classList.contains('leitura')){el.checked=!el.checked;return}const t=achar(S.tarefas,el.dataset.id);if(t){t.feito=el.checked;salvar('tarefas');render()}}});
document.addEventListener('input',e=>{if(e.target.id==='busca'){U.busca=e.target.value;const pos=e.target.selectionStart;render();const b=$('#busca');b.focus();b.setSelectionRange(pos,pos)}});
document.addEventListener('input',e=>{if(e.target.id==='busca-compras'){U.buscaCompras=e.target.value;U.comprasLim=0;const pos=e.target.selectionStart;render();const b=$('#busca-compras');b.focus();b.setSelectionRange(pos,pos)}});
document.addEventListener('input',e=>{if(e.target.id==='inv-busca'){U.invBusca=e.target.value;const pos=e.target.selectionStart;render();const b=$('#inv-busca');b.focus();b.setSelectionRange(pos,pos)}});
document.addEventListener('change',e=>{if(e.target.id==='inv-filtro'){U.invFiltro=e.target.value;render()}});
$('#arq-inv').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>importarInv(String(r.result));r.readAsText(f,'UTF-8');e.target.value=''});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#modal').hidden)fechar()});
/* menu lateral do celular (botão de três tracinhos) */
function abrirMenuMovel(){
  document.body.classList.add('menu-movel');
  if(!$('#menu-scrim')){const s=document.createElement('div');s.id='menu-scrim';s.addEventListener('click',fecharMenuMovel);document.body.appendChild(s)}
  const b=$('.nav-hamb');if(b){b.setAttribute('aria-expanded','true');b.setAttribute('aria-label','Fechar o menu')}
  const atual=document.querySelector('#nav a[aria-current="page"]')||document.querySelector('#nav a');if(atual)atual.focus();
}
function fecharMenuMovel(devolverFoco=true){
  if(!document.body.classList.contains('menu-movel'))return;
  document.body.classList.remove('menu-movel');const s=$('#menu-scrim');if(s)s.remove();
  const b=$('.nav-hamb');if(b){b.setAttribute('aria-expanded','false');b.setAttribute('aria-label','Abrir o menu');if(devolverFoco)b.focus()}
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('menu-movel'))fecharMenuMovel()});
document.addEventListener('click',e=>{if(document.body.classList.contains('menu-movel')&&e.target.closest('#nav a'))fecharMenuMovel(false)}); // escolheu uma tela
matchMedia('(min-width:761px)').addEventListener('change',e=>{if(e.matches)fecharMenuMovel(false)}); // virou tela grande
window.addEventListener('hashchange',()=>{if(location.hash==='#usuarios')U.adm=null;U.cartaoVer=null;U.selTx=null;if(U.invManter)U.invManter=false;else U.invVer=null;render();window.scrollTo(0,0)}); // trocar de tela fecha o cartão aberto, o item de patrimônio e a seleção

/* ---------- início ---------- */
(async()=>{
  const m=await Store.init(),chaves=Object.keys(m);
  if(chaves.length){const s=vazio();for(const k of FATIAS)if(m[k]!==undefined)s[k]=m[k];s.cfg=Object.assign(vazio().cfg,s.cfg);s.tx=chaves.filter(k=>k.startsWith('tx-')).flatMap(k=>Array.isArray(m[k])?m[k]:[]);S=s;tudoSalvo=true}
  else S=Store.modo==='servidor'?vazio():exemplos();
  const voo=vooDaMarca();
  gerarRecorrencias();gerarInvest();if(Store.modo==='servidor'&&chaves.length)migrarCartoes();status();render();atualizarCotacoes(true);
  if(voo)voo();
})();
