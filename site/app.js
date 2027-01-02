"use strict";
/* Midnight Order RP V3: no login, every action is attributed to the typed name.
   Inventory, ledger and receipts are server-side D1 records; no actual bank transfers occur. */
const CFG=window.MIDNIGHT_CONFIG||{};
const $=id=>document.getElementById(id), APP=$('app'), NAME=$('rp-name'), STATUS=$('connection-status');
const LABELS={blades:'Knives of the Order',handoff:'Gang hand-off',container:'Container runs',housing:'Housing expenses',holders:'D holders',operations:'Tiff’s Operation Room',dashboard:'Overview',meth:'Meth production',weed:"Ice & Frost's Greenhouse",coke:'Coke Run',molly:"Tiff's Alchemist Chamber",supplies:'Buy ingredients & supplies',mollybuy:'Buy Molly',dcollect:'Collect D',stock:'Stock inventory',medical:"Tink's Medical Bay",greenhouse:"Ice & Frost's Greenhouse",logistics:"Glitch's Logistics",david:"David's City Intelligence",ironcloud:"Rick's IronCloud · Delirium",armoury:"Rick's Iron Armoury",shop:"Family Shop",heists:"Megan's Heist Ledger",garage:"Ana's Garage Atlas",bank:'Joint bank · Cash',payment:'Payments • Who is Paid?',audit:'Money audit',activity:'Report history',names:'Member names & nicknames',dossiers:'Family dossiers'};
const PRODUCTS={meth:'Meth',weed:'Weed',coke:'Coke',molly:'Molly'};
const localKey='midnight-order-v2';
let old={};try{old=JSON.parse(localStorage.getItem(localKey)||'{}')}catch{}
const S={name:old.name||'',refs:old.refs||{},view:'dashboard',auditPage:0,auditData:null,auditActual:'',connected:false,remote:{stock:{},bank:{balanceCents:0,inCents:0,outCents:0,owedCents:0,receivableCents:0},events:[],paymentLedger:[],memberEarnings:null,memberAliases:[],cokeEstimate:null,legacy:[],dCollection:null,dCollections:[]},busy:false,filter:'all'};
const worker=String(CFG.workerUrl||'').replace(/\/+$/g,'').trim();
const LIVE_REFRESH_MS=5*60*1000;
let lastStateRefresh=0,stateRequest=null;
let earningsTimer=null,earningsIndex=0;
let dossierCache=null,dossierRequest=null;
// Glitch's Logistics is a separate crew-shared D1 job board (not a bank report).
let logisticsHeists=null,ledgerTarget=null;
let logisticsJobs=[],logisticsMode='board',logisticsSelectedId='',logisticsEditingId='',
  logisticsNewId='',logisticsLoaded=false,logisticsPending=null,logisticsError='';
let logisticsSoundEnabled=true,logisticsAudioCtx=null;
try{logisticsSoundEnabled=localStorage.getItem('midnight-order-logistics-sound')!=='off';}catch{}
let alchemistSoundEnabled=true,alchemistAudioContext=null,alchemistSoundMaster=null;
try{alchemistSoundEnabled=localStorage.getItem('midnight-order-alchemist-sfx')!=='off';}catch{}
const DOSSIER_ROSTER=[
  {id:'tiff',name:'Tiff',role:'Alchemist',rank:'THE DONNA • BOSS',level:1},
  {id:'rick',name:'Rick',role:'Ironkeeper',rank:'UNDERBOSS',level:2},
  {id:'megan',name:'Megan',role:'Quartermaster',rank:'CONSIGLIERE',level:3},
  {id:'ana',name:'Ana',role:'Outrider',rank:'FAMILY',level:0},
  {id:'tink',name:'Tink',role:'Apothecary',rank:'FAMILY',level:0},
  {id:'frost',name:'Frost',role:'Botanist',rank:'FAMILY',level:0},
  {id:'ice',name:'Ice',role:'Botanist',rank:'FAMILY',level:0},
  {id:'david',name:'David',role:'Scout',rank:'FAMILY',level:0}
];
const DOSSIER_ORDER=(()=>{const other=DOSSIER_ROSTER.slice(3).map(m=>m.id);for(let i=other.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[other[i],other[j]]=[other[j],other[i]];}return ['tiff','rick','megan',...other]})();
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:3});
const cash=c=>'$'+(Number(c||0)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const USD=n=>cash(Math.round(Number(n||0)*100));
const cents=n=>Math.round(Number(n||0)*100);
const date=s=>{try{return new Date(s).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});}catch{return s||''}};
const schemaRows=Object.entries(CFG.recipes||{}).flatMap(([product,r])=>r.ingredients.map(i=>({...i,product})));
const skuMap=new Map(schemaRows.map(i=>[i.sku,i]));
// A separate medical stock category. Unknown prices are deliberately $0.00
// until changed in site/config.js; past receipts are never silently repriced.
const MEDICAL_SUPPLIES=(Array.isArray(CFG.medicalSupplies)?CFG.medicalSupplies:[])
  .filter(i=>i&&typeof i.sku==='string'&&i.sku.startsWith('med:'))
  .map(i=>({sku:i.sku,name:String(i.name||i.sku),cost:Number(i.cost)||0}));
Object.entries(PRODUCTS).forEach(([key,name])=>skuMap.set('product:'+key,{sku:'product:'+key,name:name+(key==='molly'?' Pill':key==='meth'?' Bag':''),cost:0}));
MEDICAL_SUPPLIES.forEach(i=>skuMap.set(i.sku,i));
const GREENHOUSE_JOINTS=(Array.isArray(CFG.greenhouseJoints)?CFG.greenhouseJoints:[])
  .filter(x=>x&&typeof x.sku==='string'&&x.sku.startsWith('joint:'))
  .map(x=>({sku:x.sku,name:String(x.name||x.sku),cost:0}));
const GREENHOUSE_SUPPLIES=[
  ...(Array.isArray(CFG.greenhouseSupplies)?CFG.greenhouseSupplies:[]),
  ...((CFG.recipes?.weed?.ingredients||[]).filter(x=>x.sku==='ing:water'||x.sku==='ing:plant_nutrition'))
].map(x=>({sku:x.sku,name:String(x.name||x.sku),cost:Number(x.cost)||0}));
GREENHOUSE_JOINTS.forEach(i=>skuMap.set(i.sku,i));
GREENHOUSE_SUPPLIES.forEach(i=>skuMap.set(i.sku,i));
const SHOP_EQUIPMENT=(Array.isArray(CFG.shopEquipment)?CFG.shopEquipment:[])
  .filter(x=>x&&typeof x.sku==='string'&&x.sku.startsWith('gear:'))
  .map(x=>({sku:x.sku,name:String(x.name||x.sku),cost:0}));
SHOP_EQUIPMENT.forEach(i=>skuMap.set(i.sku,i));
function listSkus(){return [...skuMap.entries()].map(([sku,i])=>({sku,name:i.name,cost:i.cost}));}
function persist(){try{localStorage.setItem(localKey,JSON.stringify({name:S.name,refs:S.refs}))}catch{}}
function notify(text,type=''){let t=$('toast');t.textContent=text;t.className='toast show '+type;clearTimeout(notify.timer);notify.timer=setTimeout(()=>t.classList.remove('show'),6500);}
function actor(){let n=NAME.value.trim();if(n.length<2){notify('Enter your name at the top before posting.','error');NAME.focus();return null;}return n;}
function makeRef(prefix='MO'){const today=new Date().toISOString().slice(0,10).replaceAll('-','');const b=new Uint8Array(6);crypto.getRandomValues(b);return `${prefix}-${today}-${Array.from(b,v=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v%32]).join('')}`;}
function refFor(key,prefix='MO'){if(!S.refs[key]){S.refs[key]=makeRef(prefix);persist();}return S.refs[key];}
function refDone(key){delete S.refs[key];persist();}
const stockQty=sku=>Number(S.remote.stock?.[sku]||0);
const field=(id,label,value='',type='text',attrs='')=>`<div class="form-group"><label class="form-label" for="${id}">${label}</label><input class="form-input" id="${id}" type="${type}" value="${esc(value)}" ${attrs}></div>`;
const note=(head,body,type='')=>`<div class="notice ${type}"><strong>${head}</strong> ${body}</div>`;
const identity=()=>`<p class="form-hint">Receipt signed as <strong>${esc(S.name||'the name entered at the top')}</strong>. No login is required. All values are self-reported.</p>`;
const page=(heading,sub,eyebrow='MIDNIGHT ORDER / OPERATIONS')=>`<div class="page-heading"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(heading)}</h1><p class="subtitle">${esc(sub)}</p></div></div>`;
const curBalance=()=>cash(S.remote.bank?.balanceCents);
const signed=n=>(n>=0?'+':'−')+cash(Math.abs(n));
function offline(){return S.connected?'':note('Cloudflare update needed.','The new finance and stock pages will post to Discord after the updated Worker is deployed and the new D1 SQL has been run. Calculators remain available.','warning');}
const aliasKey=value=>String(value||'').trim().replace(/\s+/g,' ').toLowerCase();
function memberPreferredName(value){
  const original=String(value||'').trim().replace(/\s+/g,' ');
  const aliases=S.remote.memberAliases||[],seen=new Set();
  let preferred=original;
  for(let i=0;i<8;i++){
    const key=aliasKey(preferred);
    if(seen.has(key))break;
    seen.add(key);
    const hit=aliases.find(x=>aliasKey(x.alias)===key);
    if(!hit)break;
    preferred=String(hit.canonical||preferred).trim();
  }
  return preferred||original;
}
const rpName=(value,fallback='Not recorded')=>{
  const original=String(value||'').trim()||fallback,preferred=memberPreferredName(original);
  return `<strong class="rp-name">${esc(preferred)}</strong>${aliasKey(original)!==aliasKey(preferred)?`<small class="rp-name-original">entered as ${esc(original)}</small>`:''}`;
};
const receiptItems=()=>S.remote.paymentLedger||[];
const receiptDirection=e=>e?.direction||((e?.kind==='withdrawal'||(e?.kind==='molly_buy'&&e?.action==='sale')||e?.details?.direction==='in')?'in':'out');
const receiptPerson=e=>e?.person||e?.details?.person||(e?.kind==='payment'&&e?.relatedId?receiptItems().find(x=>x.id===e.relatedId)?.person:null)||(receiptDirection(e)==='in'?(e?.details?.source||e?.details?.recipient||'Buyer not recorded'):(e?.details?.payee||e?.actor||'Member not recorded'));
const isPaymentReceipt=e=>!!e&&Number(e.amountCents)>0&&['production','supplies','molly_buy','withdrawal'].includes(e.kind)&&(e.kind!=='withdrawal'||e.action==='sell');
function receiptStatus(e){
  if(!e||!isPaymentReceipt(e))return statusPill(e?.paymentStatus||'na');
  const settled=e.paymentStatus==='paid',incoming=receiptDirection(e)==='in';
  const label=settled?(incoming?'✓ PAID TO BANK':'✓ PAID TO MEMBER'):(incoming?'! NOT PAID • OWES US':'! NOT PAID • WE OWE THEM');
  return `<span class="money-pill ${settled?(incoming?'money-in':'money-out'):(incoming?'money-await-in':'money-await-out')}">${label}</span>`;
}
function statusPill(s){return `<span class="status-pill ${esc(s||'na')}">${({paid:'PAID',unpaid:'NOT PAID',pending:'PENDING',na:'N/A'})[s]||esc(s||'N/A')}</span>`;}
function jobName(e){
  if(['heist_cash','heist_reverse','run_cash'].includes(e.action))return ({heist_cash:'Heist deposit',heist_reverse:'Heist reversal',run_cash:'Run deposit'})[e.action]+(e.details?.reason?' · '+e.details.reason:'');
  if(e.action==='handoff'||e.action==='container')return e.action==='handoff'?'Gang hand-off':'Container run';
  if(e.action==='housing')return 'Housing · '+(e.details?.property||'Expense');
  if(e.action==='weekly_skip'||e.action==='weekly_restore')return e.details?.reason||'Weekly dues adjustment';
  if(e.action==='weekly_plan')return 'Weekly dues schedule';
  if(e.action==='weekly_paid')return 'Weekly dues · '+(e.details?.week||'Paid');
  if(e.details?.mission)return 'Mission issue · '+e.details.mission;
  if(e.kind==='molly_buy'&&e.product==='shop')return 'Family Shop • '+(e.details?.items||[]).map(i=>i.name).join(', ');
  if(e.kind==='supplies'&&isMedicalLedgerEvent(e))return "Tink's Medical Bay • purchase";if(e.kind==='stock'&&isMedicalLedgerEvent(e))return e.action==='medical_use'?'Medical Bay • supplies used':e.action==='set_exact'?'Medical Bay • exact stock count':'Medical Bay • stock correction';if(e.kind==='payment'&&isMedicalLedgerEvent(e))return 'Medical Bay • payment confirmation';
  if(isGreenhouseLedgerEvent(e)){
    if(e.kind==='supplies')return "Ice & Frost's Greenhouse • supply purchase";
    if(e.kind==='payment')return "Greenhouse • payment confirmation";
    if(e.action==='greenhouse_grow')return 'Greenhouse • completed grow';
    if(e.action==='greenhouse_roll')return 'Greenhouse • joints rolled';
    if(e.action==='greenhouse_in')return 'Greenhouse • joints added';
    if(e.action==='greenhouse_out')return 'Greenhouse • joints removed';
    if(e.action==='set_exact')return 'Greenhouse • stock count';
    if(e.kind==='production'&&e.product==='weed')return 'Greenhouse • Weed production';
    return 'Greenhouse • stock correction';
  }if(e.action==='discord_overview')return 'Discord full stock & bank overview';if(e.action==='member_alias_set')return 'Member nickname linked: '+(e.details?.alias||'')+' → '+(e.details?.canonical||'');if(e.action==='member_alias_remove')return 'Member nickname unlinked: '+(e.details?.alias||'');if(e.action==='deleted')return 'Deleted report • '+(e.details?.deletedKind||'test entry');if(e.action==='reconciled'&&e.product==='coke')return 'Previously handed-in Coke bricks • '+fmt(e.details?.bricksHandedIn||0);const labels={supplies:'Supplies receipt',production:e.product==='coke'?(e.details?.bricksHandedIn?'Coke run • '+e.details.bricksHandedIn+' bricks ('+e.details.estimatedBagsMin+'–'+e.details.estimatedBagsMax+' est.)':'Coke run'):`${PRODUCTS[e.product]||e.product} batch`,molly_buy:e.action==='sale'?'Buy Molly • member purchase':'Legacy Molly buy-in',d_collection:'D collected',withdrawal:`${PRODUCTS[e.product]||e.product} ${e.action==='sell'?'sale / out':'used / out'}`,payment:'Payment confirmation',bank:'Joint bank '+e.action,stock:'Stock correction'};return labels[e.kind]||e.kind;}
function closeMenu(){const sidebar=$('sidebar');sidebar.classList.remove('open');$('mobile-shade').hidden=true;$('menu-toggle').setAttribute('aria-expanded','false');}
function logisticsPlayGlitchSound(){
  if(!logisticsSoundEnabled)return;
  try{
    if(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)return;
    const Ctx=window.AudioContext||window.webkitAudioContext;
    if(!Ctx)return;
    const ctx=logisticsAudioCtx||(logisticsAudioCtx=new Ctx());
    if(ctx.state==='suspended')void ctx.resume().catch(()=>{});
    const start=ctx.currentTime+.004;
    const slices=[
      {at:0,from:570,to:265,span:.056,type:'square',gain:.019},
      {at:.060,from:1050,to:690,span:.055,type:'sawtooth',gain:.014},
      {at:.123,from:330,to:90,span:.082,type:'square',gain:.014}
    ];
    slices.forEach(slice=>{
      const osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.type=slice.type;
      osc.frequency.setValueAtTime(slice.from,start+slice.at);
      osc.frequency.exponentialRampToValueAtTime(slice.to,start+slice.at+slice.span);
      gain.gain.setValueAtTime(.0001,start+slice.at);
      gain.gain.linearRampToValueAtTime(slice.gain,start+slice.at+.009);
      gain.gain.exponentialRampToValueAtTime(.0001,start+slice.at+slice.span);
      osc.connect(gain);gain.connect(ctx.destination);
      osc.start(start+slice.at);osc.stop(start+slice.at+slice.span+.009);
    });
  }catch{}
}

function logisticsSoundButtonMarkup(){
  return `<button type="button" class="button button-quiet logi-sound-button" id="logi-sound-toggle" aria-pressed="${logisticsSoundEnabled}">${logisticsSoundEnabled?'◖)) GLITCH SFX ON':'◖) GLITCH SFX OFF'}</button>`;
}

function logisticsToggleSound(){
  logisticsSoundEnabled=!logisticsSoundEnabled;
  try{localStorage.setItem('midnight-order-logistics-sound',logisticsSoundEnabled?'on':'off');}catch{}
  const button=$('logi-sound-toggle');
  if(button){button.textContent=logisticsSoundEnabled?'◖)) GLITCH SFX ON':'◖) GLITCH SFX OFF';button.setAttribute('aria-pressed',String(logisticsSoundEnabled));}
  if(logisticsSoundEnabled)logisticsPlayGlitchSound();
}

function logisticsStatusLabel(status){
  return {planning:'Planning',ready:'Ready',active:'In progress',complete:'Complete',archived:'Archived'}[status]||'Planning';
}

function logisticsStatusBadge(status){
  const id=['planning','ready','active','complete','archived'].includes(status)?status:'planning';
  return `<span class="logi-status logi-status-${id}">${logisticsStatusLabel(id)}</span>`;
}

function logisticsFindJob(id){return logisticsJobs.find(job=>job.id===id)||null;}

async function logisticsFetchJobs(){
  if(logisticsPending)return logisticsPending;
  if(!S.connected){logisticsError='Cloudflare is not connected. Job dossiers cannot be loaded or saved.';if(S.view==='logistics'&&logisticsMode!=='edit')logisticsPage();return;}
  logisticsError='';
  logisticsPending=api('logistics').then(result=>{
    logisticsHeists=result.heists||null;
    logisticsJobs=Array.isArray(result.jobs)?result.jobs:[];
    logisticsLoaded=true;
    logisticsError='';
  }).catch(error=>{
    logisticsError='Could not load the shared job dossiers: '+error.message+
      '. Check that the latest Cloudflare Worker has been deployed.';
  }).finally(()=>{
    logisticsPending=null;
    if(S.view==='logistics'&&logisticsMode!=='edit')logisticsPage();
  });
  return logisticsPending;
}

function logisticsBoardMarkup(){
  const jobs=logisticsJobs;
  const open=jobs.filter(job=>!['complete','archived'].includes(job.status)).length;
  const ready=jobs.filter(job=>job.status==='ready').length;
  const packed=jobs.reduce((n,job)=>n+(Array.isArray(job.backpacks)?job.backpacks.reduce((sum,p)=>sum+(Number(p.quantity)||0),0):0),0);
  const summary=`<div class="logi-summary">
    <div><small>ALL JOB DOSSIERS</small><strong>${jobs.length}</strong></div>
    <div><small>OPEN OPERATIONS</small><strong>${open}</strong></div>
    <div><small>READY TO BRIEF</small><strong>${ready}</strong></div>
    <div><small>BACKPACKS ON MANIFESTS</small><strong>${packed}</strong></div>
  </div>`;
  const cards=jobs.map(job=>{
    const linked=logisticsHeists?.filter(h=>h.jobId===job.id).length;
    const places=Array.isArray(job.places)?job.places:[],tools=Array.isArray(job.tools)?job.tools:[],bags=Array.isArray(job.backpacks)?job.backpacks:[];
    const bagCount=bags.reduce((n,row)=>n+(Number(row.quantity)||0),0);
    return `<article class="logi-job-card">
      <button type="button" class="logi-job-open" data-logi-open="${esc(job.id)}" aria-label="Open job dossier for ${esc(job.title)}">
        <div class="logi-card-top"><span class="logi-card-id">${esc(job.id)}</span>${logisticsStatusBadge(job.status)}</div>
        <h4>${esc(job.title)}</h4>
        ${linked?'<strong>♛ '+linked+' linked heist'+(linked===1?'':'s')+'</strong>':''}
        <p class="logi-card-desc">${esc(job.objective||'Objective not set yet. Open the dossier to complete the brief.')}</p>
        <div class="logi-card-meta"><span>⌖ ${places.length} PLACES</span><span>⚒ ${tools.length} TOOLS</span><span>▣ ${bagCount} BACKPACKS</span></div>
        <div class="logi-card-footer"><span>Updated ${esc(date(job.updatedAt))}</span><strong>OPEN DOSSIER ↗</strong></div>
      </button>
    </article>`;
  }).join('');
  return summary+`<section class="card card-pad">
    <div class="logi-toolbar"><div><h3>Mission register</h3><p>Open a job name to see every location, tool and required storage backpack.</p></div>
      <div class="logi-actions">
        <button type="button" class="button button-quiet" data-go="heists">♛ Heist Ledger</button><button type="button" class="button button-quiet" id="logi-refresh">↻ Sync jobs</button>
        <button type="button" class="button" id="logi-create" ${S.connected?'':'disabled'}>＋ Create custom job</button>
      </div>
    </div></section>`+
    (logisticsError?`<div class="logi-error" role="alert">${esc(logisticsError)}</div>`:'')+
    (jobs.length?`<div class="logi-job-grid">${cards}</div>`:
      `<div class="logi-empty"><strong>${logisticsPending?'Connecting to Glitch’s network…':'No jobs on the board'}</strong>
        <p>${logisticsPending?'Reading the shared command-centre database.':'Create a custom job to put the first briefing on the register.'}</p></div>`);
}

function logisticsDossierMarkup(job){
  const places=Array.isArray(job.places)?job.places:[],tools=Array.isArray(job.tools)?job.tools:[],
    backpacks=Array.isArray(job.backpacks)?job.backpacks:[];
  const checks=(items,empty)=>items.length?items.map((value,i)=>
    `<label class="logi-check"><input type="checkbox" aria-label="Mark ${esc(value)} prepared"><span>${String(i+1).padStart(2,'0')} · ${esc(value)}</span></label>`
  ).join(''):`<p class="logi-planning-note">${esc(empty)}</p>`;
  const bagRows=backpacks.length?backpacks.map(bag=>
    `<label class="logi-bag"><input type="checkbox" aria-label="Mark ${esc(bag.name)} packed">
      <span class="logi-bag-qty">${Number(bag.quantity)}×</span>
      <span><strong class="logi-bag-name">${esc(bag.name)}</strong>
        <small class="logi-bag-location">STORAGE: ${esc(bag.storage||'Location not recorded')}</small></span></label>`
  ).join(''):'<p class="logi-planning-note">No storage backpacks have been specified yet. Edit the job to add them.</p>';
  return `<div class="logi-dossier">
    <div class="logi-backbar"><button type="button" class="button button-quiet" id="logi-back">← All jobs</button>
      <div class="logi-actions"><button type="button" class="button button-quiet" id="logi-copy-kit">⧉ Copy backpack manifest</button>
        <button type="button" class="button button-quiet" id="logi-print">▤ Print dossier</button>
        <button type="button" class="button" id="logi-edit" ${S.connected?'':'disabled'}>✎ Edit job</button></div>
    </div>
    <article class="logi-dossier-header">
      <span class="logi-overline">GLITCH // ACTIVE DOSSIER • ${esc(job.id)}</span>
      <h2>${esc(job.title)}</h2>
      ${logisticsStatusBadge(job.status)}
      <p>${esc(job.objective||'This job has no objective briefing yet.')}</p>
      <div class="logi-dossier-meta"><span>CREW: ${esc(job.crew||'Not assigned')}</span>
        <span>CREATED BY ${esc(job.createdBy)}</span>
        <span>UPDATED BY ${esc(job.updatedBy)} • ${esc(date(job.updatedAt))}</span>
        <span>REVISION ${Number(job.revision)||1}</span></div>
    </article>
    <section class="logi-panel"><h3>♛ Heist Ledger</h3>
      ${logisticsHeists?'<div class="logi-actions">'+logisticsHeists.filter(h=>h.jobId===job.id).map(h=>
        '<button type="button" class="button button-quiet" data-report="'+esc(h.id)+'">'+(h.status==='completed'?'Completed':'Plan')+' · '+esc(h.title)+' · '+esc(h.id)+'</button>').join('')+
        '<button type="button" class="button" id="logi-heist">＋ Start heist for this job</button></div><p>For an existing report, open the Heist Ledger and select this job.</p>':'<p>Sync jobs after updating the Worker to link heists.</p>'}
      <button type="button" class="button button-quiet" data-go="heists">Open Heist Ledger ↗</button>
    </section>
    <div class="logi-dossier-grid">
      <section class="logi-panel"><h3><span>01 /</span> Places to visit</h3>
        <div class="logi-checklist">${checks(places,'No locations have been registered for this job yet.')}</div></section>
      <section class="logi-panel"><h3><span>02 /</span> Tools and equipment</h3>
        <div class="logi-checklist">${checks(tools,'No required tools have been registered yet.')}</div></section>
    </div>
    <section class="logi-panel"><h3><span>03 /</span> Backpack retrieval manifest</h3>
      <p class="logi-planning-note">Take the following backpacks from their recorded storage locations. Tick each one when prepared. These checkboxes are local to this screen and do not reserve or remove physical stock.</p>
      <div class="logi-bags">${bagRows}</div>
    </section>
    <section class="logi-panel"><h3><span>04 /</span> Additional briefing</h3>
      <p class="logi-notes">${esc(job.notes||'No additional briefing notes.')}</p>
      <div class="logi-save-bar"><button type="button" class="button button-quiet" id="logi-delete" ${S.connected?'':'disabled'}>Delete job dossier</button></div>
    </section>
  </div>`;
}

function logisticsBackpackRowMarkup(pack){
  const row=pack||{name:'',quantity:1,storage:''};
  return `<div class="logi-backpack-row" data-logi-backpack-row>
    <input class="form-input logi-bag-name-input" type="text" maxlength="90" placeholder="Backpack name / kit ID" aria-label="Backpack name" value="${esc(row.name||'')}">
    <input class="form-input logi-bag-qty-input" type="number" min="1" max="1000" step="1" placeholder="Qty" aria-label="Number of backpacks" value="${Number(row.quantity)||1}">
    <input class="form-input logi-bag-storage" type="text" maxlength="100" placeholder="Storage locker / shelf" aria-label="Backpack storage location" value="${esc(row.storage||'')}">
    <button class="button button-quiet logi-bag-remove" type="button" aria-label="Remove backpack row">×</button>
  </div>`;
}

function logisticsEditorMarkup(){
  const job=logisticsEditingId?logisticsFindJob(logisticsEditingId):null;
  const status=job?.status||'planning';
  const textArea=(id,label,contents,placeholder,maxlength,rows=4)=>
    `<div class="form-group"><label class="form-label" for="${id}">${label}</label>
      <textarea id="${id}" maxlength="${maxlength}" rows="${rows}" placeholder="${esc(placeholder)}">${esc(contents||'')}</textarea></div>`;
  return `<div class="logi-editor">
    <div class="logi-backbar"><div><span class="logi-overline">GLITCH // CLASSIFIED PLANNING FILE</span>
      <h3>${job?'Edit mission dossier':'Create a custom job'}</h3>
      <p>Set the places, required tools and exact backpacks to retrieve from storage. You can update the dossier as plans change.</p></div>
      <button type="button" class="button button-quiet" id="logi-cancel">← Cancel</button>
    </div>
    <form id="logi-form" class="logi-editor-form">
      <div class="logi-input-row">
        <div class="form-group"><label class="form-label" for="logi-title">Job name *</label>
          <input class="form-input" id="logi-title" type="text" maxlength="100" required placeholder="e.g. Operation Nightfall" value="${esc(job?.title||'')}"></div>
        <div class="form-group"><label class="form-label" for="logi-status">Job status</label>
          <select class="form-select" id="logi-status">${['planning','ready','active','complete','archived'].map(k=>
            `<option value="${k}" ${status===k?'selected':''}>${esc(logisticsStatusLabel(k))}</option>`).join('')}</select></div>
      </div>
      ${textArea('logi-objective','Objective and overview',job?.objective,'What is this RP mission about? What should the crew know?',900,3)}
      <div class="logi-editor-section"><h4>01 / Places to visit</h4><p>One place name per line — each will appear separately in the dossier.</p>
        ${textArea('logi-places','Location names',job?.places?.join('\n'),'One named location per line\nSecond named location',4000,5)}
      </div>
      <div class="logi-editor-section"><h4>02 / Tools required</h4><p>One item per line, including any special equipment the job calls for.</p>
        ${textArea('logi-tools','Tool and equipment list',job?.tools?.join('\n'),'Required tool\nAnother tool',4000,5)}
      </div>
      <div class="logi-editor-section"><h4>03 / Backpacks to retrieve from storage</h4>
        <p>Specify each backpack, how many to take and where the crew should collect it.</p>
        <div class="logi-backpack-edit-list" id="logi-backpack-rows">${(job?.backpacks?.length?job.backpacks:[{name:'',quantity:1,storage:''}]).map(logisticsBackpackRowMarkup).join('')}</div>
        <div><button type="button" class="button button-quiet" id="logi-add-bag">＋ Add backpack to manifest</button></div>
      </div>
      <div class="logi-editor-section"><h4>04 / Crew and additional briefing</h4>
        <div class="form-group"><label class="form-label" for="logi-crew">Assigned crew / coordinator</label>
          <input class="form-input" id="logi-crew" type="text" maxlength="300" value="${esc(job?.crew||'')}" placeholder="Names or roles assigned"></div>
        ${textArea('logi-notes','Notes and reminders',job?.notes,'Anything else the crew needs for this RP job dossier.',2200,6)}
      </div>
      <div class="logi-save-bar"><button type="submit" class="button" id="logi-save" ${S.connected?'':'disabled'}>${job?'✓ Save dossier changes':'＋ Create shared job dossier'}</button>
        <button type="button" class="button button-quiet" id="logi-cancel-bottom">Cancel</button>
        <span class="logi-toast-hint">Changes are stored in the shared Cloudflare database. The name at the top is recorded as the author; it is not a verified login.</span></div>
    </form>
  </div>`;
}

function logisticsPage(animate=false){
  if(S.view!=='logistics')return;
  let activeJob=logisticsSelectedId?logisticsFindJob(logisticsSelectedId):null;
  if(logisticsMode==='dossier'&&!activeJob)logisticsMode='board';
  const content=logisticsMode==='edit'?logisticsEditorMarkup()
    :logisticsMode==='dossier'?logisticsDossierMarkup(activeJob):logisticsBoardMarkup();
  APP.innerHTML=page("Glitch's Logistics",'Read my brief before you head out. Check the kit twice. — Glitch','COMMAND CENTRE / GLITCH • LOGISTICS')+offline()+
  `<div class="logi-shell ${animate?'logi-boot':''}" aria-label="Glitches Logistics command centre">
    <section class="logi-hero"><div><span class="logi-overline">SIGNAL // CONNECTED • GLITCHES LOGISTICS</span>
      <h2>COMMAND <em>CENTRE</em><br>GLITCH // 001</h2>
      <p>Mission files, named places, required tools and storage pickup lists. Open any job name to reveal its complete crew dossier.</p>
      <div class="logi-tags"><span>CLASSIFIED RP PLANS</span><span>SHARED CREW DATABASE</span><span>NO BANK MOVEMENTS</span></div>
    </div><div class="logi-hero-mark" aria-hidden="true">⌁</div></section>
    <div class="logi-toolbar">
      <div><h3>${logisticsMode==='edit'?'DOSSIER EDITOR':logisticsMode==='dossier'?'ACTIVE BRIEFING':'JOB COMMAND BOARD'}</h3>
        <p>${logisticsMode==='edit'?'Changes save to the shared command centre.':'These are packing lists. You still need to sign out your kit.'}</p></div>
      <div class="logi-actions">${logisticsSoundButtonMarkup()}</div>
    </div>
    ${content}
  </div>`;
  $('logi-sound-toggle')?.addEventListener('click',logisticsToggleSound);
  if(logisticsMode==='board'){
    $('logi-create')?.addEventListener('click',()=>{
      logisticsEditingId='';logisticsNewId=makeRef();logisticsMode='edit';logisticsPage();
    });
    $('logi-refresh')?.addEventListener('click',()=>{logisticsError='';void logisticsFetchJobs();});
    APP.querySelectorAll('[data-logi-open]').forEach(button=>button.addEventListener('click',()=>{
      logisticsSelectedId=button.dataset.logiOpen;
      logisticsMode='dossier';
      logisticsPlayGlitchSound();logisticsPage(true);
    }));
  }else if(logisticsMode==='dossier'){
    $('logi-heist')?.addEventListener('click',()=>{ledgerTarget={jobId:activeJob.id};open('heists');});
    APP.querySelectorAll('[data-report]').forEach(b=>b.onclick=()=>{ledgerTarget={id:b.dataset.report};open('heists');});
    $('logi-back')?.addEventListener('click',()=>{logisticsMode='board';logisticsPage();});
    $('logi-edit')?.addEventListener('click',()=>{
      logisticsEditingId=logisticsSelectedId;logisticsMode='edit';logisticsPage();
    });
    $('logi-delete')?.addEventListener('click',()=>void logisticsDeleteJob());
    $('logi-copy-kit')?.addEventListener('click',()=>void logisticsCopyBackpacks());
    $('logi-print')?.addEventListener('click',()=>window.print?.());
  }else{
    const cancel=()=>{logisticsMode=logisticsSelectedId&&logisticsFindJob(logisticsSelectedId)?'dossier':'board';logisticsPage();};
    $('logi-cancel')?.addEventListener('click',cancel);
    $('logi-cancel-bottom')?.addEventListener('click',cancel);
    $('logi-add-bag')?.addEventListener('click',()=>{
      const rows=$('logi-backpack-rows');
      if(rows?.children.length>=20){notify('A job can list up to 20 backpack types.','error');return;}
      rows?.insertAdjacentHTML('beforeend',logisticsBackpackRowMarkup(null));
    });
    APP.querySelector('#logi-backpack-rows')?.addEventListener('click',event=>{
      const button=event.target.closest('.logi-bag-remove');
      if(button)button.closest('[data-logi-backpack-row]')?.remove();
    });
    $('logi-form')?.addEventListener('submit',event=>{event.preventDefault();void logisticsSaveJob();});
  }
  if(!logisticsLoaded&&!logisticsPending&&!logisticsError&&S.connected)void logisticsFetchJobs();
}

