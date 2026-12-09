/* Hibraw: financiamentos, consórcios, previdência privada e investimentos ligados ao resto do painel.
   Funções puras sobre o estado S da página (S.inv, S.tx, S.contas, S.cfg.metas, S.invlog). Nada de tela aqui.
   Toda parcela, aporte, lance, antecipação, crédito ou resgate vira um lançamento de verdade em S.tx, ligado pelo campo `inv`:
   - parcelas de financiamento e consórcio: despesas (entram no gasto do mês, na agenda, em Pagamentos e nas tarefas);
   - aportes e resgates de investimento/previdência e crédito de consórcio: transferências (mexem no saldo da conta, não são gasto
     nem receita); o rendimento líquido de um resgate entra como receita na categoria "Rendimentos".
   Parcelas futuras são lançadas aos poucos (até o fim do mês que vem), como as contas recorrentes. */
(function(g){
'use strict';
const C=g.HCalc;
const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);

const TIPOS={financiamento:'Financiamento',consorcio:'Consórcio',previdencia:'Previdência privada',cdb:'CDB',lci:'LCI',lca:'LCA',
  tesouro:'Tesouro Direto',fundo_rf:'Fundo de renda fixa',acoes:'Ações',fii:'Fundo imobiliário (FII)',poupanca:'Poupança',cripto:'Criptoativo',outro:'Outro investimento'};
const STATUS={ativo:'Ativo',quitado:'Quitado',contemplado:'Contemplado',cancelado:'Cancelado',vencido:'Vencido',resgatado:'Resgatado'};
const RENDA_FIXA=new Set(['cdb','tesouro','fundo_rf']),ISENTOS=new Set(['lci','lca','poupanca']),SEM_IR_AUTO=new Set(['acoes','fii','cripto','outro']);
const grupo=tipo=>tipo==='financiamento'?'fin':tipo==='consorcio'?'cons':tipo==='previdencia'?'prev':'inv';
const temParcelas=inv=>{const gr=grupo(inv.tipo);return gr==='fin'||gr==='cons'||(gr==='prev'&&inv.prev&&inv.prev.aporteMensal>0)};
const vinculados=(S,id)=>S.tx.filter(t=>t.inv===id);
const encerrado=inv=>inv.status==='cancelado'||inv.status==='resgatado'||inv.status==='quitado';

/* ---------- cronograma ---------- */
function cronograma(inv){
  const gr=grupo(inv.tipo);
  if(gr==='fin'){const f=inv.fin||{};return {linhas:C.tabelaFinanciamento(f),primeira:f.primeira||inv.inicio}}
  if(gr==='cons'){const c=inv.cons||{},r=C.tabelaConsorcio(c);return {...r,primeira:c.primeira||inv.inicio}}
  if(gr==='prev'){const p=inv.prev||{};if(!(p.aporteMensal>0))return {linhas:[],primeira:inv.inicio};
    const prim=p.primeira||inv.inicio,fim=inv.fim||C.addMeses(prim,600),l=[];
    for(let n=1;n<=600;n++){const d=C.addMeses(prim,n-1,+prim.slice(8));if(d>fim)break;l.push({n,parcela:Math.round(p.aporteMensal)})}
    return {linhas:l,primeira:prim};
  }
  return {linhas:[],primeira:inv.inicio};
}
const dataParcela=(cr,n)=>C.addMeses(cr.primeira,n-1,+cr.primeira.slice(8));
const pagasAntes=inv=>Math.max(0,Math.round(+((inv.fin||inv.cons||{}).pagasAntes)||0));
// Parcelas pagas = as que já estavam pagas antes do cadastro + as marcadas como pagas aqui.
const pagas=(S,inv)=>pagasAntes(inv)+vinculados(S,inv.id).filter(t=>t.invTipo==='parcela'&&t.pago).length;

/* ---------- lança, atualiza ou tira as parcelas ligadas ----------
   ctx = {hoje, catId(tipo) -> id da categoria, antec}. Devolve as datas mexidas (para salvar os meses certos).
   Nunca mexe em parcela já paga. Parcela pendente com valor ou data diferente do cronograma é corrigida;
   parcela pendente que não existe mais no cronograma (prazo menor, item encerrado) é removida. */
function sincronizar(S,inv,ctx){
  const datas=[];if(!temParcelas(inv)&&!vinculados(S,inv.id).some(t=>t.invTipo==='parcela'))return datas;
  const cr=cronograma(inv),limite=C.addMeses(ctx.hoje.slice(0,7)+'-01',2),gr=grupo(inv.tipo);
  const ativo=!encerrado(inv),antes=pagasAntes(inv),total=cr.linhas.length,quer=new Map();
  if(ativo)for(const l of cr.linhas){if(l.n<=antes)continue;const d=dataParcela(cr,l.n);if(d>=limite)break;quer.set(l.n,{l,d})}
  const existentes=vinculados(S,inv.id).filter(t=>t.invTipo==='parcela');
  for(const t of existentes){
    const q=quer.get(t.parc);
    if(t.pago){quer.delete(t.parc);continue}
    if(!q){S.tx.splice(S.tx.indexOf(t),1);datas.push(t.data);continue}
    if(t.ajustado){quer.delete(t.parc);continue} // valor ou data mudados à mão (ex.: reajuste): respeita
    const novo={valor:q.l.parcela,data:q.d,contaId:inv.contaId||'',desc:descParcela(inv,t.parc,total),lembrete:lembreteDe(inv)};
    if(Object.keys(novo).some(k=>t[k]!==novo[k])){datas.push(t.data,novo.data);Object.assign(t,novo)}
    quer.delete(t.parc);
  }
  for(const [n,q] of quer){
    const t={id:'inv-'+inv.id+'-'+n,inv:inv.id,invTipo:'parcela',parc:n,desc:descParcela(inv,n,total),valor:q.l.parcela,
      tipo:'desp',catId:ctx.catId(gr),contaId:inv.contaId||'',pessoaId:'',data:q.d,pago:false,lembrete:lembreteDe(inv)};
    if(gr==='prev')t.transf='inv-'+inv.id; // aporte mensal: dinheiro guardado, não é gasto
    S.tx.push(t);datas.push(q.d);
  }
  return datas;
}
const lembreteDe=inv=>inv.lembrete===''||inv.lembrete==null?null:Math.max(0,Math.min(60,+inv.lembrete||0));
function descParcela(inv,n,total){
  const gr=grupo(inv.tipo);
  return gr==='prev'?`Aporte ${inv.nome}`:`Parcela ${inv.nome} (${n}/${total})`; // a categoria (Financiamentos/Consórcios) já diz o tipo
}
// Quitado/encerrado quando todas as parcelas foram pagas.
function atualizarStatus(S,inv){
  const gr=grupo(inv.tipo);if(gr!=='fin'&&gr!=='cons')return false;
  const n=cronograma(inv).linhas.length,p=pagas(S,inv);
  if(n&&p>=n&&inv.status!=='quitado'&&inv.status!=='cancelado'){inv.status='quitado';return true}
  if(p<n&&inv.status==='quitado'){inv.status=gr==='cons'&&inv.cons&&inv.cons.contemplacao?'contemplado':'ativo';return true}
  return false;
}

/* ---------- saldos ---------- */
function saldoDevedor(S,inv){
  const gr=grupo(inv.tipo);if(gr!=='fin'&&gr!=='cons')return 0;if(inv.status==='cancelado')return 0;
  const cr=cronograma(inv),p=pagas(S,inv);
  if(p<=0){const base=gr==='fin'?Math.round(+inv.fin.principal||0):cr.total;return Math.max(0,base-(cr.linhas.extraInicial||cr.linhas.lanceInicial||0))}
  const l=cr.linhas[Math.min(p,cr.linhas.length)-1];return l?l.saldo:0;
}
// Consórcio antes da contemplação: o que foi pago para o fundo comum (sem taxa de administração e seguro) é um direito seu.
function fundoPago(S,inv){
  if(grupo(inv.tipo)!=='cons')return 0;const cr=cronograma(inv),p=pagas(S,inv);
  const lances=(inv.cons.lances||[]).filter(l=>!l.embutido).reduce((a,l)=>a+l.valor,0);
  return cr.linhas.slice(0,p).reduce((a,l)=>a+l.fundo,0)+Math.round(lances*(cr.total?cr.carta/cr.total:0));
}
// Lotes de aporte ainda dentro do investimento (o resgate consome os mais antigos primeiro).
function lotes(S,inv){
  const l=[];if(inv.valorInicial>0)l.push({data:inv.inicio,principal:Math.round(inv.valorInicial)});
  vinculados(S,inv.id).filter(t=>(t.invTipo==='aporte'||(t.invTipo==='parcela'&&grupo(inv.tipo)==='prev'))&&t.pago).sort((a,b)=>a.data.localeCompare(b.data)).forEach(t=>l.push({data:t.data,principal:t.valor}));
  l.sort((a,b)=>a.data.localeCompare(b.data));
  for(const r of (inv.resgates||[]).slice().sort((a,b)=>a.data.localeCompare(b.data))){
    let sai=r.principal;for(const x of l){if(sai<=0)break;const u=Math.min(x.principal,sai);x.principal-=u;sai-=u}
  }
  return l.filter(x=>x.principal>0);
}
const investido=(S,inv)=>Math.round(inv.valorInicial||0)+vinculados(S,inv.id).filter(t=>(t.invTipo==='aporte'||(t.invTipo==='parcela'&&grupo(inv.tipo)==='prev'))&&t.pago).reduce((a,t)=>a+t.valor,0);
const resgatado=inv=>(inv.resgates||[]).reduce((a,r)=>a+r.bruto,0);
// Valor atual: última atualização informada, mais aportes e menos resgates depois dela; sem atualização, estimado pela taxa (renda fixa) ou o valor aplicado.
function valorAtual(S,inv,hoje,idx){
  const gr=grupo(inv.tipo);if(gr==='fin'||gr==='cons'||inv.status==='resgatado'||inv.status==='cancelado')return 0;
  // Cripto com quantidade: quantidade × preço de mercado em reais (idx.cotacoes, buscado pelo painel). Sem cotação, cai nas regras de baixo.
  const cot=precoCripto(inv,idx);if(cot)return Math.round(qtdCripto(inv)*cot.brl*100);
  const vs=(inv.valores||[]).filter(v=>v.data<=hoje).sort((a,b)=>a.data.localeCompare(b.data)),ult=vs[vs.length-1];
  const movsDepois=d=>vinculados(S,inv.id).filter(t=>t.pago&&t.data>d&&(t.invTipo==='aporte'||(t.invTipo==='parcela'&&gr==='prev'))).reduce((a,t)=>a+t.valor,0)-(inv.resgates||[]).filter(r=>r.data>d).reduce((a,r)=>a+r.bruto,0);
  if(ult)return Math.max(0,ult.valor+movsDepois(ult.data));
  const ap=inv.apl||{},ls=lotes(S,inv);
  if(gr==='inv'&&ap.taxa>0&&(RENDA_FIXA.has(inv.tipo)||ISENTOS.has(inv.tipo))){
    const tx=C.taxaEfetivaAa(ap.indexador||'pre',ap.taxa,idx&&idx.cdiAa,idx&&idx.ipcaAa),fim=ap.vencimento&&ap.vencimento<hoje?ap.vencimento:hoje;
    return ls.reduce((a,l)=>a+C.corrigir(l.principal,tx,C.difDias(fim,l.data)),0);
  }
  return ls.reduce((a,l)=>a+l.principal,0);
}
const QTD=1e10;
const arredQtd=q=>Math.max(0,Math.round((+q||0)*QTD)/QTD);
const qtdCripto=inv=>arredQtd(inv.cripto&&inv.cripto.qtd);
function precoCripto(inv,idx){
  if(!inv.cripto||!inv.cripto.id||!idx||!idx.cotacoes)return null;
  const c=idx.cotacoes[inv.cripto.id];return c&&typeof c.brl==='number'&&c.brl>=0?c:null;
}
const resultado=(S,inv,hoje,idx)=>valorAtual(S,inv,hoje,idx)+resgatado(inv)-investido(S,inv);
function statusDe(inv,hoje){
  if(inv.status==='ativo'&&grupo(inv.tipo)==='inv'&&inv.apl&&inv.apl.vencimento&&inv.apl.vencimento<hoje)return 'vencido';
  return inv.status||'ativo';
}

/* ---------- patrimônio (painel, relatórios) ----------
   Contas (saldo) + metas + investimentos + previdência + consórcio pago antes da contemplação
   - saldo devedor de financiamentos - consórcio contemplado que falta pagar - compras de cartão ainda não pagas. */
function patrimonio(S,hoje,idx){
  const cartoes=new Set(S.contas.filter(c=>c.tipo==='Cartão de crédito').map(c=>c.id));
  const contas=S.contas.filter(c=>!cartoes.has(c.id)).reduce((a,c)=>a+(c.saldo||0)+S.tx.filter(t=>t.contaId===c.id&&t.pago).reduce((s,t)=>s+(t.tipo==='rec'?t.valor:-t.valor),0),0);
  const cartao=S.tx.filter(t=>cartoes.has(t.contaId)&&t.tipo==='desp'&&!t.pago&&!t.transf).reduce((a,t)=>a+t.valor,0);
  const metas=((S.cfg&&S.cfg.metas)||[]).reduce((a,m)=>a+(m.inicial||0)+S.tx.filter(t=>t.meta===m.id).reduce((s,t)=>s+(t.tipo==='desp'?t.valor:-t.valor),0),0);
  let investimentos=0,previdencia=0,consorcios=0,financiamentos=0,consorciosDevidos=0;const porTipo={};
  for(const inv of S.inv||[]){
    const gr=grupo(inv.tipo);
    if(gr==='inv'){const v=valorAtual(S,inv,hoje,idx);investimentos+=v;porTipo[inv.tipo]=(porTipo[inv.tipo]||0)+v}
    else if(gr==='prev'){const v=valorAtual(S,inv,hoje,idx);previdencia+=v;porTipo.previdencia=(porTipo.previdencia||0)+v}
    else if(gr==='fin')financiamentos+=saldoDevedor(S,inv);
    else if(inv.status!=='cancelado'){if(inv.cons&&inv.cons.contemplacao)consorciosDevidos+=saldoDevedor(S,inv);else{const v=fundoPago(S,inv);consorcios+=v;porTipo.consorcio=(porTipo.consorcio||0)+v}}
  }
  const ativos=contas+metas+investimentos+previdencia+consorcios,dividas=financiamentos+consorciosDevidos+cartao;
  return {contas,metas,investimentos,previdencia,consorcios,financiamentos,consorciosDevidos,cartao,ativos,dividas,total:ativos-dividas,porTipo};
}
// Compromissos do mês: parcelas (despesa) e aportes programados (transferência) ligados a estes módulos.
function doMes(S,mes){
  const l=S.tx.filter(t=>t.inv&&t.data.startsWith(mes)&&(t.invTipo==='parcela'||t.invTipo==='aporte'||t.invTipo==='extra'||t.invTipo==='lance'));
  const s=f=>l.filter(f).reduce((a,t)=>a+t.valor,0);
  return {parcelas:s(t=>!t.transf),aportes:s(t=>!!t.transf),pendente:s(t=>!t.pago),qtd:l.length};
}

/* ---------- movimentos ---------- */
const novoTx=(inv,o)=>({id:uid(),inv:inv.id,pessoaId:'',pago:true,catId:'',...o});
function aporte(S,inv,o){
  const t=novoTx(inv,{invTipo:'aporte',transf:'inv-'+inv.id,tipo:'desp',desc:`Aporte em ${inv.nome}`,valor:o.valor,data:o.data,contaId:o.contaId||inv.contaId||''});
  if(inv.cripto&&o.qtd>0){inv.cripto.qtd=arredQtd(qtdCripto(inv)+ +o.qtd);t.invQtd=arredQtd(o.qtd)} // comprou mais moedas
  S.tx.push(t);return t;
}
// Resgate: calcula o IR conforme o tipo, devolve o principal como transferência e o rendimento líquido como receita.
function simularResgate(S,inv,valor,data,idx,irManual){
  const saldo=valorAtual(S,inv,data,idx),ls=lotes(S,inv),gr=grupo(inv.tipo);
  let r;
  if(gr==='prev')r=C.irPrevidencia(inv.prev||{},ls,saldo,valor,data);
  else if(RENDA_FIXA.has(inv.tipo))r=C.irRendaFixa(ls,saldo,valor,data);
  else{r=C.irPorLotes(ls,saldo,valor,()=>0,'ganho');if(SEM_IR_AUTO.has(inv.tipo))r.ir=Math.max(0,Math.round(+irManual||0))}
  const bruto=Math.min(Math.round(valor),saldo);
  return {...r,bruto,saldo,liquido:bruto-r.ir,regra:gr==='prev'?(inv.prev&&inv.prev.regime==='progressivo'?'irPrevProgressivo':'irPrevRegressivo'):RENDA_FIXA.has(inv.tipo)?'irRendaFixa':ISENTOS.has(inv.tipo)?'isencoes':'manual'};
}
function resgate(S,inv,o,idx,catRend){
  const r=simularResgate(S,inv,o.valor,o.data,idx,o.ir);if(!(r.bruto>0))return null;
  const ganhoLiq=Math.max(0,r.ganho-r.ir),devolve=r.liquido-ganhoLiq,txIds=[],conta=o.contaId||inv.contaId||'';
  if(devolve>0){const t=novoTx(inv,{invTipo:'resgate',transf:'inv-'+inv.id,tipo:'rec',desc:`Resgate de ${inv.nome}`,valor:devolve,data:o.data,contaId:conta});S.tx.push(t);txIds.push(t.id)}
  if(ganhoLiq>0){const t=novoTx(inv,{invTipo:'ganho',tipo:'rec',desc:`Rendimento de ${inv.nome}`,valor:ganhoLiq,data:o.data,contaId:conta,catId:catRend});S.tx.push(t);txIds.push(t.id)}
  const reg={id:uid(),data:o.data,bruto:r.bruto,ir:r.ir,principal:r.principal,ganho:r.ganho,txIds};
  // Cripto: vendeu uma parte das moedas, na mesma proporção do valor resgatado.
  if(inv.cripto&&r.saldo>0){const q=qtdCripto(inv),sai=r.bruto>=r.saldo?q:arredQtd(q*r.bruto/r.saldo);reg.qtd=sai;inv.cripto.qtd=arredQtd(q-sai)}
  (inv.resgates||(inv.resgates=[])).push(reg);
  if(r.saldo-r.bruto<=0)inv.status='resgatado';
  return r;
}
function desfazerResgate(S,inv,id){
  const r=(inv.resgates||[]).find(x=>x.id===id);if(!r)return [];
  const datas=[];S.tx=S.tx.filter(t=>{const sai=r.txIds.includes(t.id);if(sai)datas.push(t.data);return !sai});
  if(inv.cripto&&r.qtd>0)inv.cripto.qtd=arredQtd(qtdCripto(inv)+r.qtd);
  inv.resgates=inv.resgates.filter(x=>x!==r);if(inv.status==='resgatado')inv.status='ativo';return datas;
}
// Antecipação de financiamento: entra na tabela depois das parcelas já pagas e sai da conta como despesa.
function antecipar(S,inv,o,catId){
  const f=inv.fin;const t=novoTx(inv,{invTipo:'extra',tipo:'desp',desc:`Antecipação ${inv.nome}`,valor:o.valor,data:o.data,contaId:o.contaId||inv.contaId||'',catId});
  S.tx.push(t);(f.extras||(f.extras=[])).push({id:uid(),apos:pagas(S,inv),valor:o.valor,modo:o.modo==='parcela'?'parcela':'prazo',data:o.data,txId:t.id});
  return t;
}
function desfazerExtra(S,inv,id){
  const lista=inv.tipo==='financiamento'?inv.fin.extras:inv.cons.lances,e=(lista||[]).find(x=>x.id===id);if(!e)return [];
  const datas=[];const t=S.tx.find(x=>x.id===e.txId);if(t){S.tx.splice(S.tx.indexOf(t),1);datas.push(t.data)}
  if(inv.tipo==='financiamento')inv.fin.extras=lista.filter(x=>x!==e);else inv.cons.lances=lista.filter(x=>x!==e);
  return datas;
}
// Consórcio: lance (do bolso ou embutido na carta) e contemplação (sorteio ou lance), com crédito opcional na conta.
function lance(S,inv,o,catId){
  const c=inv.cons;let t=null;
  if(!o.embutido){t=novoTx(inv,{invTipo:'lance',tipo:'desp',desc:`Lance ${inv.nome}`,valor:o.valor,data:o.data,contaId:o.contaId||inv.contaId||'',catId});S.tx.push(t)}
  (c.lances||(c.lances=[])).push({id:uid(),apos:pagas(S,inv),valor:o.valor,embutido:!!o.embutido,modo:o.modo==='parcela'?'parcela':'prazo',data:o.data,txId:t?t.id:''});
  return t;
}
function contemplar(S,inv,o){
  const c=inv.cons,cr=cronograma(inv);let t=null;
  if(o.creditar&&cr.creditoLiquido>0){t=novoTx(inv,{invTipo:'credito',transf:'inv-'+inv.id,tipo:'rec',desc:`Crédito do consórcio ${inv.nome}`,valor:cr.creditoLiquido,data:o.data,contaId:o.contaId||inv.contaId||''});S.tx.push(t)}
  c.contemplacao={data:o.data,tipo:o.tipo==='lance'?'lance':'sorteio',txId:t?t.id:''};
  c.credito=t?'utilizado':'disponivel';if(inv.status==='ativo')inv.status='contemplado';
  return t;
}
function desfazerContemplacao(S,inv){
  const c=inv.cons;if(!c.contemplacao)return [];const datas=[];
  const t=S.tx.find(x=>x.id===c.contemplacao.txId);if(t){S.tx.splice(S.tx.indexOf(t),1);datas.push(t.data)}
  c.contemplacao=null;c.credito='aguardando';if(inv.status==='contemplado')inv.status='ativo';return datas;
}

/* ---------- excluir: tira o item e o que depende dele ----------
   Pendentes sempre saem. Os já pagos só saem se `pagos` for true (o saldo das contas volta ao que era antes deles). */
function remover(S,inv,pagos){
  const datas=[];S.tx=S.tx.filter(t=>{const sai=t.inv===inv.id&&(pagos||!t.pago);if(sai)datas.push(t.data);return !sai});
  if(!pagos)S.tx.forEach(t=>{if(t.inv===inv.id)t.invOrfao=inv.nome}); // histórico que fica, marcado
  S.inv=S.inv.filter(x=>x!==inv);return datas;
}
const contarVinculos=(S,inv)=>{const l=vinculados(S,inv.id);return {pendentes:l.filter(t=>!t.pago).length,pagos:l.filter(t=>t.pago).length,valorPago:l.filter(t=>t.pago).reduce((a,t)=>a+t.valor,0)}};

/* ---------- histórico de alterações ---------- */
function registrar(S,acao,inv,detalhe){
  const l=S.invlog||(S.invlog=[]);
  l.unshift({id:uid(),quando:new Date().toISOString(),acao,item:inv?inv.id:'',nome:inv?inv.nome:'',tipo:inv?inv.tipo:'',detalhe:detalhe||''});
  if(l.length>300)l.length=300;
}

/* ---------- validação (formulários; o servidor confere de novo o formato) ---------- */
function validar(inv){
  if(!inv.nome||!String(inv.nome).trim())return 'Dê um nome.';
  if(String(inv.nome).length>120)return 'O nome pode ter até 120 caracteres.';
  if(!TIPOS[inv.tipo])return 'Escolha o tipo.';
  if(!inv.inicio)return 'Informe a data de início.';
  if(inv.fim&&inv.fim<inv.inicio)return 'A data de fim não pode ser antes do início.';
  const gr=grupo(inv.tipo);
  if(gr==='fin'){const f=inv.fin||{};if(!(f.principal>0))return 'Informe o valor financiado.';if(!(f.n>=1&&f.n<=600))return 'O número de parcelas vai de 1 a 600.';
    if(!(f.taxaMes>=0&&f.taxaMes<=20))return 'A taxa de juros mensal vai de 0% a 20%.';if(f.pagasAntes>=f.n)return 'As parcelas já pagas precisam ser menos que o total.'}
  if(gr==='cons'){const c=inv.cons||{};if(!(c.carta>0))return 'Informe o valor da carta de crédito.';if(!(c.n>=1&&c.n<=300))return 'O prazo do consórcio vai de 1 a 300 meses.';
    if(!(c.taxaAdm>=0&&c.taxaAdm<=100))return 'A taxa de administração vai de 0% a 100%.';if(c.pagasAntes>=c.n)return 'As parcelas já pagas precisam ser menos que o total.'}
  if(gr==='prev'){const p=inv.prev||{};if(p.plano!=='PGBL'&&p.plano!=='VGBL')return 'Escolha PGBL ou VGBL.';if(p.regime!=='regressivo'&&p.regime!=='progressivo')return 'Escolha a tabela de IR.';
    if(p.taxaAdm<0||p.taxaAdm>10)return 'A taxa de administração vai de 0% a 10% ao ano.'}
  if(inv.cripto){const k=inv.cripto;if(!k.id||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(k.id))return 'Escolha a moeda.';if(!(k.qtd>=0)||k.qtd>1e15)return 'Informe a quantidade de moedas.'}
  if(gr==='inv'){const a=inv.apl||{};if(a.taxa<0||a.taxa>1000)return 'Taxa fora do esperado.';if(a.vencimento&&a.vencimento<inv.inicio)return 'O vencimento não pode ser antes da aplicação.'}
  return '';
}

/* ---------- CSV (ponto e vírgula, como o Excel em português) ---------- */
const csvCel=v=>{const s=v==null?'':String(v);return /[";\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
const reais=c=>(Math.round(c||0)/100).toFixed(2).replace('.',',');
const COLS=['tipo','nome','instituicao','status','inicio','fim','valor','taxa','indexador','vencimento','parcelas','sistema','observacoes'];
function csvItens(S,hoje,idx){
  const linhas=[['Tipo','Nome','Instituição','Situação','Início','Fim','Valor principal ou aplicado','Taxa (%)','Indexador','Vencimento','Parcelas','Sistema','Valor atual','Saldo devedor','Observações']];
  for(const inv of S.inv||[]){
    const gr=grupo(inv.tipo),f=inv.fin||{},c=inv.cons||{},a=inv.apl||{};
    linhas.push([TIPOS[inv.tipo],inv.nome,inv.instituicao||'',STATUS[statusDe(inv,hoje)]||'',inv.inicio||'',inv.fim||'',
      reais(gr==='fin'?f.principal:gr==='cons'?c.carta:investido(S,inv)),gr==='fin'?String(f.taxaMes||0).replace('.',','):gr==='cons'?String(c.taxaAdm||0).replace('.',','):String(a.taxa||'').replace('.',','),
      a.indexador||'',a.vencimento||'',gr==='fin'?f.n:gr==='cons'?c.n:'',gr==='fin'?f.sistema:'',reais(valorAtual(S,inv,hoje,idx)),reais(saldoDevedor(S,inv)),inv.notas||'']);
  }
  return linhas.map(l=>l.map(csvCel).join(';')).join('\r\n');
}
function csvCronograma(inv){
  const cr=cronograma(inv),gr=grupo(inv.tipo);
  const cab=gr==='fin'?['Parcela','Vencimento','Valor','Juros','Amortização','Antecipação','Saldo devedor']:['Parcela','Vencimento','Valor','Fundo comum','Lance','Saldo devedor'];
  const l=cr.linhas.map(x=>gr==='fin'?[x.n,dataParcela(cr,x.n),reais(x.parcela),reais(x.juros),reais(x.amort),reais(x.extra),reais(x.saldo)]:[x.n,dataParcela(cr,x.n),reais(x.parcela),reais(x.fundo),reais(x.lance),reais(x.saldo)]);
  return [cab].concat(l).map(x=>x.map(csvCel).join(';')).join('\r\n');
}
// Importação: uma posição por linha, com cabeçalho. Colunas reconhecidas pelo nome (tipo, nome, instituicao, inicio, valor, taxa, indexador, vencimento).
// Entram como posições já existentes (sem lançamento de saída de dinheiro).
function lerCSVItens(texto){
  const ls=String(texto).replace(/^﻿/,'').split(/\r?\n/).filter(l=>l.trim());if(ls.length<2)return {itens:[],erros:['Arquivo sem linhas de dados.']};
  const sep=ls[0].includes(';')?';':',',div=l=>{const o=[];let cur='',q=false;for(const ch of l){if(ch==='"')q=!q;else if(ch===sep&&!q){o.push(cur);cur=''}else cur+=ch}o.push(cur);return o.map(s=>s.trim())};
  const norm=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z]/g,'');
  const cab=div(ls[0]).map(norm),col=k=>cab.findIndex(h=>h===k||h.startsWith(k));
  const porNome=Object.fromEntries(Object.entries(TIPOS).map(([k,v])=>[norm(v),k]).concat(Object.keys(TIPOS).map(k=>[norm(k),k])));
  const num=s=>{s=String(s||'').replace(/[R$\s]/g,'');if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');const n=parseFloat(s);return isNaN(n)?0:n};
  const data=s=>{s=String(s||'').trim();let m=s.match(/^(\d{4})-(\d{2})-(\d{2})$/);if(m)return s;m=s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);return m?`${m[3]}-${m[2]}-${m[1]}`:''};
  const itens=[],erros=[];
  ls.slice(1).forEach((l,i)=>{
    const c=div(l),v=k=>{const j=col(k);return j>=0?c[j]:''};
    const tipo=porNome[norm(v('tipo'))]||'';
    if(!tipo||grupo(tipo)!=='inv'){erros.push(`Linha ${i+2}: tipo "${v('tipo')}" não importado (só investimentos; cadastre financiamentos, consórcios e previdência pela tela).`);return}
    const inv={id:uid(),tipo,nome:v('nome'),instituicao:v('instituicao'),status:'ativo',inicio:data(v('inicio'))||'',fim:'',contaId:'',notas:'Importado de CSV',
      valorInicial:Math.round(num(v('valor'))*100),apl:{indexador:['pre','pos','ipca'].includes(norm(v('indexador')))?norm(v('indexador')):'pre',taxa:num(v('taxa')),vencimento:data(v('vencimento')),liquidez:''},valores:[],resgates:[]};
    const e=validar(inv)||(inv.valorInicial>0?'':'Informe o valor.');if(e){erros.push(`Linha ${i+2}: ${e}`);return}
    itens.push(inv);
  });
  return {itens,erros};
}

/* ---------- dados de exemplo (cada nome termina em "(exemplo)") ---------- */
function exemplos(hoje,contaId){
  const d=n=>C.addMeses(hoje.slice(0,7)+'-05',n),x=' (exemplo)';
  return [
    {id:uid(),tipo:'financiamento',nome:'Apartamento'+x,instituicao:'Caixa',status:'ativo',inicio:d(-14),fim:'',contaId,notas:'',lembrete:5,
      fin:{principal:30000000,taxaMes:0.79,taxaAno:+C.anualDeMensal(0.79).toFixed(2),sistema:'SAC',n:360,primeira:d(-13),pagasAntes:13,iof:0,tarifas:250000,seguroMensal:0,imovel:true,extras:[]}},
    {id:uid(),tipo:'financiamento',nome:'Carro'+x,instituicao:'Banco do Brasil',status:'ativo',inicio:d(-3),fim:'',contaId,notas:'',
      fin:{principal:6000000,taxaMes:1.49,taxaAno:+C.anualDeMensal(1.49).toFixed(2),sistema:'PRICE',n:48,primeira:d(-2),pagasAntes:2,iof:180000,tarifas:90000,seguroMensal:0,imovel:false,extras:[]}},
    {id:uid(),tipo:'consorcio',nome:'Consórcio imóvel'+x,instituicao:'Porto Seguro',status:'ativo',inicio:d(-10),fim:'',contaId,notas:'',
      cons:{carta:25000000,taxaAdm:17,fundoReserva:2,seguroMensal:4500,n:180,primeira:d(-9),pagasAntes:9,parcelaManual:0,grupo:'1234',cota:'056',lances:[],contemplacao:null,credito:'aguardando'}},
    {id:uid(),tipo:'consorcio',nome:'Consórcio moto'+x,instituicao:'Embracon',status:'ativo',inicio:d(-20),fim:'',contaId,notas:'',
      cons:{carta:2000000,taxaAdm:15,fundoReserva:1,seguroMensal:0,n:60,primeira:d(-19),pagasAntes:19,parcelaManual:0,grupo:'88',cota:'12',lances:[],contemplacao:{data:d(-4),tipo:'sorteio',txId:''},credito:'disponivel'}},
    {id:uid(),tipo:'previdencia',nome:'Previdência PGBL'+x,instituicao:'Brasilprev',status:'ativo',inicio:d(-36),fim:'',contaId,notas:'',valorInicial:2000000,
      prev:{plano:'PGBL',regime:'regressivo',taxaAdm:1,taxaPerf:0,aporteMensal:50000,primeira:d(0)},valores:[{id:uid(),data:d(-1).slice(0,8)+'01',valor:4180000}],resgates:[]},
    {id:uid(),tipo:'previdencia',nome:'Previdência VGBL'+x,instituicao:'Itaú Vida e Previdência',status:'ativo',inicio:d(-60),fim:'',contaId,notas:'',valorInicial:1500000,
      prev:{plano:'VGBL',regime:'progressivo',taxaAdm:0.8,taxaPerf:0,aporteMensal:0,primeira:''},valores:[],resgates:[]},
    {id:uid(),tipo:'cdb',nome:'CDB 110% do CDI'+x,instituicao:'Nubank',status:'ativo',inicio:d(-8),fim:'',contaId,notas:'',valorInicial:1000000,apl:{indexador:'pos',taxa:110,vencimento:d(16),liquidez:'vencimento'},valores:[],resgates:[]},
    {id:uid(),tipo:'tesouro',nome:'Tesouro IPCA+ 2035'+x,instituicao:'Tesouro Direto',status:'ativo',inicio:d(-24),fim:'',contaId,notas:'',valorInicial:500000,apl:{indexador:'ipca',taxa:6.2,vencimento:'2035-05-15',liquidez:'diaria'},valores:[],resgates:[]},
    {id:uid(),tipo:'lci',nome:'LCI 92% do CDI'+x,instituicao:'Inter',status:'ativo',inicio:d(-5),fim:'',contaId,notas:'',valorInicial:300000,apl:{indexador:'pos',taxa:92,vencimento:d(19),liquidez:'vencimento'},valores:[],resgates:[]},
    {id:uid(),tipo:'acoes',nome:'Carteira de ações'+x,instituicao:'XP',status:'ativo',inicio:d(-18),fim:'',contaId,notas:'',valorInicial:800000,apl:{indexador:'',taxa:0,vencimento:'',liquidez:'diaria'},valores:[{id:uid(),data:d(-1).slice(0,8)+'01',valor:873000}],resgates:[]},
    {id:uid(),tipo:'fii',nome:'FIIs de tijolo'+x,instituicao:'XP',status:'ativo',inicio:d(-12),fim:'',contaId,notas:'',valorInicial:400000,apl:{indexador:'',taxa:0,vencimento:'',liquidez:'diaria'},valores:[{id:uid(),data:d(-1).slice(0,8)+'01',valor:388000}],resgates:[]},
  ];
}

g.HInv={TIPOS,STATUS,RENDA_FIXA,ISENTOS,SEM_IR_AUTO,grupo,temParcelas,vinculados,cronograma,dataParcela,pagas,pagasAntes,sincronizar,atualizarStatus,
  saldoDevedor,fundoPago,lotes,investido,resgatado,valorAtual,qtdCripto,precoCripto,arredQtd,resultado,statusDe,patrimonio,doMes,aporte,simularResgate,resgate,desfazerResgate,
  antecipar,desfazerExtra,lance,contemplar,desfazerContemplacao,remover,contarVinculos,registrar,validar,csvItens,csvCronograma,lerCSVItens,exemplos,uid};
})(typeof window!=='undefined'?window:globalThis);
