(()=>{"use strict";
const TYPES=[
 ["fleeca","The Fleeca Job"],["prison_break","The Prison Break"],
 ["humane_labs","The Humane Labs Raid"],["series_a","Series A Funding"],
 ["pacific_standard","The Pacific Standard Job"],["doomsday","The Doomsday Heist"],
 ["diamond_casino","The Diamond Casino Heist"],["cayo_perico","The Cayo Perico Heist"],
 ["union_depository","The Union Depository"],["auto_shop","Auto Shop Contract"],
 ["salvage_yard","Salvage Yard Robbery"],["custom","Custom Heist"]
];
const H={api:null,actor:null,notify:null,esc:null,makeRef:null,connected:false,
  rows:[],selected:"",draft:null,busy:false,error:"",loaded:false,ready:false};
const $=id=>document.getElementById(id),root=()=>document.getElementById('megan-heists-root');
const safe=x=>H.esc(String(x??""));
const money=c=>'$'+(c/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const formatDate=s=>s?new Date(s).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric'}):'–';
const defaultTitle=k=>TYPES.find(x=>x[0]===k)?.[1]||'';
const value=sel=>root()?.querySelector(sel)?.value?.trim()||'';
function payouts(cents,crew){
  const list=crew.map((p,index)=>({name:p.name,percent:p.percent,
    amountCents:Math.floor(cents*p.percent/100),fraction:cents*p.percent%100,index}));
  let leftover=cents-list.reduce((a,p)=>a+p.amountCents,0);
  const order=[...list].sort((a,b)=>b.fraction-a.fraction||a.index-b.index);
  for(let i=0;i<leftover;i++)order[i].amountCents++;
  return list;
}
function blank(){return {id:"",revision:0,heistType:"cayo_perico",title:"The Cayo Perico Heist",
   notes:"",status:"planning",incomeCents:0,deliriumAmount:0,
   familyCashPercent:20,familyDeliriumPercent:20,legacyAllocation:false,participants:[]};}
function useJob(d,job){
 d.jobId=job?.id||'';
 if(job&&!d.id&&(!d.title||d.title===defaultTitle(d.heistType))){
   d.title=job.title;d.heistType='custom';
 }
}
function jobFields(d,sealed){
 if(!H.jobs)return '<small>Update the Worker to link Glitch’s jobs.</small>';
 const job=H.jobs.find(j=>j.id===d.jobId);
 return '<label class="mh-field">GLITCH’S JOB<select class="mh-input" id="mh-job">'+
  '<option value="">No linked job</option>'+
  (d.jobId&&!job?'<option selected value="'+safe(d.jobId)+'">Unavailable job · '+safe(d.jobId)+'</option>':'')+
  H.jobs.map(j=>'<option value="'+safe(j.id)+'" '+(j.id===d.jobId?'selected':'')+'>'+safe(j.title)+' · '+safe(j.status)+' · '+safe(j.id)+'</option>').join('')+
  '</select></label><div id="mh-brief"></div><div class="mh-bottom-actions">'+
  '<button type="button" class="mh-btn secondary" id="mh-open-job">View Glitch’s jobs ↗</button>'+
  (sealed?'<button type="button" class="mh-btn" id="mh-link">Save job link</button>':'')+'</div>';
}
function showBrief(){
 if(!$('mh-brief'))return;
 const job=H.jobs.find(j=>j.id===value('#mh-job'));
 $('mh-brief').textContent=job?[job.objective,job.crew?'Assigned crew · '+job.crew:''].filter(Boolean).join(' · '):'';
 $('mh-open-job').textContent=job?'Open job dossier ↗':'View Glitch’s jobs ↗';
}
async function saveLink(){
 const d=H.draft,actor=H.actor();
 if(!actor||H.busy||d?.status!=='completed')return;
 H.busy=true;
 try{
  const r=await H.api('megan-heist-save',{method:'POST',body:JSON.stringify({action:'link-job',actor,id:d.id,revision:d.revision,jobId:value('#mh-job')})});
  H.rows=H.rows.map(x=>x.id===d.id?r.record:x);H.draft=structuredClone(r.record);
  H.notify('Job link saved. Payouts unchanged.','success');
 }catch(e){H.notify(e.message,'error');}
 finally{H.busy=false;if(root())render();}
}
async function load(){
  const generation=H.generation;
  if(!H.connected){H.error='Connect the updated Cloudflare Worker to save or view shared heists.';render();return;}
  try{
    const r=await H.api('megan-heists');
    if(generation!==H.generation||!root())return;
    H.jobs=r.jobs||null;H.familyBank=r.familyBank===true;
    H.canVoid=!!r.canVoidHeist;H.rows=Array.isArray(r.heists)?r.heists:[];H.loaded=true;H.error='';
    if(H.draft?.status==='completed'&&!H.rows.some(r=>r.id===H.draft.id)){
      H.selected='';H.draft=blank();
    }
    if(H.target){
      const report=H.rows.find(x=>x.id===H.target.id),job=H.jobs?.find(j=>j.id===H.target.jobId);
      if(report){H.selected=report.id;H.draft=structuredClone(report);}
      else if(job){H.selected='';H.draft=blank();useJob(H.draft,job);}
      else H.error='This file is unavailable. Sync Glitch’s jobs and check the Worker version.';
      H.target=null;
    }else if(H.draft?.status==='completed'){
      H.draft=structuredClone(H.rows.find(x=>x.id===H.draft.id)||blank());
    }
    // Old heist Workers silently discard unknown Delirium cuts and income.
    // Validate IronCloud support before making the form writable.
    try{
      const iron=await H.api('ironcloud');
      H.ready=typeof iron.balance==='number'&&r.familyCutRulesVersion==='family-20-v1';
      if(!H.ready)H.error='Delirium backend missing. Deploy the updated Cloudflare Worker before editing heists.';
    }catch(error){
      H.ready=false;
      H.error='Heist files are read-only until the new IronCloud Worker is deployed: '+error.message;
    }
  }catch(e){H.error='The heist archive needs the updated Cloudflare Worker. '+e.message;}
  if(root()&&generation===H.generation)render();
}
function mount(opts){H.generation=(H.generation||0)+1;Object.assign(H,opts);H.ready=false;if(!H.draft)H.draft=blank();render();void load();}
function render(){
  const app=$('app');if(!app)return;
  app.innerHTML='<div id="megan-heists-root" class="mh-shell">'+
    '<header class="mh-hero"><div class="mh-hero-copy"><span class="mh-overline">MIDNIGHT ORDER • MEGAN DEXTER / THE GLITCH</span>'+
    '<h1>THE <em>HEIST</em> LEDGER</h1>'+
    '<p>I put 20% of cash and Delirium aside for the family. Split the rest between the crew. Came back empty? I still want it in the book. — Megan</p>'+
    '<div class="mh-rules"><span>✦ FAMILY SHARE • DEFAULT 20%</span><span>✦ CASH & DELIRIUM SPLITS</span><span>✦ ZERO-TAKE HEISTS ALLOWED</span></div></div>'+
    '<div class="mh-seal" aria-hidden="true"><span>MO</span><small>THE GLITCH</small></div></header>'+
    (H.error?'<div class="mh-warning">'+safe(H.error)+'</div>':'')+
    '<div class="mh-toolbar"><div><b>THE QUARTERMASTER’S FILES</b><small>Saved plans and completed payouts stay in the family archive.</small></div>'+
    '<div class="mh-toolbar-actions"><button type="button" class="mh-btn secondary" id="mh-sync">↻ Refresh</button>'+
    '<button type="button" class="mh-btn" id="mh-new">＋ Start a heist</button></div></div>'+
    '<div class="mh-layout"><aside class="mh-index"><div class="mh-index-head">HEIST FILES <span>'+H.rows.length+'</span></div>'+
      (H.rows.length?H.rows.map(r=>'<button type="button" class="mh-file-choice'+(H.selected===r.id?' active':'')+
        '" data-mh-select="'+safe(r.id)+'"><span class="mh-file-symbol">◆</span><span><b>'+safe(r.title)+
        '</b><small>'+safe(r.status==='completed'?'COMPLETED • '+money(r.incomeCents):'CREW ASSEMBLING • PLANNING')+
        '</small></span></button>').join(''):
        '<p class="mh-blank">No heists recorded yet. Create the first plan.</p>')+'</aside>'+
    '<main id="mh-editor" class="mh-editor"></main></div>'+
    '<p class="mh-disclaimer">Only the Family’s Delirium allocation credits Rick’s IronCloud once; individual crew Delirium stays outside the family vault. New completions deposit the family cash cut once. Crew cash stays outside the bank. Previous reports are unchanged.</p>'+
    '</div>';
  root().addEventListener('click',onClick);
  renderEditor();
}
function renderEditor(){
 const pane=$('mh-editor');if(!pane)return;
 const d=H.draft||blank(),sealed=d.status==='completed',
   names=d.participants||[],cutTotal=names.reduce((n,p)=>n+Number(p.percent||0),0),
   dTotal=names.reduce((n,p)=>n+Number(p.deliriumPercent??p.percent??0),0),
   familyCash=Number(d.familyCashPercent??20),familyD=Number(d.familyDeliriumPercent??20),
   familyCashPayout=Number(d.familyCashCents||0),
   familyDPayout=Number(d.familyDeliriumAmount||0);
 const opt=TYPES.map(([key,title])=>'<option value="'+key+'"'+(d.heistType===key?' selected':'')+'>'+title+'</option>').join('');
 const readOnly=sealed?' disabled':'';
 pane.innerHTML='<section class="mh-paper"><header class="mh-file-title"><span>CLASSIFIED / '+
   (sealed?'FINAL PAYOUT':'THE PLAN')+'</span><h2>'+safe(d.title||'New Heist')+'</h2>'+
   (sealed?'<span class="mh-sealed">✓ SEALED</span>':'<span class="mh-planning">IN PREPARATION</span>')+'</header>'+
   jobFields(d,sealed)+
   '<div class="mh-fields"><label>SELECT A HEIST<select class="mh-input" id="mh-type"'+readOnly+'>'+opt+'</select></label>'+
   '<label>OPERATION NAME<input class="mh-input" id="mh-title" maxlength="100" value="'+safe(d.title)+'"'+readOnly+'></label></div>'+
   '<label class="mh-field">PLANNING / FINAL NOTES<textarea id="mh-notes" maxlength="1500" rows="2"'+readOnly+
   ' placeholder="Approach, timing, roles, or outcome...">'+safe(d.notes||'')+'</textarea></label>'+
   '<section class="mh-family-share"><div class="mh-family-heading"><span class="mh-family-emblem">MO</span><div><strong>THE FAMILY • HOUSE CUT</strong>'+
      '<p>Automatically starts at 20% for each currency. The crew divides the remainder.</p></div></div>'+
      '<div class="mh-family-controls">'+
        '<div class="mh-cut-line"><small>＄ FAMILY CASH CUT</small><div class="mh-cut-control"><input type="range" id="mh-family-cash-slider" min="0" max="100" step="1" value="'+familyCash+'"'+readOnly+'>'+
        '<div class="mh-percent-field"><input type="number" id="mh-family-cash" min="0" max="100" step="1" value="'+familyCash+'"'+readOnly+' aria-label="Family cash percentage"><span>%</span></div></div></div>'+
        '<div class="mh-cut-line"><small>◈ FAMILY DELIRIUM CUT</small><div class="mh-cut-control"><input type="range" id="mh-family-d-slider" min="0" max="100" step="1" value="'+familyD+'"'+readOnly+'>'+
        '<div class="mh-percent-field"><input type="number" id="mh-family-d" min="0" max="100" step="1" value="'+familyD+'"'+readOnly+' aria-label="Family Delirium percentage"><span>%</span></div></div></div>'+
      '</div>'+
      (sealed?'<div class="mh-family-result"><span>FAMILY CASH: '+money(familyCashPayout)+'</span><span>BANK CREDIT: '+money(d.creditedCashCents||0)+'</span><span>FAMILY DELIRIUM: ◈ '+familyDPayout.toLocaleString()+' D</span></div>':'')+
      '</section>'+
   '<div class="mh-crew-heading"><div><h3>THE CREW</h3><p>Allocate the remaining '+(100-familyCash)+'% cash and '+(100-familyD)+'% D among named crew. Both columns including the family must equal 100%.</p></div>'+
   (!sealed?'<button type="button" class="mh-btn secondary" id="mh-add-person">＋ Add name</button>':'')+'</div>'+
   '<div class="mh-crew-table" id="mh-crew">'+
   (names.length?names.map((p,i)=>'<div class="mh-crew-row" data-mh-row="'+i+'">'+
     '<div class="mh-crew-identity"><span class="mh-number">'+String(i+1).padStart(2,'0')+'</span>'+
       '<input class="mh-input mh-crew-name" aria-label="Crew member name" maxlength="70" placeholder="Crew name" value="'+safe(p.name||'')+'"'+readOnly+'></div>'+
     '<div class="mh-dual-cut">'+
       '<div class="mh-cut-line"><small>$ DOLLAR CUT</small><div class="mh-cut-control"><input type="range" class="mh-cut-slider" min="0" max="100" step="1" value="'+p.percent+'"'+readOnly+' aria-label="Dollar cut percent">'+
         '<div class="mh-percent-field"><input class="mh-cut-input" type="number" min="0" max="100" step="1" value="'+p.percent+'"'+readOnly+' aria-label="Dollar percentage"><span>%</span></div></div></div>'+
       '<div class="mh-cut-line"><small>◈ DELIRIUM CUT</small><div class="mh-cut-control"><input type="range" class="mh-d-cut-slider" min="0" max="100" step="1" value="'+(p.deliriumPercent??p.percent)+'"'+readOnly+' aria-label="Delirium cut percent">'+
         '<div class="mh-percent-field"><input class="mh-d-cut-input" type="number" min="0" max="100" step="1" value="'+(p.deliriumPercent??p.percent)+'"'+readOnly+' aria-label="Delirium percentage"><span>%</span></div></div></div>'+
       '</div>'+
     (sealed?'<div class="mh-sealed-payout"><strong>'+money(d.payouts?.[i]?.amountCents||0)+'</strong><b>◈ '+Number(d.deliriumPayouts?.[i]?.amount||0).toLocaleString()+' D</b></div>':
       '<button type="button" class="mh-remove" data-mh-remove="'+i+'" aria-label="Remove crew member">✕</button>')+
     '</div>').join(''):'<div class="mh-blank">Start by adding a crew member and assigning their share.</div>')+'</div>'+
   '<div class="mh-cut-footer"><span>FAMILY + CREW CASH ALLOCATION</span>'+
     '<strong id="mh-cut-total" class="'+(cutTotal+familyCash===100?'mh-exact':'mh-warning-text')+'">'+(cutTotal+familyCash)+'% / 100%</strong></div>'+
   '<div class="mh-cut-footer mh-d-total"><span>◈ FAMILY + CREW DELIRIUM ALLOCATION</span>'+
     '<strong id="mh-d-cut-total" class="'+(dTotal+familyD===100?'mh-exact':'mh-warning-text')+'">'+(dTotal+familyD)+'% / 100%</strong></div>'+
   (sealed?'<div class="mh-result"><span>FINAL OPERATION TAKE</span><strong>'+money(d.incomeCents)+'</strong>'+
      '<div class="mh-d-take">◈ '+Number(d.deliriumAmount||0).toLocaleString()+' D EARNED IN TOTAL</div>'+
      '<div class="mh-d-take">◈ '+Number(d.creditedToIronCloud||0).toLocaleString()+' D CREDITED TO IRONCLOUD'+(d.legacyAllocation?' (LEGACY WHOLE-TAKE CREDIT)':' • FAMILY SHARE ONLY')+'</div>'+
      (d.legacyAllocation?'<p class="mh-legacy-note">Historic sealed heist: created before the family-cut rule. Its original crew cuts and IronCloud credit are preserved rather than silently changed.</p>':'')+
      '<p>Payouts are calculated exactly; use Remove &amp; relist to correct a completed split.</p></div>':
      '<section class="mh-finalize"><div><strong>MARK HEIST COMPLETE</strong><p>Enter the totals actually earned (both may be zero). Only the family’s share of D enters IronCloud; crew allocations are separate.</p></div>'+
      '<label>FINAL INCOME ($)<input id="mh-income" class="mh-input" type="number" min="0" max="1000000000" step="0.01" placeholder="0.00" value="'+(d.incomeCents?d.incomeCents/100:'')+'"></label>'+
      '<label>WHO HOLDS THE FAMILY D?<input class="mh-input" list="known-members" id="mh-holder" maxlength="50" placeholder="Defaults to the signer" value="'+safe(d.holder||'')+'"></label>'+
      '<label>DELIRIUM EARNED (D)<input id="mh-d-income" class="mh-input" type="number" min="0" max="100000000" step="1" placeholder="0" value="'+(d.deliriumAmount||'')+'"></label>'+
      '<div id="mh-live-preview" class="mh-live-preview">Allocate 100% including the family to see the projected cash split.</div>'+
      '<div id="mh-d-live-preview" class="mh-live-preview mh-d-preview">Allocate 100% including the family to see the projected Delirium split.</div></section>')+
   '<div class="mh-bottom-actions">'+(sealed?'<button type="button" class="mh-btn secondary" id="mh-new-footer">＋ Next heist</button>'+
     (H.canVoid&&H.ready?'<button type="button" class="mh-btn" id="mh-relist">Remove &amp; relist</button><button type="button" class="mh-btn danger" id="mh-void">Remove only</button>':'<small>Update the Worker to remove completed reports.</small>'):
     '<button type="button" class="mh-btn secondary" id="mh-save-plan">◈ Save plan</button>'+
     '<button type="button" class="mh-btn" id="mh-complete">✓ Complete & split</button>'+
     (d.id?'<button type="button" class="mh-btn danger" id="mh-delete">Delete plan</button>':''))+
   '</div><p class="mh-footnote">'+(sealed?'Completed '+formatDate(d.completedAt)+' • Recorded by '+safe(d.updatedBy):
     'I keep the name of whoever last touched the plan.')+'</p></section>';
 showBrief();
 pane.oninput=onInput;
 pane.onchange=onInput;
 refreshCuts();
}
function readForm(){
 const d=H.draft;if(!d||d.status==='completed')return;
 if($('mh-job'))d.jobId=value('#mh-job');
 d.heistType=value('#mh-type')||'custom';d.title=value('#mh-title');
 d.notes=value('#mh-notes');
 d.familyCashPercent=Number(value('#mh-family-cash'));
 d.familyDeliriumPercent=Number(value('#mh-family-d'));
 d.participants=[...root().querySelectorAll('[data-mh-row]')].map(el=>({
   name:el.querySelector('.mh-crew-name').value.trim(),
   percent:Number(el.querySelector('.mh-cut-input').value),
   deliriumPercent:Number(el.querySelector('.mh-d-cut-input').value)
 }));
 const raw=value('#mh-income');
 d.incomeCents=raw&&Number.isFinite(Number(raw))?Math.round(Number(raw)*100):0;
 d.holder=value('#mh-holder');
 const dRaw=value('#mh-d-income');
 d.deliriumAmount=dRaw&&Number.isFinite(Number(dRaw))?Number(dRaw):0;
}
function refreshCuts(){
 const d=H.draft;if(!d||!root())return;
 const crew=d.participants||[],
   cashTotal=crew.reduce((a,p)=>a+(p.percent||0),0)+(d.familyCashPercent??20),
   deliriumTotal=crew.reduce((a,p)=>a+(p.deliriumPercent??p.percent??0),0)+(d.familyDeliriumPercent??20);
 const cash=$('mh-cut-total'),delirium=$('mh-d-cut-total');
 for(const [el,total] of [[cash,cashTotal],[delirium,deliriumTotal]]){
   if(!el)continue;
   el.textContent=total+'% / 100%';
   el.classList.toggle('mh-exact',total===100);
   el.classList.toggle('mh-warning-text',total!==100);
 }
 const cashPreview=$('mh-live-preview'),dPreview=$('mh-d-live-preview');
 if(cashPreview){
   const p=payouts(d.incomeCents||0,[
      {name:'THE FAMILY',percent:d.familyCashPercent??20},...crew
   ]);
   cashPreview.innerHTML=cashTotal!==100?'<b class="mh-warning-text">Family + crew cash cuts must equal 100%.</b>':
     '<div class="mh-preview-list">'+p.map((x,i)=>
       '<div'+(i===0?' class="mh-family-preview"':'')+'><span>'+safe(x.name||'Unnamed')+
       ' · '+x.percent+'%</span><strong>'+money(x.amountCents)+'</strong></div>').join('')+'</div>';
 }
 if(dPreview){
   const p=payouts(d.deliriumAmount||0,[
      {name:'THE FAMILY',percent:d.familyDeliriumPercent??20},
      ...crew.map(x=>({name:x.name,percent:x.deliriumPercent??x.percent}))
   ]);
   dPreview.innerHTML=deliriumTotal!==100?
    '<b class="mh-warning-text">Family + crew Delirium cuts must equal 100%.</b>':
    '<div class="mh-preview-list">'+p.map((x,i)=>
       '<div'+(i===0?' class="mh-family-preview"':'')+'><span>'+safe(x.name||'Unnamed')+
       ' · '+x.percent+'% D</span><strong>◈ '+x.amountCents.toLocaleString()+' D</strong></div>').join('')+'</div>'+
    '<small>Only the family’s ◈ '+(p[0]?.amountCents||0).toLocaleString()+' D enters IronCloud.</small>';
 }
}
function onInput(e){
 if(e.target.id==='mh-job'){
   showBrief();
   if(H.draft.status!=='completed'){
    readForm();useJob(H.draft,H.jobs.find(j=>j.id===value('#mh-job')));
    $('mh-title').value=H.draft.title;$('mh-type').value=H.draft.heistType;
   }
   return;
 }
 if(!H.draft||H.draft.status==='completed')return;
 const familyField=e.target.matches('#mh-family-cash,#mh-family-cash-slider,#mh-family-d,#mh-family-d-slider');
 if(familyField){
   const isD=e.target.id.includes('-d');
   const prefix=isD?'mh-family-d':'mh-family-cash';
   const n=Math.max(0,Math.min(100,Math.round(Number(e.target.value)||0)));
   $(prefix).value=n;$(prefix+'-slider').value=n;
 }
 const row=e.target.closest('[data-mh-row]');
 if(row){
   const isUsd=e.target.matches('.mh-cut-slider,.mh-cut-input');
   const isD=e.target.matches('.mh-d-cut-slider,.mh-d-cut-input');
   if(isUsd||isD){
    const n=Math.max(0,Math.min(100,Math.round(Number(e.target.value)||0)));
    const prefix=isD?'mh-d-cut':'mh-cut';
    row.querySelector('.'+prefix+'-slider').value=n;
    row.querySelector('.'+prefix+'-input').value=n;
   }
 }
 if(e.target.id==='mh-type'&&value('#mh-title')===defaultTitle(H.draft.heistType))
   $('mh-title').value=defaultTitle(value('#mh-type'));
 readForm();refreshCuts();
}
async function save(status){
 if(H.busy||!H.draft||H.draft.status==='completed')return;
 readForm();const d=H.draft,crew=d.participants||[];
 if(!H.connected||!H.ready){
   H.notify('Deploy the new IronCloud Worker before saving Delirium heist splits; the old Worker would discard them.','error');return;
 }
 const author=H.actor();if(!author)return;
 if(!d.title){H.notify('Enter a heist name.','error');return;}
 if(!crew.length||crew.length>80||crew.some(p=>!p.name||!Number.isInteger(p.percent)||p.percent<0||p.percent>100)||
    new Set(crew.map(p=>p.name.toLowerCase())).size!==crew.length||
    !Number.isInteger(d.familyCashPercent)||d.familyCashPercent<0||d.familyCashPercent>100||
    crew.reduce((n,p)=>n+p.percent,0)+d.familyCashPercent!==100){
   H.notify('Family + all crew cash percentages must total exactly 100%.','error');return;
 }
 if(crew.some(p=>!Number.isInteger(p.deliriumPercent)||p.deliriumPercent<0||p.deliriumPercent>100)||
     !Number.isInteger(d.familyDeliriumPercent)||d.familyDeliriumPercent<0||d.familyDeliriumPercent>100||
     crew.reduce((n,p)=>n+p.deliriumPercent,0)+d.familyDeliriumPercent!==100){
   H.notify('Family + all crew Delirium percentages must total exactly 100%.','error');return;
 }
 if(!Number.isSafeInteger(d.deliriumAmount)||d.deliriumAmount<0||d.deliriumAmount>100000000){
   H.notify('Delirium must be a whole number between 0 and 100,000,000.','error');return;
 }
 if(status==='completed'&&(!Number.isSafeInteger(d.incomeCents)||d.incomeCents<0)){
   H.notify('Cash income must be $0 or a valid positive amount.','error');return;
 }
 if(status==='completed'&&!H.familyBank){H.notify('Update the Worker and refresh before completing a heist so the family cash is deposited.','error');return;}
 if(status==='completed'&&!confirm('SEAL THIS HEIST?\n\n'+d.title+'\nIncome: '+money(d.incomeCents)+
   '\n\n'+payouts(d.incomeCents,[{name:'THE FAMILY',percent:d.familyCashPercent},...crew]).map(p=>p.name+' • '+p.percent+'% • '+money(p.amountCents)).join('\n')+
   '\n\nDelirium to IronCloud (family only): '+payouts(d.deliriumAmount,[{name:'THE FAMILY',percent:d.familyDeliriumPercent},
     ...crew.map(p=>({name:p.name,percent:p.deliriumPercent}))])[0].amountCents.toLocaleString()+' D'+
   '\nThe family cash share goes into joint cash immediately. Do not deposit it again.'))return;
 H.busy=true;
 try{
   const response=await H.api('megan-heist-save',{method:'POST',
     body:JSON.stringify({id:d.id||(d.pendingId??=H.makeRef()),revision:d.revision||0,
       jobId:d.jobId,heistType:d.heistType,title:d.title,notes:d.notes,participants:crew,status,
       familyCashPercent:d.familyCashPercent,familyDeliriumPercent:d.familyDeliriumPercent,
       income:status==='completed'?d.incomeCents/100:0,
       deliriumAmount:status==='completed'?d.deliriumAmount:0,holder:d.holder||author,actor:author})});
   const r=response.record,i=H.rows.findIndex(x=>x.id===r.id);
   if(i<0)H.rows.unshift(r);else H.rows[i]=r;
   H.draft=structuredClone(r);H.selected=r.id;H.error='';
   if(response.bankDeltaCents)H.syncBank();
   H.notify(status==='completed'?'Heist completed. Joint cash credited '+money(r.creditedCashCents)+'.':'Heist plan saved to shared records.','success');
 }catch(e){H.notify('Could not save heist: '+e.message,'error');}
 finally{H.busy=false;render();}
}
async function deletePlan(){
 const d=H.draft;if(!d?.id||d.status==='completed'||!confirm('Delete this unfinished heist plan?'))return;
 const author=H.actor();if(!author)return;
 try{
   await H.api('megan-heist-delete',{method:'POST',body:JSON.stringify({id:d.id,revision:d.revision,actor:author})});
   H.rows=H.rows.filter(r=>r.id!==d.id);H.selected='';H.draft=blank();render();
   H.notify('Planning record deleted.','success');
 }catch(e){H.notify('Could not delete plan: '+e.message,'error');}
}
async function removeCompleted(relist){
 const d=H.draft;
 if(H.busy||!H.canVoid||!H.ready||d?.status!=='completed')return;
 const author=H.actor();if(!author)return;
 const action=relist?'Remove & relist':'Remove only';
 if(!confirm(action+' — '+d.title+'?\n\nThis voids the original split and reverses '+d.creditedToIronCloud+' D and '+money(d.creditedCashCents||0)+' of joint cash. Discord will receive a correction.\n\n'+
  (relist?'A saved plan will open with the same crew and cuts. Check the figures and holder before completing it again.':'No replacement will be created.')))return;
 H.busy=true;
 try{
  const r=await H.api('megan-heist-delete',{method:'POST',body:JSON.stringify({id:d.id,revision:d.revision,actor:author,mode:relist?'relist':'void',newId:relist?H.makeRef():undefined})});
  if(r.bankDeltaCents)H.syncBank();
  H.rows=H.rows.filter(x=>x.id!==d.id);
  if(r.record)H.rows.unshift(r.record);
  H.selected=r.record?.id||'';
  H.draft=r.record?{...structuredClone(r.record),incomeCents:d.incomeCents,deliriumAmount:d.deliriumAmount,holder:r.holder}:blank();
  H.error='';
  H.notify((relist?'Removed and relisted as a plan. Review the figures.':'Heist removed.')+(r.discordPosted?'':' Discord correction failed.'),r.discordPosted?'success':'error');
 }catch(e){H.notify('Could not remove heist. '+e.message,'error');}
 finally{H.busy=false;render();}
}
function onClick(e){
 if(H.busy)return;
 if(e.target.closest('#mh-open-job')){void H.showJob(value('#mh-job'));return;}
 if(e.target.closest('#mh-link')){void saveLink();return;}
 if(e.target.closest('#mh-relist,#mh-void')){void removeCompleted(!!e.target.closest('#mh-relist'));return;}
 const selected=e.target.closest('[data-mh-select]')?.dataset.mhSelect;
 if(selected){const hit=H.rows.find(x=>x.id===selected);if(hit){H.selected=selected;H.draft=structuredClone(hit);render();}return;}
 if(e.target.closest('#mh-sync')){void load();return;}
 if(e.target.closest('#mh-new,#mh-new-footer')){H.selected='';H.draft=blank();render();return;}
 if(e.target.closest('#mh-add-person')){
   readForm();if(H.draft.participants.length>=80){H.notify('The limit is 80 people per heist.','error');return;}
   H.draft.participants.push({name:'',percent:H.draft.participants.length?0:100-H.draft.familyCashPercent,
     deliriumPercent:H.draft.participants.length?0:100-H.draft.familyDeliriumPercent});renderEditor();
   root().querySelector('.mh-crew-row:last-of-type .mh-crew-name')?.focus();return;
 }
 const remove=e.target.closest('[data-mh-remove]');if(remove){
   readForm();H.draft.participants.splice(Number(remove.dataset.mhRemove),1);renderEditor();return;
 }
 if(e.target.closest('#mh-save-plan')){void save('planning');return;}
 if(e.target.closest('#mh-complete')){void save('completed');return;}
 if(e.target.closest('#mh-delete')){void deletePlan();}
}
window.MIDNIGHT_MEGAN_HEISTS=Object.freeze({mount});
})();