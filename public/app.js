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
const numBR=s=>{s=String(s).replace(/[R$\s"]/g,'');if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');return parseFloat(s)};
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
  sobria:{nome:'Sóbria',claro:['#2563a8','#c0662a','#00917f','#b88a00','#6a4fb0','#b83c48','#3a82c8'],escuro:['#4f86cc','#cc6e30','#109c88','#c98500','#8f78d0','#d05a64','#3f92d8']}};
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
  categorias:'M3 12V4h8l10 10-8 8z M7.5 7.5h.01',
  pessoas:'M9 11a4 4 0 1 0 0-8a4 4 0 0 0 0 8z M2 21a7 7 0 0 1 14 0 M16 3.5a4 4 0 0 1 0 7.5 M22 21a7 7 0 0 0-4.5-6.5',
  ajustes:'M4 6h9 M17 6h3 M15 4v4 M4 12h3 M11 12h9 M9 10v4 M4 18h11 M19 18h1 M17 16v4',
  atalhos:'M13 2L4 14h7l-1 8 9-12h-7z'};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>aplicarTema(''));

/* ---------- estado ---------- */
const FATIAS=['cfg','contas','cats','rec','eventos','tarefas','pessoas'];
function vazio(){
  const c=(nome,tipo)=>({id:uid(),nome,tipo});
  return {cfg:{nome:'Hibraw',antec:3,exemplo:false},contas:[],rec:[],eventos:[],tarefas:[],pessoas:[],tx:[],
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
  s.tarefas=[{id:uid(),titulo:'Enviar documentos ao contador (exemplo)',prazo:addDias(h,1),prio:'Alta',proj:'Fiscal',feito:false},{id:uid(),titulo:'Renovar seguro do carro (exemplo)',prazo:addDias(h,12),prio:'Normal',proj:'Pessoal',feito:false},{id:uid(),titulo:'Organizar recibos (exemplo)',prazo:'',prio:'Normal',proj:'Fiscal',feito:true}];
  return s;
}
let S=vazio();
const U={mes:hoje().slice(0,7),busca:'',agMes:hoje().slice(0,7),agDia:hoje(),tarVer:'pendentes'};

/* ---------- armazenamento: servidor do Hibraw, conta (db) ou navegador ---------- */
// O navegador guarda só um token de sessão (vale 30 dias), nunca a senha.
const TOKEN_KEY='hibraw-token';
try{localStorage.removeItem('hibraw-senha')}catch(e){} // apaga a senha que versões antigas guardavam
const lerToken=()=>{try{return localStorage.getItem(TOKEN_KEY)||''}catch(e){return ''}};
const guardarToken=s=>{try{s?localStorage.setItem(TOKEN_KEY,s):localStorage.removeItem(TOKEN_KEY)}catch(e){}};
const idsDe=v=>new Set(Array.isArray(v)?v.map(x=>x&&x.id):[]);
function pedirSenha(msg){
  $('#nav').innerHTML='';
  $('#main').innerHTML=`<section class="card" style="max-width:420px;margin:40px auto;width:100%"><h2>Entrar no Hibraw</h2>
  <form id="login" class="fld" style="gap:12px"><label class="fld"><span>Senha</span><input id="login-senha" type="password" autocomplete="current-password" required></label>
  <p class="err" role="alert">${esc(msg||'')}</p><div><button class="btn pri">Entrar</button></div></form></section>`;
  const el=$('#status');el.className='status';el.textContent='Bloqueado';
  $('#login-senha').focus();
  return new Promise(ok=>$('#login').addEventListener('submit',e=>{e.preventDefault();ok($('#login-senha').value)},{once:true}));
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
const Store={col:null,modo:'navegador',mapa:{},token:'',papel:'total',base:{},
  async servidor(){
    let token=lerToken(),msg='';
    for(;;){
      if(!token){
        const senha=await pedirSenha(msg);let r;
        try{r=await fetch('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({senha})})}catch(e){msg='Sem conexão. Tente de novo.';continue}
        if(r.status===404)return this.semServidor();
        if(r.status===503)return this.semSenha();
        if(r.status===429){msg='Muitas tentativas erradas. Espere 15 minutos e tente de novo.';continue}
        if(r.status===401){msg='Senha incorreta.';continue}
        if(!r.ok){msg='Erro no servidor ('+r.status+'). Tente de novo.';continue}
        const d=await r.json();token=d.token;guardarToken(token);
      }
      let r;try{r=await fetch('/api/dados',{headers:{authorization:'Bearer '+token},cache:'no-store'})}catch(e){return null}
      if(r.status===404)return this.semServidor();
      if(r.status===503)return this.semSenha();
      if(r.status===401){token='';guardarToken('');msg='Sua sessão expirou. Entre de novo.';continue}
      if(!r.ok)throw new Error('servidor '+r.status);
      const d=await r.json(),m={};
      for(const [id,f] of Object.entries(d.fatias||{})){m[id]=f.v;this.base[id]={versao:f.versao,ids:idsDe(f.v)}}
      this.token=token;this.papel=d.papel==='leitura'?'leitura':'total';this.modo='servidor';
      document.body.classList.toggle('leitura',this.papel==='leitura');
      return m;
    }
  },
  async semServidor(){
    // No site publicado, nunca salvar escondido só no navegador: avisa e para.
    if(/\.netlify\.app$/.test(location.hostname)){$('#main').innerHTML='<section class="card"><h2>Não consegui falar com o servidor do Hibraw</h2><p class="muted">O servidor não respondeu (erro 404). Seus dados não foram carregados, para não salvar nada só neste navegador. Tente recarregar a página em alguns minutos.</p></section>';$('#status').textContent='Sem conexão com o servidor';$('#status').hidden=false;await new Promise(()=>{})}
    return null;
  },
  async semSenha(){$('#main').innerHTML='<section class="card"><h2>Falta configurar a senha</h2><p class="muted">Cadastre a variável HIBRAW_SENHA no Netlify e publique de novo.</p></section>';$('#status').textContent='Sem senha configurada';await new Promise(()=>{})},
  async putServidor(id,v){
    for(let i=0;i<4;i++){
      const b=this.base[id]||{versao:0,ids:new Set()};
      const r=await fetch('/api/fatias/'+encodeURIComponent(id),{method:'PUT',headers:{'content-type':'application/json',authorization:'Bearer '+this.token},body:JSON.stringify({v,versao:b.versao})});
      if(r.ok){const d=await r.json();this.base[id]={versao:d.versao,ids:idsDe(v)};return}
      if(r.status===409){const d=await r.json();v=mesclar(id,v,d.v,b);this.base[id]={versao:d.versao,ids:b.ids};continue}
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
  if(Store.modo==='servidor'&&Store.papel==='leitura')return; // acesso só de leitura: nada é gravado
  if(!tudoSalvo){ids=ids.concat(FATIAS,mesesTx());tudoSalvo=true}
  ids.forEach(i=>sujos.add(i));clearTimeout(relogio);relogio=setTimeout(gravar,400);status();
}
const salvarTx=(...datas)=>salvar(...datas.filter(Boolean).map(d=>'tx-'+d.slice(0,7)));
async function gravar(){
  if(gravando)return;gravando=true;erroSalvar=false;
  while(sujos.size){const ids=[...sujos];sujos.clear();for(const id of ids){try{await Store.put(id,valorDe(id))}catch(e){erroSalvar=true}}}
  gravando=false;status();
  if(precisaRender&&$('#modal').hidden){precisaRender=false;render()}
}
// Busca o que chegou por outro caminho (WhatsApp, outro aparelho) a cada 15 s e ao voltar para a aba.
async function sincronizar(){
  if(Store.modo!=='servidor'||sujos.size||gravando||document.hidden)return;
  let d;try{const r=await fetch('/api/dados',{headers:{authorization:'Bearer '+Store.token},cache:'no-store'});if(r.status===401){guardarToken('');location.reload();return}if(!r.ok)return;d=await r.json()}catch(e){return}
  if(sujos.size||gravando)return;
  let mudou=false;
  for(const [id,f] of Object.entries(d.fatias||{})){
    const b=Store.base[id];if(b&&b.versao===f.versao)continue;
    aplicarFatia(id,f.v);Store.base[id]={versao:f.versao,ids:idsDe(f.v)};mudou=true;
  }
  if(!mudou)return;
  const digitando=document.activeElement&&document.activeElement.id==='busca';
  if($('#modal').hidden&&!digitando)render();else precisaRender=true;
}
setInterval(sincronizar,15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sincronizar()});
function status(){
  $('#usuario').hidden=Store.modo!=='servidor';$('#papel').textContent=Store.papel==='leitura'?'Somente leitura':'Acesso total';
  const el=$('#status');el.className='status';el.hidden=false;
  if(erroSalvar){el.classList.add('err');el.textContent='Não foi possível salvar. Faça um backup em Ajustes.';return}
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
      S.tx.push({id:uid(),desc:r.desc,valor:r.valor,tipo:r.tipo,catId:r.catId,contaId:r.contaId,pessoaId:r.pessoaId||'',data:r.prox,pago:false,recId:r.id});
      datas.push(r.prox);mudou=true;
      r.prox=r.freq==='semanal'?addDias(r.prox,7):r.freq==='anual'?addMeses(r.prox,12,r.dia):addMeses(r.prox,1,r.dia);
    }
  }
  if(mudou&&tudoSalvo){salvar('rec');salvarTx(...datas)}
}
function situacao(t){
  if(t.pago)return t.tipo==='rec'?{c:'ok',t:'Recebido'}:{c:'saida',t:'Pago'};
  const d=difDias(t.data,hoje());
  if(d<0)return{c:'bad',t:'Atrasado '+(-d)+(d===-1?' dia':' dias')};
  if(d===0)return{c:'warn',t:'Vence hoje'};
  if(d<=S.cfg.antec)return{c:'warn',t:'Vence em '+d+(d===1?' dia':' dias')};
  return{c:'',t:'Em '+d+' dias'};
}
// Transferências entre contas mexem no saldo de cada conta, mas não são entrada nem saída de dinheiro.
const semTransf=()=>S.tx.filter(t=>!t.transf);
function resumo(mes){
  const l=semTransf().filter(t=>t.data.startsWith(mes)),som=f=>l.filter(f).reduce((a,t)=>a+t.valor,0);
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
function linhaTx(t){
  const s=situacao(t);
  return `<li class="row"><div class="when">${fmtDia(t.data)}</div>
  <div class="what"><b>${esc(t.desc)}</b><span>${esc(nomeCat(t.catId)||'Sem categoria')} · ${esc(nomeDe(S.contas,t.contaId)||'Sem conta')}${t.pessoaId&&nomeDe(S.pessoas,t.pessoaId)?' · '+esc(nomeDe(S.pessoas,t.pessoaId)):''}</span></div>
  <span class="pill ${s.c}">${s.t}</span><div class="val ${t.tipo==='rec'?'rec':'desp'}">${t.tipo==='desp'?'−':'+'} ${brl(t.valor)}</div>
  <div class="acts">${t.pago?'':`<button class="btn sm" data-a="pagar" data-id="${esc(t.id)}">${t.tipo==='rec'?'Marcar recebido':'Marcar pago'}</button>`}<button class="btn sm ghost" data-a="editTx" data-id="${esc(t.id)}">Editar</button></div></li>`;
}
const lista=(itens,vazioTxt)=>itens.length?`<ul class="rows">${itens.join('')}</ul>`:`<p class="empty">${vazioTxt}</p>`;
const seletorMes=(k='mes')=>`<div class="mes"><button class="btn sm" data-a="mes" data-k="${k}" data-n="-1" aria-label="Mês anterior">‹</button><b>${fmtMes(U[k])}</b><button class="btn sm" data-a="mes" data-k="${k}" data-n="1" aria-label="Próximo mês">›</button></div>`;
function grafico(mes,W=640){
  const [y,m]=mes.split('-').map(Number),n=new Date(y,m,0).getDate(),real=[],proj=[];let a=0,b=0;
  for(let d=1;d<=n;d++){const dia=mes+'-'+p2(d);for(const t of semTransf()){if(t.data!==dia)continue;const v=t.tipo==='rec'?t.valor:-t.valor;b+=v;if(t.pago)a+=v}real.push(a);proj.push(b)}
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
function corCat(id){const r=raizCat(id),i=r?principais('desp').findIndex(c=>c.id===r.id):-1;return i>=0&&i<7?`var(--c${i+1})`:'var(--c-outras)'}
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

// Resumo de cada conta e cartão cadastrado, logo abaixo do saldo do mês.
function resumoContas(){
  if(!S.contas.length)return `<section class="card"><div class="head"><h2>Suas contas</h2><span class="sp"></span><a class="btn sm" href="#contas">Cadastrar conta</a></div><p class="empty">Cadastre suas contas e cartões para ver o valor de cada um aqui.</p></section>`;
  const mes=hoje().slice(0,7),contas=S.contas.filter(c=>c.tipo!=='Cartão de crédito'),cartoes=S.contas.filter(c=>c.tipo==='Cartão de crédito');
  const total=contas.reduce((a,c)=>a+saldoConta(c),0);
  const item=(c,cartao)=>{const v=cartao?S.tx.filter(t=>t.contaId===c.id&&t.tipo==='desp'&&t.data.startsWith(mes)).reduce((a,t)=>a+t.valor,0):saldoConta(c);
    return `<a class="mini-conta" href="#${cartao?'cartoes':'contas'}"><span>${esc(c.nome)}</span><b class="${!cartao&&v<0?'neg':''}">${brl(v)}</b><small>${cartao?'Gasto no mês'+(c.venc?' · vence dia '+esc(c.venc):''):esc(c.tipo)}</small></a>`};
  return `<section class="card"><div class="head"><h2>Suas contas</h2><span class="sp"></span>${contas.length?`<span class="muted">Saldo somado: <b class="${total<0?'neg':''}" style="color:var(--ink)">${brl(total)}</b></span>`:''}</div>
  <div class="mini-contas">${contas.map(c=>item(c,false)).join('')}${cartoes.map(c=>item(c,true)).join('')}</div></section>`;
}

/* ---------- telas ---------- */
const V={};
V.inicio=()=>{
  const r=resumo(U.mes),saldo=r.rec-r.pago,h=hoje();
  const pend=S.tx.filter(t=>!t.pago).sort((a,b)=>a.data.localeCompare(b.data));
  const atras=pend.filter(t=>t.data<h&&t.tipo==='desp'),logo=pend.filter(t=>t.tipo==='desp'&&t.data>=h&&difDias(t.data,h)<=S.cfg.antec);
  const tar=S.tarefas.filter(t=>!t.feito).sort((a,b)=>(a.prazo||'9').localeCompare(b.prazo||'9')).slice(0,5);
  return `${S.cfg.exemplo?`<div class="banner"><div><b>Você está vendo dados de exemplo.</b> Eles mostram como o painel funciona.</div><span class="sp"></span><button class="btn pri" data-a="zerar">Apagar exemplos e começar</button></div>`:''}
  ${atras.length?`<div class="banner alert"><div><b>${atras.length} ${atras.length===1?'pagamento atrasado':'pagamentos atrasados'}</b>, somando ${brl(atras.reduce((a,t)=>a+t.valor,0))}.</div><span class="sp"></span><a class="btn" href="#pagamentos">Ver pagamentos</a></div>`:''}
  ${logo.length?`<div class="banner soon"><div><b>${logo.length} ${logo.length===1?'conta vence':'contas vencem'} nos próximos ${S.cfg.antec} dias</b>: ${logo.slice(0,3).map(t=>esc(t.desc)).join(', ')}${logo.length>3?'…':''}</div><span class="sp"></span><a class="btn" href="#pagamentos">Ver pagamentos</a></div>`:''}
  <div class="dash">
  <section class="card d-saldo"><div class="head"><h3>Saldo do mês</h3><span class="sp"></span>${seletorMes()}</div>
    <div class="big ${saldo<0?'neg':''}">${brl(saldo)}</div>
    <div class="kpis"><div class="kpi"><span>Recebido</span><b class="pos">${brl(r.rec)}</b></div><div class="kpi"><span>Pago</span><b>${brl(r.pago)}</b></div>${(()=>{
      // Gasto no cartão de crédito neste mês (todos os cartões), com o detalhe de cada um ao passar o mouse.
      const cartoes=S.contas.filter(c=>c.tipo==='Cartão de crédito');if(!cartoes.length)return '';
      const por=cartoes.map(c=>({c,v:semTransf().filter(t=>t.tipo==='desp'&&t.contaId===c.id&&t.data.startsWith(U.mes)).reduce((a,t)=>a+t.valor,0)}));
      const tot=por.reduce((a,x)=>a+x.v,0),dica=por.map(x=>`${x.c.nome}: ${brl(x.v)}`).join(' · ');
      return `<a class="kpi kpi-link" href="#transacoes" data-a="verCartao" data-dica="${esc(dica)}"><span>No cartão de crédito</span><b>${brl(tot)}</b></a>`})()}<div class="kpi"><span>A pagar</span><b class="${r.aPagar?'neg':''}">${brl(r.aPagar)}</b></div><div class="kpi"><span>A receber</span><b>${brl(r.aReceber)}</b></div><div class="kpi"><span>Previsto no fim do mês</span><b>${brl(saldo+r.aReceber-r.aPagar)}</b></div></div>
    <div class="graf" data-g="saldo">${grafico(U.mes)}</div></section>
  <div class="d-contas">${resumoContas()}</div>
  <section class="card d-pizza"><h2>Gastos por categoria</h2>${pizza(U.mes)}</section>
  <section class="card d-es"><h2>Entradas e saídas, 6 meses</h2><div class="graf" data-g="es">${entradasSaidas(U.mes)}</div></section>
  <section class="card d-maiores"><h2>Maiores gastos por categoria</h2>${maioresGastos(U.mes)}</section>
  <section class="card d-radar"><h2>Radar de gastos por categoria</h2>${radarCats('desp',U.mes)}</section>
  <section class="card d-radar"><h2>Radar de receitas por categoria</h2>${radarCats('rec',U.mes)}</section>
  <section class="card d-pag"><div class="head"><h2>Próximos pagamentos</h2><span class="sp"></span><button class="btn sm pri" data-a="novaTx">Novo lançamento</button></div>${lista(pend.slice(0,6).map(linhaTx),'Nenhum pagamento pendente.')}</section>
  <section class="card d-hoje"><div class="head"><h2>Hoje</h2><span class="sp"></span><a class="btn sm" href="#agenda">Agenda</a></div>
    ${lista(eventosDo(h).map(e=>`<li class="row"><div class="when">${esc(e.ini||'')}</div><div class="what"><b>${esc(e.titulo)}</b><span>${esc(e.local||'')}</span></div></li>`),'Nenhum compromisso hoje.')}
    <h3>Tarefas pendentes</h3>${lista(tar.map(linhaTarefa),'Nenhuma tarefa pendente.')}</section>
  <div class="d-resumo">${resumoDoMes(U.mes)}</div>
  </div>`;
};
V.pagamentos=()=>{
  const h=hoje(),pend=S.tx.filter(t=>!t.pago).sort((a,b)=>a.data.localeCompare(b.data));
  const g=[['Atrasados',pend.filter(t=>t.data<h)],['Próximos 7 dias',pend.filter(t=>t.data>=h&&difDias(t.data,h)<=7)],['Mais adiante',pend.filter(t=>difDias(t.data,h)>7)]];
  const fq={mensal:'Todo mês',semanal:'Toda semana',anual:'Todo ano'};
  return `<div class="head"><h1>Pagamentos</h1><span class="sp"></span><button class="btn" data-a="novaRec">Nova conta recorrente</button><button class="btn pri" data-a="novaTx">Novo lançamento</button></div>
  ${pend.length?'':'<section class="card"><p class="empty">Nada pendente. Lance uma conta a pagar ou crie uma conta recorrente.</p></section>'}
  ${g.filter(x=>x[1].length).map(x=>`<section class="card"><div class="head"><h2>${x[0]}</h2><span class="sp"></span><b>${brl(x[1].reduce((a,t)=>a+(t.tipo==='desp'?t.valor:0),0))} a pagar</b></div>${lista(x[1].map(linhaTx),'')}</section>`).join('')}
  <section class="card"><h2>Contas recorrentes</h2><p class="muted">O painel lança sozinho as próximas ocorrências, até o fim do mês que vem.</p>
  ${lista(S.rec.map(r=>`<li class="row"><div class="what"><b>${esc(r.desc)}</b><span>${fq[r.freq]||''} · próxima a lançar: ${fmtDia(r.prox)}${r.fim?' · até '+fmtDia(r.fim):''}</span></div><div class="val ${r.tipo==='rec'?'rec':'desp'}">${r.tipo==='desp'?'−':'+'} ${brl(r.valor)}</div><div class="acts"><button class="btn sm ghost" data-a="editRec" data-id="${esc(r.id)}">Editar</button></div></li>`),'Nenhuma conta recorrente.')}</section>`;
};
V.transacoes=()=>{
  // Filtro por conta: '' = todas, 'cartoes' = todos os cartões de crédito, ou o id de uma conta/cartão.
  const cartoes=S.contas.filter(ehCartao),f=U.filtroConta||'';
  const passa=t=>!f||(f==='cartoes'?cartoes.some(c=>c.id===t.contaId)&&t.tipo==='desp':t.contaId===f);
  const q=U.busca.toLowerCase(),l=S.tx.filter(t=>t.data.startsWith(U.mes)&&passa(t)&&(!q||t.desc.toLowerCase().includes(q))).sort((a,b)=>b.data.localeCompare(a.data)),r=resumo(U.mes);
  const nomeFiltro=f==='cartoes'?'cartões de crédito':(S.contas.find(c=>c.id===f)||{}).nome;
  const kpis=f?`<div class="kpi"><span>Total ${f==='cartoes'?'gasto nos cartões':'em '+esc(nomeFiltro||'')}</span><b>${brl(l.filter(t=>t.tipo==='desp'&&!t.transf).reduce((a,t)=>a+t.valor,0))}</b></div><div class="kpi"><span>Lançamentos</span><b>${l.length}</b></div>`
    :`<div class="kpi"><span>Recebido</span><b class="pos">${brl(r.rec)}</b></div><div class="kpi"><span>Pago</span><b>${brl(r.pago)}</b></div><div class="kpi"><span>Pendente</span><b>${brl(r.aPagar)}</b></div>`;
  return `<div class="head"><h1>Transações</h1><span class="sp"></span><button class="btn" data-a="importar">Importar extrato do banco</button><button class="btn pri" data-a="novaTx">Novo lançamento</button></div>
  <section class="card"><div class="tools">${seletorMes()}<select id="filtro-conta" aria-label="Filtrar por conta ou cartão"><option value="">Todas as contas</option>${cartoes.length?`<option value="cartoes"${f==='cartoes'?' selected':''}>Só cartões de crédito</option>`:''}${S.contas.map(c=>`<option value="${esc(c.id)}"${f===c.id?' selected':''}>${esc(c.nome)}</option>`).join('')}</select>
    ${f?`<button class="btn sm ghost" data-a="limparFiltro">Limpar filtro ✕</button>`:''}<span class="sp"></span><input type="search" id="busca" placeholder="Buscar descrição" value="${esc(U.busca)}" aria-label="Buscar descrição"></div>
  <div class="kpis">${kpis}</div>
  ${lista(l.map(linhaTx),f?`Nenhum lançamento em ${esc(nomeFiltro||'')} neste mês.`:'Nenhum lançamento neste mês.')}</section>
  <p class="muted">Para trazer os lançamentos do banco, baixe o extrato em OFX ou CSV no site do seu banco e use o botão de importar. Contas pendentes com o mesmo valor são dadas como pagas.</p>`;
};
const ehCartao=c=>c.tipo==='Cartão de crédito';
V.contas=()=>{
  const l=S.contas.filter(c=>!ehCartao(c)),total=l.reduce((a,c)=>a+saldoConta(c),0);
  return `<div class="head"><h1>Contas</h1><span class="sp"></span><button class="btn pri" data-a="novaConta">Nova conta</button></div>
  ${l.length?`<section class="card"><div class="kpis"><div class="kpi"><span>Saldo somado das contas</span><b class="${total<0?'neg':''}">${brl(total)}</b></div><div class="kpi"><span>Contas</span><b>${l.length}</b></div></div></section>`:'<section class="card"><p class="empty">Cadastre suas contas bancárias, poupança e dinheiro para acompanhar o saldo de cada uma.</p></section>'}
  <div class="grid2">${l.map(c=>{const s=saldoConta(c);
    return `<section class="card"><div class="head"><div><h2>${esc(c.nome)}</h2><span class="muted">${esc(c.tipo)}</span></div><span class="sp"></span><button class="btn sm ghost" data-a="editConta" data-id="${esc(c.id)}">Editar</button></div>
    <div class="big ${s<0?'neg':''}" style="font-size:30px">${brl(s)}</div><span class="muted">Saldo atual, contando só o que já foi pago ou recebido</span></section>`}).join('')}</div>`;
};
V.cartoes=()=>{
  const mes=hoje().slice(0,7),l=S.contas.filter(ehCartao);
  const doCartao=c=>S.tx.filter(t=>t.contaId===c.id&&t.tipo==='desp');
  const totMes=l.reduce((a,c)=>a+doCartao(c).filter(t=>t.data.startsWith(mes)).reduce((s,t)=>s+t.valor,0),0);
  const totFut=l.reduce((a,c)=>a+doCartao(c).filter(t=>t.data.slice(0,7)>mes).reduce((s,t)=>s+t.valor,0),0);
  return `<div class="head"><h1>Cartões</h1><span class="sp"></span><button class="btn pri" data-a="novoCartao">Novo cartão</button></div>
  ${l.length?`<section class="card"><div class="kpis"><div class="kpi"><span>Gasto nos cartões neste mês</span><b>${brl(totMes)}</b></div><div class="kpi"><span>Já lançado para os próximos meses</span><b>${brl(totFut)}</b></div><div class="kpi"><span>Cartões</span><b>${l.length}</b></div></div></section>`:'<section class="card"><p class="empty">Cadastre seus cartões de crédito para acompanhar o gasto e as parcelas de cada um.</p></section>'}
  <div class="grid2">${l.map(c=>{const tx=doCartao(c),gasto=tx.filter(t=>t.data.startsWith(mes)).reduce((a,t)=>a+t.valor,0),fut=tx.filter(t=>t.data.slice(0,7)>mes),futV=fut.reduce((a,t)=>a+t.valor,0);
    return `<section class="card"><div class="head"><div><h2>${esc(c.nome)}</h2><span class="muted">Cartão de crédito${c.venc?' · vence dia '+esc(c.venc):''}</span></div><span class="sp"></span><button class="btn sm ghost" data-a="editConta" data-id="${esc(c.id)}">Editar</button></div>
    <div class="big" style="font-size:30px">${brl(gasto)}</div><span class="muted">Gasto neste mês</span>
    ${fut.length?`<span class="muted">Próximos meses: ${brl(futV)} em ${fut.length} ${fut.length===1?'lançamento':'lançamentos'}</span>`:''}</section>`}).join('')}</div>`;
};
V.agenda=()=>{
  const [y,m]=U.agMes.split('-').map(Number),ini=new Date(y,m-1,1).getDay(),n=new Date(y,m,0).getDate(),h=hoje();let cel='';
  for(let i=0;i<ini;i++)cel+='<span></span>';
  for(let d=1;d<=n;d++){const dia=U.agMes+'-'+p2(d),q=eventosDo(dia).length;cel+=`<button class="${dia===h?'hoje ':''}${dia===U.agDia?'sel':''}" data-a="dia" data-d="${dia}" aria-label="${d}, ${q} compromissos">${d}<em>${'•'.repeat(Math.min(q,3))}</em></button>`}
  const ev=eventosDo(U.agDia),fq={semanal:'toda semana',mensal:'todo mês'};
  return `<div class="head"><h1>Agenda</h1><span class="sp"></span><button class="btn pri" data-a="novoEv">Novo compromisso</button></div>
  <div class="grid2"><section class="card"><div class="head">${seletorMes('agMes')}<span class="sp"></span><button class="btn sm" data-a="agHoje">Hoje</button></div>
  <div class="cal">${['D','S','T','Q','Q','S','S'].map(x=>`<span class="dow">${x}</span>`).join('')}${cel}</div></section>
  <section class="card"><h2>${dt(U.agDia).toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'})}</h2>
  ${lista(ev.map(e=>`<li class="row"><div class="when">${esc(e.ini||'')}</div><div class="what"><b>${esc(e.titulo)}</b><span>${[e.fim?'até '+e.fim:'',e.local,fq[e.freq]?'repete '+fq[e.freq]:'',nomeDe(S.pessoas,e.pessoaId)].filter(Boolean).map(esc).join(' · ')}</span></div><div class="acts"><button class="btn sm ghost" data-a="editEv" data-id="${esc(e.id)}">Editar</button></div></li>`),'Dia livre.')}</section></div>`;
};
function linhaTarefa(t){
  const d=t.prazo&&!t.feito?difDias(t.prazo,hoje()):null;
  return `<li class="row task"><label class="chk"><input type="checkbox" data-a="feito" data-id="${esc(t.id)}"${t.feito?' checked':''} aria-label="Concluir ${esc(t.titulo)}"></label>
  <div class="what"><b class="${t.feito?'done':''}">${esc(t.titulo)}</b><span>${[t.proj,t.prazo?'prazo '+fmtDia(t.prazo):''].filter(Boolean).map(esc).join(' · ')}</span></div>
  ${d!==null&&d<0?'<span class="pill bad">Atrasada</span>':d===0?'<span class="pill warn">Hoje</span>':''}${t.prio&&t.prio!=='Normal'?`<span class="pill ${t.prio==='Urgente'?'bad':'warn'}">${esc(t.prio)}</span>`:''}
  <div class="acts"><button class="btn sm ghost" data-a="editTar" data-id="${esc(t.id)}">Editar</button></div></li>`;
}
V.tarefas=()=>{
  const l=S.tarefas.filter(t=>U.tarVer==='pendentes'?!t.feito:t.feito).sort((a,b)=>(a.prazo||'9').localeCompare(b.prazo||'9'));
  return `<div class="head"><h1>Tarefas</h1><span class="sp"></span><button class="btn pri" data-a="novaTar">Nova tarefa</button></div>
  <section class="card"><div class="tools"><button class="btn sm ${U.tarVer==='pendentes'?'pri':''}" data-a="tarVer" data-v="pendentes">Pendentes (${S.tarefas.filter(t=>!t.feito).length})</button><button class="btn sm ${U.tarVer==='feitas'?'pri':''}" data-a="tarVer" data-v="feitas">Concluídas (${S.tarefas.filter(t=>t.feito).length})</button></div>
  ${lista(l.map(linhaTarefa),U.tarVer==='pendentes'?'Nenhuma tarefa pendente.':'Nenhuma tarefa concluída.')}</section>`;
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
    <label class="fld"><span>Nome do painel</span><input id="cfg-nome" value="${esc(S.cfg.nome)}" maxlength="30"></label>
    <label class="fld"><span>Avisar quantos dias antes do vencimento</span><input id="cfg-antec" type="number" min="0" max="30" value="${esc(S.cfg.antec)}"></label>
    <div><button class="btn pri" data-a="salvarCfg">Salvar ajustes</button></div>
    <h3>Cores dos gráficos</h3>
    ${(()=>{const atual=S.cfg.paleta&&PALETAS[S.cfg.paleta]?S.cfg.paleta:'profissional',cores=p=>(temaAtual()==='dark'?p.escuro:p.claro).map(c=>`<i style="background:${c}"></i>`).join('');
      return `<div class="pal-box${U.palAberta?' aberta':''}"><button type="button" class="pal-cab" data-a="palToggle" aria-expanded="${!!U.palAberta}"><span class="pal-atual"><b>${esc(PALETAS[atual].nome)}</b><span class="cores">${cores(PALETAS[atual])}</span></span><span class="pal-trocar">Trocar paleta</span></button><div class="pal-corpo"><div>
      <div class="paletas" role="group" aria-label="Paleta de cores dos gráficos">${Object.entries(PALETAS).map(([id,p])=>`<button type="button" class="paleta" data-a="paleta" data-id="${id}" aria-pressed="${atual===id}"><span>${esc(p.nome)}</span><span class="cores">${cores(p)}</span></button>`).join('')}</div></div></div></div>`})()}
    <p class="muted" style="margin:0">Clique em "Trocar paleta" para ver as ${Object.keys(PALETAS).length} opções. Todas foram conferidas para quem tem daltonismo.</p></section>
  <section class="card"><h2>Categorias</h2><p class="muted">Suas categorias e subcategorias ficam na aba Categorias.</p><div><a class="btn" href="#categorias">Abrir categorias</a></div></section>
  <section class="card"><h2>Backup</h2><p class="muted">Guarde uma cópia dos seus dados ou traga uma cópia de volta.</p><div class="tools"><button class="btn" data-a="backup">Baixar backup</button><button class="btn" data-a="restaurar">Restaurar backup</button></div></section>
  ${Store.modo==='servidor'?`<section class="card"><h2>WhatsApp e acesso</h2><p class="muted">Mande gastos, receitas, tarefas, compromissos e cartões pelo WhatsApp. Mande "ajuda" para ver exemplos. O que chegar por lá aparece aqui em até 15 segundos.</p><div><button class="btn" data-a="sair">Sair deste aparelho</button></div></section>`:''}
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

const ROTAS=[['inicio','Início'],['pagamentos','Pagamentos'],['transacoes','Transações'],['contas','Contas'],['cartoes','Cartões'],['agenda','Agenda'],['tarefas','Tarefas'],['planejamento','Planejamento'],['categorias','Categorias'],['pessoas','Pessoas'],['ajustes','Ajustes'],['atalhos','Atalhos']];
const rota=()=>{const h=location.hash.slice(1);return V[h]?h:'inicio'};
function render(){
  const r=rota();$('#marca').textContent=S.cfg.nome||'Meu painel';aplicarPaleta(S.cfg.paleta||'profissional');
  const fechado=document.querySelector('.shell').classList.contains('nav-fechada');
  $('#nav').innerHTML=`<button type="button" class="nav-seta" data-a="menu" aria-expanded="${!fechado}" aria-label="${fechado?'Mostrar o menu':'Esconder o menu'}" title="${fechado?'Mostrar o menu':'Esconder o menu'}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`+
    `<button type="button" class="nav-mais" data-a="mais" aria-haspopup="menu" aria-expanded="false" aria-label="Novo lançamento"${fechado?' data-dica="Novo lançamento"':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14 M5 12h14"/></svg><span class="nav-txt">Novo lançamento</span></button>`+
    ROTAS.map(x=>`<a href="#${x[0]}"${x[0]===r?' aria-current="page"':''}${fechado?` data-dica="${x[1]}"`:''} aria-label="${x[1]}"><svg class="nav-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONES[x[0]]||''}"/></svg><span class="nav-txt">${x[1]}</span></a>`).join('');
  $('#main').innerHTML=(Store.papel==='leitura'&&Store.modo==='servidor'?'<div class="banner"><div><b>Somente leitura.</b> Você pode ver tudo, mas não pode lançar nem alterar nada.</div></div>':'')+V[r]();ajustarGraficos();
}

/* ---------- formulário genérico ---------- */
let F=null;
function abrirForm(cfg){
  F=cfg;const v=cfg.valores||{};
  const campos=cfg.campos.map(c=>{const id='f-'+c.k,val=v[c.k];let inp;
    if(c.t==='check')return `<label class="chk"><input type="checkbox" id="${id}"${val?' checked':''}> ${esc(c.l)}</label>`;
    if(c.t==='select')inp=`<select id="${id}">${c.o.map(o=>`<option value="${esc(o.v)}"${String(val??'')===String(o.v)?' selected':''}>${esc(o.t)}</option>`).join('')}</select>`;
    else if(c.t==='area')inp=`<textarea id="${id}" rows="4">${esc(val??'')}</textarea>`;
    else if(c.t==='money')inp=`<input id="${id}" inputmode="decimal" placeholder="0,00" value="${val!=null?esc((val/100).toFixed(2).replace('.',',')):''}">`;
    else inp=`<input id="${id}" type="${c.t||'text'}" value="${esc(val??'')}">`;
    return `<label class="fld"><span>${esc(c.l)}</span>${inp}</label>`}).join('');
  const m=$('#modal');
  m.innerHTML=`<div class="scrim" data-a="fechar"></div><form class="sheet" id="form" novalidate><h2>${esc(cfg.titulo)}</h2>${campos}<p class="err" id="f-err" role="alert"></p>
  <div class="sheet-foot">${cfg.excluir?'<button type="button" class="btn danger" data-a="excluirForm" data-duplo="1">Excluir</button>':''}<span class="sp"></span><button type="button" class="btn ghost" data-a="fechar">Cancelar</button><button class="btn pri">${esc(cfg.botao||'Salvar')}</button></div></form>`;
  m.hidden=false;const p=m.querySelector('input,select');if(p)p.focus();
}
function fechar(){$('#modal').hidden=true;$('#modal').innerHTML='';F=null}
document.addEventListener('submit',e=>{
  e.preventDefault();if(!F||e.target.id!=='form')return;const o={};
  for(const c of F.campos){const el=$('#f-'+c.k);
    if(c.t==='check')o[c.k]=el.checked;
    else if(c.t==='money'){const n=parseMoney(el.value);if(!(n>0)&&c.req!==false){$('#f-err').textContent='Informe um valor maior que zero em "'+c.l+'".';el.focus();return}o[c.k]=isNaN(n)?0:n}
    else{o[c.k]=el.value.trim();if(c.req&&!o[c.k]){$('#f-err').textContent='Preencha "'+c.l+'".';el.focus();return}}}
  const erro=F.salvar(o);if(erro){$('#f-err').textContent=erro;return}
  fechar();render();
});
const op=(l,vazioTxt)=>[{v:'',t:vazioTxt}].concat(l.map(x=>({v:x.id,t:x.nome})));

/* ---------- formulários de cada coisa ---------- */
function formTx(t,padrao,titulo){
  if(t&&t.transf)return formTransf(t); // transferência tem formulário próprio
  const novo=!t;
  abrirForm({titulo:titulo||(novo?'Novo lançamento':'Editar lançamento'),valores:t||{tipo:'desp',data:hoje(),pago:false,parc:1,...(padrao||{})},
    campos:[{k:'tipo',l:'Tipo',t:'select',o:[{v:'desp',t:'Despesa'},{v:'rec',t:'Receita'}]},{k:'desc',l:'Descrição',req:true},{k:'valor',l:'Valor (R$)',t:'money'},{k:'data',l:'Data ou vencimento',t:'date',req:true},
      {k:'catId',l:'Categoria',t:'select',o:opCats('Sem categoria')},{k:'contaId',l:'Conta ou cartão',t:'select',o:op(S.contas,'Sem conta')},{k:'pessoaId',l:'Pessoa',t:'select',o:op(S.pessoas,'Ninguém')}]
      .concat(novo?[{k:'parc',l:'Número de parcelas mensais',t:'number'}]:[],[{k:'pago',l:'Já foi pago ou recebido',t:'check'}]),
    salvar(o){
      if(novo){const n=Math.min(48,Math.max(1,parseInt(o.parc)||1)),dia=dt(o.data).getDate(),datas=[];delete o.parc;
        for(let i=0;i<n;i++){const d=addMeses(o.data,i,dia);S.tx.push({...o,id:uid(),data:d,desc:n>1?`${o.desc} (${i+1}/${n})`:o.desc,pago:i===0?o.pago:false});datas.push(d)}
        salvarTx(...datas)}
      else{const ant=t.data;Object.assign(t,o);salvarTx(ant,t.data)}
    },
    excluir:novo?null:()=>{S.tx=S.tx.filter(x=>x!==t);salvarTx(t.data)}});
}
/* ---------- botão + : atalhos de lançamento ---------- */
function formCartao(){
  const cartoes=S.contas.filter(c=>c.tipo==='Cartão de crédito');
  if(!cartoes.length){abrirForm({titulo:'Nenhum cartão cadastrado',campos:[],botao:'Cadastrar cartão',salvar(){setTimeout(()=>formConta(null,true),0)}});$('#f-err').style.color='var(--ink)';$('#f-err').textContent='Cadastre um cartão de crédito primeiro para lançar despesas nele.';return}
  const novo=true;
  abrirForm({titulo:'Despesa no cartão',valores:{contaId:cartoes[0].id,data:hoje(),parc:1},
    campos:[{k:'desc',l:'Descrição',req:true},{k:'valor',l:'Valor total (R$)',t:'money'},{k:'contaId',l:'Cartão',t:'select',o:cartoes.map(c=>({v:c.id,t:c.nome}))},{k:'data',l:'Data da compra',t:'date',req:true},
      {k:'catId',l:'Categoria',t:'select',o:opCats('Sem categoria','desp')},{k:'parc',l:'Número de parcelas',t:'number'}],
    salvar(o){
      const n=Math.min(48,Math.max(1,parseInt(o.parc)||1)),dia=dt(o.data).getDate(),cada=Math.round(o.valor/n),datas=[];
      for(let i=0;i<n;i++){const d=addMeses(o.data,i,dia);
        S.tx.push({id:uid(),tipo:'desp',desc:n>1?`${o.desc} (${i+1}/${n})`:o.desc,valor:i===n-1?o.valor-cada*(n-1):cada,data:d,catId:o.catId,contaId:o.contaId,pessoaId:'',pago:true});datas.push(d)}
      salvarTx(...datas)}});
}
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
  m.innerHTML=[['maisDesp','Despesa','M12 5v14 M5 12h14','var(--neg)'],['maisRec','Receita','M12 19V5 M5 12l7-7 7 7','var(--pos)'],['maisCartao','Despesa no cartão','M3 6h18v12H3z M3 10h18 M7 15h4','var(--c1)'],['maisTransf','Transferência','M4 8h14 M14 4l4 4-4 4 M20 16H6 M10 12l-4 4 4 4','var(--c4)']]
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
  abrirForm({titulo:r?'Editar conta recorrente':'Nova conta recorrente',valores:r||{tipo:'desp',freq:'mensal',prox:hoje()},
    campos:[{k:'desc',l:'Descrição',req:true},{k:'valor',l:'Valor (R$)',t:'money'},{k:'tipo',l:'Tipo',t:'select',o:[{v:'desp',t:'Despesa'},{v:'rec',t:'Receita'}]},{k:'freq',l:'Repete',t:'select',o:[{v:'mensal',t:'Todo mês'},{v:'semanal',t:'Toda semana'},{v:'anual',t:'Todo ano'}]},
      {k:'prox',l:r?'Próximo vencimento a lançar':'Primeiro vencimento',t:'date',req:true},{k:'fim',l:'Termina em (opcional)',t:'date'},{k:'catId',l:'Categoria',t:'select',o:opCats('Sem categoria')},{k:'contaId',l:'Conta ou cartão',t:'select',o:op(S.contas,'Sem conta')}],
    salvar(o){o.dia=dt(o.prox).getDate();if(r)Object.assign(r,o);else S.rec.push({...o,id:uid()});salvar('rec');gerarRecorrencias()},
    excluir:r?()=>{const fora=S.tx.filter(t=>t.recId===r.id&&!t.pago);S.tx=S.tx.filter(t=>!fora.includes(t));S.rec=S.rec.filter(x=>x!==r);salvar('rec');salvarTx(...fora.map(t=>t.data))}:null});
}
function formConta(c,cartao){
  abrirForm({titulo:c?(ehCartao(c)?'Editar cartão':'Editar conta'):cartao?'Novo cartão':'Nova conta',valores:c||{tipo:cartao?'Cartão de crédito':'Conta corrente',saldo:0},
    campos:[{k:'nome',l:'Nome',req:true},{k:'tipo',l:'Tipo',t:'select',o:['Conta corrente','Poupança','Cartão de crédito','Dinheiro'].map(x=>({v:x,t:x}))},{k:'saldo',l:'Saldo inicial (R$)',t:'money',req:false},{k:'venc',l:'Dia do vencimento da fatura (só cartão)',t:'number'}],
    salvar(o){if(c)Object.assign(c,o);else S.contas.push({...o,id:uid()});salvar('contas')},
    excluir:c?()=>{S.contas=S.contas.filter(x=>x!==c);salvar('contas')}:null});
}
function formEv(e){
  abrirForm({titulo:e?'Editar compromisso':'Novo compromisso',valores:e||{data:U.agDia,ini:'09:00',fim:'10:00',freq:''},
    campos:[{k:'titulo',l:'Título',req:true},{k:'data',l:'Data',t:'date',req:true},{k:'ini',l:'Início',t:'time'},{k:'fim',l:'Fim',t:'time'},{k:'local',l:'Local ou link'},{k:'freq',l:'Repete',t:'select',o:[{v:'',t:'Não repete'},{v:'semanal',t:'Toda semana'},{v:'mensal',t:'Todo mês'}]},{k:'ate',l:'Repete até (opcional)',t:'date'},{k:'pessoaId',l:'Pessoa',t:'select',o:op(S.pessoas,'Ninguém')}],
    salvar(o){if(e)Object.assign(e,o);else S.eventos.push({...o,id:uid()});U.agDia=o.data;U.agMes=o.data.slice(0,7);salvar('eventos')},
    excluir:e?()=>{S.eventos=S.eventos.filter(x=>x!==e);salvar('eventos')}:null});
}
function formTar(t){
  abrirForm({titulo:t?'Editar tarefa':'Nova tarefa',valores:t||{prio:'Normal'},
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
    campos:[{k:'nome',l:'Nome',req:true},{k:'tipo',l:'Tipo',t:'select',o:[{v:'desp',t:'Despesa'},{v:'rec',t:'Receita'}]}].concat(temFilhas?[]:[{k:'pai',l:'Dentro de qual categoria (para subcategoria)',t:'select',o:opPai}]),
    salvar(o){
      if(o.pai){const p=S.cats.find(x=>x.id===o.pai);if(p)o.tipo=p.tipo}else o.pai='';
      const dup=S.cats.some(x=>x!==c&&x.pai===o.pai&&x.nome.toLowerCase()===o.nome.toLowerCase());if(dup)return 'Já existe uma categoria com esse nome aqui.';
      if(c){Object.assign(c,o);filhas(c.id).forEach(f=>f.tipo=c.tipo)}else S.cats.push({...o,id:uid()});salvar('cats')},
    excluir:c?()=>{filhas(c.id).forEach(f=>f.pai='');S.cats=S.cats.filter(x=>x!==c);salvar('cats')}:null});
}
V.categorias=()=>{
  const usoDe=id=>S.tx.filter(t=>t.catId===id).length;
  const bloco=tipo=>{const l=principais(tipo);return lista(l.map(c=>{const fs=filhas(c.id);
    return `<li class="row cat-pai"><span class="cat-cor" style="background:${tipo==='desp'?corCat(c.id):'var(--pos)'}"></span><div class="what"><b>${esc(c.nome)}</b><span>${fs.length?fs.length+(fs.length===1?' subcategoria':' subcategorias'):'Sem subcategorias'} · ${usoDe(c.id)} lançamentos</span></div>
      <div class="acts"><button class="btn sm ghost" data-a="novaSub" data-id="${esc(c.id)}">+ Subcategoria</button><button class="btn sm ghost" data-a="editCat" data-id="${esc(c.id)}">Editar</button></div></li>`+
      fs.map(f=>`<li class="row cat-sub"><div class="what"><b>› ${esc(f.nome)}</b><span>${usoDe(f.id)} lançamentos</span></div><div class="acts"><button class="btn sm ghost" data-a="editCat" data-id="${esc(f.id)}">Editar</button></div></li>`).join('')}),'Nenhuma categoria.')};
  return `<div class="head"><h1>Categorias</h1><span class="sp"></span><button class="btn pri" data-a="novaCat">Nova categoria</button></div>
  <section class="card"><p class="muted" style="margin:0">Crie categorias principais e, dentro delas, subcategorias (ex.: Alimentação › Mercado, Alimentação › Restaurante). Nos gráficos, as subcategorias somam na categoria principal. A cor de cada categoria nos gráficos vem da paleta escolhida em Ajustes.</p></section>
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
  pagar(el){const t=achar(S.tx,el.dataset.id);if(t){t.pago=true;salvarTx(t.data);render()}},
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
  async sair(){try{await fetch('/api/sair',{method:'POST',headers:{authorization:'Bearer '+Store.token}})}catch(e){}guardarToken('');location.reload()},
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
  limparFiltro(){U.filtroConta='';render()},
  mais(el){$('#mais-menu')?fecharMaisMenu():abrirMaisMenu(el)},
  maisDesp(){fecharMaisMenu();formTx(null,{tipo:'desp',pago:true},'Nova despesa')},
  maisRec(){fecharMaisMenu();formTx(null,{tipo:'rec',pago:true},'Nova receita')},
  maisCartao(){fecharMaisMenu();formCartao()},
  maisTransf(){fecharMaisMenu();formTransf()},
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
  salvarCfg(){S.cfg.nome=$('#cfg-nome').value.trim()||'Meu painel';S.cfg.antec=Math.min(30,Math.max(0,parseInt($('#cfg-antec').value)||0));salvar('cfg');render()},
  async backup(){
    const dados=JSON.stringify({cfg:S.cfg,contas:S.contas,cats:S.cats,rec:S.rec,eventos:S.eventos,tarefas:S.tarefas,pessoas:S.pessoas,tx:S.tx},null,1);let ok=false;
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
const LEITURA_OK=new Set(['verCartao','limparFiltro','mes','dia','agHoje','tarVer','tema','sair','menu','palToggle','paleta','fechar','modeloAtivo']);
document.addEventListener('change',e=>{if(e.target.id==='filtro-conta'){U.filtroConta=e.target.value;render();return}});
document.addEventListener('change',e=>{const el=e.target;if(el.dataset&&el.dataset.a==='feito'){if(document.body.classList.contains('leitura')){el.checked=!el.checked;return}const t=achar(S.tarefas,el.dataset.id);if(t){t.feito=el.checked;salvar('tarefas');render()}}});
document.addEventListener('input',e=>{if(e.target.id==='busca'){U.busca=e.target.value;const pos=e.target.selectionStart;render();const b=$('#busca');b.focus();b.setSelectionRange(pos,pos)}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#modal').hidden)fechar()});
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0)});

/* ---------- início ---------- */
(async()=>{
  const m=await Store.init(),chaves=Object.keys(m);
  if(chaves.length){const s=vazio();for(const k of FATIAS)if(m[k]!==undefined)s[k]=m[k];s.cfg=Object.assign(vazio().cfg,s.cfg);s.tx=chaves.filter(k=>k.startsWith('tx-')).flatMap(k=>Array.isArray(m[k])?m[k]:[]);S=s;tudoSalvo=true}
  else S=Store.modo==='servidor'?vazio():exemplos();
  gerarRecorrencias();status();render();
})();