function logisticsLinesFromTextarea(text){
  return String(text||'').split(/\r?\n/).map(item=>item.trim()).filter(Boolean);
}

function logisticsEditorDraft(){
  const rows=[...APP.querySelectorAll('[data-logi-backpack-row]')];
  const backpacks=[];
  for(const row of rows){
    const name=row.querySelector('.logi-bag-name-input')?.value.trim()||'';
    const storage=row.querySelector('.logi-bag-storage')?.value.trim()||'';
    const quantity=Number(row.querySelector('.logi-bag-qty-input')?.value);
    if(!name&&!storage)continue;
    if(!name||!Number.isInteger(quantity)||quantity<1||quantity>1000){
      throw Error('Each storage backpack needs a name and a whole quantity from 1 to 1000.');
    }
    backpacks.push({name,quantity,storage});
  }
  return {
    title:$('logi-title')?.value.trim()||'',
    status:$('logi-status')?.value||'planning',
    objective:$('logi-objective')?.value.trim()||'',
    places:logisticsLinesFromTextarea($('logi-places')?.value),
    tools:logisticsLinesFromTextarea($('logi-tools')?.value),
    backpacks,
    crew:$('logi-crew')?.value.trim()||'',
    notes:$('logi-notes')?.value.trim()||''
  };
}

async function logisticsSaveJob(){
  if(!S.connected){notify('Connect to the Cloudflare Worker before saving a job dossier.','error');return;}
  const author=actor();if(!author)return;
  const existing=logisticsEditingId?logisticsFindJob(logisticsEditingId):null;
  if(logisticsEditingId&&!existing){notify('This job was changed or removed. Refresh the command centre.','error');return;}
  let draft;
  try{draft=logisticsEditorDraft();}catch(error){notify(error.message,'error');return;}
  if(!draft.title){notify('Give the job a name before saving.','error');$('logi-title')?.focus();return;}
  if(draft.places.length>25||draft.tools.length>35||draft.backpacks.length>20){
    notify('Too many location, tool or backpack entries for one job dossier.','error');return;
  }
  const id=existing?.id||(logisticsNewId||(logisticsNewId=makeRef()));
  const button=$('logi-save');if(button)button.disabled=true;
  try{
    const result=await api('logistics-save',{method:'POST',body:JSON.stringify({
      id,revision:existing?.revision||0,actor:author,...draft
    })});
    const saved=result.job;
    logisticsJobs=[saved,...logisticsJobs.filter(job=>job.id!==saved.id)];
    logisticsSelectedId=saved.id;logisticsEditingId='';logisticsNewId='';
    logisticsLoaded=true;logisticsError='';logisticsMode='dossier';
    logisticsPage();
    notify('Job dossier saved to the shared command centre.','success');
  }catch(error){
    notify('Job not saved: '+error.message,'error');
  }finally{
    const saveButton=$('logi-save');if(saveButton)saveButton.disabled=false;
  }
}

async function logisticsDeleteJob(){
  const job=logisticsFindJob(logisticsSelectedId);
  if(!job||!S.connected){notify('This job is not available to delete.','error');return;}
  const author=actor();if(!author)return;
  if(!confirm('DELETE THE JOB DOSSIER "'+job.title+'"?\n\nThis permanently removes its shared places, tools and backpack manifest. It will not change stock or bank records.'))return;
  const button=$('logi-delete');if(button)button.disabled=true;
  try{
    await api('logistics-delete',{method:'POST',body:JSON.stringify({id:job.id,revision:job.revision,actor:author})});
    logisticsJobs=logisticsJobs.filter(item=>item.id!==job.id);
    logisticsMode='board';logisticsSelectedId='';logisticsEditingId='';logisticsPage();
    notify('Job dossier deleted from the shared command centre.','success');
  }catch(error){
    notify('Unable to delete job: '+error.message,'error');
  }finally{
    const deleteButton=$('logi-delete');if(deleteButton)deleteButton.disabled=false;
  }
}

async function logisticsCopyBackpacks(){
  const job=logisticsFindJob(logisticsSelectedId);
  if(!job)return;
  const bags=Array.isArray(job.backpacks)?job.backpacks:[];
  const text=['GLITCHES LOGISTICS // '+job.title,'Backpacks to collect from storage:',
    ...(bags.length?bags.map(bag=>'• '+bag.quantity+'× '+bag.name+' — '+(bag.storage||'storage location not recorded')):['No backpack requirements recorded.']),
    'Job reference: '+job.id].join('\n');
  try{
    await navigator.clipboard.writeText(text);
    notify('Backpack retrieval list copied.','success');
  }catch{
    notify('Clipboard unavailable; you can still view or print the backpack manifest.','error');
  }
}

function alchemistHeroMarkup(){
  const bubbles=Array.from({length:23},(_,i)=>{
    const dx=((i*37)%126)-63,drift=((i*29)%79)-39;
    const size=String(5+(i*7)%14),time=String((2.4+(i%7)*.37).toFixed(2));
    const delay=String((-i*.49).toFixed(2));
    return `<i class="alch-bubble" style="--bubble-x:${dx}px;--bubble-dx:${drift}px;--bubble-size:${size}px;--bubble-time:${time}s;--bubble-delay:${delay}s"></i>`;
  }).join('');
  const motes=Array.from({length:13},(_,i)=>{
    const x=String((11+i*43)%90),y=String((12+i*29)%75);
    return `<i class="alch-mote" style="--mote-x:${x}%;--mote-y:${y}%;--mote-size:${2+(i*3)%5}px;--mote-time:${5+i%5}s;--mote-delay:${(-i*.73).toFixed(2)}s"></i>`;
  }).join('');
  return `<section class="alch-hero" aria-label="Tiff's Alchemist Chamber">
    <div class="alch-hero-copy">
      <span class="alch-overline">THE DONNA • TIFF'S PRIVATE ALCHEMY ROOM</span>
      <h2>TIFF'S<br><span>ALCHEMIST</span><br>CHAMBER</h2>
      <p>I keep one book for the whole family. Sign your batch when it’s finished and I’ll put your pay against it.</p>
      <div class="alch-controls">
        <button type="button" class="button button-quiet" id="alch-replay">↻ Replay the boiling ritual</button>
        <button type="button" class="button button-quiet alch-sfx" id="alch-sfx-toggle"
          aria-pressed="${alchemistSoundEnabled}" aria-label="${alchemistSoundEnabled?'Mute':'Enable'} alchemist sound effects">
          ${alchemistSoundEnabled?'♫ Sounds on':'♫ Sounds off'}
        </button>
      </div>
      <div class="alch-tags"><span>MASTER ALCHEMIST: TIFF</span><span>SHARED STOCK</span><span>DISCORD BATCH LOGS</span></div>
    </div>
    <div class="alch-visual" aria-hidden="true">
      <span class="alch-sigil"></span><span class="alch-glow"></span>
      <span class="alch-steam" style="--steam-delay:-1.5s"></span>
      <span class="alch-steam" style="--steam-delay:-3.6s"></span>
      <span class="alch-steam" style="--steam-delay:-2.1s"></span>
      <span class="alch-steam" style="--steam-delay:-4.2s"></span>
      <span class="alch-steam" style="--steam-delay:-.6s"></span>
      ${motes}${bubbles}
      <div class="alch-pot"><div class="alch-pot-foot a"></div><div class="alch-pot-foot b"></div>
        <div class="alch-pot-body"></div><div class="alch-pot-rim"></div><span class="alch-pot-mark">✦</span></div>
    </div>
    <div class="alch-intro" aria-hidden="true"></div>
  </section>
  <section class="alch-ledger-bridge" aria-label="Current RP production and stock context">
    <div><small>FINISHED MOLLY STOCK</small><strong id="alch-stock-pills">${fmt(stockQty('product:molly'))}</strong><p>Shared pill inventory • updates with completed reports.</p></div>
    <div><small>COUNTED COKE SUPPLY</small><strong id="alch-stock-coke">${fmt(stockQty('product:coke'))}</strong><p>Only the bags we’ve counted go here.</p></div>
    <div><small>WORK PAYMENT PER BATCH</small><strong>${USD(Number(CFG.recipes?.molly?.wage)||0)}</strong><p>Recorded as owed until payment is actually confirmed.</p></div>
  </section>
  <p class="alch-ledger-note">Once you sign, I deduct the ingredients and add the finished batch to the chest.</p>`;
}

function alchemistStopSound(){
  if(!alchemistSoundMaster||!alchemistAudioContext)return;
  try{
    const t=alchemistAudioContext.currentTime;
    alchemistSoundMaster.gain.cancelScheduledValues(t);
    alchemistSoundMaster.gain.setTargetAtTime(0,t,.035);
  }catch{}
  alchemistSoundMaster=null;
}

function alchemistPlaySound(){
  if(!alchemistSoundEnabled)return;
  try{
    if(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)return;
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    const ctx=alchemistAudioContext||(alchemistAudioContext=new Audio());
    if(ctx.state==='suspended')void ctx.resume().catch(()=>{});
    alchemistStopSound();
    const master=ctx.createGain();
    master.gain.value=.32;
    master.connect(ctx.destination);
    alchemistSoundMaster=master;
    const t0=ctx.currentTime+.025;
    // Original synthesized soft liquid pops and a closing magical chime.
    // All notes are scheduled once rather than spawning timers or looping audio.
    for(let i=0;i<24;i++){
      const t=t0+.15+i*.277+((i*11)%5)*.018;
      const osc=ctx.createOscillator(),g=ctx.createGain();
      osc.type=i%6===0?'triangle':'sine';
      const f=135+(i*53)%180;
      osc.frequency.setValueAtTime(f,t);
      osc.frequency.exponentialRampToValueAtTime(f*.53,t+.093);
      g.gain.setValueAtTime(.0001,t);
      g.gain.exponentialRampToValueAtTime(.037+(i%4)*.006,t+.012);
      g.gain.exponentialRampToValueAtTime(.0001,t+.105);
      osc.connect(g);g.connect(master);osc.start(t);osc.stop(t+.12);
    }
    [0,1,2].forEach((i)=>{
      const t=t0+6.78+i*.22;
      const osc=ctx.createOscillator(),g=ctx.createGain();
      osc.type='sine';
      osc.frequency.setValueAtTime([494,622,740][i],t);
      osc.frequency.exponentialRampToValueAtTime([420,530,645][i],t+.39);
      g.gain.setValueAtTime(.0001,t);
      g.gain.linearRampToValueAtTime(.016,t+.035);
      g.gain.exponentialRampToValueAtTime(.0001,t+.45);
      osc.connect(g);g.connect(master);osc.start(t);osc.stop(t+.47);
    });
  }catch{}
}

function alchemistToggleSound(){
  alchemistSoundEnabled=!alchemistSoundEnabled;
  try{localStorage.setItem('midnight-order-alchemist-sfx',alchemistSoundEnabled?'on':'off');}catch{}
  const btn=$('alch-sfx-toggle');
  if(btn){
    btn.textContent=alchemistSoundEnabled?'♫ Sounds on':'♫ Sounds off';
    btn.setAttribute('aria-pressed',String(alchemistSoundEnabled));
    btn.setAttribute('aria-label',alchemistSoundEnabled?'Mute alchemist sound effects':'Enable alchemist sound effects');
  }
  if(!alchemistSoundEnabled)alchemistStopSound();
  else alchemistPlaySound();
}

function alchemistReplayBoil(){
  const scene=$('alchemist-chamber');
  if(!scene)return;
  scene.classList.remove('alch-entering');
  void scene.offsetWidth;
  scene.classList.add('alch-entering');
  alchemistPlaySound();
}

function alchemistBindScene(){
  $('alch-replay')?.addEventListener('click',alchemistReplayBoil);
  $('alch-sfx-toggle')?.addEventListener('click',alchemistToggleSound);
}

function open(view,scroll=true){if(view==='weed')view='greenhouse';if(view==='mollybuy')view='shop';if(view==='dcollect')view='ironcloud';
  if(S.view==='david'&&view!=='david')window.MIDNIGHT_DAVID_INTEL?.leave?.();
  if(S.view==='garage'&&view!=='garage')window.MIDNIGHT_ANA_GARAGE?.leave?.();
  const enteringLogistics=view==='logistics'&&S.view!=='logistics';
  const enteringAlchemy=view==='molly'&&S.view!=='molly';
  if(enteringLogistics&&!window.MidnightEstate)logisticsPlayGlitchSound();
  if(enteringAlchemy&&!window.MidnightEstate)alchemistPlaySound();
  else if(view!=='molly')alchemistStopSound();if(view!=='dossiers'){document.body.classList.remove('dossier-mode');dossierStopAudio();}if(earningsTimer!==null){clearInterval(earningsTimer);earningsTimer=null;}if(!(view in LABELS))view='dashboard';S.view=view;document.querySelectorAll('.nav-item[data-view]').forEach(b=>b.classList.toggle('selected',b.dataset.view===(view==='meth'?'molly':view)));$('breadcrumb-name').textContent=LABELS[view].toUpperCase();document.title=LABELS[view]+' | Midnight Order';closeMenu();
  if(['container','housing','holders','handoff'].includes(view))void fieldPage(view);else if(view==='blades')window.OrderBlades.gallery(APP,api,esc);else if(view==='operations')window.mountOrders({app:APP,api,esc,makeRef,notify,refresh});else if(view==='dashboard')dashboard();else if(view==='names')memberNamesPage();else if(view==='dossiers')dossierPage();else if(view==='coke')cokeRunPage();else if(CFG.recipes?.[view])production(view,enteringAlchemy);else if(view==='supplies')supplies();else if(view==='medical')medicalPage();else if(view==='greenhouse')greenhousePage();else if(view==='logistics'){logisticsPage(enteringLogistics);if(enteringLogistics&&logisticsLoaded)void logisticsFetchJobs();}
  else if(view==='david')window.MIDNIGHT_DAVID_INTEL?.mount?.({api,actor,notify,page,offline,esc,makeRef,connected:S.connected});
  else if(view==='heists'){
    const target=ledgerTarget;ledgerTarget=null;
    window.MIDNIGHT_MEGAN_HEISTS?.mount?.({api,actor,notify,esc,makeRef,connected:S.connected,target,syncBank:()=>void loadState().catch(()=>notify("Saved. Refresh the bank to see the new balance.","info")),
      showJob:async id=>{
        await logisticsFetchJobs();
        if(S.view!=='heists')return;
        if(id&&!logisticsFindJob(id))return notify('Job unavailable. Refresh the ledger.','error');
        logisticsSelectedId=id||'';logisticsMode=id?'dossier':'board';open('logistics');
      }});
  }
  else if(view==='garage')window.MIDNIGHT_ANA_GARAGE?.mount?.({api,actor,notify,esc,makeRef,connected:S.connected});
  else if(view==='ironcloud')window.MIDNIGHT_IRONCLOUD?.mount?.({api,actor,notify,esc,makeRef,connected:S.connected});
  else if(view==='armoury')window.MIDNIGHT_IRON_ARMOURY?.mount?.({api,actor,notify,esc,makeRef,stock:()=>S.remote.stock,shopGear:CFG.shopEquipment,hasRepairKits:()=>S.remote.capabilities?.armourRepairKits,syncStock:loadState,connected:S.connected});
  else if(view==='shop')window.MIDNIGHT_FAMILY_SHOP?.mount?.({api,actor,notify,esc,makeRef,connected:S.connected,
    stock:()=>S.remote.stock,config:CFG,refresh});
  else if(view==='mollybuy')mollybuy();else if(view==='stock')stockPage();else if(view==='bank')bankPage();else if(view==='audit')moneyAuditPage();else if(view==='payment')paymentPage();else historyPage();
  if(view==='dossiers'&&!window.MidnightEstate)dossierPlayAudio();
  try{window.MidnightEstate?.room(view);}catch{}
  if(scroll)window.scrollTo({top:0,behavior:document.body.classList.contains('mo-still')?'instant':'smooth'});
}
function topEvent(e){return `<div class="report-row"><div><strong>${esc(jobName(e))}</strong><small>${rpName(receiptPerson(e))} · ${date(e.createdAt)}</small></div><div class="report-trailing">${isPaymentReceipt(e)?receiptStatus(e):statusPill(e.paymentStatus)}<button type="button" data-copy="${esc(e.id)}" class="small-link mini-ref">${esc(e.id)} ⧉</button></div></div>`;}


function dossierPersonId(person){
  const key=aliasKey(memberPreferredName(person));
  return DOSSIER_ROSTER.find(m=>aliasKey(memberPreferredName(m.name))===key||
    aliasKey(m.name)===aliasKey(person))?.id||'';
}
function dossierMoney(member){
  const summ=(rows,key)=>rows.reduce((n,x)=>n+(Number(x[key])||0),0);
  const earns=(S.remote.memberEarnings||[]).filter(x=>dossierPersonId(x.person)===member.id);
  const spend=(dossierCache?.spending||[]).filter(x=>dossierPersonId(x.person)===member.id);
  return {
    wages:summ(earns,'wagesCents'),paid:summ(earns,'paidCents'),
    owed:summ(earns,'owedCents'),sales:summ(earns,'salesCents'),
    saleOwed:summ(earns,'salesOwedCents'),
    supplies:summ(spend,'supplyCents'),suppliesPaid:summ(spend,'supplyPaidCents'),
    materials:summ(spend,'ingredientValueCents'),orders:summ(spend,'purchases'),
    productions:summ(spend,'batchesLogged')
  };
}
function dossierText(value,empty){
  return String(value||'').trim()?'<p class="dossier-body-text">'+esc(value).replace(/\n/g,'<br>')+'</p>':
    '<p class="dossier-empty-text">'+esc(empty)+'</p>';
}
function dossierPhoto(value){
  const x=String(value||'');
  return (/^https:\/\/\S+$/i.test(x)||/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(x))?x:'';
}
function dossierActivity(member){
  const events=(S.remote.events||[]).filter(e=>dossierPersonId(e.actor)===member.id||
    dossierPersonId(e.details?.payee)===member.id||
    dossierPersonId(e.details?.seller)===member.id||
    (member.id==='tink'&&isMedicalLedgerEvent(e))||
    ((member.id==='ice'||member.id==='frost')&&isGreenhouseLedgerEvent(e))).slice(0,3);
  return events.length?events.map(e=>'<li><span>'+esc(date(e.createdAt))+'</span><strong>'+
    esc(jobName(e))+'</strong></li>').join(''):
    '<li class="dossier-empty-text">No recent activity recorded in the latest reports.</li>';
}
function dossierCard(p,index){
  const m=dossierMoney(p),photo=dossierPhoto(p.photo),person=memberPreferredName(p.name);
  const rank=p.level?`<span class="dossier-rank dossier-rank-${p.level}">${esc(p.rank)} / 0${p.level}</span>`:
    '<span class="dossier-rank">FAMILY PERSONNEL</span>';
  const id=esc(p.id);
  return `<section class="dossier-folder" id="dossier-${id}">
    <div class="dossier-tab"><span>MO / SUBJECT ${String(index+1).padStart(2,'0')}</span><span>PERSONNEL FILE • ${esc(p.id.toUpperCase())}</span></div>
    <article class="dossier-paper">
      <div class="dossier-paper-header">
        <div><span class="dossier-micro">MIDNIGHT ORDER / PERSONNEL ARCHIVE / RP</span>
          <h2>${esc(p.fullName||p.name)}</h2>
          <div class="dossier-job-title">${esc(p.role)}${p.alias?' • '+esc(p.alias):''}</div>
          ${person.toLowerCase()===p.name.toLowerCase()?'':'<div class="dossier-alias">Ledger alias: '+esc(person)+'</div>'}
        </div>
        <span class="dossier-inkstamp">${p.level?'HIGH COMMAND':'CLASSIFIED'}</span>
      </div>
      <div class="dossier-identity">
        <figure class="dossier-polaroid"><div class="dossier-photo">
          ${photo?`<img src="${esc(photo)}" loading="lazy" alt="${esc(p.name)}'s RP dossier portrait">`:
            `<span class="dossier-photo-placeholder"><b>${esc(p.name[0])}</b><small>NO PHOTOGRAPH ON FILE</small></span>`}
          </div><figcaption>PHOTO RECORD / ${esc(p.id.toUpperCase())}</figcaption></figure>
        <div class="dossier-facts">
          ${rank}
          <div><span>CODE NAME</span><strong>${esc(p.name)}</strong></div>
          <div><span>OFFICIAL ROLE</span><strong>${esc(p.role)}</strong></div>
          <div><span>FILE STATUS</span><strong>${p.updatedAt?'AMENDED':'OPEN / AWAITING NOTES'}</strong></div>
          <div><span>LAST REVISION</span><strong>${p.updatedAt?esc(date(p.updatedAt)):'NOT YET RECORDED'}</strong></div>
        </div>
      </div>
      <div class="dossier-paper-sections">
        <section><h3>01 / CHARACTER DESCRIPTION</h3>${dossierText(p.description,'No description recorded. Add their personality, reputation and what makes them memorable.')}</section>
        <section><h3>02 / FAMILY HISTORY</h3>${dossierText(p.history,'This chapter has not been written yet. Add their past, how they joined, and the family stories worth keeping.')}</section>
      </div>
      <section class="dossier-ledger">
        <div class="dossier-ledger-head"><h3>03 / LEDGER INTELLIGENCE</h3><span>LINKED TO THE OPERATIONS DESK</span></div>
        <div class="dossier-ledger-grid">
          <div><span>SUPPLIES ORDERED</span><strong>${cash(m.supplies)}</strong><small>${fmt(m.orders)} purchases logged</small></div>
          <div><span>SUPPLIES PAID</span><strong>${cash(m.suppliesPaid)}</strong><small>${cash(Math.max(0,m.supplies-m.suppliesPaid))} not yet paid</small></div>
          <div><span>INGREDIENT VALUE USED</span><strong>${cash(m.materials)}</strong><small>${fmt(m.productions)} production reports • estimated value</small></div>
          <div><span>CREW WAGES</span><strong>${cash(m.wages)}</strong><small>${cash(m.paid)} paid / ${cash(m.owed)} owed</small></div>
          <div><span>MOLLY SALES LOGGED</span><strong>${cash(m.sales)}</strong><small>${cash(m.saleOwed)} not yet received</small></div>
        </div>
        <p class="dossier-ledger-hint">Figures come from RP stock purchases, production reports and crew earnings. Supply cost and ingredient value are different measures; do not add them together as a bank total.</p>
        <button class="dossier-ledger-link" data-go="dashboard" type="button">↗ View main financial overview</button>
      </section>
      <section class="dossier-chronicle"><h3>04 / RECENT FIELD ACTIVITY</h3><ol>${dossierActivity(p)}</ol></section>
      <details class="dossier-editor">
        <summary>✎ OPEN EDITOR / ADD DESCRIPTION, PHOTO & HISTORY</summary>
        <div class="dossier-editor-inside">
          <label>PERSONNEL DESCRIPTION<textarea class="form-textarea dossier-description" maxlength="1600" rows="6" placeholder="Personality, role in the family, interesting details…">${esc(p.description)}</textarea></label>
          <label>PERSONAL HISTORY / STORY<textarea class="form-textarea dossier-history" maxlength="4000" rows="6" placeholder="Their backstory, memorable family moments, recruitment history…">${esc(p.history)}</textarea></label>
          <label>PHOTO LINK (HTTPS)<input class="form-input dossier-photo-url" type="url" maxlength="1600" placeholder="https://example.com/portrait.jpg" value="${photo.startsWith('https:')?esc(photo):''}"></label>
          <label>OR UPLOAD AN RP PHOTO<input class="form-input dossier-photo-file" type="file" accept="image/jpeg,image/png,image/webp"></label>
          <small>Photos are compressed before saving to limit Cloudflare D1 costs. Leave both photo fields blank to retain an uploaded photo. Tick “Remove photo” to clear it.</small>
          <label class="dossier-remove-photo-label"><input type="checkbox" class="dossier-clear-photo"> Remove current photo</label>
          <div class="dossier-editor-buttons">
            <button class="button dossier-save" data-dossier-save="${id}" type="button" ${dossierCache?'':'disabled'}>SEAL & SAVE FILE</button>
            <span>${dossierCache?'Saved to shared Cloudflare dossier archive.':'Deploy the latest Cloudflare Worker to enable shared editing.'}</span>
          </div>
        </div>
      </details>
      <div class="dossier-signoff"><span>ARCHIVED BY THE MIDNIGHT ORDER</span><span>${p.updatedBy?'LAST EDIT: '+esc(p.updatedBy):'UNFILED / NO AUTHOR YET'}</span></div>
    </article>
  </section>`;
}

/* Cinematic dossiers: the member's uploaded soundtrack belongs to the archive.
 * Playback is requested on entry; browsers may require a user click before audio plays.
 */
let dossierSelected=null,dossierPanel='story',dossierStoryPage=0,
  dossierChronicleUnabridged=false,dossierTransitioning=false;
