/* Hibraw: motor de cálculo financeiro (financiamentos, consórcios, previdência, impostos).
   Funções puras, sem tela. Valores em centavos (inteiros); taxas em % (ex.: 1,2 = 1,2%).
   Carregado pela página antes do app.js (window.HCalc) e pelos testes (node --test tests/). */
(function(g){
'use strict';

/* ---------- datas (mesma regra do app.js) ---------- */
const p2=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const dt=s=>{const a=s.split('-').map(Number);return new Date(a[0],a[1]-1,a[2])};
const addMeses=(s,n,dia)=>{const d=dt(s),y=d.getFullYear(),m=d.getMonth()+n,ult=new Date(y,m+1,0).getDate();return iso(new Date(y,m,Math.min(dia||d.getDate(),ult)))};
const addAnos=(s,n)=>addMeses(s,12*n);
const difDias=(a,b)=>Math.round((dt(a)-dt(b))/864e5);

/* ---------- regras fiscais e regulatórias ----------
   Cada valor tem a fonte. verificar:true = não confirmei no texto oficial vigente; a tela mostra "valor a confirmar".
   Nunca usar estes números como orientação fiscal definitiva. */
const REGRAS={
  irRendaFixa:{
    // Lei 11.033/2004, art. 1º, I a IV (IR na fonte sobre rendimentos de renda fixa, por prazo da aplicação).
    // Incisos I (22,5% até 180 dias), II (20% de 181 a 360) e IV (15% acima de 720) confirmados no texto compilado da Câmara;
    // inciso III (17,5% de 361 a 720) só em fontes secundárias. A MP 1.303/2025 alterava este artigo e perdeu a eficácia: conferir vigência.
    faixas:[[180,22.5],[360,20],[720,17.5],[Infinity,15]],
    fonte:'Lei 11.033/2004, art. 1º (planalto.gov.br/ccivil_03/_ato2004-2006/2004/lei/l11033.htm)',verificar:true},
  irPrevRegressivo:{
    // Lei 11.053/2004, art. 1º: alíquota pelo prazo de acumulação de cada aporte, em anos (até 2, de 2 a 4, ... acima de 10).
    // Confirmado em fontes secundárias (cartilha Mapfre, Icatu, BB Investalk); texto oficial não lido nesta pesquisa.
    faixas:[[2,35],[4,30],[6,25],[8,20],[10,15],[Infinity,10]],
    fonte:'Lei 11.053/2004, art. 1º',verificar:true},
  irPrevProgressivo:{
    // Lei 11.053/2004, art. 3º: no regime progressivo, 15% retidos na fonte no resgate, como antecipação do ajuste anual.
    aliquotaRetida:15,fonte:'Lei 11.053/2004, art. 3º (fontes secundárias: XP, BB)',verificar:true},
  deducaoPGBL:{
    // Lei 9.532/1997, art. 11: contribuições a PGBL dedutíveis até 12% da renda bruta tributável, só na declaração completa.
    // Confirmado em fontes secundárias (CRC-SP, CNN Brasil, BB); texto oficial não lido.
    limitePct:12,fonte:'Lei 9.532/1997, art. 11 (fontes: CRC-SP, CNN Brasil)',verificar:true},
  iofCredito:{
    // Decreto 6.306/2007, art. 7º: mutuário pessoa física 0,0082% ao dia (limitado a 365 dias) + adicional de 0,38%.
    // O adicional de 0,38% aparece no Decreto 12.466/2025; a alíquota diária PF não foi confirmada na versão compilada atual.
    // Crédito habitacional de pessoa física: sem IOF (fontes secundárias).
    diaPct:0.0082,maxDias:365,adicionalPct:0.38,fonte:'Decreto 6.306/2007, art. 7º; Decreto 12.466/2025',verificar:true},
  isencoes:{
    // LCI/LCA e poupança de pessoa física: isentas de IR (Lei 11.033/2004, art. 3º; Lei 8.981/1995, art. 68). Não confirmado nesta pesquisa.
    // Ações (isenção até R$ 20 mil/mês em vendas), FII (rendimentos) e criptoativos (até R$ 35 mil/mês): regras com mudanças recentes; não calculadas.
    fonte:'Lei 11.033/2004, art. 3º; Lei 8.981/1995, art. 68',verificar:true},
};

const faixa=(faixas,x)=>{for(const [lim,a] of faixas)if(x<=lim)return a;return faixas[faixas.length-1][1]};
// IR de renda fixa pelo número de dias corridos entre a aplicação e o resgate.
const aliquotaRendaFixa=dias=>faixa(REGRAS.irRendaFixa.faixas,Math.max(0,dias));
// Previdência regressiva: compara datas de aniversário (2 anos completos no dia do aniversário = ainda 35%).
function aliquotaPrevRegressiva(dataAporte,dataResgate){
  for(const [anos,a] of REGRAS.irPrevRegressivo.faixas){if(anos===Infinity||dataResgate<=addAnos(dataAporte,anos))return a}
  return 10;
}

/* ---------- juros ---------- */
const mensalDeAnual=aa=>(Math.pow(1+aa/100,1/12)-1)*100; // % a.a. -> % a.m. (juros compostos)
const anualDeMensal=am=>(Math.pow(1+am/100,12)-1)*100;
const pmtPrice=(P,i,n)=>i===0?P/n:P*i/(1-Math.pow(1+i,-n));

/* ---------- financiamento: tabela SAC ou PRICE com amortizações extraordinárias ----------
   f = {principal, taxaMes (% a.m.), n, sistema:'SAC'|'PRICE', extras:[{apos, valor, modo:'prazo'|'parcela'}]}
   extras.apos = depois de qual parcela o valor extra foi pago (0 = antes da 1ª).
   modo 'prazo': mantém a parcela (PRICE) ou a amortização (SAC) e termina antes.
   modo 'parcela': mantém o número de parcelas que faltam e recalcula a parcela.
   Linhas: {n, parcela, juros, amort, extra, saldo}. A última linha zera o saldo (ajuste de centavos). */
function tabelaFinanciamento(f){
  const i=(+f.taxaMes||0)/100,n=Math.max(1,Math.round(+f.n||1)),extras=(f.extras||[]).slice().sort((a,b)=>a.apos-b.apos);
  let saldo=Math.round(+f.principal||0),restante=n,porPrazo=false;
  let parcelaFixa=f.sistema==='SAC'?0:Math.round(pmtPrice(saldo,i,restante)),amortFixa=saldo/restante;
  const linhas=[];
  const aplicar=(k,linha)=>{
    for(const e of extras.filter(x=>x.apos===k)){
      const v=Math.min(Math.round(+e.valor||0),saldo);if(v<=0)continue;
      saldo-=v;if(linha){linha.extra=(linha.extra||0)+v;linha.saldo=saldo}else linhas.extraInicial=(linhas.extraInicial||0)+v;
      if(saldo<=0)break;
      if(e.modo==='prazo')porPrazo=true;
      else{if(f.sistema==='SAC')amortFixa=saldo/restante;else parcelaFixa=Math.round(pmtPrice(saldo,i,restante))}
    }
  };
  aplicar(0,null);
  for(let k=1;saldo>0&&k<=1200;k++){
    const juros=Math.round(saldo*i);
    let amort=f.sistema==='SAC'?Math.round(amortFixa):parcelaFixa-juros;
    if(amort<=0)amort=saldo; // taxa absurda: evita laço infinito
    if(amort>=saldo||(restante<=1&&!porPrazo))amort=saldo;
    saldo-=amort;restante--;
    const linha={n:k,parcela:amort+juros,juros,amort,extra:0,saldo};
    linhas.push(linha);aplicar(k,linha);
  }
  return linhas;
}
function resumoTabela(linhas){
  const s=k=>linhas.reduce((a,l)=>a+(l[k]||0),0);
  const extra=s('extra')+(linhas.extraInicial||0);
  return {parcelas:linhas.length,totalParcelas:s('parcela'),juros:s('juros'),amortizado:s('amort')+extra,extra,totalPago:s('parcela')+extra};
}

/* ---------- CET: taxa interna de retorno mensal do fluxo (valor liberado x parcelas) ---------- */
function tirMensal(liberado,pagamentos){
  if(!(liberado>0)||!pagamentos.length)return 0;
  const vp=r=>pagamentos.reduce((a,p,k)=>a+p/Math.pow(1+r,k+1),0);
  if(vp(0)<=liberado)return 0;
  let lo=0,hi=1;for(let it=0;it<200;it++){const m=(lo+hi)/2;if(vp(m)>liberado)lo=m;else hi=m}
  return (lo+hi)/2*100;
}
// CET = custo efetivo total: inclui juros, IOF, tarifas e seguros pagos (Res. CMN 3.517/2007 define a exigência; cálculo aqui é estimativa).
function cet(principal,linhas,custosIniciais,seguroMensal){
  const liberado=principal-(custosIniciais||0),pag=linhas.map(l=>l.parcela+(l.extra||0)+(seguroMensal||0)); // antecipação também é saída de caixa
  const am=tirMensal(liberado,pag);return {mensal:am,anual:anualDeMensal(am)};
}

/* ---------- IOF sobre crédito (estimativa): adicional sobre o total + diária sobre cada amortização, pelo prazo até ela ---------- */
function iofCredito(principal,linhas,dataContrato,datas){
  const R=REGRAS.iofCredito;let iof=principal*R.adicionalPct/100;
  linhas.forEach((l,k)=>{const dias=Math.min(R.maxDias,Math.max(0,difDias(datas[k],dataContrato)));iof+=l.amort*R.diaPct/100*dias});
  return Math.round(iof);
}

/* ---------- consórcio ----------
   c = {carta, taxaAdm (% sobre a carta, no prazo todo), fundoReserva (%), seguroMensal, n, parcelaManual,
        lances:[{apos, valor, embutido, modo:'prazo'|'parcela'}]}
   Saldo devedor = carta x (1 + taxa de adm. + fundo de reserva). A parcela (sem seguro) = saldo / prazo, se não for informada.
   O lance amortiza o saldo devedor: 'prazo' tira parcelas do fim; 'parcela' reduz o valor das que faltam.
   Lance embutido sai da própria carta (crédito líquido menor) e não sai da conta. Reajustes anuais (INCC, IPCA) não são automáticos:
   corrija a parcela em "Editar". */
function tabelaConsorcio(c){
  const carta=Math.round(+c.carta||0),seg=Math.round(+c.seguroMensal||0),n=Math.max(1,Math.round(+c.n||1));
  const total=Math.round(carta*(1+((+c.taxaAdm||0)+(+c.fundoReserva||0))/100));
  const lances=(c.lances||[]).slice().sort((a,b)=>a.apos-b.apos);
  let saldo=total,restante=n,porPrazo=false,parcela=c.parcelaManual>0?Math.max(1,Math.round(c.parcelaManual)-seg):total/n;
  const linhas=[];
  const aplicar=(k,linha)=>{
    for(const l of lances.filter(x=>x.apos===k)){
      const v=Math.min(Math.round(+l.valor||0),saldo);if(v<=0)continue;
      saldo-=v;if(linha){linha.lance=(linha.lance||0)+v;linha.saldo=saldo}else linhas.lanceInicial=(linhas.lanceInicial||0)+v;
      if(saldo<=0)break;
      if(l.modo==='prazo')porPrazo=true;else if(restante>0)parcela=saldo/restante;
    }
  };
  aplicar(0,null);
  for(let k=1;saldo>0&&k<=1200;k++){
    let v=Math.round(parcela);if(v>=saldo||(restante<=1&&!porPrazo))v=saldo;
    saldo-=v;restante--;
    const linha={n:k,parcela:v+seg,semSeguro:v,fundo:total?Math.round(v*carta/total):0,lance:0,saldo};
    linhas.push(linha);aplicar(k,linha);
  }
  const embutido=lances.filter(l=>l.embutido).reduce((a,l)=>a+Math.round(+l.valor||0),0);
  return {linhas,total,carta,creditoLiquido:Math.max(0,carta-embutido),embutido};
}
// Simulador: esperar o sorteio x dar lance agora. Estimativa simples (média de espera = metade do tempo para todos serem contemplados).
function simularConsorcio(o){
  const carta=Math.round(+o.carta||0),n=Math.max(1,+o.n||1),part=Math.max(1,+o.participantes||1),porMes=Math.max(0.01,+o.contemplacoesMes||1);
  const total=Math.round(carta*(1+(+o.taxaAdm||0)/100)),parcela=Math.round(total/n);
  const esperaSorteio=Math.min(n,Math.ceil(part/porMes/2));
  const lance=Math.round(carta*(+o.lancePct||0)/100),cdiMes=mensalDeAnual(+o.cdiAa||0)/100;
  const rendaPerdida=Math.round(lance*(Math.pow(1+cdiMes,esperaSorteio)-1));
  const restanteComLance=Math.max(0,Math.ceil((total-lance)/parcela));
  return {total,parcela,esperaSorteio,lance,rendaPerdida,restanteComLance,
    beneficioMensal:Math.round(+o.beneficioMensal||0),ganhoAntecipar:Math.round(+o.beneficioMensal||0)*esperaSorteio};
}

/* ---------- IR por lotes (o mais antigo sai primeiro) ----------
   lotes: [{data, principal}] = aportes ainda no investimento; saldo = valor atual; valor = quanto resgatar.
   Cada pedaço do resgate leva principal e rendimento na proporção do saldo.
   base 'ganho' (renda fixa, VGBL) ou 'total' (PGBL); aliq(dataLote) devolve a alíquota em %. */
function irPorLotes(lotes,saldo,valor,aliq,base){
  const principalTotal=lotes.reduce((a,l)=>a+l.principal,0);
  valor=Math.min(Math.round(valor),Math.round(saldo));
  if(!(valor>0)||!(saldo>0))return {ir:0,principal:0,ganho:0,base:0,detalhe:[],lotes:lotes.map(l=>({...l}))};
  const fatorPrincipal=Math.min(1,principalTotal/saldo); // perda: todo o resgate é principal
  let principalSai=Math.round(valor*fatorPrincipal),ir=0,baseTot=0;const detalhe=[],resto=[];
  const ganhoTotal=valor-principalSai;
  for(const l of lotes){
    if(principalSai<=0){resto.push({...l});continue}
    const usa=Math.min(l.principal,principalSai);principalSai-=usa;
    const fatia=fatorPrincipal>0?usa/fatorPrincipal:0,ganho=Math.max(0,fatia-usa),b=base==='total'?fatia:ganho,a=aliq(l.data);
    ir+=b*a/100;baseTot+=b;detalhe.push({data:l.data,principal:usa,ganho:Math.round(ganho),aliquota:a,ir:Math.round(b*a/100)});
    if(l.principal>usa)resto.push({data:l.data,principal:l.principal-usa});
  }
  return {ir:Math.round(ir),principal:valor-ganhoTotal,ganho:ganhoTotal,base:Math.round(baseTot),detalhe,lotes:resto};
}
// Previdência: PGBL tributa o valor todo resgatado; VGBL só o rendimento. Regressivo pela idade de cada aporte; progressivo retém 15%.
function irPrevidencia(p,lotes,saldo,valor,data){
  const base=p.plano==='PGBL'?'total':'ganho';
  const aliq=p.regime==='progressivo'?()=>REGRAS.irPrevProgressivo.aliquotaRetida:d=>aliquotaPrevRegressiva(d,data);
  return irPorLotes(lotes,saldo,valor,aliq,base);
}
const irRendaFixa=(lotes,saldo,valor,data)=>irPorLotes(lotes,saldo,valor,d=>aliquotaRendaFixa(difDias(data,d)),'ganho');

/* ---------- PGBL: dedução no IR anual (declaração completa) ---------- */
function deducaoPGBL(rendaBrutaAnual,aportesAno,aliquotaMarginal){
  const limite=Math.round(rendaBrutaAnual*REGRAS.deducaoPGBL.limitePct/100),deduz=Math.min(Math.round(aportesAno),limite);
  return {limite,deduz,falta:Math.max(0,limite-deduz),economia:Math.round(deduz*(+aliquotaMarginal||0)/100)};
}

/* ---------- previdência: projeção com aportes mensais ----------
   A taxa de administração (% a.a. sobre o saldo) reduz a rentabilidade: líquida = (1 + rent.) x (1 - adm.) - 1. */
function projecaoPrevidencia(o){
  const anos=Math.max(0,+o.anos||0),m=Math.round(anos*12),r=((1+(+o.rentAa||0)/100)*(1-(+o.taxaAdmAa||0)/100)-1)*100,i=mensalDeAnual(r)/100;
  let saldo=Math.round(+o.saldo||0);const a=Math.round(+o.aporteMensal||0),serie=[];
  for(let k=1;k<=m;k++){saldo=Math.round(saldo*(1+i))+a;if(k%12===0)serie.push({ano:k/12,saldo})}
  const aportado=Math.round(+o.saldo||0)+a*m,rend=saldo-aportado;
  const aliqFinal=o.regime==='progressivo'?REGRAS.irPrevProgressivo.aliquotaRetida:faixa(REGRAS.irPrevRegressivo.faixas,anos||0.0001);
  const base=o.plano==='PGBL'?saldo:Math.max(0,rend);
  return {saldo,aportado,rendimento:rend,rentLiquidaAa:r,irEstimado:Math.round(base*aliqFinal/100),aliquota:aliqFinal,serie};
}

/* ---------- renda fixa: valor estimado pela taxa ----------
   indexador: 'pre' (taxa % a.a.), 'pos' (taxa % do CDI) ou 'ipca' (IPCA + taxa % a.a.). Usa dias corridos / 365 (aproximação;
   o mercado usa dias úteis / 252). CDI e IPCA são os informados pelo usuário em Ajustes da aba. */
function taxaEfetivaAa(indexador,taxa,cdiAa,ipcaAa){
  taxa=+taxa||0;
  if(indexador==='pos')return (+cdiAa||0)*taxa/100;
  if(indexador==='ipca')return ((1+(+ipcaAa||0)/100)*(1+taxa/100)-1)*100;
  return taxa;
}
const corrigir=(valor,taxaAa,dias)=>Math.round(valor*Math.pow(1+taxaAa/100,Math.max(0,dias)/365));
// Comparação com CDI e IPCA: rentabilidade anualizada do investimento x índices informados.
function comparar(o){
  const dias=Math.max(1,difDias(o.data,o.inicio)),ini=+o.valorInicial||0,fim=+o.valorAtual||0;
  const aa=ini>0&&fim>0?(Math.pow(fim/ini,365/dias)-1)*100:0,periodo=ini>0?(fim/ini-1)*100:0;
  const cdi=+o.cdiAa||0,ipca=+o.ipcaAa||0;
  const temIpca=o.ipcaAa!==''&&o.ipcaAa!=null&&isFinite(+o.ipcaAa); // sem IPCA informado não dá para dizer o ganho real
  return {dias,aa,periodo,cdi,ipca,pctCdi:cdi?aa/cdi*100:null,acimaIpca:temIpca?((1+aa/100)/(1+ipca/100)-1)*100:null};
}

const H={REGRAS,iso,dt,addMeses,addAnos,difDias,mensalDeAnual,anualDeMensal,pmtPrice,tabelaFinanciamento,resumoTabela,tirMensal,cet,iofCredito,
  tabelaConsorcio,simularConsorcio,aliquotaRendaFixa,aliquotaPrevRegressiva,irPorLotes,irPrevidencia,irRendaFixa,deducaoPGBL,projecaoPrevidencia,
  taxaEfetivaAa,corrigir,comparar};
g.HCalc=H;
})(typeof window!=='undefined'?window:globalThis);
