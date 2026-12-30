'use strict';
const fieldNames={handoff:'Gang hand-off',container:'Container runs',housing:'Housing expenses',holders:'D holders'};
function holderList(d){
 if(!Array.isArray(d.holders))return '';
 return '<div class="fl-holders">'+d.holders.map(h=>`<span>${esc(h.member)} <b>${fmt(h.amount)} D</b></span>`).join('')+
 (d.unassigned?'<span>Unassigned <b>'+fmt(d.unassigned)+' D</b></span>':'')+'</div>';
}
function holderOptions(d,min=1){
 return d.holders.filter(h=>h.amount>=min).map(h=>`<option value="${esc(h.member)}">${esc(h.member)} · ${fmt(h.amount)} D</option>`).join('');
}
function dueRows(weekly,office=false){
 return weekly.due.filter(x=>office||!x.paidBy).map(x=>`<div class="fl-row"><div><b>${esc(x.member)}</b> · ${cash(x.amount)}<small>Week of ${x.week} · ${x.paidBy?'Paid · '+esc(x.paidBy):'Unpaid'}</small></div>
 ${office&&!x.paidBy?'<button type="button" data-week-paid="'+esc(x.key)+'">Confirm received</button>':''}</div>`).join('');
}
async function fieldAlerts(box){
 try{
  const {weekly,records:pending}=await api('field-alerts');
  if(!box.isConnected)return;
  const unpaid=weekly.due.filter(x=>!x.paidBy);

  box.innerHTML=(unpaid.length?`<section class="fl-alert"><b>Weekly dues outstanding · ${cash(unpaid.reduce((s,x)=>s+x.amount,0))}</b>
  ${dueRows(weekly)}<button class="small-link" data-go="operations">Confirm in Tiff’s office ↗</button></section>`:'')+
  (pending.length?`<button class="fl-alert" data-go="container">Container reimbursements · ${fmt(pending.length*6000)} D due to ${pending.map(r=>esc(r.payee)).join(', ')} ↗</button>`:'');
  box.hidden=!box.innerHTML;
 }catch{box.textContent='Weekly dues and run alerts unavailable. Refresh to retry.';}
}
async function fieldPage(view){
 APP.innerHTML=page(fieldNames[view],'','THE MIDNIGHT ORDER / FAMILY LEDGER')+'<div class="fl" id="fl-root">Checking records…</div>';
 const root=$('fl-root');
 if(!S.connected||!S.remote.capabilities?.fieldReports){root.textContent='This section needs the new Cloudflare Worker. Existing records are unchanged.';return;}
 let data;
 try{data=await api('field');}catch(e){root.textContent=e.message;return;}
 if(!root.isConnected)return;
 const housing=view==='housing',move=view==='holders',run=view==='container';
 const rows=data.records.filter(r=>r.action===view);
 if(run)rows.sort((a,b)=>Number(!!a.reimbursement)-Number(!!b.reimbursement));
 const id=makeRef(),who=esc(NAME.value.trim());
 const person=(label,key,value=who)=>`<label>${label}<input required minlength="2" maxlength="50" list="known-members" name="${key}" value="${value}"></label>`;
 const from=move?`<label>From<select name="from" required><option value="">Select source</option>${data.unassigned>0?'<option value="__unassigned__">Unassigned · '+fmt(data.unassigned)+' D</option>':''}${holderOptions(data)}</select></label>`:'';
 const amount=`<label>${housing?'Amount spent ($)':move?'D transferred':'Completion fee ($)'}<input type="number" name="amount" required min="${move?1:housing?'0.01':0}" step="${move?1:'0.01'}" ${move||housing?'':'value="0"'}></label>`;
 root.innerHTML=`<div class="treasury-links">${Object.entries(fieldNames).map(([v,t])=>'<button type="button" data-go="'+v+'" '+(v===view?'aria-current="page"':'')+'>'+t+'</button>').join('')}</div>
 <div class="fl-layout"><section class="card card-pad"><h2 class="panel-title">${move?'Assign or transfer D':housing?'Record a housing payment':'File a completed run'}</h2>
 <p>${move?'Assign older D once, or move it between members. The total stays the same.':housing?'Record money already taken from joint cash. Saving deducts it immediately.':(run?'The runner spent 6,000 D personally. Confirm reimbursement below after a holder pays them. ':'')+'Cash fees appear in Payments until confirmed. Use 0 for no fee.'}</p>
 ${move?holderList(data):''}
 <form id="fl-entry">
 ${from}${move?person('Received by','to',''):person(housing?'Who took the cash?':run?'Runner to reimburse':'Member owed the fee','person')}
 ${amount}
 ${housing?'<label>Property<input name="property" maxlength="70" required></label><label>Expense<input name="reason" maxlength="150" required></label>':''}
 ${!housing&&!move?'<div id="fl-loot"></div><div class="fl-tools"><button type="button" data-add="gun">+ Gun</button><button type="button" data-add="item">+ Custom item</button></div><small id="fl-count">0 guns · 0 other items</small>':''}
 ${move?'':'<label>Notes (optional)<textarea name="notes" maxlength="300"></textarea></label>'}
 <button class="button">${move?'Record D handover':housing?'Confirm cash withdrawal':'Save report'}</button></form>
 </section><section class="card card-pad"><h2 class="panel-title">${move?'Current holders':housing?'Housing paid · '+cash(rows.reduce((s,r)=>s+r.amountCents,0)):'Run history'}</h2>
 ${move?holderList(data)+'<button data-go="ironcloud" class="small-link">IronCloud history ↗</button>':rows.map(r=>`<article class="fl-report">
 <b>${esc(r.payee||r.person)} · ${housing?esc(r.property):fmt(r.guns)+' guns'}</b>
 <small>${date(r.created)} · Signed by ${esc(r.actor)} · ${esc(r.id)}</small>
 ${housing?esc(r.reason):(r.loot||[]).map(i=>'<div>'+fmt(i.quantity)+' × '+esc(i.item)+' → <b>'+esc(i.holder)+'</b></div>').join('')||'No items recovered'}
 ${r.notes?'<p>'+esc(r.notes)+'</p>':''}
 <div class="${r.status==='unpaid'?'negative':'positive'}">${cash(r.amountCents)} · ${housing?'Deducted':r.amountCents?r.status.toUpperCase():'No fee'}</div>
 ${!housing&&r.amountCents&&r.status!=='paid'?'<button data-go="payment" class="small-link">Open Payments ↗</button>':''}
 ${run?(r.reimbursement?'<p>Paid · '+esc(r.reimbursement)+' · Signed by '+esc(r.signed)+'</p>':
 '<form data-run="'+r.id+'"><label>6,000 D pending · paid by<select name="from" required><option value="">Select holder</option>'+holderOptions(data,6000)+'</select></label><button>Confirm 6,000 D returned</button></form>'):''}
 </article>`).join('')||'<p>No reports yet.</p>'}
 </section></div>`;
 const form=$('fl-entry'),loot=$('fl-loot');
 function tally(){
  let guns=0,items=0;
  for(const el of loot.children){const q=Number(el.querySelector('[name=quantity]').value);if(el.dataset.gun==='true')guns+=q;else items+=q;}
  $('fl-count').textContent=fmt(guns)+' guns · '+fmt(items)+' other items';
 }
 if(loot){
  loot.oninput=tally;
  root.querySelectorAll('[data-add]').forEach(btn=>btn.onclick=()=>{
   if(loot.children.length>=20)return notify('Maximum 20 lines per report.','error');
   const gun=btn.dataset.add==='gun',row=document.createElement('fieldset');
   row.dataset.gun=String(gun);
   row.innerHTML=`<legend>${gun?'Gun':'Item'}</legend><label>Name<input name="item" maxlength="60" value="${gun?'Gun':''}" required></label>
   <label>Quantity<input name="quantity" type="number" min="1" step="1" required value="1"></label>${person('Taken by','holder',esc(form.elements.person.value))}<button type="button">Remove</button>`;
   row.querySelector('button').onclick=()=>{row.remove();tally();};loot.append(row);tally();
  });
 }
 let saving=false;
 root.onsubmit=async e=>{
  e.preventDefault();if(saving)return;
  const signer=actor();if(!signer)return;
  const f=e.target,fields=Object.fromEntries(new FormData(f)),runId=f.dataset.run;
  if(move&&fields.from==='__unassigned__')fields.from='';
  const body=runId?{action:'reimburse',runId,from:fields.from,id:makeRef()}:
   {...fields,id,action:move?'handover':view,amount:Number(fields.amount),items:Array.from(loot?.children||[],row=>({
    gun:row.dataset.gun==='true',item:row.querySelector('[name=item]').value,quantity:Number(row.querySelector('[name=quantity]').value),holder:row.querySelector('[name=holder]').value}))};
  const detail=runId?'Confirm '+fields.from+' has returned 6,000 D to '+rows.find(r=>r.id===runId).payee+'?':
   move?'Transfer '+fmt(body.amount)+' D from '+(body.from||'unassigned')+' to '+body.to+'?':
   housing?'Deduct '+cash(cents(body.amount))+' from joint cash?':
   'File for '+body.person+' with '+cash(cents(body.amount))+' cash fee'+(run?' and 6,000 D pending':'')+'?';
  if(!confirm(detail))return;
  saving=true;if(e.submitter)e.submitter.disabled=true;
  try{
   const r=await api('field-save',{method:'POST',body:JSON.stringify({...body,actor:signer})});
   notify(r.alreadyProcessed?'Already recorded.':r.discordPosted?'Saved and sent to Discord.':'Saved. Check Discord delivery.',r.discordPosted?'success':'info');
   try{await loadState();}catch{notify('Saved. Refresh to see new totals.','error');}
   if(root.isConnected)void fieldPage(view);
  }catch(error){notify(error.message,'error');saving=false;if(e.submitter)e.submitter.disabled=false;}
 };
}