const DOSSIER_AUDIO_SRC='assets/through-the-misty-halls.mp3';
// Full-resolution uploaded WebP sources: large dossier views must never upscale
// the old 6–14 KB thumbnails. Small roster cards reuse the same sharp assets.
const DOSSIER_DEFAULT_PORTRAITS=Object.freeze({
  ana:'https://gnachonbot.github.io/midnight-order/assets/ana-portrait-hd.webp?v=20261216',
  rick:'https://gnachonbot.github.io/midnight-order/assets/rick-portrait-hd.webp',
  tiff:'https://gnachonbot.github.io/midnight-order/assets/tiff-portrait-hd.webp',
  megan:'https://gnachonbot.github.io/midnight-order/assets/megan-dexter-portrait-hd.webp',
  tink:'https://gnachonbot.github.io/midnight-order/assets/tink-portrait-hd.webp',
  david:'https://gnachonbot.github.io/midnight-order/assets/david-portrait-hd.webp'
});
const DOSSIER_ROLES={
  tiff:'Alchemist',rick:'Ironkeeper',megan:'Quartermaster',
  ana:'Outrider',tink:'Apothecary',
  frost:'Botanist',ice:'Botanist',david:'Scout'
};
let dossierVolume=35,dossierAudioElement=null,dossierAudioBlocked=false;
try{const saved=localStorage.getItem('midnight-order-dossier-volume');if(saved!==null){const n=Number(saved);if(Number.isFinite(n)&&n>=0&&n<=100)dossierVolume=n;}}catch{}
function dossierMembers(){
  const source=new Map((dossierCache?.profiles||[]).map(p=>[p.id,p]));
  return DOSSIER_ORDER.map(id=>{
    const base=DOSSIER_ROSTER.find(p=>p.id===id);
    const saved=source.get(id)||{};
    const member={...base,...saved,role:DOSSIER_ROLES[id]||base.role};
    // Official high-resolution portraits for Ana, Rick, Tiff, Megan, Tink and David.
    // A crew member's genuinely custom D1 image still takes precedence.
    // Replace old built-in thumbnail references even when cached in D1.
    const builtin=DOSSIER_DEFAULT_PORTRAITS[id];
    const oldBuiltin=typeof saved.photo==='string'&&
      /^https:\/\/gnachonbot\.github\.io\/midnight-order\/assets\/(?:ana|rick|tiff|megan-dexter|tink|david)-portrait(?:-hd)?\.webp(?:\?.*)?$/i.test(saved.photo);
    if(builtin&&(!saved.photo||oldBuiltin))member.photo=builtin;
    if(id==='megan'){
      const official=window.MIDNIGHT_MEGAN_DOSSIER;
      if(official){
        member.fullName=official.fullName;
        member.alias=official.alias;
        const isNewerSaved=Date.parse(saved.updatedAt||'')>Date.parse('2026-12-15T03:00:50Z');
        if(!isNewerSaved){
          member.description=official.description;
          member.history=official.history;
        }
      }
    }
    if(id==='rick'){
      const official=window.MIDNIGHT_RICK_DOSSIER;
      if(official){
        // Rick's newly supplied classified biography takes precedence over
        // older D1 drafts. Later intentional shared edits still win.
        member.fullName=official.fullName;
        member.alias=official.alias;
        const isNewerSaved=Date.parse(saved.updatedAt||'')>Date.parse('2026-12-18T22:28:00Z');
        if(!isNewerSaved){
          member.description=official.description;
          member.history=official.history;
        }
      }
    }
    if(id==='ana'){
      const official=window.MIDNIGHT_ANA_DOSSIER;
      if(official){
        member.fullName=official.fullName;
        member.alias=official.alias;
        // Publish Ana's newly supplied story even if an older D1 draft exists.
        // Preserve an intentional future edit, including independently saved photos.
        const isNewerSaved=Date.parse(saved.updatedAt||'')>Date.parse('2026-12-16T19:26:00Z');
        if(!isNewerSaved){
          member.description=official.description;
          member.history=official.history;
        }
      }
    }
    return member;
  });
}
function dossierEnsureAudio(){
  if(dossierAudioElement)return dossierAudioElement;
  const a=document.createElement('audio');
  a.id='mo-dossier-ambient-audio';
  a.src=DOSSIER_AUDIO_SRC;
  a.loop=true;
  a.preload='auto';
  a.volume=dossierVolume/100;
  a.addEventListener('playing',()=>{dossierAudioBlocked=false;dossierSyncAudioNotice();});
  a.addEventListener('error',()=>{dossierAudioBlocked=true;dossierSyncAudioNotice(true);});
  document.body.appendChild(a);
  dossierAudioElement=a;
  return a;
}
function dossierSyncAudioNotice(fileMissing=false){
  const existing=APP.querySelector('.dossier-game-audio-hint');
  if(S.view!=='dossiers')return;
  if(!dossierAudioBlocked||dossierVolume===0){existing?.remove();return;}
  if(existing){
    const span=existing.querySelector('span');
    if(span)span.textContent=fileMissing?'Soundtrack unavailable. Upload the MP3 into site/assets.':'Tap to start the archive soundtrack.';
    return;
  }
  const root=APP.querySelector('.dossier-game');
  if(!root)return;
  const hint=document.createElement('div');
  hint.className='dossier-game-audio-hint';
  const message=document.createElement('span');
  message.textContent=fileMissing?'Soundtrack unavailable. Upload the MP3 into site/assets.':'Tap to start the archive soundtrack.';
  const button=document.createElement('button');
  button.type='button';button.textContent='PLAY MUSIC';
  button.addEventListener('click',()=>void dossierPlayAudio());
  hint.append(message,button);root.appendChild(hint);
}
function dossierPlayAudio(){
  if(S.view!=='dossiers'||dossierVolume===0)return;
  const audio=dossierEnsureAudio();
  audio.volume=dossierVolume/100;
  const promise=audio.play();
  if(promise&&typeof promise.catch==='function')promise.catch(()=>{
    dossierAudioBlocked=true;
    dossierSyncAudioNotice();
  });
}
function dossierStopAudio(){
  if(dossierAudioElement)dossierAudioElement.pause();
  dossierAudioBlocked=false;
}
function dossierChangeVolume(value){
  const n=Math.max(0,Math.min(100,Number(value)||0));
  dossierVolume=n;
  try{localStorage.setItem('midnight-order-dossier-volume',String(n));}catch{}
  const audio=dossierEnsureAudio();
  audio.volume=n/100;
  if(n===0){audio.pause();dossierAudioBlocked=false;}
  else if(audio.paused)dossierPlayAudio();
  const label=APP.querySelector('.dossier-game-volume small');
  if(label)label.textContent=n+'%';
  dossierSyncAudioNotice();
}
function dossierEnter(id){
  if(dossierTransitioning)return;
  const next=DOSSIER_ROSTER.some(m=>m.id===id)?id:null;
  const finish=()=>{
    dossierSelected=next;dossierPanel='story';dossierStoryPage=0;
    dossierChronicleUnabridged=false;
    renderDossierPage();
    APP.querySelector('.dossier-game-file')?.classList.add('mo-room-arrived');
    dossierTransitioning=false;
  };
  const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if(reduce){finish();return;}
  dossierTransitioning=true;
  const layer=document.createElement('div');
  layer.className='dossier-game-enter-overlay';
  const title=document.createElement('strong');
  const scene=window.MIDNIGHT_DOSSIER_ROOMS?.get(next);
  title.textContent=next?(scene?.title||'OPENING FILE'):'THE FAMILY ARCHIVE';
  layer.appendChild(title);
  (APP.querySelector('.dossier-game')||APP).appendChild(layer);
  setTimeout(finish,730);
}
function dossierFlipChapter(panel=null,step=0){
  if(dossierTransitioning||!dossierSelected)return;
  const chapter=APP.querySelector('.dossier-game-chapter');
  const person=dossierMembers().find(m=>m.id===dossierSelected);
  if(!chapter||!person)return;
  const finish=()=>{
    if(panel!==null){dossierPanel=panel;dossierStoryPage=0;dossierChronicleUnabridged=false;}
    else dossierStoryPage+=step;
    chapter.innerHTML=dossierPanelMarkup(person);
    APP.querySelectorAll('[data-dossier-tab]').forEach(btn=>{
      const selected=btn.dataset.dossierTab===dossierPanel;
      btn.classList.toggle('active',selected);
      btn.setAttribute('aria-pressed',String(selected));
    });
    chapter.classList.remove('mo-page-flipping');
    chapter.classList.add('mo-page-reveal');
    dossierTransitioning=false;
  };
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches){finish();return;}
  dossierTransitioning=true;
  chapter.classList.remove('mo-page-reveal');
  chapter.classList.add('mo-page-flipping');
  setTimeout(finish,270);
}
function dossierInspectRoom(){
  const stage=APP.querySelector('.dossier-game-room-stage');
  if(!stage)return;
  const existing=stage.querySelector('.mo-room-clue');
  if(existing){existing.remove();return;}
  const info=window.MIDNIGHT_DOSSIER_ROOMS?.get(dossierSelected);
  if(!info)return;
  const card=document.createElement('div');
  card.className='mo-room-clue';
  const title=document.createElement('b'),text=document.createElement('p'),close=document.createElement('button');
  title.textContent=info.object;text.textContent=info.objectText;close.textContent='CLOSE FILE';
  close.type='button';close.addEventListener('click',()=>card.remove());
  card.append(title,text,close);stage.appendChild(card);
}
function dossierPagedText(raw,empty){
  const value=String(raw||'').trim();
  if(!value)return dossierText('',empty);
  // Preserve the archivist's paragraph breaks while paging long stories.
  const chunks=[],limit=window.innerWidth<700?190:window.innerHeight<750?290:440;
  let part='';
  for(const paragraph of value.split(/\n\s*\n/)){
    const words=paragraph.trim().split(/\s+/).filter(Boolean);
    if(!words.length)continue;
    let line='';
    for(const word of words){
      if(line&&line.length+word.length+1>limit){
        if(part)chunks.push(part);
        part='';chunks.push(line);line='';
      }
      line+=(line?' ':'')+word;
    }
    if(!line)continue;
    if(part&&part.length+line.length+2>limit){chunks.push(part);part='';}
    part+=(part?'\n\n':'')+line;
  }
  if(part)chunks.push(part);
  dossierStoryPage=Math.max(0,Math.min(dossierStoryPage,chunks.length-1));
  return '<p class="dossier-game-page-text">'+esc(chunks[dossierStoryPage])+'</p>'+
    (chunks.length>1?'<div class="dossier-game-page-nav"><button type="button" data-dossier-page="-1" '+(dossierStoryPage===0?'disabled':'')+'>← PREVIOUS PAGE</button>'+
    '<span>PAGE '+(dossierStoryPage+1)+' / '+chunks.length+'</span>'+
    '<button type="button" data-dossier-page="1" '+(dossierStoryPage===chunks.length-1?'disabled':'')+'>NEXT PAGE →</button></div>':'');
}
function dossierPanelMarkup(p){
  const m=dossierMoney(p);
  switch(dossierPanel){
    case 'history':{
      const archive=p.id==='rick'?window.MIDNIGHT_RICK_DOSSIER?.unabridged:null;
      const full=!!archive&&dossierChronicleUnabridged;
      return '<div class="dossier-game-prose"><span class="dossier-game-kicker">02 / THE CHRONICLES'+(full?' • UNABRIDGED':'')+'</span>'+
        '<h3>'+(full?'The Silence — The Complete Classified File':'Before the family')+'</h3>'+
        (archive?'<div class="dossier-game-archive-switch">'+
          '<div><strong>THE SILENCE / TWO CLASSIFIED RECORDS</strong>'+
          '<small>'+(full?'The complete original account, with Hobo relationship terminology preserved.':'The edited family chronicle, in the same format as the other dossiers.')+'</small></div>'+
          '<button type="button" data-rick-chronicle="'+(full?'summary':'unabridged')+'">'+
           (full?'← BACK TO FAMILY HISTORY':'OPEN FULL CLASSIFIED FILE ↗')+'</button></div>':'')+
        dossierPagedText(full?archive:p.history,
         'This chapter is still sealed. Ask to have this character’s backstory added to the archive.')+'</div>';
    }
    case 'ledger':return '<div class="dossier-game-intel"><span class="dossier-game-kicker">03 / LEDGER INTELLIGENCE</span><h3>Business of the family</h3><div class="dossier-game-metrics">'+[
      ['Supplies ordered',cash(m.supplies)],['Supplies paid',cash(m.suppliesPaid)],
      ['Ingredient value used',cash(m.materials)],['Crew wages',cash(m.wages)],
      ['Wages outstanding',cash(m.owed)],['Molly & shop sales logged',cash(m.sales)]
    ].map(([name,value])=>'<div><small>'+esc(name)+'</small><strong>'+value+'</strong></div>').join('')+'</div>'+
      (p.id==='rick'?'<div class="medical-dossier-link"><h4>▣ RICK’S IRON ARMOURY • THE IRONKEEPER</h4>'+
      '<p>Sign my kit out, bring it back, and flag anything that needs a repair. — Rick</p>'+
      '<button type="button" class="dossier-game-btn" data-go="armoury">OPEN IRON ARMOURY ↗</button></div>':'')+
      (p.id==='rick'?'<div class="medical-dossier-link"><h4>⌘ RICK’S IRONCLOUD • DELIRIUM VAULT</h4>'+
      '<p>I keep the family’s D here. Personal cuts stay with the crew. — Rick</p>'+
      '<button type="button" class="dossier-game-btn" data-go="ironcloud">ENTER IRONCLOUD ↗</button></div>':'')+
      (p.id==='megan'?'<div class="medical-dossier-link"><h4>♛ MEGAN’S HEIST LEDGER • THE GLITCH</h4>'+
      '<p>Give me the crew and their cuts. Once I seal the split it stays on the books. — Megan</p>'+
      '<button type="button" class="dossier-game-btn" data-go="heists">OPEN THE HEIST PLANNING LEDGER ↗</button></div>':'')+
      (p.id==='ana'?'<div class="medical-dossier-link"><h4>◆ ANA’S GARAGE • THE KNIGHTMARE ATLAS</h4>'+
      '<p>Mark the drop, tell me what’s waiting and leave the next driver a way out. — Ana</p>'+
      '<button type="button" class="dossier-game-btn" data-go="garage">ENTER ANA’S GARAGE ATLAS ↗</button></div>':'')+
      (p.id==='david'?'<div class="medical-dossier-link"><h4>⌖ DAVID’S CITY INTELLIGENCE • SCOUT ARCHIVE</h4>'+
      '<p>Mark what you saw and tell me how you know. I’ll keep the files together. — David</p>'+
      '<button type="button" class="dossier-game-btn" data-go="david">OPEN THE CITY INTELLIGENCE MAP ↗</button></div>':'')+
      (p.id==='tink'?'<div class="medical-dossier-link"><h4>✚ TINK’S MEDICAL BAY • LIVE CHEST STOCK</h4>'+
      '<div class="dossier-game-metrics">'+MEDICAL_SUPPLIES.map(item=>'<div><small>'+esc(item.name)+'</small><strong>'+fmt(stockQty(item.sku))+'</strong></div>').join('')+'</div>'+
      '<h4>❧ JOINT CABINET • SHARED STOCK</h4>'+
      '<div class="dossier-game-metrics">'+GREENHOUSE_JOINTS.map(item=>'<div><small>'+esc(item.name)+'</small><strong>'+fmt(stockQty(item.sku))+'</strong></div>').join('')+'</div>'+
      '<p>Medical supplies and greenhouse joint varieties share the live stock ledger. Joint production and use remain managed in the Greenhouse.</p>'+
      '<button type="button" class="dossier-game-btn" data-go="medical">ENTER THE MEDICAL BAY ↗</button></div>':'')+
      '<p>Signed entries; these totals are not the joint bank balance.</p></div>';
    case 'activity':return '<div class="dossier-game-prose"><span class="dossier-game-kicker">04 / FIELD NOTES</span><h3>Recent movements</h3><ol class="dossier-game-activity">'+dossierActivity(p)+'</ol></div>';
    default:return '<div class="dossier-game-prose"><span class="dossier-game-kicker">01 / CONFIDENTIAL PROFILE</span><h3>The person behind the name</h3>'+dossierPagedText(p.description,'No character profile has been filed yet. The family can add its story through a future archive update.')+'</div>';
  }
}
function renderDossierPage(){
  if(S.view!=='dossiers')return;
  const members=dossierMembers(),person=members.find(m=>m.id===dossierSelected);
  const world=window.MIDNIGHT_DOSSIER_ROOMS;
  document.body.classList.add('dossier-mode');
  APP.innerHTML='<main class="dossier-game" aria-label="Midnight Order interactive family archive">'+
    '<div class="dossier-game-grain" aria-hidden="true"></div>'+
    (window.MIDNIGHT_DOSSIER_PARTICLES?.archive()||'')+
    '<header class="dossier-game-top"><div class="dossier-game-mark"><span>MO</span><div>MIDNIGHT ORDER<small>THE FAMILY ARCHIVE • CLASSIFIED</small></div></div>'+
    '<div class="dossier-game-actions"><button class="dossier-game-btn lv-bell" data-life="home">☏ Phone<span></span></button><div class="dossier-game-volume"><label for="mo-dossier-volume">♫ VOLUME</label>'+
    '<input id="mo-dossier-volume" type="range" min="0" max="100" step="1" value="'+dossierVolume+'" aria-label="Dossier soundtrack volume"><small>'+dossierVolume+'%</small></div>'+
    '<button type="button" class="dossier-game-btn dossier-exit">✕ EXIT ARCHIVE</button></div></header>'+
    (person?
      '<section class="dossier-game-file"><div class="dossier-game-file-head"><button type="button" class="dossier-game-btn dossier-back">← FAMILY ROSTER</button><span>FILE / '+esc(person.id.toUpperCase())+' • '+(person.level?'HIGH COMMAND':'FAMILY')+'</span></div>'+
      '<div class="dossier-game-file-body"><div class="dossier-game-portrait dossier-game-room-stage">'+
      (world?world.render(person.id):'<div class="dossier-game-monogram">'+esc(person.name[0])+'</div>')+
      (window.MIDNIGHT_DOSSIER_PARTICLES?.room(person.id)||'')+
      (dossierPhoto(person.photo)?'<div class="mo-room-portrait"><img src="'+esc(dossierPhoto(person.photo))+'" alt="'+esc(person.name)+' roleplay portrait" decoding="async" fetchpriority="high"></div>':'')+
      '<button type="button" class="mo-room-interact">◇ INSPECT '+esc(world?.get(person.id)?.object||'THE ROOM')+'</button>'+
      '<span class="dossier-game-photo-caption">SUBJECT '+String(members.indexOf(person)+1).padStart(2,'0')+' / RESTRICTED ACCESS</span></div>'+
      '<div class="dossier-game-details"><div class="dossier-game-person-heading"><span>THE MIDNIGHT ORDER • PERSONNEL RECORD</span><h1>'+esc(person.fullName||person.name)+'</h1><p>'+esc(person.role)+' <b>•</b> '+esc(person.level?'RANK 0'+person.level+' / '+(person.level===1?'THE DONNA':person.rank):person.rank)+'</p>'+(person.alias?'<p class="mo-dossier-alias">KNOWN AS '+esc(person.alias.toUpperCase())+'</p>':'')+'</div>'+
      '<nav class="dossier-game-tabs" aria-label="Dossier chapters">'+[['story','PROFILE'],['history','HISTORY'],['ledger','INTELLIGENCE'],['activity','ACTIVITY']].map(([key,label])=>'<button type="button" data-dossier-tab="'+key+'" class="'+(dossierPanel===key?'active':'')+'" aria-pressed="'+String(dossierPanel===key)+'">'+label+'</button>').join('')+'</nav>'+
      '<div class="dossier-game-chapter" aria-live="polite"><button class="dossier-game-btn" data-life="badges:'+esc(person.name)+'">✦ REPUTATION &amp; HONOURS</button>'+dossierPanelMarkup(person)+'</div>'+
      '<div class="dossier-game-footer"><span>LOYALTY IS WRITTEN IN THE RECORD</span><span>LAST UPDATED: '+(person.updatedAt?esc(date(person.updatedAt)):'UNFILED')+'</span></div>'+
      '</div></div></section>'
    :
      '<section class="dossier-game-home"><div class="dossier-game-intro"><div class="dossier-game-ornament">✦</div><span>THE DONNA’S PRIVATE COLLECTION</span><h1>THE <em>FAMILY</em></h1><p>Every door has a story. Choose a name to enter their world.</p>'+
      (!dossierCache?'<small>'+(S.connected?'Retrieving confidential personnel files…':'Showing the family roster. Shared records are currently offline.')+'</small>':'')+'</div>'+
      '<div class="dossier-game-roster">'+members.map((m,i)=>'<button type="button" class="dossier-game-member '+(m.level?'dossier-game-command':'')+'" data-dossier-member="'+esc(m.id)+'" aria-label="Enter '+esc(m.fullName||m.name)+' room"><span class="dossier-game-member-image">'+(dossierPhoto(m.photo)?'<img src="'+esc(dossierPhoto(m.photo))+'" alt="">':'<b>'+esc(m.name[0])+'</b>')+'</span><span class="dossier-game-member-index">'+(m.level?'RANK 0'+m.level+' • '+esc(m.level===1?'THE DONNA':m.rank):'DOOR '+String(i+1).padStart(2,'0'))+'</span><strong>'+esc(m.fullName||m.name)+'</strong><small>'+esc(m.role)+'</small><span class="dossier-game-member-open">ENTER ROOM ↗</span></button>').join('')+'</div>'+
      '<div class="dossier-game-home-foot"><span>OPERATIONS ARCHIVE / ROLEPLAY ONLY</span><button type="button" class="dossier-game-btn dossier-reload">↻ REFRESH FILES</button><span>CLICK A DOOR TO ENTER</span></div></section>')+
    '</main>';
  APP.querySelector('.dossier-exit').addEventListener('click',()=>open('dashboard'));
  APP.querySelector('#mo-dossier-volume').addEventListener('input',e=>dossierChangeVolume(e.target.value));
  APP.querySelector('.dossier-back')?.addEventListener('click',()=>dossierEnter(null));
  APP.querySelector('.dossier-reload')?.addEventListener('click',()=>void loadDossierFiles(true));
  APP.querySelector('.mo-room-interact')?.addEventListener('click',dossierInspectRoom);
  APP.querySelectorAll('[data-dossier-member]').forEach(b=>b.addEventListener('click',()=>dossierEnter(b.dataset.dossierMember)));
  APP.querySelectorAll('[data-dossier-tab]').forEach(b=>b.addEventListener('click',()=>dossierFlipChapter(b.dataset.dossierTab)));
  APP.querySelector('.dossier-game-chapter')?.addEventListener('click',e=>{
    const archive=e.target.closest('[data-rick-chronicle]');
    if(archive&&dossierSelected==='rick'&&dossierPanel==='history'){
      dossierChronicleUnabridged=archive.dataset.rickChronicle==='unabridged';
      dossierStoryPage=0;
      const person=dossierMembers().find(m=>m.id==='rick');
      if(person)APP.querySelector('.dossier-game-chapter').innerHTML=dossierPanelMarkup(person);
      return;
    }
    const arrow=e.target.closest('[data-dossier-page]');
    if(arrow&&!arrow.disabled)dossierFlipChapter(null,Number(arrow.dataset.dossierPage));
  });
  dossierSyncAudioNotice();
}
function dossierPage(){
  renderDossierPage();
  if(!dossierCache&&S.connected)void loadDossierFiles();
}
async function loadDossierFiles(force=false){
  if(dossierRequest)return dossierRequest;
  if(dossierCache&&!force){renderDossierPage();return;}
  const request=api('dossiers');
  dossierRequest=request;
  try{
    const data=await request;
    dossierCache=data;
    if(S.view==='dossiers')renderDossierPage();
    if(force)notify('Shared dossier files and linked costs refreshed.','success');
  }catch(e){
    if(S.view==='dossiers'&&!dossierCache){
      const box=APP.querySelector('.dossier-loader');
      if(box)box.textContent='Shared editing requires the latest Cloudflare Worker. '+e.message;
    }else notify('Could not refresh dossiers: '+e.message,'error');
  }finally{if(dossierRequest===request)dossierRequest=null;}
}
async function dossierCompressImage(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a PNG, JPEG or WebP image.');
  if(file.size>12*1024*1024)throw Error('Choose a photo smaller than 12 MB.');
  const blobUrl=URL.createObjectURL(file);
  try{
    const img=new Image();
    await new Promise((resolve,reject)=>{
      img.onload=resolve;img.onerror=()=>reject(Error('Could not read the photograph.'));
      img.src=blobUrl;
    });
    const scale=Math.min(1,460/img.naturalWidth,560/img.naturalHeight);
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    let result=canvas.toDataURL('image/webp',0.72);
    if(!result.startsWith('data:image/webp')||result.length>100000)
      result=canvas.toDataURL('image/jpeg',0.50);
    if(result.length>100000)throw Error('Photo is still too large. Choose a simpler or smaller image.');
    return result;
  }finally{URL.revokeObjectURL(blobUrl);}
}
async function saveDossierFile(id){
  const member=DOSSIER_ROSTER.find(m=>m.id===id);
  if(!member||!dossierCache)return notify('Deploy the latest Cloudflare Worker before editing dossiers.','error');
  const username=actor();if(!username)return;
  const wrap=$('dossier-'+id),button=wrap.querySelector('[data-dossier-save]');
  const description=wrap.querySelector('.dossier-description').value.trim();
  const history=wrap.querySelector('.dossier-history').value.trim();
  const url=wrap.querySelector('.dossier-photo-url').value.trim();
  const upload=wrap.querySelector('.dossier-photo-file').files[0];
  const removing=wrap.querySelector('.dossier-clear-photo').checked;
  let photo=dossierMembers().find(m=>m.id===id)?.photo||'';
  if(removing)photo='';
  else if(upload)try{photo=await dossierCompressImage(upload);}
    catch(e){notify(e.message,'error');return;}
  else if(url)photo=url;
  if(!confirm('SAVE THE '+member.name.toUpperCase()+' DOSSIER?\n\nThe description, history and photograph will become visible to everyone using Midnight Order. No bank or stock records change.'))return;
  button.disabled=true;
  button.textContent='SEALING FILE…';
  try{
    const response=await api('dossier',{method:'POST',body:JSON.stringify({id,actor:username,description,history,photo})});
    dossierCache.profiles=dossierCache.profiles.map(m=>m.id===id?response.profile:m);
    renderDossierPage();
    $('dossier-'+id)?.scrollIntoView({block:'start',behavior:'smooth'});
    notify(member.name+' dossier saved to the family archive.','success');
  }catch(e){notify('Could not save dossier: '+e.message,'error');button.disabled=false;button.textContent='SEAL & SAVE FILE';}
}

function memberNamesPage(){
  const ready=Array.isArray(S.remote.memberAliases);
  const aliases=ready?S.remote.memberAliases:[];
  APP.innerHTML=page('Member names & nicknames','Link different names to one preferred name on earnings and payment displays.','MEMBERS / NAME LINKS')+offline()+`
<section class="card card-pad">
<h2 class="panel-title">LINK A NICKNAME TO A MEMBER</h2>
<p class="panel-desc">People can keep typing either version on reports. Linking names combines their earnings under the preferred name, but <strong>never rewrites past receipts, stock or bank transactions</strong>.</p>
${ready?'':note('Cloudflare update needed.','Deploy the latest Worker code to load the shared nickname links and enable edits. The previous Worker will not support this page.','warning')}
<div class="form-grid">
${field('alias-nickname','Nickname or older name','Frost','text','maxlength="50"')}
${field('alias-canonical','Preferred full name','Roman Frost','text','maxlength="50"')}
</div>
<div class="submit-area" style="margin-top:16px"><button type="button" id="alias-save" class="button" ${ready?'':'disabled'}>✓ Link these names together</button></div>
${note('Shared names, audit trail.','Changes are shared across the website and posted to Discord. The original typed name stays visible beside the preferred name on payment records. There is no login, so only trusted members should manage these links.')}
</section>
<section class="card card-pad" style="margin-top:18px">
<h2 class="panel-title">CURRENT LINKED NICKNAMES</h2>
<p class="panel-desc">Every nickname below is counted under its preferred name on the rotating earnings display. You can remove a link if two names turn out to be different people.</p>
<div class="member-alias-grid">
${aliases.length?aliases.map(x=>`<div class="member-alias-row"><div><strong>${esc(x.canonical)}</strong><small>${esc(x.alias)} → ${esc(x.canonical)}</small></div><button class="button button-quiet alias-remove" type="button" data-alias-remove="${esc(x.alias)}">Unlink</button></div>`).join(''):'<div class="empty">No nicknames are linked yet.</div>'}
</div></section>`;
  $('alias-save').addEventListener('click',submitMemberAlias);
}
async function submitMemberAlias(){
  if(!Array.isArray(S.remote.memberAliases)){notify('Deploy the latest Cloudflare Worker first.','error');return;}
  const alias=$('alias-nickname').value.trim().replace(/\s+/g,' ');
  const canonical=$('alias-canonical').value.trim().replace(/\s+/g,' ');
  if(alias.length<2||canonical.length<2||aliasKey(alias)===aliasKey(canonical)){
    notify('Enter two different names, at least 2 characters each.','error');return;
  }
  if(!actor())return;
  if(!confirm('LINK THESE NAMES?\\n\\n'+alias+' → '+canonical+'\\n\\n'+
    'All wages and Molly sales recorded under either name will appear together.\\n'+
    'Old receipts, bank totals and stock will NOT be changed.\\n'+
    'This action is recorded in Discord.'))return;
  await send('member-alias',{action:'set',alias,canonical},'alias-set-'+aliasKey(alias));
}
async function removeMemberAlias(alias){
  if(!actor())return;
  const canonical=(S.remote.memberAliases||[]).find(x=>aliasKey(x.alias)===aliasKey(alias))?.canonical||'';
  if(!confirm('UNLINK NICKNAME?\\n\\n'+alias+' → '+canonical+'\\n\\n'+
    'Older receipts will be preserved. Future earnings displays will separate this nickname.'))return;
  await send('member-alias',{action:'remove',alias},'alias-remove-'+aliasKey(alias));
}
function earningsMarkup(){
  const members=S.remote.memberEarnings;
  if(!Array.isArray(members))return `<section class="card card-pad earnings-showcase"><h3 class="panel-title">CREW EARNINGS • MEMBER SPOTLIGHT</h3><p class="panel-desc">Deploy the latest Cloudflare Worker to show member wages plus Molly sale income recorded for the group, with paid and outstanding amounts separated.</p></section>`;
  if(!members.length)return `<section class="card card-pad earnings-showcase"><h3 class="panel-title">CREW EARNINGS • MEMBER SPOTLIGHT</h3><p class="panel-desc">No earnings recorded yet. Crew wages and members' Molly sales will appear here.</p></section>`;
  const index=earningsIndex%members.length,m=members[index];
  return `<section class="card card-pad earnings-showcase" id="earnings-showcase" aria-label="Rotating crew earnings">
<div class="earnings-heading"><div><h3 class="panel-title">CREW EARNINGS • MEMBER SPOTLIGHT</h3><p class="panel-desc">Rotating through wages earned and Molly sales recorded by each member.</p></div><span class="earnings-count" id="earnings-count">${fmt(index+1)} / ${fmt(members.length)}</span></div>
<div class="earnings-stage" id="earnings-stage" aria-live="off">
<div><span class="earnings-label">CREW MEMBER</span><strong class="earnings-person" id="earnings-person">${esc(m.person)}</strong></div>
<div class="earnings-money"><span class="earnings-label">TOTAL GENERATED • WAGES + MOLLY SALES</span><strong class="earnings-earned" id="earnings-earned">${cash(m.earnedCents)}</strong></div>
<div class="earnings-breakdown"><span>WAGES EARNED <strong id="earnings-wages">${cash(m.wagesCents)}</strong></span><span>WAGES PAID <strong id="earnings-paid">${cash(m.paidCents)}</strong></span><span>WAGES OWED <strong id="earnings-owed">${cash(m.owedCents)}</strong></span><span>MOLLY SALES <strong id="earnings-sales">${cash(m.salesCents)}</strong></span><span>SALE MONEY RECEIVED <strong id="earnings-sales-received">${cash(m.salesReceivedCents)}</strong></span><span>SALE MONEY OWED <strong id="earnings-sales-owed">${cash(m.salesOwedCents)}</strong></span><span>JOBS <strong id="earnings-jobs">${fmt(m.jobs)}</strong></span></div>
</div>
<div class="earnings-bottom"><p class="earnings-explainer">Total generated includes crew wages and Molly sales for the group. Sales are group income, NOT personal pay. Unpaid sale money is not yet in the bank; reimbursements are excluded.</p>
<div class="earnings-controls"><button type="button" class="button button-quiet" data-go="names">Manage names</button><button type="button" id="earnings-prev" class="button button-quiet" aria-label="Previous crew member">←</button><button type="button" id="earnings-next" class="button button-quiet" aria-label="Next crew member">→</button></div></div>
</section>`;
}
function activateEarningsRotator(){
  const members=S.remote.memberEarnings;
  if(!Array.isArray(members)||!members.length||!$('earnings-showcase'))return;
  const section=$('earnings-showcase'),stage=$('earnings-stage');
  const render=()=>{
    earningsIndex=((earningsIndex%members.length)+members.length)%members.length;
    const member=members[earningsIndex];
    $('earnings-person').textContent=String(member.person||'Member not recorded');
    $('earnings-earned').textContent=cash(member.earnedCents);
    $('earnings-wages').textContent=cash(member.wagesCents);
    $('earnings-paid').textContent=cash(member.paidCents);
    $('earnings-sales').textContent=cash(member.salesCents);
    $('earnings-sales-received').textContent=cash(member.salesReceivedCents);
    $('earnings-sales-owed').textContent=cash(member.salesOwedCents);
    $('earnings-owed').textContent=cash(member.owedCents);
    $('earnings-jobs').textContent=fmt(member.jobs);
    $('earnings-count').textContent=fmt(earningsIndex+1)+' / '+fmt(members.length);
  };
  const step=n=>{earningsIndex+=n;render();};
  $('earnings-prev').addEventListener('click',()=>step(-1));
  $('earnings-next').addEventListener('click',()=>step(1));
  let hover=false,focused=false;
  section.addEventListener('mouseenter',()=>{hover=true;});
  section.addEventListener('mouseleave',()=>{hover=false;});
  section.addEventListener('focusin',()=>{focused=true;});
  section.addEventListener('focusout',()=>{focused=section.contains(document.activeElement);});
  render();
  if(members.length>1&&!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)){
    earningsTimer=setInterval(()=>{
      if(!document.hidden&&!hover&&!focused&&S.view==='dashboard'&&section.isConnected){
        step(1);
        stage.classList.remove('earnings-animate');
        void stage.offsetWidth;
        stage.classList.add('earnings-animate');
      }
    },5500);
  }
}

function inventoryReadinessMarkup(){
  const r=S.remote.readiness,enabled=S.remote.capabilities?.discordOverview===true;
  const control='<button type="button" class="button" data-discord-overview '+(enabled?'':'disabled')+
    '>📣 Send full stock & bank overview to Discord</button>';
  if(!r)return '<section class="card card-pad inventory-watch" id="inventory-readiness-panel" style="margin-top:19px">'+
    '<h3 class="panel-title">INGREDIENT SAFETY STOCK • 500 MOLLY + 100 METH</h3>'+
    '<p class="panel-desc">Deploy the latest Cloudflare Worker to calculate the 500 Molly and 100 Meth ingredient reserves, send low-stock alerts and unlock the Discord overview.</p>'+control+'</section>';
  const shortages=r.shortages||[];
  const rows=shortages.map(x=>'<div class="inventory-watch-row"><div><strong>'+esc(x.label)+
    '</strong><small>'+esc(x.scope)+'</small></div><span class="negative">'+
    fmt(x.have)+' / '+fmt(x.need)+' • short '+fmt(x.missing)+'</span></div>').join('');
  return '<section class="card card-pad inventory-watch" id="inventory-readiness-panel" style="margin-top:19px">'+
    '<div class="history-tools"><div><h3 class="panel-title">INGREDIENT SAFETY STOCK • 500 MOLLY + 100 METH BAGS</h3>'+
    '<p class="panel-desc">Keep 100 finished Meth bags physically stocked, plus enough ingredients for nine more Meth batches (108 bags), and the ingredients for 500 Molly. Ready-to-use Meth also counts toward Molly.</p></div>'+
    control+'</div>'+
    '<div class="inventory-watch-stats">'+
    '<div><span>MOLLY YOU COULD MAKE</span><strong>'+fmt(r.readyMollyPills)+' / 500 pills</strong></div>'+
    '<div><span>COKE PLANNING ESTIMATE</span><strong>'+fmt(r.estimatedCokeBagsTen)+' bags</strong><small>10 per brick, actual yield 9–12</small></div>'+
    '<div><span>METH BAGS IN CHEST</span><strong class="'+(r.availableMethBags<100?'negative':'positive')+'">'+fmt(r.availableMethBags)+' / 100 bags</strong><small>'+fmt(r.craftableMethBags)+' in stock or craftable; 9 Meth batches reserved</small></div>'+
    '<div><span>ESTIMATED BRICKS USED</span><strong>'+fmt(r.brickEquivalentsUsed)+' bricks</strong><small>10 bags ≈ 1 brick; chest ledger unchanged</small></div></div>'+
    (shortages.length?'<div class="notice warning"><strong>⚠️ '+fmt(shortages.length)+' LOW-STOCK TARGETS</strong> — Discord alerts are sent when a category first falls below target. They are not repeated for every single item used.</div>'+
      '<div class="inventory-watch-rows">'+rows+'</div>':
      '<div class="notice success"><strong>✓ Ingredient targets met.</strong> This is a plan based on recorded stock and 10 Coke bags per brick; actual 9–12 yields may vary.</div>')+
    '<p class="panel-desc">Each Molly batch uses one Coke bag, deducted from the estimated supply. Every roughly 10 bags used counts as one brick-equivalent consumed in the estimate. This does not silently remove a physical brick from the chest stock.</p>'+
    (!enabled?'<p class="panel-desc negative">Deploy the latest Cloudflare Worker to enable Discord summaries and automatic alerts.</p>':'')+
    '</section>';
}
async function sendDiscordOverview(){
  if(S.remote.capabilities?.discordOverview!==true){
    notify('Deploy the latest Cloudflare Worker to enable Discord stock summaries.','error');return;
  }
  if(!actor())return;
  if(!confirm('SEND FULL MIDNIGHT ORDER OVERVIEW TO DISCORD?\n\n'+
    'The message includes all products and ingredients, estimated Coke bags, the joint bank balance, money owed, and low-stock ingredient targets.\n\n'+
    'This does NOT change stock, bank money, or payment statuses.'))return;
  await send('discord-overview',{},'discord-overview');
}

function treasuryEntry(title,person,when,delta,unit){
  const amount=unit==='D'?(delta<0?'−':'+')+fmt(Math.abs(delta))+' D':signed(delta);
  return `<div class="treasury-entry"><div><b>${esc(title)}</b><small>${person?esc(person)+' · ':''}${esc(date(when))}</small></div>
    <strong class="${delta<0?'negative':'positive'}">${amount}</strong></div>`;
}

async function loadVaultOverview(root){
  const slot=id=>root.querySelector('#'+id);
  const balance=slot('vault-amount'),list=slot('vault-activity');
  balance.textContent='…';
  list.textContent='Loading IronCloud…';
  try{
    const vault=await api('ironcloud');
    if(!root.isConnected)return;
    if(!Number.isSafeInteger(vault.balance)||!Array.isArray(vault.events))throw Error('Balance unavailable');
    balance.textContent=fmt(vault.balance)+' D';
    if(slot('fl-holdings'))slot('fl-holdings').innerHTML=vault.holders?holderList(vault):'Holder tracking needs Worker 2027.01.01.1';
    const next=vault.lastCollection?.due_at;
    slot('vault-next').textContent=!next?'No collection recorded':
      Date.parse(next)<=Date.now()?'Collection due now':'Next collection · '+date(next);
    list.innerHTML=vault.events.filter(e=>e.delta!==0).slice(0,5).map(e=>
      treasuryEntry(e.title||'D movement',e.kind==='reimburse'?e.notes:e.holder||e.person||e.actor,e.createdAt,e.delta,'D')).join('')||
      '<p>No D movements recorded yet.</p>';
  }catch{
    if(!root.isConnected)return;
    balance.textContent='Unavailable';
    slot('vault-next').textContent='IronCloud could not be reached';
    list.innerHTML='<button type="button" class="small-link">Retry IronCloud ↻</button>';
    list.querySelector('button').onclick=()=>void loadVaultOverview(root);
  }
}

function dashboard(){
  const b=S.remote.bank||{};
  const dollars=value=>S.connected&&Number.isFinite(value)?cash(value):'—';
  const rows=bankRows().filter(e=>Number.isFinite(e.bankDeltaCents)&&e.bankDeltaCents!==0).slice(0,5);
  const shortcuts=[['supplies','New receipt'],['payment','Payments'],['audit','Money audit'],['activity','Report log'],['shop','Family Shop'],['stock','Inventory']];
  const expanded=new Set([...APP.querySelectorAll('.treasury-fold[open]')].map(el=>el.id));
  APP.innerHTML=`<div class="treasury">
    <div class="treasury-pair">
      <section class="treasury-balance treasury-usd">
        <header><h2>Family cash</h2><button type="button" data-go="bank">Joint bank ↗</button></header>
        <strong class="treasury-value">${dollars(b.balanceCents)}</strong>
        <div class="treasury-note">Recorded bank balance</div>
        <div class="treasury-split">
          <button type="button" data-go="payment"><span>We owe members</span><b class="${b.owedCents>0?'negative':''}">${dollars(b.owedCents)}</b></button>
          <button type="button" data-go="payment"><span>Owed to us</span><b class="${b.receivableCents>0?'positive':''}">${dollars(b.receivableCents)}</b></button>
        </div>
      </section>
      <section class="treasury-balance treasury-d">
        <header><h2>Family Delirium</h2><button type="button" data-go="ironcloud">IronCloud ↗</button></header>
        <strong class="treasury-value" id="vault-amount">—</strong>
        <div class="treasury-note">Family D across holders</div><div id="fl-holdings"></div><button type="button" data-go="holders" class="small-link">Assign or transfer D ↗</button>
        <div class="treasury-split"><button type="button" data-go="ironcloud"><span>Collection timer</span>
          <b id="vault-next">${S.connected?'Checking…':'Waiting for connection'}</b></button></div>
      </section>
    </div>
    ${offline()}<div id="fl-alerts"></div>
    <div class="treasury-links">${shortcuts.map(([view,label])=>`<button type="button" data-go="${view}">${label} ↗</button>`).join('')}</div>
    <div class="treasury-pair">
      <section class="card card-pad"><header><h3>Cash movements</h3><button type="button" data-go="bank">View all ↗</button></header>
        <div class="treasury-flow"><span>Money in <b class="positive">${dollars(b.inCents)}</b></span><span>Money out <b class="negative">${dollars(b.outCents)}</b></span></div>
        ${rows.map(e=>treasuryEntry(jobName(e),receiptPerson(e),e.createdAt,e.bankDeltaCents,'cash')).join('')||'<p>No cash movements to show.</p>'}
      </section>
      <section class="card card-pad"><header><h3>D movements</h3><button type="button" data-go="ironcloud">View all ↗</button></header>
        <div id="vault-activity">Waiting for IronCloud…</div>
      </section>
    </div>
    <details class="treasury-fold" id="overview-crew"><summary>Member earnings</summary>${earningsMarkup()}</details>
    <details class="treasury-fold" id="overview-stock"><summary>Stock, production & Discord report</summary>
      <div class="treasury-links"><button type="button" data-go="stock">MOLLY PILLS IN STOCK · ${fmt(stockQty('product:molly'))}</button>
        <button type="button" data-go="coke">Coke Run ↗</button>
        <button type="button" data-go="molly">Alchemist Chamber ↗</button></div>
      ${inventoryReadinessMarkup()}
    </details>
  </div>`;
  const root=APP.querySelector('.treasury');
  for(const fold of root.querySelectorAll('.treasury-fold'))fold.open=expanded.has(fold.id);
  if(S.connected)void loadVaultOverview(root);
  if(S.connected&&S.remote.capabilities?.fieldReports)void fieldAlerts($('fl-alerts'));
  activateEarningsRotator();
}
function cokeEstimateInfo(){
  const x=S.remote.cokeEstimate||{},net=stockQty('product:coke');
  const bricksInInventory=Math.max(0,Math.floor(stockQty('ing:brick')));
  // Every brick in the chest counts immediately as 9–12 estimated bags.
  // Old Coke Run records that did not add a brick to chest stock are also
  // counted once. Existing Molly deductions remain in product:coke.
  const olderUncountedBricks=Math.max(0,Number(x.olderUncountedBricks??x.unconfirmedBricks??0));
  const estimatedBrickCount=bricksInInventory+olderUncountedBricks;
  const minBags=estimatedBrickCount*9,maxBags=estimatedBrickCount*12;
  const tenBagsRemaining=Math.max(0,estimatedBrickCount*10+net);
  const brickEquivalentsUsed=Math.floor(Math.min(Math.max(0,-net),estimatedBrickCount*10)/10);
  const bagsIntoCurrentBrick=Math.min(Math.max(0,-net),estimatedBrickCount*10)%10;
  const mollyCokeBagsUsed=x.mollyCokeBagsUsed??(S.remote.events||[]).filter(e=>e.kind==='production'&&e.product==='molly').reduce((n,e)=>n+Number(e.details?.items?.find(i=>i.sku==='product:coke')?.quantity||0),0);
  return {...x,bricksInInventory,olderUncountedBricks,estimatedBrickCount,
    potentialFromInventoryMin:bricksInInventory*9,potentialFromInventoryMax:bricksInInventory*12,
    totalBricksHandedIn:Number(x.totalBricksHandedIn??x.unconfirmedBricks??0),
    unconfirmedBricks:Number(x.unconfirmedBricks||0),countedBricks:Number(x.countedBricks||0),
    minBags,maxBags,tenBagsRemaining,brickEquivalentsUsed,bagsIntoCurrentBrick,
    estimatedBagsInStockMin:minBags,estimatedBagsInStockMax:maxBags,
    confirmedBagsInStock:Math.max(0,net),usedFromUncountedEstimate:Math.max(0,-net),
    mollyCokeBagsUsed,stockDeficitBeforeHandIn:Math.max(0,-net),
    estimatedAvailableMin:Math.max(0,net+minBags),estimatedAvailableMax:Math.max(0,net+maxBags),
    estimatedShortfall:Math.max(0,-(net+maxBags)),
    estimatedShortfallHigh:Math.max(0,-(net+minBags)),
    pendingRuns:x.pendingRuns||[]};
}
function cokeRunPage(){
  const c=cokeEstimateInfo();
  APP.innerHTML=page('Coke Run','Log a brick brought back to the chest. Every brick counts as 9–12 estimated Coke bags in stock. $500 pay per run; optional 800 Delirium request.','OPERATIONS / COKE RUN')+offline()+`
<div class="kpis coke-kpis">
<div class="kpi"><div class="kpi-top"><span>COKE BRICKS IN CHEST</span></div><strong>${fmt(c.bricksInInventory)}</strong><small>Physically stored bricks in the stock ledger</small></div>
<div class="kpi"><div class="kpi-top"><span>ESTIMATED COKE BAGS IN STOCK</span></div><strong>${fmt(c.minBags)}–${fmt(c.maxBags)}</strong><small>9–12 bags per uncounted brick; includes chest stock</small></div>
<div class="kpi"><div class="kpi-top"><span>ESTIMATED COKE BAGS LEFT</span></div><strong>${fmt(c.estimatedAvailableMin)}–${fmt(c.estimatedAvailableMax)}</strong><small>After recorded Molly and other bag usage</small></div>
<div class="kpi"><div class="kpi-top"><span>COUNTED COKE BAGS LEFT</span></div><strong>${fmt(c.confirmedBagsInStock)}</strong><small>Confirmed counted bags, not brick estimates</small></div>
<div class="kpi"><div class="kpi-top"><span>10-BAG PLANNING ESTIMATE LEFT</span></div><strong>${fmt(c.tenBagsRemaining)}</strong><small>After recorded use; 10 estimated bags per brick</small></div>
<div class="kpi"><div class="kpi-top"><span>BRICKS APPROXIMATELY USED</span></div><strong>${fmt(c.brickEquivalentsUsed)}</strong><small>One estimated brick per 10 bags used; no double deduction</small></div>
</div>
<p class="panel-desc"><strong>${fmt(c.mollyCokeBagsUsed)} Coke bags used for Molly</strong> (1 bag makes 10 Molly). ${c.olderUncountedBricks?'<strong>'+fmt(c.olderUncountedBricks)+' older uncounted Coke Run bricks</strong> are included in the estimate alongside chest inventory. ':''}${c.estimatedShortfall?'<strong class="negative">Older recorded Coke usage exceeds the high estimate by '+fmt(c.estimatedShortfall)+' bags. Check earlier stock records; this does not mean your chest bricks have disappeared.</strong> ':''}</p>
<div class="form-layout"><section class="card card-pad"><h2 class="panel-title">Record bricks left in chest</h2>
<p class="panel-desc">Enter the number of bricks the runner left in the chest. We add them to chest stock immediately and show 9–12 estimated Coke bags per brick. Only enter an actual bag count if the brick was already converted into bags.</p>
<div class="form-grid">${field('coke-run-bricks','Bricks handed in','1','number','min="1" max="83333" step="1"')}
${field('coke-run-actual','Already opened and counted bags? (OPTIONAL)','','number','min="1" max="1000000" step="1" placeholder="Leave blank for estimate"')}</div>
<div class="form-grid" style="margin-top:14px">${field('coke-run-payee','Who gets $500? (name)',NAME.value.trim(),'text','maxlength="80"')}
${field('coke-run-label','Run label (optional)','','text','maxlength="65"')}</div>
<label class="ic-coke-claim"><input type="checkbox" id="coke-run-delirium-request">
  <span><b>⌘ REQUEST 800 DELIRIUM FOR THIS COKE RUN</b>
  <small>This creates an UNPAID claim in Rick’s IronCloud. It only spends Delirium when Rick or another family member confirms payment there. The normal $500 owed remains separate.</small></span></label>
<div class="form-group" style="margin-top:18px">${field('coke-run-notes','Notes (optional)','','text','maxlength="400"')}</div>
${note('Brick stock is estimated automatically.','The chest keeps the brick itself. Every recorded brick immediately appears as 9–12 estimated bags in the Coke Stock display. Molly use reduces the estimated amount; Powdered Milk remains separate.')}
</section><aside class="card summary-card"><div class="summary-header"><span>COKE BRICK HAND-IN</span><strong>9–12 bags per brick</strong></div>
<div class="summary-content"><div class="summary-line"><span>Bricks this run</span><strong id="coke-preview-bricks">1</strong></div>
<div class="summary-total coke-total-estimate"><span>ESTIMATED BAGS THIS RUN</span><strong id="coke-run-estimate">9–12</strong></div>
<div class="summary-line"><span>Actually counted this run</span><strong id="coke-actual-preview">Not counted yet</strong></div>
<div class="summary-line"><span>Possible total after hand-in</span><strong id="coke-possible-total">—</strong></div>
<div class="summary-total"><span>CREW PAY OWED</span><strong>$500.00</strong></div>
<div class="summary-line"><span>DELIRIUM REQUEST</span><strong id="coke-delirium-preview">NO CLAIM</strong></div>
<p class="summary-note">The $500 is owed, NOT deducted from the bank until confirmed as paid. Any requested Delirium claim remains unpaid until settled in IronCloud.</p>
<div class="submit-area"><button type="button" class="button full" id="coke-run-submit">◆ Record bricks handed in</button>${identity()}</div></div></aside></div>
<section class="card card-pad" style="margin-top:20px"><h2 class="panel-title">Optional: confirm converted bag counts</h2>
<p class="panel-desc">If bricks have been converted into bags and you know the exact number, confirm it here. The brick is then removed from chest stock and replaced with the actual bag count, without an extra wage.</p>
<div class="coke-pending-list">${c.pendingRuns?.length?c.pendingRuns.map(x=>`<div class="coke-pending-row">
<div><strong>${rpName(x.actor)} • ${fmt(x.bricksHandedIn)} brick(s)</strong><div class="coke-pending-est">${fmt(x.minBags)}–${fmt(x.maxBags)} estimated bags</div>
<small>${date(x.createdAt)} • ${esc(x.id)}</small></div>
<div class="coke-count-controls"><input class="form-input" type="number" id="coke-count-${esc(x.id)}" min="1" max="1000000" step="1" placeholder="Actual bags" aria-label="Actual bags for ${esc(x.id)}">
<button type="button" class="button button-quiet" data-coke-confirm="${esc(x.id)}">✓ Confirm bags</button></div></div>`).join(''):'<div class="empty">No bricks waiting for a bag count.</div>'}</div>
</section>`;
  $('coke-run-bricks').addEventListener('input',updateCokeRunPreview);
  $('coke-run-actual').addEventListener('input',updateCokeRunPreview);
  $('coke-run-delirium-request').addEventListener('change',updateCokeRunPreview);
  $('coke-run-submit').addEventListener('click',submitCokeRun);
  APP.querySelectorAll('[data-coke-confirm]').forEach(button=>button.addEventListener('click',()=>confirmCokeBags(button.dataset.cokeConfirm)));
  updateCokeRunPreview();
}
function updateCokeRunPreview(){
  const c=cokeEstimateInfo(),bricks=Number($('coke-run-bricks')?.value||0);
  const actualRaw=$('coke-run-actual')?.value.trim()||'';
  const actual=actualRaw?Number(actualRaw):0;
  const low=bricks*9,high=bricks*12;
  $('coke-preview-bricks').textContent=fmt(bricks);
  $('coke-run-estimate').textContent=fmt(low)+'–'+fmt(high);
  $('coke-actual-preview').textContent=actualRaw?fmt(actual)+' bags':'Not counted yet';
  $('coke-delirium-preview').textContent=$('coke-run-delirium-request')?.checked?'800 D • REQUESTED':'NO CLAIM';
  // Work from the raw Coke balance. A previously-clamped 0 would hide old consumption
  // and incorrectly suggest every new brick yields bags that are still available.
  const net=stockQty('product:coke'),rawMin=net+c.minBags+(actualRaw?actual:low),rawMax=net+c.maxBags+(actualRaw?actual:high);
  const remaining=fmt(Math.max(0,rawMin))+'–'+fmt(Math.max(0,rawMax))+' bags';
  const shortage=Math.max(0,-rawMax);
  $('coke-possible-total').textContent=remaining+(shortage?' (at least '+fmt(shortage)+' used bags still unaccounted for)':'')+(actualRaw?'':' (estimate)');
}
async function submitCokeRun(){
  const bricks=Number($('coke-run-bricks').value),actualRaw=$('coke-run-actual').value.trim();
  const actual=actualRaw?Number(actualRaw):0;
  if(!Number.isInteger(bricks)||bricks<1||bricks>83333){notify('Enter a whole number of bricks, between 1 and 83,333.','error');return;}
  if(actualRaw&&(!Number.isInteger(actual)||actual<1||actual>1000000)){notify('Actual Coke bags must be a whole number, or leave the field blank.','error');return;}
  if(!actor())return;
  if($('coke-run-delirium-request')?.checked){
    try{
      const iron=await api('ironcloud');
      if(typeof iron.balance!=='number')throw Error('Delirium support not confirmed.');
    }catch(error){
      notify('The 800-D claim needs the updated Cloudflare Worker. Coke Run was NOT submitted: '+error.message,'error');return;
    }
  }
  const estimate=(bricks*9)+'–'+(bricks*12);
  const msg='Hand in '+bricks+' Coke brick(s)?\n\nEstimated output: '+estimate+' bags (9–12 per brick).\n'+
    (actualRaw?'ACTUAL bags counted: '+actual+' (added to confirmed stock).':'Brick goes into chest stock now. Estimated bag stock increases by 9–12 per brick; counted bags stay unchanged.')+
    '\n\n$500 crew pay will be recorded as OWED (not paid yet).'+
    ($('coke-run-delirium-request')?.checked?'\n800 DELIRIUM will be requested from IronCloud (NOT immediately paid).':'')+
    '\nBricks are automatically added to chest stock. Powdered Milk is tracked separately.';
  if(!confirm(msg))return;
  await send('production',{product:'coke',batches:1,bricksHandedIn:bricks,made:actual,ingredients:[],deliriumRequested:!!$('coke-run-delirium-request')?.checked,
    payee:$('coke-run-payee').value.trim()||NAME.value.trim(),batchLabel:$('coke-run-label').value.trim(),notes:$('coke-run-notes').value.trim()},'production-coke');
}

async function confirmCokeBags(runId){
  const input=$('coke-count-'+runId),actual=Number(input?.value||0);
  if(!Number.isInteger(actual)||actual<1||actual>1000000){notify('Enter the ACTUAL whole number of Coke bags counted.','error');input?.focus();return;}
  if(!actor())return;
  if(!confirm('Confirm '+actual+' ACTUAL Coke bags for run '+runId+'?\n\nThe estimate will be removed and '+actual+' bags will be added to confirmed stock.\nNo extra crew wage or bank payment will be created.'))return;
  await send('coke-confirm',{runId,actualBags:actual},'coke-count-'+runId);
}

function recipesInputRows(product,batches){let rows=CFG.recipes[product].ingredients;return rows.map(x=>`<tr data-sku="${esc(x.sku)}"><td><strong class="ingredient-label">${esc(x.name)}</strong></td><td><input class="form-input p-qty" type="number" min="0" max="1000000" step="0.001" data-base="${x.qty}" value="${x.qty*batches}" ${product==='molly'&&x.sku==='product:coke'?'readonly title="Fixed recipe: one Coke bag per 10 Molly pills"':''} aria-label="${esc(x.name)} quantity used"></td><td><input class="form-input p-cost" type="number" min="0" max="1000000000" step="0.01" value="${x.cost??0}" placeholder="0" aria-label="${esc(x.name)} unit cost"></td><td class="line-total">—</td></tr>`).join('');}
function production(product,enteringAlchemy=false){const r=CFG.recipes[product],wage=Number(r.wage||0);
const isAlchemy=product==='molly';
APP.innerHTML=(isAlchemy?
  page("Tiff's Alchemist Chamber",'Bring me the count and the name of the person I owe.','THE FAMILY / ALCHEMIST'):
  page("Tiff's Alchemist Chamber",'Meth production · '+r.description,'THE FAMILY / ALCHEMIST'))+
  offline()+`<div class="treasury-links" style="margin-bottom:16px"><button type="button" data-go="molly">${isAlchemy?'✓ ':''}Molly</button><button type="button" data-go="meth">${!isAlchemy?'✓ ':''}Meth production</button></div>${isAlchemy?'<div class="alchemist-chamber '+(enteringAlchemy?'alch-entering':'')+'" id="alchemist-chamber">'+alchemistHeroMarkup():''}
<div class="form-layout${isAlchemy?' alch-form-layout':''}"><section class="card card-pad"><h2 class="panel-title">${isAlchemy?'Alchemy batch ledger':'Batch ingredients'}</h2><p class="panel-desc">Quantities and values calculate automatically. Change them to match the actual in-game batch; unknown prices default to $0 and can be edited later.</p>
<div class="form-grid">${field('batch-count','Batches completed','1','number','min="1" step="1" max="1000000"')}${field('batch-made','Total items made',r.yield||'','number',`min="1" step="1" max="1000000" ${r.yield?'readonly':''} placeholder="Enter actual yield"`)}</div>
<div class="ingredients-wrap" style="margin-top:20px"><table class="ingredient-table"><thead><tr><th>INGREDIENT</th><th>AMOUNT USED</th><th>COST / UNIT</th><th>VALUE</th></tr></thead><tbody id="recipe-rows">${recipesInputRows(product,1)}</tbody></table></div>
${note('Inventory accounting.','Posting a completed batch consumes the ingredients from recorded stock and adds finished goods. The ingredient value is NOT deducted from the bank again; purchase receipts handle that.')}
${product==='molly'?note('Estimated Coke is included.','Each batch of 10 Molly consumes exactly 1 Coke bag. The 10-bag-per-brick planning estimate will decrease automatically, even if no physical bags were counted. An estimated brick is considered used after approximately 10 bags of consumption; the chest brick count is not silently changed.') : ''}
<div class="form-grid" style="margin-top:18px">${field('batch-label','Batch label (optional)','','text','maxlength="65"')}${wage?field('batch-payee','Who should be paid? (name)',NAME.value.trim(),'text','maxlength="80"'):''}${field('batch-notes','Notes (optional)','','text','maxlength="400"')}</div></section>
<aside class="card summary-card"><div class="summary-header"><span>PRODUCTION SUMMARY</span><strong>${esc(r.title)} / work log</strong></div><div class="summary-content"><div class="summary-line"><span>Batches</span><strong id="prod-preview-batches">1</strong></div><div class="summary-line"><span>Items made</span><strong id="prod-preview-made">${r.yield||'—'}</strong></div><div class="summary-line"><span>Ingredient valuation</span><strong id="prod-preview-cost">—</strong></div><div class="summary-line"><span>Cost per item</span><strong id="prod-preview-each">—</strong></div><div class="summary-total"><span>WORK PAYMENT OWED</span><strong id="prod-preview-wage">${USD(wage)}</strong></div><p class="summary-note">${wage?('The $'+wage+(product==='coke'?' per-run':' per-batch')+' work payment is marked pending until a payment confirmation is posted.'):'No crew work payout is currently set for this product.'}</p><div class="submit-area"><button type="button" class="button full" id="prod-submit">✦ Log batch & post to Discord</button>${identity()}</div></div></aside></div>${isAlchemy?'</div>':''}`;
if(isAlchemy)alchemistBindScene();
$('batch-count').addEventListener('input',()=>{const batches=Number($('batch-count').value)||0;if(r.yield)$('batch-made').value=String(Math.round(batches*r.yield));document.querySelectorAll('.p-qty').forEach(input=>input.value=String(Math.round(Number(input.dataset.base)*batches*1000)/1000));prodPreview();});
$('batch-made').addEventListener('input',prodPreview);document.querySelectorAll('.p-qty,.p-cost').forEach(i=>i.addEventListener('input',prodPreview));$('prod-submit').addEventListener('click',()=>submitProduction(product));prodPreview();}
function draftProduction(product){const batches=Number($('batch-count').value),made=Number($('batch-made').value),ingredients=[...document.querySelectorAll('#recipe-rows tr')].map(tr=>({sku:tr.dataset.sku,name:tr.querySelector('.ingredient-label').textContent,quantity:Number(tr.querySelector('.p-qty').value),unitCost:Number(tr.querySelector('.p-cost').value||0)}));return {product,batches,made,ingredients,payee:$('batch-payee')?.value.trim()||NAME.value.trim(),batchLabel:$('batch-label').value.trim(),notes:$('batch-notes').value.trim()};}
function prodPreview(){let p=draftProduction(S.view),sum=0;document.querySelectorAll('#recipe-rows tr').forEach((tr,i)=>{const x=p.ingredients[i],cost=cents(x.quantity*x.unitCost);sum+=cost;tr.querySelector('.line-total').textContent=cash(cost);});$('prod-preview-batches').textContent=fmt(p.batches);$('prod-preview-made').textContent=fmt(p.made);$('prod-preview-cost').textContent=cash(sum);$('prod-preview-each').textContent=p.made?cash(Math.round(sum/p.made)):'—';$('prod-preview-wage').textContent=USD((CFG.recipes[S.view]?.wage||0)*(S.view==='coke'?1:p.batches));}
async function submitProduction(product){const p=draftProduction(product),r=CFG.recipes[product];if(!Number.isInteger(p.batches)||p.batches<1||!Number.isInteger(p.made)||p.made<1){notify('Enter a valid number of batches and items made.','error');return;}if(r.yield&&p.made!==r.yield*p.batches){notify('This product makes '+r.yield+' items per batch.','error');return;}if(p.ingredients.some(x=>!Number.isFinite(x.quantity)||x.quantity<=0||!Number.isFinite(x.unitCost)||x.unitCost<0)){notify('All ingredient quantities must be positive; costs cannot be negative.','error');return;}if(!actor())return;
if(!confirm(`Log ${p.batches} ${r.title} batch(es) with ${p.made} items produced?\n\nIngredient stock will be consumed and finished stock will increase.\nWork pay owed: ${USD((r.wage||0)*(product==='coke'?1:p.batches))}\nNo bank deduction is made until wages are marked paid.`))return;await send('production',p,`production-${product}`);}
function skusOptions(onlySupplies=false){return listSkus().filter(x=>!onlySupplies||true).map(x=>`<option value="${esc(x.sku)}">${esc(x.name)}</option>`).join('');}
function purchaseRow(){const row=document.createElement('tr');row.className='receipt-line';row.innerHTML=`<td><select class="form-select r-sku">${skusOptions()}</select></td><td><input class="form-input r-qty" type="number" value="1" min="0.001" max="1000000" step="0.001" aria-label="Purchased quantity"></td><td><input class="form-input r-cost" type="number" min="0" step="0.01" placeholder="Enter cost" aria-label="Price per unit"></td><td><span class="line-total">—</span> <button type="button" class="small-link r-remove" aria-label="Remove item">×</button></td>`;$('purchase-rows').appendChild(row);row.querySelector('.r-sku').addEventListener('change',()=>{let d=skuMap.get(row.querySelector('.r-sku').value);row.querySelector('.r-cost').value=d?.cost??0;purchasePreview();});row.querySelector('.r-sku').dispatchEvent(new Event('change'));row.querySelectorAll('input').forEach(n=>n.addEventListener('input',purchasePreview));row.querySelector('.r-remove').addEventListener('click',()=>{if(document.querySelectorAll('.receipt-line,.custom-receipt-line').length>1)row.remove();purchasePreview();});}
function purchaseCustomRow(){
  const row=document.createElement('tr');
  row.className='custom-receipt-line';
  row.innerHTML=`<td><input class="form-input r-custom-name" type="text" maxlength="55" placeholder="Item bought (receipt only)" aria-label="Custom receipt item name"></td>
    <td><input class="form-input r-qty" type="number" value="1" min="0.001" max="1000000" step="0.001" aria-label="Custom item quantity"></td>
    <td><input class="form-input r-cost" type="number" min="0" step="0.01" placeholder="Price per unit" aria-label="Custom item price per unit"></td>
    <td><span class="line-total">—</span> <button type="button" class="small-link r-remove" aria-label="Remove custom item">×</button></td>`;
  $('purchase-custom-rows').appendChild(row);
  row.querySelectorAll('input').forEach(n=>n.addEventListener('input',purchasePreview));
  row.querySelector('.r-remove').addEventListener('click',()=>{
    if(document.querySelectorAll('.receipt-line,.custom-receipt-line').length>1)row.remove();
    purchasePreview();
  });
  row.querySelector('.r-custom-name').focus();
  purchasePreview();
}
// Old cached /state snapshots can omit newly deployed capability flags for up to
// five minutes. The server will validate any actual purchase/use operation.
// Don't block a connected visitor solely because the status snapshot is stale.
function medicalBaySupported(){
  return S.connected;
}
function medicalBayConfirmed(){
  return S.remote.capabilities?.medicalBay===true;
}

// The Medical Bay uses the same shared receipts, stock moves, payment
// confirmations and bank events as every other part of Midnight Order.
function isMedicalLedgerEvent(e){
  if(!e)return false;
  const d=e.details||{};
  if(e.kind==='supplies')return d.department==='medical'||e.department==='medical'||
    (d.items||[]).some(item=>String(item.sku||'').startsWith('med:'));
  if(e.kind==='stock')return String(d.sku||e.sku||'').startsWith('med:');
  if(e.kind==='payment'){
    const parent=(S.remote.events||[]).find(row=>row.id===e.relatedId);
    return !!parent&&isMedicalLedgerEvent(parent);
  }
  return false;
}
function medicalRecentMarkup(limit=8){
  const events=(S.remote.events||[]).filter(isMedicalLedgerEvent).slice(0,limit);
  return events.length?events.map(e=>{
    const d=e.details||{},purchase=e.kind==='supplies',payment=e.kind==='payment';
    const items=purchase?(d.items||[]).map(i=>i.name+' +'+fmt(i.quantity)).join(' · '):
      payment?'Related receipt '+(e.relatedId||'unknown'):
      (skuMap.get(d.sku)?.name||d.sku||'Medical supply')+' '+(Number(d.delta)>0?'+':'')+fmt(d.delta);
    const badge=payment?('Bank '+(e.bankDeltaCents?signed(e.bankDeltaCents):'$0.00')):
      purchase?(cash(e.amountCents||0)+(Number(e.amountCents)>0?'':' • STOCK ONLY')):'STOCK';
    const status=payment?(e.paymentStatus==='paid'?'payment settled':'payment reversed'):
      purchase?(Number(e.amountCents)>0?e.paymentStatus==='paid'?'paid from bank':e.paymentStatus==='unpaid'?'not paid • owed':'pending • owed':'$0 inventory-only'):'no bank change';
    return '<div class="medical-recent-entry"><div><strong>'+esc(jobName(e))+'</strong><small>'+
      esc(date(e.createdAt))+' • '+esc(e.actor)+' • '+esc(items)+'</small><small>'+esc(status)+' · '+esc(e.id)+'</small></div>'+
      '<span class="medical-entry-amount">'+esc(badge)+'</span></div>';
  }).join(''):'<p class="panel-desc">No Medical Bay transactions have been recorded yet. Purchases and usage will appear here and in the full report log.</p>';
}
function countEditButton(i){
  return `<button type="button" class="med-edit" data-count-edit="${esc(i.sku)}" aria-label="Edit ${esc(i.name)} stock" aria-expanded="false" ${S.connected&&S.remote.capabilities?.stockExact?'':'disabled'}>✎ Edit</button>`;
}
function bindCountEditors(){
  APP.querySelectorAll('[data-count-edit]').forEach(button=>{
    button.addEventListener('click',()=>editSharedCount(button));
  });
}
function medicalJointCabinetMarkup(){
  const total=GREENHOUSE_JOINTS.reduce((sum,i)=>sum+Math.max(0,stockQty(i.sku)),0);
  const cards=GREENHOUSE_JOINTS.map((item,index)=>
    '<article class="medical-joint-card">'+
      '<span class="medical-joint-stamp">CABINET / '+String(index+1).padStart(2,'0')+'</span>'+
      '<span class="medical-joint-name">'+esc(item.name)+'</span>'+
      '<div class="med-count-line"><strong data-med-joint-stock="'+esc(item.sku)+'">'+fmt(stockQty(item.sku))+'</strong>'+countEditButton(item)+'</div>'+
      '<small>Joints recorded in the shared family chest</small></article>'
  ).join('');
  return '<section class="card card-pad medical-joint-cabinet" aria-label="Shared joint stock cabinet">'+
    '<div class="medical-joint-heading"><div><span class="medical-overline">✚ APOTHECARY / BOTANISTS • SHARED CABINET</span>'+
      '<h3>Medicinal Joint Cabinet</h3><p>Ice and Frost keep this cabinet filled. We all draw from the same chest.</p></div>'+
      '<div class="medical-joint-total"><small>ALL JOINT VARIETIES</small>'+
      '<strong id="medical-joint-total">'+fmt(total)+'</strong><span>IN SHARED STOCK</span></div></div>'+
    '<div class="medical-joint-grid">'+cards+'</div>'+
    '<div class="medical-joint-foot"><p>These are the same live <strong>joint: stock figures</strong> used by the Greenhouse, not a second inventory. Log joint rolling, use or withdrawals there so both sections stay accurate.</p>'+
      '<div class="medical-controls"><button class="button button-quiet" type="button" data-go="greenhouse">❧ Open Greenhouse / Log joints ↗</button>'+
      '<button class="button button-quiet" type="button" data-go="stock">◫ Correct joint stock ↗</button></div></div></section>';
}

function medicalPage(){
  const ready=medicalBaySupported();
  const total=MEDICAL_SUPPLIES.reduce((n,i)=>n+Math.max(0,stockQty(i.sku)),0);
  const cards=MEDICAL_SUPPLIES.map(i=>`<div class="medical-stock-card">
    <span class="medical-item-name">${esc(i.name)}</span>
    <div class="med-count-line">
      <strong data-med-stock="${esc(i.sku)}" class="${stockQty(i.sku)<0?'negative':''}">${fmt(stockQty(i.sku))}</strong>
      ${countEditButton(i)}
    </div>
    <small>Currently recorded in shared stock</small>
    <div class="medical-card-footer"><span>UNIT PRICE</span><span>${cash(cents(i.cost))}</span></div>
  </div>`).join('');
  const rows=MEDICAL_SUPPLIES.map(i=>`<div class="medical-buy-row">
    <div><strong>${esc(i.name)}</strong><small>In stock: <span data-med-stock-inline="${esc(i.sku)}">${fmt(stockQty(i.sku))}</span></small></div>
    <input class="form-input medical-buy-qty" type="number" min="0" max="1000000" step="1"
      inputmode="numeric" value="0" data-med-buy="${esc(i.sku)}" aria-label="Quantity of ${esc(i.name)} to buy">
    <input class="form-input medical-buy-price" type="number" min="0" max="1000000" step="0.01" inputmode="decimal"
      value="${i.cost}" data-med-price="${esc(i.sku)}" aria-label="Price paid per unit of ${esc(i.name)}">
    <strong class="medical-line-total" data-med-line-total="${esc(i.sku)}">$0.00</strong>
  </div>`).join('');
  const supportedMessage='<div class="medical-note"><span id="medical-worker-status">'+
    (!ready?'The website is not currently connected to Cloudflare. Check the Worker URL, D1 binding, webhook and origin settings.'
      :!medicalBayConfirmed()
        ?'The Worker connection is live, but Medical Bay support is not confirmed by the cached status response. You can still submit; the Worker will validate the purchase.'
        :'The connected Worker reports Medical Bay support.')+
    '</span> <button type="button" class="button button-quiet" id="medical-check-worker">Check Worker connection</button></div>';
  APP.innerHTML=page("Tink's Medical Bay",'My shelves are open to the family. Tell me what you take. — Tink','STOCK / TINK • APOTHECARY')+offline()+`
<div class="medical-bay">
  <section class="medical-hero">
    <div><span class="medical-overline">MIDNIGHT ORDER • MEDICAL INVENTORY</span>
      <h2>TINK'S MEDICAL BAY</h2>
      <p>Even a free bandage leaves a gap on my shelf. Write it down so I know what to replace.</p>
      <div class="medical-status"><span>✚ Tink / Apothecary</span><span id="medical-total-items">${fmt(total)} total items recorded</span><span>Shared Cloudflare inventory</span></div>
    </div><div class="medical-hero-symbol" aria-hidden="true">✚</div>
  </section>
  ${supportedMessage}
  <section class="medical-bay-finance" aria-label="Shared bank and Medical Bay accounting">
    <div class="medical-finance-kpi"><span>SHARED JOINT BANK</span><strong id="medical-bank-balance">${cash(S.remote.bank?.balanceCents||0)}</strong><small>Paid medical purchases reduce this amount.</small></div>
    <div class="medical-finance-kpi"><span>MONEY OWED TO MEMBERS</span><strong id="medical-bank-owed">${cash(S.remote.bank?.owedCents||0)}</strong><small>Includes unpaid priced Medical Bay receipts.</small></div>
    <div class="medical-finance-kpi"><span>MEDICAL REPORTS IN RECENT LOG</span><strong id="medical-report-count">${fmt((S.remote.events||[]).filter(isMedicalLedgerEvent).length)}</strong><small>Purchases, stock use and payment confirmations.</small></div>
  </section>
  <section class="card card-pad">
    <div class="medical-section-heading"><h3>Full medical stock</h3>
      <button type="button" class="button button-quiet" data-go="stock">View / correct exact counts ↗</button></div>
    <div class="medical-stock-grid">${cards}</div>
    <p class="medical-note">Medical Kits and Trauma Kits default to $0 per unit. You can adjust the actual unit prices on individual receipts if needed. PAID purchases deduct from the joint bank; PENDING or NOT PAID purchases appear in Payments. Earlier receipts keep their original values.</p>
  </section>
  ${medicalJointCabinetMarkup()}
  <div class="medical-bay-workspace">
    <section class="card card-pad">
      <div class="medical-panel-heading"><span class="medical-panel-icon">＋</span><div>
        <h3>Buy medical supplies</h3><p>Record a buy-in; purchased items are added to shared stock.</p></div></div>
      <div class="medical-buy-row medical-buy-heading"><strong>SUPPLY</strong><strong>BUY QTY</strong><strong>PRICE / UNIT</strong><strong>LINE TOTAL</strong></div>
      ${rows}
      <div class="medical-buy-amount"><span>RECEIPT TOTAL</span><strong id="medical-buy-total">$0.00</strong></div>
      <div class="form-grid">
        ${field('medical-payee','Who bought these? (name)',NAME.value.trim(),'text','maxlength="80"')}
        ${field('medical-vendor','Bought from (optional)','','text','maxlength="80"')}
      </div>
      <div class="medical-payment">
        <label><input type="radio" name="medical-pay-status" value="pending" checked> PENDING • Still waiting to confirm payment</label>
        <label><input type="radio" name="medical-pay-status" value="unpaid"> NOT PAID • Money still owed</label>
        <label><input type="radio" name="medical-pay-status" value="paid"> PAID • Money already sent from the joint bank</label>
      </div>
      ${field('medical-buy-notes','Purchase notes (optional)','','text','maxlength="400"')}
      <p class="medical-note" id="medical-buy-preview">Enter quantities and prices paid. A $0.00 receipt records stock and the log, but cannot move bank funds or create a payment debt.</p>
      <div class="medical-controls">
        <button type="button" class="button button-quiet" data-go="bank">View joint bank ↗</button>
        <button type="button" class="button button-quiet" data-go="payment">View unpaid receipts ↗</button>
        <button type="button" class="button button-quiet" data-go="activity">Full report log ↗</button>
      </div>
      <div class="submit-area"><button type="button" class="button" id="medical-buy-submit" disabled>✚ Record medical purchase</button>${identity()}</div>
    </section>
    <section class="card card-pad">
      <div class="medical-panel-heading"><span class="medical-panel-icon">−</span><div>
        <h3>Log supplies used</h3><p>Record stock taken out of the bay, so counts stay accurate.</p></div></div>
      <div class="form-grid">
        <div class="form-group"><label class="form-label" for="medical-use-sku">Supply used</label>
          <select class="form-select" id="medical-use-sku">${MEDICAL_SUPPLIES.map(i=>`<option value="${esc(i.sku)}">${esc(i.name)}</option>`).join('')}</select>
        </div>
        ${field('medical-use-qty','Quantity used','','number','min="1" max="1000000" step="1" placeholder="0"')}
      </div>
      <div class="medical-use-preview" id="medical-use-preview">Enter a quantity to preview the new stock level.</div>
      ${field('medical-use-reason','Used for / reason','Medical supplies used in RP','text','maxlength="180"')}
      ${field('medical-use-notes','Usage notes (optional)','','text','maxlength="400"')}
      <div class="submit-area"><button type="button" class="button" id="medical-use-submit" disabled>− Record supplies used</button>${identity()}</div>
      <p class="medical-note">Usage removes items from the recorded stock only. It does not affect money, create a purchase or change earlier receipts. For an inventory count correction, use <strong>Stock inventory → Set exact</strong>.</p>
    </section>
  </div>
  <section class="card card-pad">
    <div class="medical-section-heading"><h3>Latest medical movements</h3><div class="medical-controls">
      <button type="button" class="button button-quiet" data-go="activity" data-medical-history="true">See medical reports ↗</button>
      <button type="button" class="button button-quiet" data-go="bank">Joint bank ↗</button>
    </div></div>
    <div class="medical-recent" id="medical-recent">${medicalRecentMarkup()}</div>
  </section>
</div>`;
  APP.querySelectorAll('[data-med-buy],[data-med-price]').forEach(el=>el.addEventListener('input',medicalBuyPreview));
  bindCountEditors();
  $('medical-buy-submit').addEventListener('click',submitMedicalPurchase);
  $('medical-check-worker')?.addEventListener('click',()=>void medicalCheckWorker());
  ['medical-use-sku','medical-use-qty','medical-use-reason'].forEach(id=>
    $(id).addEventListener(id==='medical-use-sku'?'change':'input',medicalUsePreview)
  );
  $('medical-use-submit').addEventListener('click',submitMedicalUse);
  // The Worker and Pages publish separately. Keep legacy supplies usable.
  const kits=APP.querySelectorAll('[data-med-buy="med:medical_kit"],[data-med-buy="med:trauma_kit"]');
  if(kits.length){
    const notice=document.createElement('p');
    notice.className='medical-note';
    notice.textContent='Checking kit support…';
    kits[0].parentElement.before(notice);
    const toggle=disabled=>kits.forEach(input=>{
      input.disabled=disabled;
      APP.querySelector('[data-med-price="'+input.dataset.medBuy+'"]').disabled=disabled;
      $('medical-use-sku').querySelector('option[value="'+input.dataset.medBuy+'"]').disabled=disabled;
    });
    toggle(true);
    if(ready)api('shop-catalog').then(data=>{
      if(!notice.isConnected)return;
      if([...kits].every(input=>input.dataset.medBuy in data.prices)){
        toggle(false);notice.remove();
      }else notice.textContent='Medical Kits and Trauma Kits need the updated Cloudflare Worker.';
    }).catch(()=>{notice.textContent='Could not verify kit support. Reopen Medical Bay to retry.';});
    else notice.textContent='Connect to the Worker to use kits.';
  }
  medicalBuyPreview();
  medicalUsePreview();
}

async function medicalCheckWorker(){
  const badge=$('medical-worker-status');
  if(!badge)return;
  const checker=$('medical-check-worker');
  if(checker)checker.disabled=true;
  try{
    const response=await fetch(worker+'/api/health',{cache:'no-store'});
    const data=await response.json();
    if(!response.ok||data.ok!==true)throw Error(data.error||'Worker returned '+response.status);
    const enabled=data.medicalBay===true;
    const services='D1: '+(data.database?'connected':'MISSING')+' • Discord webhook: '+
      (data.discord?'configured':'MISSING')+' • Allowed origin: '+(data.originConfigured?'configured':'MISSING');
    badge.textContent=enabled
      ?'Medical Bay backend confirmed • '+(data.workerBuild||'latest Worker')+' • '+services
      :'Worker is online, but its Medical Bay version is missing or outdated. Confirm the correct Cloudflare Worker was deployed. Build: '+(data.workerBuild||'unknown')+' • '+services;
    if(enabled){
      S.remote.capabilities={...(S.remote.capabilities||{}),medicalBay:true};
    }
    medicalBuyPreview();medicalUsePreview();
  }catch(error){
    badge.textContent='Unable to confirm Worker health: '+error.message+'. Check that Cloudflare deployed the correct Worker and that its URL is reachable.';
  }finally{
    if(checker)checker.disabled=false;
  }
}
function medicalPurchaseDraft(){
  const items=[...APP.querySelectorAll('[data-med-buy]')].map(el=>{
    const p=MEDICAL_SUPPLIES.find(i=>i.sku===el.dataset.medBuy);
    const quantityRaw=el.value.trim(),quantity=quantityRaw===''?NaN:Number(quantityRaw);
    const priceRaw=APP.querySelector('[data-med-price="'+p.sku+'"]')?.value.trim()??'';
    const unitCost=priceRaw===''?NaN:Number(priceRaw);
    return {sku:p.sku,name:p.name,quantity,unitCost};
  });
  const valid=items.every(i=>Number.isInteger(i.quantity)&&i.quantity>=0&&i.quantity<=1000000&&
    (i.quantity===0||(Number.isFinite(i.unitCost)&&i.unitCost>=0&&i.unitCost<=1000000&&
    Math.abs(i.unitCost*100-Math.round(i.unitCost*100))<.00001)));
  const selected=items.filter(i=>i.quantity>0);
  const total=selected.reduce((n,i)=>n+(Number.isFinite(i.unitCost)?cents(i.quantity*i.unitCost):0),0);
  return {items:selected,valid:valid&&selected.length>0&&Number.isSafeInteger(total)&&total<=100000000000,total};
}
function medicalBuyPreview(){
  if(!$('medical-buy-total'))return;
  const d=medicalPurchaseDraft(),ready=medicalBaySupported();
  APP.querySelectorAll('[data-med-line-total]').forEach(el=>{
    const item=d.items.find(i=>i.sku===el.dataset.medLineTotal);
    el.textContent=item&&Number.isFinite(item.unitCost)?cash(cents(item.quantity*item.unitCost)):'$0.00';
  });
  $('medical-buy-total').textContent=d.valid?cash(d.total):'CHECK PRICES';
  $('medical-buy-submit').disabled=!d.valid||!ready;
  const paid=APP.querySelector('[name="medical-pay-status"][value="paid"]');
  if(paid){
    paid.disabled=d.total===0;
    if(paid.disabled&&paid.checked){
      paid.checked=false;
      const pending=APP.querySelector('[name="medical-pay-status"][value="pending"]');
      if(pending)pending.checked=true;
    }
  }
  $('medical-buy-preview').textContent=!ready
    ?'Cannot save: the website is not connected to Cloudflare.'
    :!d.valid?'Enter whole-number quantities and valid unit prices (up to two decimal places).'
    :d.total===0
      ?'STOCK-ONLY • '+d.items.map(i=>i.name+' × '+fmt(i.quantity)).join(', ')+'. Prices are $0.00; stock and reports will update, but no cash will move or become owed.'
      :'LINKED RECEIPT • '+d.items.map(i=>i.name+' × '+fmt(i.quantity)).join(', ')+'. Total '+cash(d.total)+'. PAID deducts from the bank; PENDING / NOT PAID adds to money owed until confirmed.';
}
async function submitMedicalPurchase(){
  const d=medicalPurchaseDraft();
  if(!d.valid){notify('Choose at least one item, using whole-number quantities.','error');return;}
  if(!medicalBaySupported()){notify('The website is not connected to the Cloudflare Worker.','error');return;}
  if(!actor())return;
  const payee=$('medical-payee').value.trim()||NAME.value.trim();
  const paymentStatus=APP.querySelector('[name="medical-pay-status"]:checked')?.value||'pending';
  if(d.total===0&&paymentStatus==='paid'){
    notify('Enter an actual nonzero price before marking the medical receipt as paid.','error');return;
  }
  const text='RECORD MEDICAL BAY PURCHASE?\n\n'+d.items.map(i=>i.name+' × '+fmt(i.quantity)).join('\n')+
    '\n\nTotal: '+cash(d.total)+' ('+(d.total===0?'prices not confirmed':'configured prices')+')'+
    '\nPayment status: '+paymentStatus+
    '\n\nEach item will be added to shared stock. '+
    (d.total===0?'This is a stock-only $0 receipt, so bank cash remains unchanged.':paymentStatus==='paid'?'This amount will be deducted from the joint bank.':'This amount will be marked owed in Payments until confirmed.')+
    ' Previous receipt amounts are not repriced later.';
  if(!confirm(text))return;
  await send('supplies',{
    department:'medical',items:d.items,customItems:[],deliveryFee:false,
    paymentStatus,payee,vendor:$('medical-vendor').value.trim(),
    notes:$('medical-buy-notes').value.trim()
  },'medical-buy');
}

function medicalUseDraft(){
  const sku=$('medical-use-sku')?.value||'',quantity=Number($('medical-use-qty')?.value),
    reason=$('medical-use-reason')?.value.trim()||'',current=stockQty(sku);
  const valid=sku.startsWith('med:')&&$('medical-use-qty')?.value.trim()!==''
    &&Number.isInteger(quantity)&&quantity>0&&quantity<=1000000
    &&quantity<=current&&reason.length>0;
  return {sku,quantity,reason,current,valid};
}

function medicalUsePreview(){
  if(!$('medical-use-preview'))return;
  const d=medicalUseDraft(),name=skuMap.get(d.sku)?.name||d.sku;
  $('medical-use-preview').textContent=!d.quantity||!Number.isInteger(d.quantity)||d.quantity<1
    ?`${name}: ${fmt(d.current)} recorded. Enter a whole number of items used.`
    :d.quantity>d.current?`Not enough ${name} in stock: only ${fmt(d.current)} recorded.`
      :`${name}: ${fmt(d.current)} currently → ${fmt(d.current-d.quantity)} after use.`;
  $('medical-use-submit').disabled=!d.valid||!medicalBaySupported();
}

async function submitMedicalUse(){
  const d=medicalUseDraft();
  if(!d.valid){notify('Check the medical item, quantity in stock, and reason.','error');return;}
  if(!medicalBaySupported()){notify('The website is not connected to the Cloudflare Worker.','error');return;}
  if(!actor())return;
  const name=skuMap.get(d.sku)?.name||d.sku;
  if(!confirm('RECORD MEDICAL STOCK USED?\n\n'+name+' × '+fmt(d.quantity)+
      '\nCurrent stock: '+fmt(d.current)+' → '+fmt(d.current-d.quantity)+
      '\nReason: '+d.reason+'\nNo joint-bank movement will occur.'))return;
  await send('stock',{action:'medical_use',sku:d.sku,delta:-d.quantity,
    reason:d.reason,notes:$('medical-use-notes').value.trim()},'medical-use-'+d.sku);
}

function editSharedCount(button){
  if(S.busy)return;
  const expanded=button.getAttribute('aria-expanded')==='true';
  APP.querySelector('.med-count-editor')?.remove();
  APP.querySelector('[data-count-edit][aria-expanded="true"]')?.setAttribute('aria-expanded','false');
  if(expanded)return;
  const sku=button.dataset.countEdit;
  const item=[...MEDICAL_SUPPLIES,...GREENHOUSE_JOINTS].find(i=>i.sku===sku);
  if(!item)return;
  const source=S.view==='greenhouse'?'Greenhouse':sku.startsWith('joint:')?'Medicinal Joint Cabinet':'Medical Bay';
  const current=stockQty(sku);
  const form=document.createElement('form');
  form.className='med-count-editor';
  form.innerHTML=`<label>New total for ${esc(item.name)}
    <input type="number" required min="0" max="1000000" step="1" inputmode="numeric" value="${current}"></label>
    <small role="status"></small>
    <div><button type="submit" class="med-edit">Save &amp; notify Discord</button>
    <button type="button" class="med-edit">Cancel</button></div>`;
  button.setAttribute('aria-expanded','true');
  button.parentElement.nextElementSibling.after(form);
  const input=form.querySelector('input'),save=form.querySelector('[type="submit"]');
  const close=()=>{form.remove();button.setAttribute('aria-expanded','false');button.focus();};
  form.querySelector('[type="button"]').onclick=close;
  form.onkeydown=e=>{if(e.key==='Escape'&&!S.busy){e.preventDefault();close();}};
  function preview(){
    const next=input.valueAsNumber,valid=input.validity.valid&&Number.isInteger(next);
    save.disabled=!valid||next===current;
    form.querySelector('small').textContent=!valid?'Enter a whole number from 0 to 1,000,000.':
      next===current?'Enter the new total, including zero.':
      fmt(current)+' → '+fmt(next)+' · No bank change';
  }
  input.oninput=preview;
  form.onsubmit=async e=>{
    e.preventDefault();
    if(S.busy)return;
    preview();
    if(save.disabled)return;
    if(stockQty(sku)!==current){
      close();notify('Stock changed. Select Edit again to review the latest count.','error');return;
    }
    const exactQuantity=input.valueAsNumber;
    input.readOnly=true;
    try{
      const result=await send('stock-set',{sku,expectedQuantity:current,exactQuantity,
        reason:source+' count · '+item.name,notes:''},'shared-count-'+sku+'-'+current+'-'+exactQuantity);
      if(result&&form.isConnected)close();
    }finally{input.readOnly=false;}
  };
  preview();input.focus();input.select();
}

function syncMedicalLive(){
  if(S.view!=='medical')return;
  APP.querySelectorAll('[data-med-stock]').forEach(el=>{
    const q=stockQty(el.dataset.medStock);
    el.textContent=fmt(q);el.classList.toggle('negative',q<0);
  });
  APP.querySelectorAll('[data-med-stock-inline]').forEach(el=>el.textContent=fmt(stockQty(el.dataset.medStockInline)));
  APP.querySelectorAll('[data-med-joint-stock]').forEach(el=>el.textContent=fmt(stockQty(el.dataset.medJointStock)));
  if($('medical-joint-total'))$('medical-joint-total').textContent=fmt(
    GREENHOUSE_JOINTS.reduce((n,i)=>n+Math.max(0,stockQty(i.sku)),0));
  if($('medical-total-items'))$('medical-total-items').textContent=fmt(MEDICAL_SUPPLIES.reduce((n,i)=>n+Math.max(0,stockQty(i.sku)),0))+' total items recorded';
  if($('medical-bank-balance'))$('medical-bank-balance').textContent=cash(S.remote.bank?.balanceCents||0);
  if($('medical-bank-owed'))$('medical-bank-owed').textContent=cash(S.remote.bank?.owedCents||0);
  if($('medical-report-count'))$('medical-report-count').textContent=fmt((S.remote.events||[]).filter(isMedicalLedgerEvent).length);
  if($('medical-recent'))$('medical-recent').innerHTML=medicalRecentMarkup();
  medicalBuyPreview();medicalUsePreview();
}

function isGreenhouseLedgerEvent(e){
  if(!e)return false;
  const d=e.details||{},sku=String(d.sku||e.sku||'');
  if(e.kind==='supplies')return d.department==='greenhouse'||
    (d.items||[]).some(i=>['ing:rolling_paper','ing:water','ing:plant_nutrition'].includes(i.sku));
  if(e.kind==='stock')return e.action==='greenhouse_grow'||sku.startsWith('joint:')||
    ['ing:rolling_paper','ing:water','ing:plant_nutrition'].includes(sku);
  if(e.kind==='production')return e.product==='weed';
  if(e.kind==='payment'){
    const parent=(S.remote.events||[]).find(row=>row.id===e.relatedId);
    return !!parent&&isGreenhouseLedgerEvent(parent);
  }
  return false;
}

function greenhouseRecentMarkup(limit=8){
  const events=(S.remote.events||[]).filter(isGreenhouseLedgerEvent).slice(0,limit);
  return events.length?events.map(e=>{
    const d=e.details||{};
    const items=e.kind==='supplies'
      ?(d.items||[]).map(i=>i.name+' +'+fmt(i.quantity)).join(' • ')
      :e.kind==='payment'?'Related report '+(e.relatedId||'')
      :e.action==='greenhouse_grow'
        ?'Made: '+(d.joints||[]).map(row=>(skuMap.get(row.sku)?.name||row.name||row.sku)+' +'+fmt(row.quantity)).join(', ')+
          ' • Used: Water '+fmt(d.waterUsed)+', Plant Nutrition '+fmt(d.plantNutritionUsed)+
          ', Rolling Paper '+fmt(d.rollingPaperUsed)
      :e.action==='greenhouse_roll'
        ?(skuMap.get(d.sku)?.name||d.sku)+' +'+fmt(d.quantity)+' / Rolling Paper −'+fmt(d.paperUsed)
        :e.kind==='stock'
          ?(skuMap.get(d.sku)?.name||d.sku)+' '+(Number(d.delta)>0?'+':'')+fmt(d.delta)
          :'Production '+fmt(e.quantity||d.made||0);
    const amount=e.kind==='supplies'?cash(e.amountCents||0)
      :e.kind==='payment'?(e.bankDeltaCents?signed(e.bankDeltaCents):'PAID')
      :'STOCK';
    return `<div class="greenhouse-log-row">
      <div><strong>${esc(jobName(e))}</strong><small>${esc(date(e.createdAt))} • ${esc(e.actor)} • ${esc(items)}</small>
        <small>${esc(e.id)} • ${esc(e.paymentStatus||'no bank movement')}</small></div>
      <b>${esc(amount)}</b></div>`;
  }).join(''):'<p class="panel-desc">No Greenhouse records yet. Purchases, rolls and stock changes will appear here and in the family report log.</p>';
}

function greenhouseGrowFormMarkup(){
  const inputs=[
    {id:'gh-grow-water',name:'Water used',sku:'ing:water',step:'.001'},
    {id:'gh-grow-nutrition',name:'Plant Nutrition (fertiliser) used',sku:'ing:plant_nutrition',step:'.001'},
    {id:'gh-grow-paper',name:'Rolling Paper used',sku:'ing:rolling_paper',step:'1'}
  ];
  return `<section class="card card-pad greenhouse-grow-card">
    <div class="medical-panel-heading"><span class="medical-panel-icon">❧</span>
      <div><h3>Log a completed grow</h3><p>One grow report • actual supplies used • multiple joint varieties made.</p></div></div>
    <p class="greenhouse-note">Enter the real quantities reported by the grower. There is no preset yield or fertiliser, water or paper deduction. Each material amount is required, including Rolling Paper. No field is silently estimated.</p>
    <h4 class="greenhouse-subheading">1 / Supplies used during this grow</h4>
    <div class="greenhouse-grow-used">${inputs.map(x=>`<div class="greenhouse-grow-used-item">
      <label for="${x.id}">${esc(x.name)}</label>
      <span class="greenhouse-grow-have">Recorded in stock: <b data-gh-stock="${esc(x.sku)}">${fmt(stockQty(x.sku))}</b></span>
      <input class="form-input" id="${x.id}" type="number" min="0.001" max="1000000" step="${x.step}" value="" placeholder="Amount used" required inputmode="decimal" aria-label="${esc(x.name)}">
    </div>`).join('')}</div>
    <h4 class="greenhouse-subheading">2 / Finished joint varieties — enter all types made</h4>
    <p class="panel-desc">Enter a quantity for every variety produced in this grow. Leave the other types at 0.</p>
    <div class="greenhouse-grow-varieties">${GREENHOUSE_JOINTS.map(x=>`<label class="greenhouse-grow-variety">
      <span>${esc(x.name)} <small>Currently ${fmt(stockQty(x.sku))} in stock</small></span>
      <input class="form-input" type="number" min="0" max="1000000" step="1" value="0" inputmode="numeric"
        data-gh-grow-joint="${esc(x.sku)}" aria-label="${esc(x.name)} made in this grow">
    </label>`).join('')}</div>
    <div class="form-grid">${field('gh-grow-label','Grow label / reference (optional)','','text','maxlength="65"')}
      ${field('gh-grow-notes','Notes / who helped (optional)','','text','maxlength="400"')}</div>
    <div class="greenhouse-preview greenhouse-grow-preview" id="greenhouse-grow-preview" role="status">Enter the supplies used and each finished-joint quantity.</div>
    <p class="greenhouse-note">The ledger will subtract only the Water, Plant Nutrition and Rolling Paper entered here, and add all selected joint types together. This does not create a second purchase or deduct money from the bank. If supplies are physically present but missing from stock, first correct their counts in Stock Inventory.</p>
    <div class="submit-area"><button class="button" type="button" id="greenhouse-grow-submit" disabled>❧ Record completed grow</button>${identity()}</div>
  </section>`;
}

function greenhousePage(){
  const supplies=GREENHOUSE_SUPPLIES,joints=GREENHOUSE_JOINTS;
  const jointTotal=joints.reduce((n,i)=>n+Math.max(0,stockQty(i.sku)),0);
  const jointCards=joints.map((item,index)=>`<div class="greenhouse-stock-card">
    <span class="greenhouse-card-number">VARIETY ${String(index+1).padStart(2,'0')}</span>
    <strong>${esc(item.name)}</strong>
    <div class="med-count-line"><span class="greenhouse-card-qty" data-gh-stock="${esc(item.sku)}">${fmt(stockQty(item.sku))}</span>
      ${countEditButton(item)}</div>
    <small>Finished joints recorded in shared stock</small>
  </div>`).join('');
  const ingredientCards=supplies.map(i=>`<div class="greenhouse-supply-stock">
    <div><strong>${esc(i.name)}</strong><small>${cash(cents(i.cost))} / unit</small></div>
    <b data-gh-stock="${esc(i.sku)}">${fmt(stockQty(i.sku))}</b>
  </div>`).join('');
  const buyRows=supplies.map(i=>`<div class="greenhouse-buy-row">
    <div class="greenhouse-buy-name"><strong>${esc(i.name)}</strong><small>Available: <span data-gh-stock-inline="${esc(i.sku)}">${fmt(stockQty(i.sku))}</span> • default ${cash(cents(i.cost))}</small></div>
    <input class="form-input" type="number" inputmode="numeric" min="0" max="1000000" step="1"
      value="0" data-gh-buy="${esc(i.sku)}" aria-label="Quantity of ${esc(i.name)} to buy">
    <input class="form-input" type="number" inputmode="decimal" min="0" max="1000000" step="0.01"
      value="${i.cost}" data-gh-price="${esc(i.sku)}" aria-label="${esc(i.name)} purchase unit price">
    <strong class="greenhouse-line-total" data-gh-line="${esc(i.sku)}">$0.00</strong>
  </div>`).join('');
  APP.innerHTML=page("Ice & Frost's Greenhouse",
    'Record a completed multi-variety grow, its actual ingredient use, and all finished stock.',
    'GREENHOUSE / ICE & FROST • BOTANISTS')+offline()+`
<div class="greenhouse">
  <section class="greenhouse-hero">
    <div class="greenhouse-hero-content"><span>❧ MIDNIGHT ORDER / LIVE BOTANICAL STOCK</span>
      <h2>ICE & FROST'S<br><em>GREENHOUSE</em></h2>
      <p>We count what comes off the tables. Tell us what you rolled and what you used, and we’ll keep the shop stocked. — Ice & Frost</p>
      <div class="greenhouse-tags"><span>❧ Ice • Botanist</span><span>❧ Frost • Botanist</span><span>5 joint varieties</span></div>
    </div><div class="greenhouse-orb" aria-hidden="true"><span>❧</span></div>
  </section>
  <section class="greenhouse-finance">
    <div><small>JOINTS IN STOCK</small><strong id="greenhouse-joint-total">${fmt(jointTotal)}</strong></div>
    <div><small>ROLLING PAPER AVAILABLE</small><strong id="greenhouse-paper-total">${fmt(stockQty('ing:rolling_paper'))}</strong></div>
    <div><small>JOINT BANK BALANCE</small><strong id="greenhouse-bank-balance">${cash(S.remote.bank?.balanceCents||0)}</strong></div>
    <div><small>MONEY OWED</small><strong id="greenhouse-bank-owed">${cash(S.remote.bank?.owedCents||0)}</strong></div>
  </section>
  <section class="card card-pad">
    <div class="medical-section-heading"><h3>Full finished-joint stock</h3>
      <button class="button button-quiet" type="button" data-go="stock">View exact stock counts ↗</button></div>
    <div class="greenhouse-joints">${jointCards}</div>
    <p class="greenhouse-note">Each variety has its own shared quantity. Completed grows add each recorded variety and subtract the Water, Plant Nutrition and Rolling Paper actually reported by the grower. There is no assumed yield or ingredient quantity.</p>
  </section>
  <div class="greenhouse-workspace greenhouse-grow-workspace">
    <section class="card card-pad">
      <div class="medical-panel-heading"><span class="medical-panel-icon">＋</span>
        <div><h3>Buy greenhouse supplies</h3><p>Purchased stock appears in the same family inventory and payment ledger.</p></div></div>
      <div class="greenhouse-buy-labels"><span>ITEM</span><span>QTY</span><span>UNIT $</span><span>LINE TOTAL</span></div>
      ${buyRows}
      <div class="medical-buy-amount"><span>SUPPLY PURCHASE TOTAL</span><strong id="greenhouse-buy-total">$0.00</strong></div>
      <div class="form-grid">
        ${field('gh-buy-payee','Who purchased? (name)',NAME.value.trim(),'text','maxlength="80"')}
        ${field('gh-buy-vendor','Bought from (optional)','','text','maxlength="80"')}
      </div>
      <div class="medical-payment">
        <label><input type="radio" name="gh-pay-status" value="pending" checked> PENDING • Money still to be paid</label>
        <label><input type="radio" name="gh-pay-status" value="unpaid"> NOT PAID • Money owed</label>
        <label><input type="radio" name="gh-pay-status" value="paid"> PAID • Money already paid from joint bank</label>
      </div>
      ${field('gh-buy-notes','Purchase notes','','text','maxlength="400"')}
      <p class="greenhouse-note" id="greenhouse-buy-preview">Select quantities to see the total and bank effect.</p>
      <div class="submit-area"><button class="button" type="button" id="greenhouse-buy-submit" disabled>＋ Record greenhouse purchase</button>${identity()}</div>
    </section>
    ${greenhouseGrowFormMarkup()}
  </div>
  <div class="greenhouse-workspace">
    <section class="card card-pad">
      <div class="medical-panel-heading"><span class="medical-panel-icon">◈</span>
        <div><h3>Joint stock intake / removal</h3><p>Log joints added to storage or taken out, without claiming they were rolled here.</p></div></div>
      <div class="form-grid">
        <div class="form-group"><label class="form-label" for="gh-move-sku">Joint variety</label>
          <select class="form-select" id="gh-move-sku">${joints.map(i=>`<option value="${esc(i.sku)}">${esc(i.name)}</option>`).join('')}</select></div>
        <div class="form-group"><label class="form-label" for="gh-move-mode">Movement</label>
          <select class="form-select" id="gh-move-mode"><option value="in">Add to stock</option><option value="out">Remove from stock</option></select></div>
        ${field('gh-move-qty','Quantity','','number','min="1" max="1000000" step="1"')}
        ${field('gh-move-reason','Reason','Joint stock intake','text','maxlength="180"')}
      </div>
      <div class="greenhouse-preview" id="greenhouse-move-preview">Select a joint quantity.</div>
      ${field('gh-move-notes','Movement notes (optional)','','text','maxlength="400"')}
      <div class="submit-area"><button type="button" class="button" id="greenhouse-move-submit" disabled>Record joint stock movement</button>${identity()}</div>
    </section>
    <section class="card card-pad">
      <div class="medical-panel-heading"><span class="medical-panel-icon">❧</span>
        <div><h3>Shared growing ingredients</h3><p>Rolling Paper, Water and Plant Nutrition are connected to the existing inventory.</p></div></div>
      <div class="greenhouse-supplies">${ingredientCards}</div>
      <p class="greenhouse-note">Rolling Paper <strong>$5</strong> • Water <strong>$10</strong> • Plant Nutrition <strong>$25</strong>. These are the same Water and Plant Nutrition SKUs as older Weed records, so historic purchases and consumption remain in the stock ledger.</p>
      <p class="greenhouse-note">Legacy, unsorted Weed stock from the old form: <strong data-gh-stock="product:weed">${fmt(stockQty('product:weed'))}</strong>. This count is kept separately rather than assigned to a joint variety without a physical count.</p>
      <div class="medical-controls">
        <button type="button" class="button button-quiet" data-go="stock">Correct exact inventory ↗</button>
        <button type="button" class="button button-quiet" data-go="bank">Joint bank ↗</button>
        <button type="button" class="button button-quiet" data-go="payment">Payments ↗</button>
      </div>
    </section>
  </div>
  <section class="card card-pad greenhouse-report-card">
    <div class="medical-section-heading"><h3>Greenhouse activity and reports</h3>
      <button type="button" class="button button-quiet" data-go="activity" data-greenhouse-history="true">View full Greenhouse log ↗</button></div>
    <div id="greenhouse-recent" class="greenhouse-recent">${greenhouseRecentMarkup(10)}</div>
  </section>
</div>`;
  bindCountEditors();
  APP.querySelectorAll('[data-gh-buy],[data-gh-price]').forEach(el=>el.addEventListener('input',greenhouseBuyPreview));
  APP.querySelectorAll('[name="gh-pay-status"]').forEach(el=>el.addEventListener('change',greenhouseBuyPreview));
  $('greenhouse-buy-submit').addEventListener('click',submitGreenhouseBuy);
  APP.querySelectorAll('[data-gh-grow-joint]').forEach(el=>el.addEventListener('input',greenhouseGrowPreview));
  ['gh-grow-water','gh-grow-nutrition','gh-grow-paper'].forEach(id=>$(id).addEventListener('input',greenhouseGrowPreview));
  $('greenhouse-grow-submit').addEventListener('click',submitGreenhouseGrow);
  ['gh-move-sku','gh-move-mode','gh-move-qty','gh-move-reason'].forEach(id=>
    $(id).addEventListener(id==='gh-move-sku'||id==='gh-move-mode'?'change':'input',greenhouseMovePreview));
  $('greenhouse-move-submit').addEventListener('click',submitGreenhouseMove);
  greenhouseBuyPreview();greenhouseGrowPreview();greenhouseMovePreview();
}

function greenhouseBuyDraft(){
  const rows=[...APP.querySelectorAll('[data-gh-buy]')].map(el=>{
    const item=GREENHOUSE_SUPPLIES.find(x=>x.sku===el.dataset.ghBuy);
    const raw=el.value.trim(),quantity=raw===''?NaN:Number(raw);
    const price=APP.querySelector('[data-gh-price="'+item.sku+'"]')?.value.trim()??'';
    return {sku:item.sku,name:item.name,quantity,unitCost:price===''?NaN:Number(price)};
  });
  const valid=rows.every(x=>Number.isInteger(x.quantity)&&x.quantity>=0&&x.quantity<=1000000&&
    (x.quantity===0||(Number.isFinite(x.unitCost)&&x.unitCost>=0&&x.unitCost<=1000000&&
    Math.abs(x.unitCost*100-Math.round(x.unitCost*100))<.00001)));
  const items=rows.filter(x=>x.quantity>0);
  const total=items.reduce((n,x)=>n+(Number.isFinite(x.unitCost)?cents(x.quantity*x.unitCost):0),0);
  return {items,total,valid:valid&&items.length>0&&Number.isSafeInteger(total)&&total<=100000000000};
}

function greenhouseBuyPreview(){
  if(!$('greenhouse-buy-total'))return;
  const d=greenhouseBuyDraft();
  APP.querySelectorAll('[data-gh-line]').forEach(el=>{
    const item=d.items.find(x=>x.sku===el.dataset.ghLine);
    el.textContent=item&&Number.isFinite(item.unitCost)?cash(cents(item.unitCost*item.quantity)):'$0.00';
  });
  $('greenhouse-buy-total').textContent=d.valid?cash(d.total):'CHECK INPUTS';
  $('greenhouse-buy-submit').disabled=!d.valid||!S.connected;
  const paid=APP.querySelector('[name="gh-pay-status"][value="paid"]');
  if(paid){
    paid.disabled=d.total===0;
    if(paid.disabled&&paid.checked){
      paid.checked=false;
      const pending=APP.querySelector('[name="gh-pay-status"][value="pending"]');
      if(pending)pending.checked=true;
    }
  }
  $('greenhouse-buy-preview').textContent=!S.connected?'Cloudflare Worker connection needed before purchases can be saved.':
    !d.valid?'Choose at least one supply and enter valid whole quantities and prices.':
    `${d.items.map(x=>x.name+' × '+fmt(x.quantity)).join(' • ')} • ${cash(d.total)}. PAID reduces joint bank cash; PENDING or NOT PAID adds the receipt to Payments as owed.`;
}

async function submitGreenhouseBuy(){
  const d=greenhouseBuyDraft();
  if(!d.valid){notify('Check supply quantities and unit prices.','error');return;}
  if(!S.connected){notify('Connect to the Cloudflare Worker to save the Greenhouse receipt.','error');return;}
  if(!actor())return;
  const paymentStatus=APP.querySelector('[name="gh-pay-status"]:checked')?.value||'pending';
  if(d.total===0&&paymentStatus==='paid'){notify('A $0 purchase cannot be marked as money paid.','error');return;}
  const details=d.items.map(x=>x.name+' × '+fmt(x.quantity)+' at '+USD(x.unitCost)).join('\n');
  if(!confirm('RECORD GREENHOUSE SUPPLIES PURCHASE?\n\n'+details+'\nTOTAL: '+cash(d.total)+
    '\nSTATUS: '+paymentStatus.toUpperCase()+'\n\nShared stock and the family bank/payment ledger will update.'))return;
  await send('supplies',{department:'greenhouse',items:d.items,customItems:[],deliveryFee:false,
    paymentStatus,payee:$('gh-buy-payee').value.trim()||NAME.value.trim(),
    vendor:$('gh-buy-vendor').value.trim(),notes:$('gh-buy-notes').value.trim()},'greenhouse-buy');
}

function greenhouseGrowDraft(){
  const specs=[
    {sku:'ing:water',id:'gh-grow-water',label:'Water'},
    {sku:'ing:plant_nutrition',id:'gh-grow-nutrition',label:'Plant Nutrition'},
    {sku:'ing:rolling_paper',id:'gh-grow-paper',label:'Rolling Paper'}
  ];
  const ingredients=specs.map(spec=>{
    const input=$(spec.id),raw=input?.value.trim()??'',quantity=raw===''?NaN:Number(raw);
    const enough=stockQty(spec.sku)>=quantity;
    const valid=Number.isFinite(quantity)&&quantity>0&&quantity<=1000000&&
      Math.abs(quantity*1000-Math.round(quantity*1000))<.00001&&
      (spec.sku!=='ing:rolling_paper'||Number.isInteger(quantity));
    return {...spec,quantity,available:stockQty(spec.sku),valid,enough};
  });
  const outputRows=[...APP.querySelectorAll('[data-gh-grow-joint]')].map(el=>{
    const sku=el.dataset.ghGrowJoint,raw=el.value.trim(),quantity=raw===''?NaN:Number(raw);
    return {sku,name:skuMap.get(sku)?.name||sku,quantity,
      valid:GREENHOUSE_JOINTS.some(j=>j.sku===sku)&&Number.isInteger(quantity)&&quantity>=0&&quantity<=1000000};
  });
  const joints=outputRows.filter(row=>row.quantity>0);
  const total=joints.reduce((sum,row)=>sum+row.quantity,0);
  const paperCoversJoints=ingredients[2].quantity>=total;
  const valid=ingredients.every(row=>row.valid)&&outputRows.length===GREENHOUSE_JOINTS.length&&
    outputRows.every(row=>row.valid)&&total>0&&total<=1000000&&paperCoversJoints;
  return {ingredients,joints,total,valid,paperCoversJoints,enough:ingredients.every(row=>row.enough),
    waterUsed:ingredients[0].quantity,plantNutritionUsed:ingredients[1].quantity,
    rollingPaperUsed:ingredients[2].quantity};
}

function greenhouseGrowPreview(){
  const preview=$('greenhouse-grow-preview'),button=$('greenhouse-grow-submit');
  if(!preview||!button)return;
  const d=greenhouseGrowDraft();
  const low=d.ingredients.filter(row=>row.valid&&!row.enough);
  if(!d.paperCoversJoints&&d.total>0&&d.ingredients.every(row=>row.valid)){
    preview.textContent='NOT ENOUGH ROLLING PAPER REPORTED: '+fmt(d.total)+' finished joints require at least '+fmt(d.total)+' sheets. Enter the actual sheets used, including any extra discarded.';
  }else if(!d.valid){
    preview.textContent='Enter the actual positive quantities used for Water, Plant Nutrition and whole Rolling Papers; then enter joint quantities for one or more varieties.';
  }else if(low.length){
    preview.textContent='NOT ENOUGH SUPPLIES IN STOCK: '+low.map(row=>row.label+' needs '+fmt(row.quantity)+' but only '+fmt(row.available)+' recorded').join(' • ')+'. Correct stock counts or record purchases first.';
  }else{
    preview.textContent='MAKE '+fmt(d.total)+' JOINTS: '+d.joints.map(row=>row.name+' +'+fmt(row.quantity)).join(' • ')+
      ' | USE: Water −'+fmt(d.waterUsed)+', Plant Nutrition −'+fmt(d.plantNutritionUsed)+
      ', Rolling Paper −'+fmt(d.rollingPaperUsed)+'. One Discord report; no additional bank charge.';
  }
  button.disabled=!d.valid||!d.enough||!S.connected;
}

async function submitGreenhouseGrow(){
  const d=greenhouseGrowDraft();
  if(!d.valid||!d.enough){notify('Check actual Water, Plant Nutrition and Rolling Paper use, one sheet per joint at minimum, the joint yields and available stock.','error');return;}
  if(!S.connected){notify('Connect to the updated Cloudflare Worker before recording a grow.','error');return;}
  if(!actor())return;
  const summary='COMPLETE GREENHOUSE GROW?\n\nJOINTS MADE\n'+
    d.joints.map(row=>row.name+' +'+fmt(row.quantity)).join('\n')+
    '\n\nSUPPLIES USED\nWater −'+fmt(d.waterUsed)+
    '\nPlant Nutrition −'+fmt(d.plantNutritionUsed)+
    '\nRolling Paper −'+fmt(d.rollingPaperUsed)+
    '\n\nEach item changes shared stock in the same report. No bank money moves. Continue?';
  if(!confirm(summary))return;
  await send('greenhouse-grow',{
    waterUsed:d.waterUsed,plantNutritionUsed:d.plantNutritionUsed,
    rollingPaperUsed:d.rollingPaperUsed,
    joints:d.joints.map(row=>({sku:row.sku,quantity:row.quantity})),
    growLabel:$('gh-grow-label').value.trim(),notes:$('gh-grow-notes').value.trim()
  },'greenhouse-grow');
}

function greenhouseMoveDraft(){
  const sku=$('gh-move-sku')?.value||'',mode=$('gh-move-mode')?.value||'in';
  const raw=$('gh-move-qty')?.value.trim()||'',quantity=raw===''?NaN:Number(raw);
  const reason=$('gh-move-reason')?.value.trim()||'',current=stockQty(sku);
  const valid=GREENHOUSE_JOINTS.some(x=>x.sku===sku)&&['in','out'].includes(mode)&&
    Number.isInteger(quantity)&&quantity>0&&quantity<=1000000&&reason.length>0&&
    (mode==='in'||quantity<=current);
  return {sku,mode,quantity,current,reason,valid};
}

function greenhouseMovePreview(){
  if(!$('greenhouse-move-preview'))return;
  const d=greenhouseMoveDraft(),name=skuMap.get(d.sku)?.name||d.sku;
  $('greenhouse-move-preview').textContent=!Number.isInteger(d.quantity)||d.quantity<=0
    ?'Choose a positive whole-number stock movement.'
    :d.mode==='out'&&d.quantity>d.current
      ?'Not enough '+name+': '+fmt(d.current)+' currently recorded.'
      :name+': '+fmt(d.current)+' currently → '+
        fmt(d.current+(d.mode==='in'?d.quantity:-d.quantity))+' after '+(d.mode==='in'?'intake':'removal')+'.';
  $('greenhouse-move-submit').disabled=!d.valid||!S.connected;
}

async function submitGreenhouseMove(){
  const d=greenhouseMoveDraft();
  if(!d.valid){notify('Enter a whole quantity within available stock and a reason.','error');return;}
  if(!actor())return;
  const name=skuMap.get(d.sku)?.name||d.sku;
  if(!confirm('RECORD JOINT STOCK '+(d.mode==='in'?'INTAKE':'REMOVAL')+'?\n\n'+name+
    '\nQuantity: '+fmt(d.quantity)+'\nReason: '+d.reason+'\nNo bank movement.'))return;
  await send('stock',{sku:d.sku,action:'greenhouse_'+d.mode,
    delta:d.mode==='in'?d.quantity:-d.quantity,reason:d.reason,
    notes:$('gh-move-notes').value.trim()},'greenhouse-move-'+d.sku);
}

function syncGreenhouseLive(){
  if(S.view!=='greenhouse')return;
  APP.querySelectorAll('[data-gh-stock]').forEach(el=>{
    const qty=stockQty(el.dataset.ghStock);el.textContent=fmt(qty);
    el.classList.toggle('negative',qty<0);
  });
  APP.querySelectorAll('[data-gh-stock-inline]').forEach(el=>el.textContent=fmt(stockQty(el.dataset.ghStockInline)));
  if($('greenhouse-joint-total'))$('greenhouse-joint-total').textContent=fmt(GREENHOUSE_JOINTS.reduce((n,i)=>n+Math.max(0,stockQty(i.sku)),0));
  if($('greenhouse-paper-total'))$('greenhouse-paper-total').textContent=fmt(stockQty('ing:rolling_paper'));
  if($('greenhouse-bank-balance'))$('greenhouse-bank-balance').textContent=cash(S.remote.bank?.balanceCents||0);
  if($('greenhouse-bank-owed'))$('greenhouse-bank-owed').textContent=cash(S.remote.bank?.owedCents||0);
  if($('greenhouse-recent'))$('greenhouse-recent').innerHTML=greenhouseRecentMarkup(10);
  greenhouseBuyPreview();greenhouseGrowPreview();greenhouseMovePreview();
}

function supplies(){APP.innerHTML=page('Buy ingredients','Create a receipt for supplies bought, so money can be claimed from the joint bank.','STOCK & ACCOUNTS / PURCHASES')+offline()+`<div class="form-layout"><section class="card card-pad"><h2 class="panel-title">Supplies purchased</h2><p class="panel-desc">Choose items, add quantity and the price paid. Each receipt adds purchased items to shared stock.</p><div class="ingredients-wrap"><table class="ingredient-table"><thead><tr><th>ITEM</th><th>QUANTITY</th><th>UNIT PRICE</th><th>AMOUNT</th></tr></thead><tbody id="purchase-rows"></tbody></table></div><button type="button" class="button button-quiet" id="purchase-add" style="margin-top:15px">＋ Add stock item</button>
<div class="sep"></div><h3 class="panel-title">Other items from any shop</h3>
<p class="panel-desc">Use this for things not listed above. These items go on the <strong>receipt and reimbursement only</strong>; they do not change stock inventory or recipe ingredient quantities. For a custom-only purchase, add your custom item, then remove the default stock line.</p>
<div class="ingredients-wrap"><table class="ingredient-table"><thead><tr><th>CUSTOM ITEM</th><th>QUANTITY</th><th>UNIT PRICE</th><th>AMOUNT</th></tr></thead><tbody id="purchase-custom-rows"></tbody></table></div>
<button type="button" class="button button-quiet" id="purchase-add-custom" style="margin-top:15px">＋ Add custom receipt item</button>
<div class="sep"></div>
<div class="form-grid">${field('purchase-vendor','Bought from (optional)','','text','maxlength="80"')}${field('purchase-payee','Who should we reimburse? (name)',NAME.value.trim(),'text','maxlength="80"')}<div class="form-group"><label class="form-label">Joint bank status</label><div class="payment-toggle"><label><input type="radio" name="purchase-status" value="unpaid" checked> ✕ NOT PAID • Default, still owed</label><label><input type="radio" name="purchase-status" value="paid"> ✓ PAID OUT • Money actually sent</label><label><input type="radio" name="purchase-status" value="pending"> ⏳ PENDING • Still waiting to pay</label></div></div></div><div class="purchase-delivery-choice"><label class="purchase-delivery-toggle"><input id="purchase-delivery" type="checkbox"><span><strong>Add $5 delivery fee</strong><small>Leave unticked for free delivery ($0). Delivery is charged once per receipt, not per item.</small></span></label></div>
<div class="form-group" style="margin-top:17px">${field('purchase-notes','Notes / receipt details','','text','maxlength="400"')}</div>${note('Prevent duplicate spending.','Registered stock items increase inventory; custom receipt items and delivery do not. The bank balance decreases only when marked paid (now or by a later payment confirmation).')}</section>
<aside class="card summary-card"><div class="summary-header"><span>REIMBURSEMENT RECEIPT</span><strong>Family supplies</strong></div><div class="summary-content"><div class="summary-line"><span>Items on receipt</span><strong id="purchase-count">1</strong></div><div class="summary-line"><span>Items subtotal</span><strong id="purchase-subtotal">$0.00</strong></div><div class="summary-line"><span>Delivery</span><strong id="purchase-delivery-total">FREE • $0.00</strong></div><div class="summary-total"><span>PAID / OWED</span><strong id="purchase-total">$0.00</strong></div><div class="submit-area"><button type="button" id="purchase-submit" class="button full">▤ Post purchase receipt</button>${identity()}</div></div></aside></div>`;
purchaseRow();
$('purchase-add').addEventListener('click',()=>{
  if(document.querySelectorAll('.receipt-line,.custom-receipt-line').length<20)purchaseRow();
  else notify('Maximum 20 total items per receipt.','error');
});
$('purchase-add-custom').addEventListener('click',()=>{
  if(document.querySelectorAll('.receipt-line,.custom-receipt-line').length<20)purchaseCustomRow();
  else notify('Maximum 20 total items per receipt.','error');
});
$('purchase-delivery').addEventListener('change',purchasePreview);
$('purchase-submit').addEventListener('click',submitSupplies);
purchasePreview();}
function supplyDraft(){
  return {
    items:[...document.querySelectorAll('.receipt-line')].map(row=>({
      sku:row.querySelector('.r-sku').value,
      name:skuMap.get(row.querySelector('.r-sku').value)?.name||'',
      quantity:Number(row.querySelector('.r-qty').value),
      unitCost:Number(row.querySelector('.r-cost').value)
    })),
    customItems:[...document.querySelectorAll('.custom-receipt-line')].map(row=>({
      name:row.querySelector('.r-custom-name').value.trim(),
      quantity:Number(row.querySelector('.r-qty').value),
      unitCost:row.querySelector('.r-cost').value.trim()===''?NaN:Number(row.querySelector('.r-cost').value)
    })),
    deliveryFee:$('purchase-delivery').checked,
    paymentStatus:document.querySelector('[name="purchase-status"]:checked')?.value||'unpaid',
    payee:$('purchase-payee').value.trim()||NAME.value.trim(),
    vendor:$('purchase-vendor').value,notes:$('purchase-notes').value
  };
}
function purchasePreview(){
  const draft=supplyDraft();
  let subtotal=0;
  const rows=[...document.querySelectorAll('.receipt-line,.custom-receipt-line')];
  rows.forEach((row,index)=>{
    const item=index<draft.items.length?draft.items[index]:draft.customItems[index-draft.items.length];
    const valid=Number.isFinite(item.quantity)&&item.quantity>0&&Number.isFinite(item.unitCost)&&item.unitCost>=0;
    const amount=valid?cents(item.quantity*item.unitCost):NaN;
    if(Number.isFinite(amount))subtotal+=amount;
    row.querySelector('.line-total').textContent=Number.isFinite(amount)?cash(amount):'Check amount';
  });
  const delivery=draft.deliveryFee?500:0;
  $('purchase-count').textContent=fmt(rows.length);
  $('purchase-subtotal').textContent=cash(subtotal);
  $('purchase-delivery-total').textContent=delivery?cash(delivery):'FREE • $0.00';
  $('purchase-total').textContent=cash(subtotal+delivery);
}
async function submitSupplies(){
  const draft=supplyDraft(),all=[...draft.items,...draft.customItems];
  const names=draft.customItems.map(x=>x.name);
  if(!all.length||all.length>20||
     all.some(x=>!Number.isFinite(x.quantity)||x.quantity<=0||x.quantity>1000000||
       Math.abs(x.quantity*1000-Math.round(x.quantity*1000))>.00001||
       !Number.isFinite(x.unitCost)||x.unitCost<0||
       Math.abs(x.unitCost*100-Math.round(x.unitCost*100))>.00001)||
     names.some(x=>!x||x.length>55)||
     new Set(draft.items.map(x=>x.sku)).size!==draft.items.length){
    notify('Check item names, quantities and prices. Remove any repeated registered stock item.','error');
    return;
  }
  if(!actor())return;
  const subtotal=all.reduce((sum,x)=>sum+cents(x.quantity*x.unitCost),0);
  const fee=draft.deliveryFee?500:0;
  const total=subtotal+fee;
  const text='Post supplies receipt for '+cash(total)+'?\n\n'+
    'Stock items: '+draft.items.length+'; custom receipt-only items: '+draft.customItems.length+
    '\nDelivery: '+(draft.deliveryFee?'$5.00':'FREE')+
    '\nStatus: '+draft.paymentStatus+
    '\nOnly registered items go into inventory. Money is deducted only when paid.';
  if(!confirm(text))return;
  await send('supplies',draft,'supplies');
}
function mollybuy(){APP.innerHTML=page('Buy Molly','When a member buys Molly from the group, record $100 per pill. Paid sales add money to the bank.','FAMILY / MOLLY SALES')+offline()+`
<div class="form-layout"><section class="card card-pad"><h2 class="panel-title">Buy Molly from the group</h2><div class="form-grid">${field('mollybuy-qty','Pills sold','10','number','min="1" max="1000000" step="1"')}${field('mollybuy-source','Member buying / name (required)','','text','maxlength="80" required')}</div><div class="form-grid" style="margin-top:14px">${field('mollybuy-seller','Member who made this sale (name)',NAME.value.trim(),'text','maxlength="80" placeholder="Defaults to the name at the top"')}</div><div class="sep"></div><h2 class="panel-title">Sale payment</h2><div class="payment-toggle"><label><input type="radio" name="mb-status" value="unpaid" checked> ✕ NOT PAID • Default, money owed</label><label><input type="radio" name="mb-status" value="paid"> ✓ PAID • Money actually received, add to bank</label></div><div class="form-group" style="margin-top:18px">${field('mb-notes','Notes','','text','maxlength="400"')}</div>${note('Stock and income.','Every sale removes pills from shared Molly stock. Paid sales credit the joint bank once; unpaid sales show as money owed to the group. The selling member receives credit on the earnings spotlight for sales recorded, but this is group income, not money personally paid to them.')}</section>
<aside class="card summary-card"><div class="summary-header"><span>MOLLY MEMBER SALE</span><strong>Rate: $100 / pill</strong></div><div class="summary-content"><div class="summary-line"><span>Number of pills</span><strong id="mb-preview-qty">10</strong></div><div class="summary-total"><span>GROUP INCOME</span><strong id="mb-preview-total">$1,000.00</strong></div><div class="submit-area"><button type="button" class="button full" id="mb-submit">◇ Post Buy Molly receipt</button>${identity()}</div></div></aside></div>`;$('mollybuy-qty').addEventListener('input',()=>{$('mb-preview-qty').textContent=fmt($('mollybuy-qty').value);$('mb-preview-total').textContent=USD((CFG.mollyBuyPrice||100)*Number($('mollybuy-qty').value||0));});$('mb-submit').addEventListener('click',submitMollyBuy);}
async function submitMollyBuy(){const d={quantity:Number($('mollybuy-qty').value),source:$('mollybuy-source').value,seller:$('mollybuy-seller').value.trim()||NAME.value.trim(),paymentStatus:document.querySelector('[name="mb-status"]:checked').value,notes:$('mb-notes').value};if(!Number.isInteger(d.quantity)||d.quantity<1){notify('Enter a whole number of pills.','error');return;}if(d.source.trim().length<2){notify('Enter the name of the member buying Molly.','error');$('mollybuy-source').focus();return;}if(!actor())return;if(d.seller.length<2){notify('Enter the name of the member who made the sale.','error');$('mollybuy-seller').focus();return;}if(!confirm(`Member BUYING ${d.quantity} Molly pills for ${USD((CFG.mollyBuyPrice||100)*d.quantity)}?\n\nShared Molly stock will decrease by ${d.quantity}.\nSale credited to ${d.seller} on member spotlight as GROUP income.\n${d.paymentStatus==='paid'?'Money will be ADDED to the joint bank.':'Money will be marked owed TO the group.'}`))return;await send('molly-buy',d,'mollybuy');}

function withdrawal(){APP.innerHTML=page('Stock taken out','Track anything taken to sell or use. Sales also create a payment record and joint-bank entry when paid.','STOCK / OUTGOING')+offline()+`<div class="form-layout"><section class="card card-pad"><div class="form-grid"><div class="form-group"><label class="form-label" for="out-product">Product</label><select class="form-select" id="out-product">${Object.entries(PRODUCTS).map(([k,v])=>`<option value="${k}" ${k==='molly'?'selected':''}>${v}</option>`).join('')}</select></div><div class="form-group"><label class="form-label" for="out-action">Reason</label><select id="out-action" class="form-select"><option value="sell">Taken to sell</option><option value="use">Taken for use</option></select></div></div><div class="form-grid" style="margin-top:18px">${field('out-qty','Quantity taken','1','number','step="1" min="1" max="1000000"')}${field('out-dest','Recipient / destination','','text','maxlength="80"')}</div><div id="out-sale-fields"><div class="form-grid" style="margin-top:18px">${field('out-price','Sale price per unit','','number','min="0" step="0.01" placeholder="Enter sale price"')}<div class="form-group"><label class="form-label">Payment status</label><div class="payment-toggle"><label><input type="radio" name="out-status" value="unpaid" checked> ✕ NOT PAID • Default, no bank money</label><label><input type="radio" name="out-status" value="paid"> ✓ PAID • Money actually received</label><label><input type="radio" name="out-status" value="pending"> ⏳ PENDING • Awaiting payment</label></div></div></div></div><div class="form-group" style="margin-top:18px">${field('out-notes','Notes','','text','maxlength="400"')}</div>${note('Stock first, payment second.','Every report removes product stock. For sales, the bank increases only once payment is confirmed; withdrawals for use never change cash.')}</section><aside class="card summary-card"><div class="summary-header"><span>STOCK REPORT</span><strong>Out / Sales</strong></div><div class="summary-content"><div class="summary-line"><span>Current stock</span><strong id="out-stock">—</strong></div><div class="summary-line"><span>Stock left after</span><strong id="out-left">—</strong></div><div class="summary-total"><span>EXPECTED PAYMENT</span><strong id="out-total">—</strong></div><div class="submit-area"><button class="button full" type="button" id="out-submit">↗ Log stock taken out</button>${identity()}</div></div></aside></div>`;['out-product','out-action','out-qty','out-price'].forEach(id=>$(id).addEventListener('input',outPreview));$('out-submit').addEventListener('click',submitOut);outPreview();}
function outDraft(){return {product:$('out-product').value,action:$('out-action').value,quantity:Number($('out-qty').value),unitPrice:$('out-action').value==='sell'?Number($('out-price').value):0,paymentStatus:$('out-action').value==='sell'?document.querySelector('[name="out-status"]:checked').value:'na',recipient:$('out-dest').value,notes:$('out-notes').value};}
function outPreview(){const d=outDraft(),n=stockQty('product:'+d.product);$('out-sale-fields').hidden=d.action!=='sell';$('out-stock').textContent=fmt(n);$('out-left').textContent=fmt(n-(d.quantity||0));$('out-total').textContent=d.action==='sell'?USD((d.quantity||0)*(d.unitPrice||0)):'NO PAYMENT';}
async function submitOut(){const d=outDraft();if(!Number.isInteger(d.quantity)||d.quantity<1){notify('Enter a valid quantity.','error');return;}if(d.action==='sell'&&($('out-price').value.trim()===''||!Number.isFinite(d.unitPrice)||d.unitPrice<0)){notify('Enter the sale price.','error');return;}if(!actor())return;if(!confirm(`Record ${d.quantity} ${PRODUCTS[d.product]} taken to ${d.action}?\n\nExpected sale: ${USD(d.unitPrice*d.quantity)}\nPayment: ${d.paymentStatus}\nShared stock will be reduced.`))return;await send('withdrawal',d,'withdrawal');}
function dueList(){return receiptItems().filter(e=>e.paymentStatus!=='paid');}
function paymentCard(e){
  const paid=e.paymentStatus==='paid',incoming=e.direction==='in';
  const detail=paid?('Confirmed by '+(e.settledBy||'original reporter')+' • '+date(e.settledAt||e.createdAt))
    :(incoming?'MEMBER STILL NEEDS TO PAY US':'WE STILL NEED TO PAY THIS MEMBER');
  return `<div class="payment-entry ${paid?'payment-entry-complete':'payment-entry-due'}">
    <div class="payment-entry-main"><div class="payment-entry-name">${rpName(e.person)} <strong class="payment-entry-amount">${cash(e.amountCents)}</strong></div>
    ${receiptStatus(e)}<small>${esc(jobName(e))} • ${esc(e.id)}</small><small>${esc(detail)}</small></div>
    <button type="button" class="small-link payment-choose" data-pay-ref="${esc(e.id)}">${paid?'View / correct':'Confirm payment →'}</button>
  </div>`;
}
function paymentPage(){
  const all=receiptItems(),weOwe=all.filter(e=>e.direction==='out'&&e.paymentStatus!=='paid'),
  oweUs=all.filter(e=>e.direction==='in'&&e.paymentStatus!=='paid'),
  complete=all.filter(e=>e.paymentStatus==='paid');
  const summary=S.remote.bank||{};
  APP.innerHTML=page('Who is Paid?','Check the name and the receipt. Only mark it paid once the money has changed hands.','TREASURY / CLEAR PAYMENTS')+offline()+
  `<div class="kpis">
  <div class="kpi"><div class="kpi-top"><span>JOINT BANK BALANCE</span></div><strong>${cash(summary.balanceCents)}</strong><small>Recorded cash, settled transactions only</small></div>
  <div class="kpi"><div class="kpi-top"><span>WE NEED TO PAY</span></div><strong class="negative">${cash(summary.owedCents)}</strong><small>Money not yet sent to members</small></div>
  <div class="kpi"><div class="kpi-top"><span>THEY NEED TO PAY US</span></div><strong class="negative">${cash(summary.receivableCents)}</strong><small>Money not yet received</small></div>
  <div class="kpi"><div class="kpi-top"><span>PAID / COMPLETED</span></div><strong class="positive">${fmt(complete.length)}</strong><small>Paid receipts visible in this list</small></div></div>
  <div class="grid-two payment-board">
    <section class="card card-pad"><h3 class="panel-title">1. WE NEED TO PAY MEMBERS</h3><p class="panel-desc">The group owes these people money. Their name is in bold. Do not mark paid until the money has really been sent.</p>
    <div class="payment-stack">${weOwe.length?weOwe.map(paymentCard).join(''):'<div class="empty">✓ Nobody is waiting to be paid.</div>'}</div>
    <div class="sep"></div><h3 class="panel-title">2. MEMBERS NEED TO PAY US</h3><p class="panel-desc">These members have NOT paid their sales yet. The bank has NOT received this money.</p>
    <div class="payment-stack">${oweUs.length?oweUs.map(paymentCard).join(''):'<div class="empty">✓ Nobody owes the group money.</div>'}</div></section>
    <aside class="card card-pad payment-confirm-panel" id="payment-confirm-panel">
      <h3 class="panel-title">3. CONFIRM OR CORRECT PAYMENT</h3>
      <p class="panel-desc">Pick a receipt from the lists, or paste its reference. Confirm AFTER the bank payment has happened.</p>
      <div class="form-group"><label class="form-label" for="pay-ref">Original receipt reference</label><input id="pay-ref" class="form-input mono" placeholder="MO-YYYYMMDD-XXXXXX" maxlength="32" list="pay-options"></div>
      <datalist id="pay-options">${all.map(e=>`<option value="${esc(e.id)}">${esc(e.person)} • ${cash(e.amountCents)} • ${e.paymentStatus==='paid'?'PAID':'NOT PAID'}</option>`).join('')}</datalist>
      <div class="payment-target-box"><span>WHO IS BEING PAID / PAYING?</span><div id="pay-person" class="payment-target-name">Choose a receipt</div>
        <div id="pay-current-status" class="payment-current-status">No receipt selected.</div>
        <small id="pay-confirmed-by">Select a receipt to see the payment details.</small></div>
      <div class="form-group" style="margin-top:16px"><label class="form-label">What has ACTUALLY happened to the money?</label>
      <div class="payment-toggle vertical"><label><input type="radio" name="pay-status" value="unpaid" checked> ✕ NOT PAID • Default, no money has moved</label>
      <label><input type="radio" name="pay-status" value="paid"> ✓ PAID • Money has actually been sent / received</label></div></div>
      <div class="form-group" style="margin-top:16px">${field('pay-notes','Payment note (optional)','','text','maxlength="400"')}</div>
      <div class="payment-effect"><div class="summary-line"><span>Receipt amount</span><strong id="pay-preview">—</strong></div>
      <div class="summary-line"><span>Money direction</span><strong id="pay-direction">—</strong></div>
      <div class="summary-line"><span>BANK CHANGE IF CONFIRMED</span><strong id="pay-change">—</strong></div>
      <div class="summary-total"><span>BANK AFTER CONFIRMATION</span><strong id="pay-after">—</strong></div>
      <small id="pay-hint">Choose a receipt to see the exact bank effect.</small></div>
      <div class="submit-area"><button type="button" class="button full" id="pay-submit" disabled>Choose a receipt first</button>${identity()}</div>
      ${note('Never double-count money.','Mark Paid only once the in-game transfer really happened. If a payment was marked Paid by mistake, choose Not Paid to reverse its recorded bank change. No money is transferred by this website.')}
    </aside></div>
    <section class="card card-pad" style="margin-top:20px"><div class="history-tools"><h3 class="panel-title">4. ALREADY PAID / COMPLETED</h3><button class="button button-quiet" id="payments-refresh">↻ Refresh payments</button></div>
    <p class="panel-desc">These receipts are settled. The name, amount, who confirmed it and date are shown clearly. They no longer appear on the unpaid lists.</p>
    <div class="payment-grid-complete">${complete.length?complete.map(paymentCard).join(''):'<div class="empty">No payments have been confirmed yet.</div>'}</div></section>`;
  $('pay-ref').addEventListener('input',payPreview);
  APP.querySelectorAll('[name="pay-status"]').forEach(input=>input.addEventListener('change',payPreview));
  $('pay-submit').addEventListener('click',submitPayment);
  APP.querySelectorAll('[data-pay-ref]').forEach(btn=>btn.addEventListener('click',()=>{
    $('pay-ref').value=btn.dataset.payRef;
    // Do not automatically mark an unpaid receipt PAID just because someone selected it.
    // For an already-paid receipt, mirror its recorded status to avoid an accidental reversal.
    const receipt=receiptItems().find(x=>x.id===btn.dataset.payRef);
    APP.querySelector('[name="pay-status"][value="'+(receipt?.paymentStatus==='paid'?'paid':'unpaid')+'"]').checked=true;
    payPreview();
    $('payment-confirm-panel').scrollIntoView({behavior:'smooth',block:'start'});
  }));
  $('payments-refresh').addEventListener('click',async()=>{try{await refresh(true);notify('Latest payment status loaded.','success')}catch(e){notify(e.message,'error')}});
}
function payPreview(){
  const id=$('pay-ref')?.value.trim().toUpperCase()||'';
  const e=receiptItems().find(x=>x.id===id),choice=APP.querySelector('[name="pay-status"]:checked')?.value||'unpaid';
  const set=(key,val)=>{const el=$(key);if(el)el.textContent=val};
  const btn=$('pay-submit');
  if(!e){
    set('pay-person','Choose a receipt');set('pay-current-status','No receipt selected.');
    set('pay-confirmed-by','Choose an existing original receipt.');
    ['pay-preview','pay-direction','pay-change','pay-after'].forEach(k=>set(k,'—'));
    set('pay-hint','Choose a receipt to see the exact bank effect.');
    btn.textContent='Choose a receipt first';btn.disabled=true;return;
  }
  const incoming=e.direction==='in',paid=e.paymentStatus==='paid',goingPaid=choice==='paid';
  const sign=incoming?1:-1;
  const delta=sign*(goingPaid?e.amountCents:0)-sign*(paid?e.amountCents:0);
  const preferred=memberPreferredName(e.person);
  set('pay-person',aliasKey(preferred)===aliasKey(e.person)?e.person:preferred+' (entered as '+e.person+')');
  $('pay-person').className='payment-target-name rp-name';
  $('pay-current-status').innerHTML=receiptStatus(e);
  set('pay-confirmed-by',paid?'Already marked paid • confirmed by '+(e.settledBy||e.actor)+' • '+date(e.settledAt||e.createdAt):'NOT PAID • waiting since '+date(e.createdAt));
  set('pay-preview',cash(e.amountCents));
  set('pay-direction',incoming?'IN → THE JOINT BANK':'OUT → TO THE MEMBER');
  set('pay-change',signed(delta));
  $('pay-change').className=delta>0?'positive':delta<0?'negative':'';
  set('pay-after',cash((S.remote.bank?.balanceCents||0)+delta));
  const unchanged=choice===e.paymentStatus;
  set('pay-hint',unchanged?'Already marked '+choice.toUpperCase()+'. No new money movement will happen.':delta===0?'Status correction only • no bank money moves.':incoming?(delta>0?'Money RECEIVED adds to the bank.':'Reversing a received payment takes it OUT of the bank.'):(delta<0?'Money SENT comes OUT of the bank.':'Reversing a sent payment adds it BACK to the bank.'));
  btn.textContent=unchanged?'✓ Already '+choice.toUpperCase()+' • no change':choice==='paid'?(incoming?'✓ CONFIRM MONEY RECEIVED (+ BANK)':'✓ CONFIRM MONEY SENT (− BANK)'):'✕ MARK NOT PAID / REVERSE';
  btn.disabled=unchanged||!S.connected;
}
async function submitPayment(){
  const id=$('pay-ref').value.trim().toUpperCase(),e=receiptItems().find(x=>x.id===id);
  if(!e){notify('Choose an original receipt from the lists.','error');return;}
  if(!actor())return;
  const status=APP.querySelector('[name="pay-status"]:checked').value;
  if(status===e.paymentStatus){notify('Already '+status+'. No bank change needed.');return;}
  const sign=e.direction==='in'?1:-1,delta=sign*(status==='paid'?e.amountCents:0)-sign*(e.paymentStatus==='paid'?e.amountCents:0);
  const msg='PAYMENT CONFIRMATION\n\nMember: '+e.person+'\nReceipt: '+e.id+'\nAmount: '+cash(e.amountCents)+
    '\nCurrent: '+(e.paymentStatus==='paid'?'PAID':'NOT PAID')+'\nChange to: '+status.toUpperCase()+
    '\nBank movement: '+signed(delta)+'\nBank after: '+cash((S.remote.bank?.balanceCents||0)+delta)+
    '\n\nOnly confirm if the in-game money was actually '+(status==='paid'?(e.direction==='in'?'RECEIVED':'SENT'):'NOT PAID / the earlier paid entry was wrong')+'.';
  if(!confirm(msg))return;
  await send('payment',{reportId:id,paymentStatus:status,notes:$('pay-notes').value},'payment-'+id);
}

function bankStatus(e){
  if(e.action==='heist_reverse')return '<span class="money-pill money-reversed">HEIST REVERSED</span>';
  if(['heist_cash','run_cash'].includes(e.action))return '<span class="money-pill money-in">✓ FAMILY SHARE DEPOSITED</span>';
  if(e.kind==='payment'){
    const incoming=(e.details?.direction||receiptItems().find(x=>x.id===e.relatedId)?.direction)==='in';
    return e.paymentStatus==='paid'?'<span class="money-pill '+(incoming?'money-in':'money-out')+'">✓ '+(incoming?'RECEIVED':'SENT')+'</span>':'<span class="money-pill money-reversed">↶ PAYMENT REVERSED</span>';
  }
  if(isPaymentReceipt(e))return receiptStatus(e);
  return '<span class="money-pill money-manual">MANUAL BANK ENTRY</span>';
}

function auditMoneyType(e){
  if(['heist_cash','heist_reverse','run_cash'].includes(e.action))return ({heist_cash:'Heist deposit',heist_reverse:'Heist reversal',run_cash:'Run deposit'})[e.action]+(e.details?.reason?' · '+e.details.reason:'');
  if(e.kind==='payment')return 'Payment confirmation / correction';
  if(e.kind==='molly_buy'&&e.action==='sale')return 'Molly sale';
  if(e.kind==='production')return 'Crew wage payout';
  if(e.kind==='supplies')return 'Supply reimbursement';
  if(e.kind==='withdrawal'&&e.action==='sell')return (e.product||'Other')+' sale';
  if(e.kind==='bank')return 'Manual bank '+(e.action||'');
  return (e.kind||'Record')+' '+(e.action||'');
}
function moneyAuditPage(){
  S.auditData=null;
  APP.innerHTML=page('Money audit','Check every settled receipt, manual adjustment and bank movement against the ledger.','TREASURY / READ-ONLY AUDIT')+offline()+`
<section class="card card-pad"><h2 class="panel-title">CHECK THE MISSING $5,000</h2>
<p class="panel-desc">This audit does <strong>not</strong> change any payment, stock or bank record. Enter the amount you can see in the actual GTA bank and compare it with the website. A PAID receipt is still self-reported: the site cannot confirm money physically moved in-game.</p>
<div class="form-grid">${field('audit-real-bank','Current actual in-game bank balance ($)',S.auditActual,'number','step="0.01" min="0" placeholder="Type the in-game balance"')}</div>
<div id="audit-variance" class="audit-variance">Enter the actual bank amount to see the difference.</div>
</section>
<section class="card card-pad" id="audit-results" style="margin-top:18px"><div class="loading"><div class="loading-ring"></div>Checking every ledger receipt and bank movement…</div></section>`;
  $('audit-real-bank').addEventListener('input',()=>{S.auditActual=$('audit-real-bank').value;updateMoneyAuditVariance();});
  if(!S.connected){$('audit-results').innerHTML=note('Cloudflare update needed.','Deploy the latest Worker and ensure the connection status is online before checking the money records.','warning');return;}
  const pageNum=S.auditPage||0;
  void api('money-audit?page='+pageNum).then(data=>{
    if(S.view!=='audit'||S.auditPage!==pageNum)return;
    S.auditData=data;
    drawMoneyAudit(data);
  }).catch(error=>{
    if(S.view==='audit')$('audit-results').innerHTML=note('Money audit unavailable.',esc(error.message)+'. Deploy the latest Worker to enable the read-only audit.','warning');
  });
}
function updateMoneyAuditVariance(){
  const field=$('audit-real-bank'),out=$('audit-variance'),d=S.auditData;
  if(!field||!out)return;
  const raw=field.value.trim();
  if(!raw){out.textContent='Enter the actual bank amount to see the difference.';return;}
  const actual=Number(raw);
  if(!Number.isFinite(actual)||actual<0||Math.abs(actual*100-Math.round(actual*100))>.0001){out.textContent='Enter a valid bank balance in dollars and cents.';return;}
  if(!d){out.textContent='Checking the website bank first…';return;}
  const difference=Math.round(actual*100)-d.summary.bankBalanceCents;
  out.innerHTML=difference===0?
    '<strong class="positive">Bank balances match.</strong> Recorded website bank: '+cash(d.summary.bankBalanceCents):
    '<strong class="negative">'+cash(Math.abs(difference))+' '+(difference<0?'LESS in GTA than on the website':'MORE in GTA than on the website')+'.</strong> Check the movement history below; this difference alone cannot identify which receipt is wrong.';
}
function drawMoneyAudit(data){
  const s=data.summary,anomalies=data.mismatches||[],unpaid=data.outstanding||[],moves=data.movements||[];
  const intact=s.differenceCents===0&&s.receiptMismatchCount===0;
  const nonzero=s.unpaidIncomeCents||s.unpaidExpenseCents;
  const summaryTable=`<div class="audit-totals">
<div class="kpi"><div class="kpi-top"><span>RECORDED BANK BALANCE</span></div><strong>${cash(s.bankBalanceCents)}</strong><small>Actual event movements summed</small></div>
<div class="kpi"><div class="kpi-top"><span>INDEPENDENTLY EXPECTED</span></div><strong>${cash(s.expectedBalanceCents)}</strong><small>Paid receipts + manual bank adjustments</small></div>
<div class="kpi"><div class="kpi-top"><span>MONEY RECEIVED</span></div><strong>${cash(s.totalMoneyInCents)}</strong><small>All positive recorded bank movements</small></div>
<div class="kpi"><div class="kpi-top"><span>MONEY SENT</span></div><strong>${cash(s.totalMoneyOutCents)}</strong><small>All negative recorded bank movements</small></div>
</div>`;
  const fmtRow=(a,b)=>`<div class="summary-line"><span>${a}</span><strong>${cash(b)}</strong></div>`;
  const noRecord=esc('There are no records in this section.');
  $('audit-results').innerHTML=`
<div class="history-tools"><h2 class="panel-title">FULL LEDGER MONEY CHECK</h2>
<button type="button" class="button button-quiet" id="audit-copy">Copy audit snapshot</button></div>
<div class="notice ${intact?'':'warning'}"><strong>${intact?'Recorded receipt arithmetic matches.':'RECORDING MISMATCH FOUND.'}</strong>
${intact?'The combined bank movements reconcile with the marked paid receipts and manual bank adjustments. This does NOT prove the in-game money has actually arrived.':'A receipt or bank movement does not match its payment status. See the mismatches below before changing any money records.'}</div>
${summaryTable}
<div class="grid-two audit-details" style="margin-top:18px">
<section class="card card-pad"><h3 class="panel-title">MONEY IN / MONEY STILL OWED</h3>
${fmtRow('Paid Molly sales received',s.mollyReceivedCents)}
${fmtRow('Paid other product sales',s.otherSalesReceivedCents)}
${fmtRow('Unpaid sales / members owe us',s.unpaidIncomeCents)}
<p class="panel-desc">Unpaid member receipts: ${fmt(s.unpaidIncomeCount)}. Molly sales are only credited to the bank once they are marked PAID.</p></section>
<section class="card card-pad"><h3 class="panel-title">MONEY OUT / MANUAL ADJUSTMENTS</h3>
${fmtRow('Crew wages actually paid',s.wagesPaidCents)}
${fmtRow('Supplies actually reimbursed',s.suppliesPaidCents)}
${fmtRow('Unpaid wages / supplies owed',s.unpaidExpenseCents)}
${fmtRow('Manual deposits, withdrawals and bank resets (net)',s.manualBankNetCents)}
<p class="panel-desc">Bank balance resets: <strong>${fmt(s.manualBankResetCount)}</strong>. Each reset can move the displayed balance and should be checked against the real bank.</p></section></div>
${s.legacyPaidSalesCount?`<div class="notice warning" style="margin-top:16px"><strong>OLDER SALES TO REVIEW:</strong> ${fmt(s.legacyPaidSalesCount)} legacy sales totaling ${cash(s.legacyPaidSalesValueCents)} are stored in the old reports table, outside the newer joint bank ledger. This value might already be included in a manual opening balance; do NOT add it again without checking.</div>`:''}
<div class="notice" style="margin-top:16px"><strong>Check receipt status:</strong> ${fmt(s.unpaidIncomeCount)} money-in receipts marked NOT PAID/PENDING (${cash(s.unpaidIncomeCents)}) and ${fmt(s.unpaidExpenseCount)} money-out receipts still owed (${cash(s.unpaidExpenseCents)}). ${nonzero?'These are listed below.':'There are no outstanding receipts in the current main ledger.'}</div>
<section class="audit-subsection"><h3 class="panel-title">UNPAID / PENDING RECEIPTS</h3>
<div class="history-table-wrap"><table class="history-table"><thead><tr><th>PERSON</th><th>TYPE</th><th>STATUS</th><th>AMOUNT</th><th>REFERENCE</th></tr></thead><tbody>
${unpaid.length?unpaid.map(e=>`<tr><td>${rpName(e.person)}</td><td>${esc(e.direction==='in'?'Owes group':'Group owes member')}</td><td>${esc(e.paymentStatus)}</td><td>${cash(e.amountCents)}</td><td class="mono">${esc(e.id)}</td></tr>`).join(''):`<tr><td colspan="5" class="empty">No unpaid receipts recorded.</td></tr>`}
</tbody></table></div>${unpaid.length>=250?'<p class="panel-desc">Showing the newest 250 unpaid receipts. Totals above cover all recorded receipts.</p>':''}</section>
${anomalies.length?`<section class="audit-subsection"><h3 class="panel-title">PAYMENTS WITH INCORRECT BANK MOVEMENTS</h3>
<div class="history-table-wrap"><table class="history-table"><thead><tr><th>REFERENCE</th><th>STATUS</th><th>EXPECTED BANK CHANGE</th><th>ACTUAL BANK CHANGE</th></tr></thead><tbody>
${anomalies.map(e=>`<tr><td class="mono">${esc(e.id)}</td><td>${esc(e.paymentStatus)}</td><td>${signed(e.expectedMovedCents)}</td><td class="negative">${signed(e.actualMovedCents)}</td></tr>`).join('')}</tbody></table></div></section>`:''}
<section class="audit-subsection"><div class="history-tools"><h3 class="panel-title">EVERY BANK MOVEMENT • PAGE ${fmt(data.page+1)}</h3><div class="form-actions">
<button type="button" class="button button-quiet" id="audit-newer" ${data.page===0?'disabled':''}>← Newer</button>
<button type="button" class="button button-quiet" id="audit-older" ${moves.length<data.pageSize?'disabled':''}>Older →</button></div></div>
<p class="panel-desc">This list shows all deposits, payouts, reversals and exact-bank adjustments, 150 per page. The balance after each entry includes every earlier record, not just this page.</p>
<div class="history-table-wrap"><table class="history-table"><thead><tr><th>WHEN / REFERENCE</th><th>ACTIVITY</th><th>WHO</th><th>BANK CHANGE</th><th>BALANCE AFTER</th></tr></thead><tbody>
${moves.length?moves.map(e=>`<tr><td><small>${esc(date(e.createdAt))}</small><div class="mono">${esc(e.id)}</div>${e.relatedId?`<small>Related: ${esc(e.relatedId)}</small>`:''}</td>
<td>${esc(auditMoneyType(e))}${e.reason?`<small>${esc(e.reason)}</small>`:''}</td><td>${rpName(e.person)}</td><td class="${e.deltaCents>=0?'positive':'negative'}">${signed(e.deltaCents)}</td><td>${cash(e.balanceAfterCents)}</td></tr>`).join(''):`<tr><td colspan="5" class="empty">${noRecord}</td></tr>`}
</tbody></table></div></section>
<p class="panel-desc">Only ledger records are checked. Compare the actual bank balance, Discord payment messages and member receipts before deciding the cause of a missing amount. No bank or payment edits are made here.</p>`;
  $('audit-copy').addEventListener('click',async()=>{
    const snapshot={checkedAt:new Date().toISOString(),readOnly:true,summary:s,unpaidReceipts:unpaid,mismatches:anomalies,moneyMovementsThisPage:moves};
    try{await navigator.clipboard.writeText(JSON.stringify(snapshot,null,2));notify('Money audit copied. Paste it here for review.','success');}
    catch{notify('Could not copy automatically; take screenshots of the audit page instead.','error');}
  });
  $('audit-newer').addEventListener('click',()=>{if(S.auditPage>0){S.auditPage--;moneyAuditPage();}});
  $('audit-older').addEventListener('click',()=>{if(moves.length===data.pageSize){S.auditPage++;moneyAuditPage();}});
  updateMoneyAuditVariance();
}
function bankRows(){return (S.remote.events||[]).filter(e=>e.bankDeltaCents!==0||(e.kind==='bank'&&e.action==='set'));}
function dCollectPage(){const last=S.remote.dCollection;const due=last?new Date(last.dueAt):null;const overdue=!!last&&!last.remindedAt&&due.getTime()<=Date.now();const reminder=last?.remindedAt?'Five-hour reminder sent':overdue?'D is due NOW':last?'Waiting for five-hour reminder':'No collection recorded yet';
APP.innerHTML=page('Collect D','Log collection point D collections. Discord is alerted now and again when five hours pass.','SERVER / D COLLECTIONS')+offline()+`
<div class="kpis"><div class="kpi"><div class="kpi-top"><span>LAST COLLECTION</span></div><strong>${last?date(last.collectedAt):'Not logged'}</strong><small>${last?rpName(last.actor):'No record'}</small></div><div class="kpi"><div class="kpi-top"><span>NEXT COLLECTION DUE</span></div><strong>${due?date(last.dueAt):'—'}</strong><small>${last?'Five hours after the last collection':'Collect D and log it below'}</small></div><div class="kpi"><div class="kpi-top"><span>DISCORD REMINDER</span></div><strong class="d-reminder-state">${esc(reminder)}</strong><small>Cloudflare Cron Trigger required</small></div></div>
<div class="form-layout" style="margin-top:18px"><section class="card card-pad"><h2 class="panel-title">Mark D collected</h2><p class="panel-desc">After collecting D in RP, press this button. It logs your name, posts to Discord immediately and starts a new five-hour collection reminder.</p><div class="form-grid">${field('d-delirium-amount','Delirium received (D) • optional','0','number','min="0" max="100000000" step="1"')}
${field('d-notes','Collection notes (optional)','','text','maxlength="300"')}</div>
<p class="panel-desc">The Delirium amount also appears in Rick’s <button type="button" class="small-link" data-go="ironcloud">IronCloud treasury ↗</button>. D reminders still run every five hours.</p><div class="submit-area" style="margin-top:20px"><button type="button" class="button full" id="d-collect-submit">✓ D Collected — notify Discord</button>${identity()}</div>${note('Automated Discord alert.','Once a Cron Trigger runs every minute on Cloudflare, a second message is sent when five hours have passed. The website does not need to stay open.')}</section>
<aside class="card card-pad"><h2 class="panel-title">Recent collections</h2><div class="report-list">${(S.remote.dCollections||[]).length?(S.remote.dCollections||[]).slice(0,8).map(x=>`<div class="report-row"><div><strong>${rpName(x.actor)} collected D</strong><small>${date(x.collectedAt)} • Due ${date(x.dueAt)}</small><small>${x.remindedAt?'Reminder sent':'Reminder not sent yet'}</small></div><span class="mono">${esc(x.id.slice(-6))}</span></div>`).join(''):'<div class="empty">No D collections recorded yet.</div>'}</div></aside></div>`;
$('d-collect-submit').addEventListener('click',async()=>{
  if(!actor())return;
  const deliriumAmount=Number($('d-delirium-amount')?.value);
  if(!Number.isSafeInteger(deliriumAmount)||deliriumAmount<0||deliriumAmount>100000000){
   notify('Enter a whole Delirium amount, 0–100,000,000.','error');return;
  }
  if(deliriumAmount>0){
    try{
      const iron=await api('ironcloud');
      if(typeof iron.balance!=='number')throw Error('Delirium support not confirmed.');
    }catch(error){
      notify('Delirium cannot be recorded on the old Worker. D collection was NOT submitted: '+error.message,'error');return;
    }
  }
  if(!confirm('Have you collected D from the collection point?\n\nCredit '+fmt(deliriumAmount)+' Delirium to IronCloud and restart the five-hour reminder?'))return;
  await send('d-collect',{holder:NAME.value.trim(),notes:$('d-notes').value,deliriumAmount},'d-collect');
});}
function bankPage(){const b=S.remote.bank,rows=bankRows();APP.innerHTML=page('Joint bank','Every movement of family cash needs a name and a reason.','TREASURY / SHARED BANK')+offline()+`<div class="kpis"><div class="kpi"><div class="kpi-top"><span>RECORDED BALANCE</span><span class="kpi-icon">＄</span></div><strong id="bank-current">${cash(b.balanceCents)}</strong><small>Starting from $0; enter existing funds as a deposit</small></div><div class="kpi"><div class="kpi-top"><span>PAID OUT</span></div><strong>${cash(b.outCents)}</strong><small>Settled only</small></div><div class="kpi"><div class="kpi-top"><span>OWED TO MEMBERS</span></div><strong>${cash(b.owedCents)}</strong><small>Still awaiting group payment</small></div><div class="kpi"><div class="kpi-top"><span>OWED TO THE GROUP</span></div><strong>${cash(b.receivableCents)}</strong><small>Unsettled sales</small></div></div>
${note('When does money change?', 'NOT PAID receipts do not change this balance. When you confirm money SENT to a member, it is subtracted ONCE. When you confirm money RECEIVED from a member, it is added ONCE. Use the Payments page to see who has and has not paid.')}
<section class="card card-pad medical-bank-linked" style="margin-bottom:18px">
  <div class="history-tools"><h3 class="panel-title">✚ TINK'S MEDICAL BAY • LINKED TRANSACTIONS</h3>
    <button type="button" class="button button-quiet" data-go="medical">Open Medical Bay →</button></div>
  <p class="panel-desc">Medical stock, receipts and payment confirmations are recorded in the same ledger as the rest of the family. A $0.00 placeholder receipt changes stock and logs the event, but cannot change cash or create an unpaid amount. Purchases with a real price appear in Payments and Bank movements when paid.</p>
  <div class="medical-recent">${medicalRecentMarkup(10)}</div>
  <div class="medical-controls" style="margin-top:12px">
    <button type="button" class="button button-quiet" data-go="activity" data-medical-history="true">Medical report history ↗</button>
    <button type="button" class="button button-quiet" data-go="payment">Manage medical payments ↗</button>
  </div>
</section>
<section class="card card-pad" style="margin-bottom:18px"><div class="history-tools"><h3 class="panel-title">PEOPLE WITH UNPAID RECEIPTS</h3><button class="button button-quiet" type="button" data-go="payment">Open Payments / Who is Paid? →</button></div>
<div class="payment-grid-complete">${dueList().slice(0,8).map(e=>`<div class="payment-entry"><div class="payment-entry-name">${rpName(e.person)} <strong>${cash(e.amountCents)}</strong></div>${receiptStatus(e)}<small>${esc(jobName(e))}</small></div>`).join('')||'<div class="empty">All recorded receipts have been paid.</div>'}</div></section>
<div class="grid-two"><section class="card card-pad"><h3 class="panel-title">All bank movements</h3><p class="panel-desc">Family shares, purchases, crew wages, sales and manual corrections.</p><div class="history-table-wrap"><table class="history-table"><thead><tr><th>WHEN</th><th>TRANSACTION</th><th>NAME</th><th>AMOUNT</th><th>PAYMENT STATUS</th></tr></thead><tbody>${rows.length?rows.map(e=>`<tr><td><small>${date(e.createdAt)}</small></td><td>${esc(jobName(e))}<br><small>${esc(e.id)}</small></td><td>${rpName(receiptPerson(e))}<small class="bank-reporter">Recorded by ${rpName(e.actor)}</small></td><td class="${e.bankDeltaCents>=0?'positive':'negative'}">${signed(e.bankDeltaCents)}</td><td>${bankStatus(e)}</td></tr>`).join(''):'<tr><td colspan="5" class="empty">No settled bank movements yet.</td></tr>'}</tbody></table></div></section>
<section class="card card-pad" id="bank-adjust-card"><div class="history-tools"><h3 class="panel-title">Manage joint bank cash</h3><button type="button" class="button button-quiet" id="bank-quick-exact">✓ Set exact bank amount</button></div><p class="panel-desc">Make a deposit, record spending, or set the exact bank balance after an unexpected change. Every adjustment is logged.</p><div class="form-group"><label class="form-label" for="bank-action">Action</label><select class="form-select" id="bank-action"><option value="deposit">Add money / Deposit</option><option value="withdraw">Remove money / Withdraw</option><option value="set">Set exact bank balance</option></select></div><div class="form-grid" style="margin-top:17px">${field('bank-amount','Amount ($)','','number','min="0" step="0.01" placeholder="e.g. 5000"')}${field('bank-reason','Reason / opening balance','','text','maxlength="180"')}</div><div class="stock-change-preview" id="bank-adjust-preview" aria-live="polite">Choose an action and enter an amount to preview the change.</div><div class="form-group" style="margin-top:17px">${field('bank-notes','Notes (optional)','','text','maxlength="400"')}</div><div class="submit-area" style="margin-top:18px"><button class="button full" id="bank-submit">＄ Post bank entry to Discord</button>${identity()}</div>${note('No actual transfer.','These are RP accounting entries only. Setting the exact balance creates an adjustment receipt with old and new amounts; it does not erase history. Anyone with this website can submit bank changes, so verify Discord receipts.')}</section></div>`;$('bank-submit').addEventListener('click',submitBank);['bank-action','bank-amount','bank-reason'].forEach(id=>$(id).addEventListener('input',updateBankPreview));$('bank-quick-exact').addEventListener('click',()=>{$('bank-action').value='set';$('bank-amount').value='';updateBankPreview();$('bank-adjust-card').scrollIntoView({behavior:'smooth',block:'center'});$('bank-amount').focus({preventScroll:true});});updateBankPreview();}
function updateBankPreview(){
  if(!$('bank-action')||!$('bank-adjust-preview'))return;
  const action=$('bank-action').value,raw=$('bank-amount').value.trim(),
    current=Number(S.remote.bank?.balanceCents||0),amount=Number(raw);
  const valid=raw!==''&&Number.isFinite(amount)&&amount>=0&&amount<=1000000000&&
    Math.abs(amount*100-Math.round(amount*100))<.0001&&(action==='set'||amount>0);
  const button=$('bank-submit'),reason=$('bank-reason').value.trim();
  button.textContent=action==='set'?'✓ Set exact recorded bank balance':action==='withdraw'?'− Post bank withdrawal':'+ Post bank deposit';
  button.disabled=!valid||!reason;
  if(!valid){$('bank-adjust-preview').textContent=action==='set'
    ?'Enter the exact amount shown in the in-game bank (0 is allowed), then add a reason.'
    :'Enter a positive dollar amount and a reason.';return;}
  const target=action==='set'?cents(amount):action==='withdraw'?current-cents(amount):current+cents(amount);
  const difference=target-current;
  $('bank-adjust-preview').textContent='Recorded bank: '+cash(current)+
    ' → After correction: '+cash(target)+' ('+signed(difference)+').'+
    (action==='set'?' This is a recorded balance adjustment, not a payment confirmation.':'')+
    (!reason?' Add a reason to enable saving.':'');
}
async function submitBank(){const d={action:$('bank-action').value,amount:Number($('bank-amount').value),reason:$('bank-reason').value.trim(),notes:$('bank-notes').value,expectedBalanceCents:Number(S.remote.bank?.balanceCents||0)};if(!Number.isFinite(d.amount)||d.amount>1000000000||Math.abs(d.amount*100-Math.round(d.amount*100))>.0001||(d.action==='set'?d.amount<0:d.amount<=0)||d.reason.length<1){notify('Enter a valid amount and a reason.','error');return;}if(!actor())return;const old=cash(d.expectedBalanceCents);const msg=d.action==='set'?`SET EXACT BANK BALANCE\n\nCurrent: ${old}\nNew: ${USD(d.amount)}\nChange: ${signed(cents(d.amount)-d.expectedBalanceCents)}\nReason: ${d.reason}\n\nThis will be logged in Discord and the ledger. Do you confirm?`:`${d.action.toUpperCase()} ${USD(d.amount)} in the recorded joint bank?\nReason: ${d.reason}\nA Discord receipt will be posted.`;if(!confirm(msg))return;await send('bank',d,'bank');}

function stockCokeSummary(c){
  return '<strong>How this works:</strong> Every Coke brick in the chest contributes 9–12 estimated bags. Molly uses one Coke bag per 10 pills. '+
    (c.estimatedShortfall?'<strong class="negative">Warning: '+fmt(c.estimatedShortfall)+'–'+fmt(c.estimatedShortfallHigh)+' bags of older Coke use are not covered by the estimate; check earlier receipts.</strong> ':'')+
    'Setting an exact chest-brick count changes its estimate; setting counted Coke bags only corrects the counted-bag ledger.';
}
function stockPage(){
  const all=listSkus(),productRows=all.filter(x=>x.sku.startsWith('product:')),
    ingredientRows=all.filter(x=>x.sku.startsWith('ing:')),
    medicalRows=all.filter(x=>x.sku.startsWith('med:')),
    shopEquipmentRows=all.filter(x=>x.sku.startsWith('gear:')),
    jointRows=all.filter(x=>x.sku.startsWith('joint:')),
    greenhouseSupplyRows=all.filter(x=>['ing:rolling_paper','ing:water','ing:plant_nutrition'].includes(x.sku)),c=cokeEstimateInfo();
  const table=items=>`<div class="history-table-wrap"><table class="history-table stock-items-table">
  <thead><tr><th>ITEM</th><th>RECORDED QUANTITY</th><th>CORRECT</th></tr></thead>
  <tbody>${items.map(x=>`<tr><td>${esc(x.name)}</td><td data-stock-total="${esc(x.sku)}" class="${stockQty(x.sku)<0?'negative':''}">${stockDisplayQty(x.sku)}</td>
  <td><button type="button" class="small-link" data-stock-set="${esc(x.sku)}">Set exact</button></td></tr>`).join('')}</tbody></table></div>`;
  APP.innerHTML=page('Stock inventory','Adjust shared stock without losing previous records. Set exact chest counts or add/remove deliveries.','STOCK / LIVE COUNTS')+offline()+`
<div class="grid-two">
<section class="card card-pad"><h3 class="panel-title">Finished products</h3>${table(productRows)}</section>
<section class="card card-pad"><h3 class="panel-title">Ingredients and supplies</h3>${table(ingredientRows)}</section>
</div>
<section class="card card-pad" style="margin-top:19px">
  <div class="history-tools"><h3 class="panel-title">⛨ FAMILY SHOP • ARMOUR PLATES &amp; REPAIR KITS</h3>
    <button type="button" class="button button-quiet" data-go="shop">Open Family Shop →</button></div>
  <p class="panel-desc">Armour Plates and Armour Repair Kits sell for $900 each. These counts are shared with Rick’s Iron Armoury. Sales deduct stock without creating a loan.</p>
  ${table(shopEquipmentRows)}
</section>
<section class="card card-pad medical-stock-page">
  <div class="history-tools"><h3 class="panel-title">✚ TINK'S MEDICAL BAY • CURRENT STOCK</h3>
    <button type="button" class="button button-quiet" data-go="medical">Open Medical Bay →</button></div>
  <p class="panel-desc">Medical supplies are tracked separately from production ingredients. These are shared live counts from the stock ledger.</p>
  ${table(medicalRows)}
</section>
<section class="card card-pad greenhouse-stock-page" style="margin-top:19px">
  <div class="history-tools"><h3 class="panel-title">❧ ICE & FROST'S GREENHOUSE • LIVE STOCK</h3>
    <button type="button" class="button button-quiet" data-go="greenhouse">Open Greenhouse →</button></div>
  <p class="panel-desc">Joint varieties and Rolling Paper are separately counted. Water and Plant Nutrition use the same recorded quantities as Weed production.</p>
  <div class="grid-two"><div><h4>Finished joints</h4>${table(jointRows)}</div>
  <div><h4>Greenhouse ingredients</h4>${table(greenhouseSupplyRows)}</div></div>
</section>
<section class="card card-pad coke-stock-estimate" style="margin-top:19px">
<div class="history-tools"><h3 class="panel-title">COKE STOCK • BRICKS IN CHEST / ESTIMATED BAGS</h3>
<button type="button" class="button button-quiet" data-go="coke">Record Coke Run →</button></div>
<div class="kpis">
<div class="kpi"><div class="kpi-top"><span>COKE BRICKS IN CHEST</span></div><strong id="stock-coke-bricks">${fmt(c.bricksInInventory)}</strong><small>Recorded bricks physically stored in the chest</small></div>
<div class="kpi"><div class="kpi-top"><span>ESTIMATED COKE BAGS IN STOCK</span></div><strong id="stock-coke-gross">${fmt(c.minBags)}–${fmt(c.maxBags)}</strong><small>9–12 bags per brick; not confirmed bags</small></div>
<div class="kpi"><div class="kpi-top"><span>ESTIMATED COKE BAGS LEFT</span></div><strong id="stock-coke-remain">${fmt(c.estimatedAvailableMin)}–${fmt(c.estimatedAvailableMax)}</strong><small>After Molly and other recorded use</small></div>
<div class="kpi"><div class="kpi-top"><span>COUNTED COKE BAGS LEFT</span></div><strong id="stock-coke-counted">${fmt(c.confirmedBagsInStock)}</strong><small>Counted bags, separate from the brick estimate</small></div>
<div class="kpi"><div class="kpi-top"><span>COKE BAGS LEFT • 10 PER BRICK</span></div><strong id="stock-coke-ten">${fmt(c.tenBagsRemaining)}</strong><small>Planning estimate after Molly usage</small></div>
<div class="kpi"><div class="kpi-top"><span>BRICK EQUIVALENTS USED</span></div><strong id="stock-brick-used">${fmt(c.brickEquivalentsUsed)}</strong><small>Approx. 10 Coke bags per estimated brick</small></div>
<div class="kpi"><div class="kpi-top"><span>COKE BAGS USED FOR MOLLY</span></div><strong id="stock-coke-molly">${fmt(c.mollyCokeBagsUsed)}</strong><small>1 Coke bag makes 10 Molly</small></div>
<div class="kpi"><div class="kpi-top"><span>OLDER UNCOUNTED COKE RUN BRICKS</span></div><strong id="stock-coke-older">${fmt(c.olderUncountedBricks)}</strong><small>Older uncounted runs, included once</small></div>
</div>
<p class="panel-desc" id="stock-coke-summary">${stockCokeSummary(c)}</p>
${note('Estimated stock is not an exact bag count.','Correct the number of bricks physically in the chest if it is wrong. Confirm actual bags on Coke Run when the brick is opened. No new wage is added by a stock correction.')}
</section>
${inventoryReadinessMarkup()}
<section class="card card-pad" id="stock-correction-card" style="margin-top:19px">
<h3 class="panel-title">Correct stock / set exact amount</h3>
<p class="panel-desc">Choose whether to add a delivery, remove items used, or enter the exact count you can physically see. Every actual correction is logged in Discord, without resetting the ledger.</p>
<div class="form-grid">
<div class="form-group"><label class="form-label" for="stock-sku">Item to correct</label>
<select id="stock-sku" class="form-select">${all.map(x=>`<option value="${esc(x.sku)}">${esc(x.name)}</option>`).join('')}</select></div>
<div class="form-group"><label class="form-label" for="stock-mode">What do you want to do?</label>
<select id="stock-mode" class="form-select">
<option value="add">+ Add stock</option><option value="remove">− Remove stock</option>
<option value="set">✓ Set exact amount counted</option>
</select></div></div>
<div class="form-grid" style="margin-top:16px">
${field('stock-amount','Amount to add','','number','min="0" max="1000000" step="0.001" placeholder="Enter an amount"')}
<div class="form-group stock-current-box"><span class="form-label">CURRENT RECORDED AMOUNT</span>
<strong id="stock-current-qty">0</strong><small id="stock-item-help">Select a stock item.</small></div>
</div>
<div class="stock-change-preview" id="stock-preview" aria-live="polite">Enter an amount to preview the correction.</div>
${note('Exact count vs change.','If the website says 50 Molly but you physically have 37, choose Set exact and enter 37. The website records −13 as an adjustment while keeping every earlier report.')}
<div class="form-grid" style="margin-top:18px">
${field('stock-reason','Why are you correcting stock?','','text','maxlength="180" placeholder="e.g. Counted 37 pills in the chest"')}
${field('stock-notes','Notes (optional)','','text','maxlength="400"')}</div>
<div class="submit-area" style="margin-top:18px"><button class="button" type="button" id="stock-submit" disabled>◫ Save stock correction</button>${identity()}</div>
<p class="panel-desc" id="stock-cloudflare-help"></p>
</section>`;
  ['stock-sku','stock-mode','stock-amount','stock-reason'].forEach(id=>{
    $(id).addEventListener(id==='stock-reason'?'input':'change',updateStockPreview);
  });
  $('stock-amount').addEventListener('input',updateStockPreview);
  $('stock-submit').addEventListener('click',submitStock);
  APP.querySelectorAll('[data-stock-set]').forEach(button=>button.addEventListener('click',()=>{
    $('stock-sku').value=button.dataset.stockSet;
    $('stock-mode').value='set';
    $('stock-amount').value=String(Math.max(0,stockQty(button.dataset.stockSet)));
    updateStockPreview();
    $('stock-correction-card').scrollIntoView({behavior:'smooth',block:'center'});
    $('stock-amount').focus({preventScroll:true});
    $('stock-amount').select();
  }));
  updateStockPreview();
}
function stockDisplayQty(sku){
  const q=stockQty(sku);
  return sku==='product:coke'&&q<0?'0 counted • '+fmt(-q)+' used before count':fmt(q);
}
function stockInputValues(){
  const sku=$('stock-sku')?.value||'',
    mode=$('stock-mode')?.value||'add',raw=$('stock-amount')?.value.trim()||'';
  const amount=raw===''?NaN:Number(raw),current=stockQty(sku);
  const isWhole=sku.startsWith('product:')||sku==='ing:brick'||sku.startsWith('med:')||sku.startsWith('joint:')||sku==='ing:rolling_paper';
  const valid=raw!==''&&Number.isFinite(amount)&&amount>=0&&amount<=1000000&&
    Math.abs(amount*1000-Math.round(amount*1000))<.00001&&
    (!isWhole||Number.isInteger(amount))&&(mode==='set'||amount>0);
  const delta=mode==='set'?amount-current:mode==='remove'?-amount:amount;
  const after=current+delta;
  return {sku,mode,amount,current,isWhole,valid:valid&&Math.abs(delta)<=1000000,
    delta:Number(delta.toFixed(3)),after:Number(after.toFixed(3))};
}
function updateStockPreview(){
  if(!$('stock-sku')||!$('stock-preview'))return;
  const v=stockInputValues(),named=skuMap.get(v.sku)?.name||v.sku;
  const canSet=S.remote.capabilities?.stockExact===true;
  $('stock-current-qty').textContent=fmt(v.current);
  $('stock-item-help').textContent=v.sku==='ing:brick'
    ?'Chest bricks: 1 brick = 9–12 estimated Coke bags. This is not counted bags.'
    :v.sku==='product:coke'
      ?'Counted Coke bags only. Historical usage may leave a negative recorded balance; chest bricks are separate.'
      :v.isWhole?'Use whole items, not fractions.':'Fractional amounts up to 3 decimal places are supported.';
  const label=v.mode==='set'?'Exact amount physically counted':v.mode==='remove'?'Amount to remove':'Amount to add';
  const inputLabel=document.querySelector('label[for="stock-amount"]');
  if(inputLabel)inputLabel.textContent=label;
  $('stock-amount').step=v.isWhole?'1':'0.001';
  const help=$('stock-cloudflare-help');
  if(help)help.textContent=v.mode==='set'&&!canSet
    ?'Set exact needs the latest Cloudflare Worker. Existing add/remove actions still work.':'';
  const btn=$('stock-submit');
  const reason=$('stock-reason')?.value.trim()||'';
  const allowed=v.valid&&reason.length>0&&(v.mode!=='set'||canSet);
  btn.disabled=!allowed;
  btn.textContent=v.mode==='set'?'✓ Set exact stock amount':v.mode==='remove'?'− Record stock removal':'+ Record stock addition';
  if(!v.valid){
    $('stock-preview').textContent=v.mode==='set'
      ?'Enter the exact amount you physically counted (0 is allowed).'
      :'Enter a positive amount. Whole products and chest bricks cannot have fractions.';
    return;
  }
  const change=(v.delta>=0?'+':'')+fmt(v.delta);
  $('stock-preview').textContent=named+' • Recorded: '+fmt(v.current)+
    ' → After: '+fmt(v.after)+' ('+change+' adjustment).'+
    (v.after<0?' WARNING: this produces negative recorded stock.':'')+
    (v.mode==='set'?' Previous receipts will remain unchanged.':'')+
    (!reason?' Add a reason below to enable saving.':'');
}
function syncStockLive(){
  if(S.view!=='stock'||!$('stock-correction-card'))return;
  APP.querySelectorAll('[data-stock-total]').forEach(cell=>{
    const sku=cell.dataset.stockTotal;
    cell.textContent=stockDisplayQty(sku);
    cell.classList.toggle('negative',stockQty(sku)<0);
  });
  const c=cokeEstimateInfo(),byId={
    'stock-coke-bricks':fmt(c.bricksInInventory),
    'stock-coke-gross':fmt(c.minBags)+'–'+fmt(c.maxBags),
    'stock-coke-remain':fmt(c.estimatedAvailableMin)+'–'+fmt(c.estimatedAvailableMax),
    'stock-coke-counted':fmt(c.confirmedBagsInStock),
    'stock-coke-molly':fmt(c.mollyCokeBagsUsed),
    'stock-coke-older':fmt(c.olderUncountedBricks),
    'stock-coke-ten':fmt(c.tenBagsRemaining),
    'stock-brick-used':fmt(c.brickEquivalentsUsed)
  };
  for(const [id,value] of Object.entries(byId))if($(id))$(id).textContent=value;
  if($('stock-coke-summary'))$('stock-coke-summary').innerHTML=stockCokeSummary(c);
  const watch=$('inventory-readiness-panel');if(watch)watch.outerHTML=inventoryReadinessMarkup();
  updateStockPreview();
}
async function submitStock(){
  const v=stockInputValues(),reason=$('stock-reason')?.value.trim()||'',
    notes=$('stock-notes')?.value||'',label=skuMap.get(v.sku)?.name||v.sku;
  if(!v.valid){notify('Enter a valid amount. Finished products and bricks need whole numbers.','error');return;}
  if(!reason){notify('Enter a reason for this stock correction.','error');$('stock-reason').focus();return;}
  if(v.mode==='set'&&S.remote.capabilities?.stockExact!==true){
    notify('Deploy the latest Cloudflare Worker to enable Set Exact Amount.','error');return;
  }
  if(v.mode==='set'&&v.delta===0){notify('The current recorded amount already matches that exact count. No change needed.','success');return;}
  if(!actor())return;
  const question=v.mode==='set'
    ?'SET EXACT STOCK COUNT: '+label+'\n\nCurrently recorded: '+fmt(v.current)+
      '\nExact counted amount: '+fmt(v.amount)+'\nCorrection: '+(v.delta>=0?'+':'')+fmt(v.delta)
    :'ADJUST STOCK: '+label+'\n\n'+(v.mode==='add'?'Add ':'Remove ')+fmt(v.amount)+
      '\nCurrent: '+fmt(v.current)+'\nAfter: '+fmt(v.after);
  if(!confirm(question+'\n\nReason: '+reason+
      '\nBank money and original receipts are unchanged.\nA Discord receipt will be posted.'))return;
  if(v.mode==='set'){
    await send('stock-set',{sku:v.sku,exactQuantity:v.amount,expectedQuantity:v.current,reason,notes},'stock-exact-'+v.sku);
  }else{
    await send('stock',{sku:v.sku,delta:v.delta,reason,notes},'stock-'+v.sku);
  }
}
function historyPage(){const entries=(S.remote.events||[]).filter(e=>S.filter==='all'||(S.filter==='medical'?isMedicalLedgerEvent(e):S.filter==='greenhouse'?isGreenhouseLedgerEvent(e):S.filter==='deleted'?e.action==='deleted':e.kind===S.filter&&e.action!=='deleted'));const legacy=S.remote.legacy||[];APP.innerHTML=page('Report history','View your reports and delete test orders. Removed entries no longer affect stock or the joint bank.','REPORTS / AUDIT TRAIL')+offline()+`<section class="card card-pad"><div class="history-tools"><h3 class="panel-title">Latest reports</h3><div class="form-actions"><select class="form-select" id="history-filter"><option value="all">All records</option>${['production','supplies','molly_buy','d_collection','withdrawal','payment','bank','stock','medical','greenhouse','deleted'].map(k=>`<option value="${k}" ${S.filter===k?'selected':''}>${k.replace('_',' ')}</option>`).join('')}</select><button class="button button-quiet" type="button" id="history-refresh">↻ Refresh</button></div></div>${note("Remove test orders safely.","Use Delete beside a report to remove it from the live ledger. Linked payment confirmations are removed with the original report, and bank/stock totals recalculate. A short Discord deletion receipt and an audit record remain.")}<div class="history-table-wrap"><table class="history-table"><thead><tr><th>DATE</th><th>EVENT</th><th>NAME • PERSON</th><th>QTY</th><th>VALUE</th><th>BANK</th><th>STATUS</th><th>REPORT ID</th></tr></thead><tbody>${entries.length?entries.map(e=>`<tr><td><small>${date(e.createdAt)}</small></td><td><strong>${esc(jobName(e))}</strong></td><td>${rpName(receiptPerson(e))}<small class="bank-reporter">Reported by ${rpName(e.actor)}</small></td><td>${e.kind==='supplies'&&isMedicalLedgerEvent(e)?fmt((e.details?.items||[]).reduce((n,item)=>n+(Number(item.quantity)||0),0)):fmt(e.quantity||0)}</td><td>${cash(e.amountCents||0)}</td><td class="${e.bankDeltaCents>=0?'positive':'negative'}">${e.bankDeltaCents?signed(e.bankDeltaCents):'—'}</td><td>${isPaymentReceipt(e)?receiptStatus(e):e.kind==='payment'?bankStatus(e):statusPill(e.paymentStatus)}</td><td><button type="button" class="small-link" data-copy="${esc(e.id)}">${esc(e.id)} ⧉</button>${e.action==="deleted"?"":(['weekly_paid','weekly_plan','weekly_skip','weekly_restore','container','heist_cash','heist_reverse','run_cash'].includes(e.action)?'':`<button type="button" class="small-link delete-link" data-delete-id="${esc(e.id)}" aria-label="Delete report ${esc(e.id)}">Delete</button>`)}</td></tr>`).join(''):'<tr><td colspan="8" class="empty">No records match your filter.</td></tr>'}</tbody></table></div></section>
<section class="card card-pad" style="margin-top:19px"><h3 class="panel-title">Earlier reports — before bank update</h3><p class="panel-desc">Earlier reports remain saved and included in finished stock. They do not change the new bank opening balance.</p><div class="report-list">${legacy.length?legacy.slice(0,30).map(e=>`<div class="report-row"><div><strong>${esc(e.product)} ${esc(e.type)}</strong><small>${rpName(e.actor)} · ${fmt(e.quantity)} units · ${date(e.created_at)}</small></div><span class="mono">${esc(e.id)} <button type="button" class="small-link delete-link" data-delete-id="${esc(e.id)}" aria-label="Delete earlier report ${esc(e.id)}">Delete</button></span></div>`).join(''):'<div class="empty">No earlier reports found.</div>'}</div></section>`;$('history-filter').addEventListener('change',e=>{S.filter=e.target.value;historyPage();});$('history-refresh').addEventListener('click',async()=>{try{await refresh(true);notify('Report history updated.','success');}catch(e){notify(e.message,'error');}});}
async function deleteReport(reportId){
  if(S.busy)return;
  if(!S.connected){notify('Cloudflare must be updated to support deleting reports.','error');return;}
  const reportingName=actor();if(!reportingName)return;
  const e=(S.remote.events||[]).find(x=>x.id===reportId)||(S.remote.legacy||[]).find(x=>x.id===reportId);
  if(!e){notify('Report not found in history. Refresh first.','error');return;}
  if(e.action==='deleted'){notify('Deletion audit entries cannot be removed.','error');return;}
  const payment=e.kind==='payment'||e.type==='payment';
  const original=payment&&e.relatedId||payment&&e.related_id||reportId;
  const reason=prompt('Reason for deleting '+reportId+'? (This is logged in Discord)','Test order');
  if(reason===null)return;
  if(!reason.trim()){notify('Enter a reason for deleting the report.','error');return;}
  const message='Permanently REMOVE '+(payment?'this payment AND its original report':'this report')+'?\\n\\n'+
    'Original reference: '+original+'\\n'+
    'Stock and bank figures will be recalculated. Any linked confirmations will also be removed.\\n'+
    'Discord will receive a deletion audit.\\n\\nType DELETE to confirm:';
  if(prompt(message)!=='DELETE'){notify('Delete cancelled. Nothing was changed.');return;}
  await send('delete',{reportId,reason:reason.trim(),confirm:'DELETE'},'delete-'+original);
}
async function api(path,opt={}){if(!worker)throw Error('Cloudflare Worker URL missing from config.js');const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);try{const r=await fetch(worker+'/api/v2/'+path,{...opt,cache:'no-store',headers:{'Content-Type':'application/json',...(opt.headers||{})},signal:controller.signal});let d={};try{d=await r.json();}catch{}if(!r.ok||d.ok!==true)throw Error(d.error||`Cloudflare returned ${r.status}`);if(opt.method==='POST'){try{const {paymentStatus,status,action}=JSON.parse(opt.body||'{}');window.MidnightEstate?.receipt(path,d,{paymentStatus,status,action});}catch{}}if(d.discordPosted===false&&!d.alreadyProcessed)setTimeout(()=>notify('Saved in the books. Discord delivery failed.','error'),450);return d;}catch(e){if(e.name==='AbortError')throw Error('Request timed out; check history before retrying');throw e;}finally{clearTimeout(timer);}}
async function send(path,payload,key){if(S.busy)return;if(!S.connected){notify('The updated Cloudflare Worker and D1 schema must be installed before posting.','error');return;}const username=actor();if(!username)return;S.busy=true;const buttons=[...APP.querySelectorAll('button')].filter(x=>!x.disabled);buttons.forEach(x=>x.disabled=true);try{const result=await api(path,{method:'POST',body:JSON.stringify({...payload,actor:username,id:refFor(key,path==='payment'?'PC':'MO')})});refDone(key);if(result.unchanged){notify(path==='stock-set'?'Stock already matches that exact quantity. No correction was needed.':path==='coke-confirm'?'These bags were already counted. No duplicate stock added.':'ALREADY MARKED '+(result.paymentStatus||'paid').toUpperCase()+' — bank balance was not changed.','success');}else notify(result.discordPosted?(path==='discord-overview'?'Full stock and money overview posted to Discord ✓':path==='delete'?'Report deleted and Discord notified ✓':path==='payment'?'Payment status saved • bank updated exactly once ✓':'Saved and posted to Discord! ✓'):(path==='discord-overview'?'Discord overview could not be posted; check the webhook. The bank and stock are unchanged.':path==='delete'?'Report deleted, but Discord delivery failed. Check webhook.':'Recorded in bank/stock database, but Discord delivery failed. Check webhook. '),result.discordPosted?'success':'error');try{await refresh(!(path==='stock-set'&&['greenhouse','medical'].includes(S.view)));}catch(error){notify('Stock/payment saved, but the page could not refresh: '+error.message+'. Refresh before making another correction.','error');}return result;}catch(e){notify('Report not confirmed: '+e.message+' — check history before retrying.','error');}finally{S.busy=false;buttons.forEach(b=>b.disabled=false);}}
const SITE_RELEASE='2027.01.02.1';
function showRelease(state){
  const box=$('release-status');
  if(!box)return;
  const build=state?.workerBuild;
  const match=build===SITE_RELEASE;
  const label=!state?'Worker unavailable':match?'Versions match':build?'Versions differ':'Worker version unverified';
  box.style.color=match?'#91e3bf':'#f3ca87';
  box.textContent='Site '+SITE_RELEASE+' · Worker '+(build||'—')+' · '+label;
}
async function loadState(){
  // Share a pending state request so overlapping UI refreshes do not cause
  // two expensive D1 reads.
  if(stateRequest)return stateRequest;
  const request=api('state').catch(error=>{showRelease(null);throw error;}).then(r=>{
    S.remote=r;showRelease(r);window.dispatchEvent(new Event("mo-members"));try{window.MidnightEstate?.ledger();}catch{}
    lastStateRefresh=Date.now();
    return r;
  });
  stateRequest=request;
  try{return await request;}
  finally{if(stateRequest===request)stateRequest=null;}
}
async function refresh(redraw=false){
  if(!S.connected)return;
  await loadState();
  if(redraw){open(S.view,false);return;}
  if(['dashboard','activity','names'].includes(S.view)){open(S.view,false);return;}
   if(S.view==='dossiers'){return;} // Do not destroy an open dossier editor on automatic polling.
  if(['handoff','container','housing','holders'].includes(S.view))return;
  if(S.view==='armoury'){window.MIDNIGHT_IRON_ARMOURY?.syncGear?.();return;}
  if(S.view==='stock'){syncStockLive();return;}
  if(S.view==='medical'){syncMedicalLive();return;}
  if(S.view==='greenhouse'){syncGreenhouseLive();return;}
  if(S.view==='logistics'){
    if(logisticsMode!=='edit')void logisticsFetchJobs();
    return;
  }
  if(S.view==='david'){window.MIDNIGHT_DAVID_INTEL?.refresh?.(S.connected);return;}
  if(S.view==='coke'){const focused=document.activeElement;const editing=APP.contains(focused)&&['INPUT','TEXTAREA','SELECT'].includes(focused?.tagName);if(!editing)open('coke',false);return;}
  const focused=document.activeElement;
  const editing=APP.contains(focused)&&['INPUT','TEXTAREA','SELECT'].includes(focused?.tagName);
  if(S.view==='payment'){
    if(editing){payPreview();return;}
    const ref=$('pay-ref')?.value||'',noteValue=$('pay-notes')?.value||'';
    const choice=APP.querySelector('[name="pay-status"]:checked')?.value||'unpaid';
    paymentPage();$('pay-ref').value=ref;$('pay-notes').value=noteValue;
    const radio=APP.querySelector('[name="pay-status"][value="'+choice+'"]');if(radio)radio.checked=true;
    payPreview();return;
  }
  if(S.view==='bank'){
    if(editing){const current=$('bank-current');if(current)current.textContent=curBalance();updateBankPreview();return;}
    const oldValues={amount:$('bank-amount')?.value||'',reason:$('bank-reason')?.value||'',notes:$('bank-notes')?.value||'',action:$('bank-action')?.value||'deposit'};
    bankPage();
    $('bank-amount').value=oldValues.amount;$('bank-reason').value=oldValues.reason;$('bank-notes').value=oldValues.notes;$('bank-action').value=oldValues.action;
    updateBankPreview();
  }
}
async function connect(){if(!worker){showRelease(null);STATUS.classList.add('is-offline');STATUS.querySelector('span:last-child').textContent='WORKER URL NEEDED';return;}try{const r=await loadState();S.connected=r.version>=7;STATUS.classList.toggle('is-online',S.connected);STATUS.classList.toggle('is-offline',!S.connected);STATUS.querySelector('span:last-child').textContent=S.connected?'LIVE LEDGER CONNECTED':'SETUP INCOMPLETE';}catch(e){showRelease(null);console.warn('Midnight Order V7 not connected',e);S.connected=false;STATUS.classList.add('is-offline');STATUS.querySelector('span:last-child').textContent='CLOUDFLARE UPDATE NEEDED';}}
function init(){NAME.value=S.name;NAME.addEventListener('input',e=>{S.name=e.target.value.slice(0,50);persist();APP.querySelectorAll('.form-hint strong').forEach(el=>{if(el.textContent===S.name)return;});});document.querySelectorAll('.nav-item[data-view]').forEach(b=>b.addEventListener('click',()=>open(b.dataset.view)));APP.addEventListener('click',async e=>{const overview=e.target.closest('[data-discord-overview]');if(overview){await sendDiscordOverview();return;}const unlink=e.target.closest('[data-alias-remove]');if(unlink){await removeMemberAlias(unlink.dataset.aliasRemove);return;}const del=e.target.closest('[data-delete-id]');if(del){await deleteReport(del.dataset.deleteId);return;}const go=e.target.closest('[data-go]');if(go){if(go.dataset.go==='activity')S.filter=go.dataset.medicalHistory==='true'?'medical':go.dataset.greenhouseHistory==='true'?'greenhouse':'all';open(go.dataset.go);return;}const copy=e.target.closest('[data-copy]');if(copy){try{await navigator.clipboard.writeText(copy.dataset.copy);notify('Report reference copied.','success');}catch{notify('Unable to copy reference.','error');}}});$('menu-toggle').addEventListener('click',()=>{const x=$('sidebar').classList.toggle('open');$('mobile-shade').hidden=!x;$('menu-toggle').setAttribute('aria-expanded',String(x));});$('mobile-shade').addEventListener('click',closeMenu);open('dashboard');void(async()=>{await connect();open(S.view,false);})();$('refresh-now').addEventListener('click',async()=>{
  if(S.busy)return;
  const btn=$('refresh-now');
  btn.disabled=true;
  try{
    if(!S.connected){await connect();open(S.view,false);}
    else await refresh(true);
    if(S.connected)notify('Latest stock and bank figures loaded.','success');
  }catch(e){notify('Could not refresh Cloudflare: '+e.message,'error');}
  finally{btn.disabled=false;}
});
setInterval(()=>{
  if(S.connected&&!S.busy&&document.visibilityState==='visible'&&
     Date.now()-lastStateRefresh>=LIVE_REFRESH_MS)refresh().catch(()=>{});
},LIVE_REFRESH_MS);
window.addEventListener('focus',()=>{
  if(S.connected&&!S.busy&&document.visibilityState==='visible'&&
     Date.now()-lastStateRefresh>=LIVE_REFRESH_MS)refresh().catch(()=>{});
});}
init();
