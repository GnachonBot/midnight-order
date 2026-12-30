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
const duesClocks=new Map();
function duesLocal(ms,zone){
 if(!duesClocks.has(zone))duesClocks.set(zone,new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
 const p=Object.fromEntries(duesClocks.get(zone).formatToParts(ms).map(x=>[x.type,x.value]));
 return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);
}
// Compare the offsets on either side of a clock change. Use the earlier occurrence
// in autumn and advance by the missing hour in spring.
function duesInstant(wall,zone){
 if(!zone||zone==='UTC')return wall;
 const choices=[wall-86400000,wall+86400000].map(t=>wall+t-duesLocal(t,zone)).sort((a,b)=>a-b);
 return choices.find(t=>duesLocal(t,zone)===wall)??choices[1];
}
function dueLocal(at){
 return new Date(at).toLocaleString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
}
function dueRows(weekly,office=false,future=false){
 return (future?weekly.upcoming:weekly.due).filter(x=>office||(!x.paidBy&&!x.skippedBy)).map(x=>{
  const state=x.paidBy?'Paid · '+esc(x.paidBy):x.skippedBy?'Skipped by '+esc(x.skippedBy)+' · '+esc(x.skipReason):future?'Upcoming':'Unpaid';
  const button=(action,label)=>'<button type="button" data-dues="'+action+'" data-invoice="'+esc(x.key)+'">'+label+'</button>';
  return '<div class="fl-row"><div><b>'+esc(x.member)+'</b> · '+cash(x.amount)+'<small>'+esc(x.at?dueLocal(x.at):x.week)+' · '+state+'</small></div>'+
   (office&&!x.paidBy?'<div class="fl-tools">'+(x.skippedBy?button('restore','Undo skip'):(future?'':button('paid','Confirm received'))+button('skip','Skip this date'))+'</div>':'')+'</div>';
 }).join('');
}
function duesOffice(w){
 if(!w.zones)return '<p>Update the Worker to set a weekly deadline and skip members.</p>';
 const local=Intl.DateTimeFormat().resolvedOptions().timeZone;
 const zone=w.plan?.zone||(w.zones.includes(local)?local:'America/New_York');
 const labels=['Eastern','Central','Mountain','Pacific','Arizona','Alaska','Hawaii','Puerto Rico','United Kingdom','UTC'];
 const next=w.nextAt?new Date(duesLocal(w.nextAt,zone)).toISOString():'';
 const unpaid=w.due.filter(x=>!x.paidBy&&!x.skippedBy);
 const earlier=w.due.filter(x=>x.skippedBy&&x.at<w.lastAt);
 const expected=w.upcoming.filter(x=>!x.skippedBy);
 return `<p>${w.nextAt?'Next deadline · <b>'+esc(dueLocal(w.nextAt))+'</b> · '+cash(expected.reduce((s,x)=>s+x.amount,0))+' expected':'No upcoming deadline'}</p>
 <form id="op-dues" class="rent-form">
 <div class="rent-grid">
 <label>Weekly cash per member ($)<input name="rate" type="number" min=".01" step=".01" required value="${(w.plan?.amountCents||0)/100||''}"></label>
 <label>Schedule time zone<select name="zone" required>${w.zones.map((z,i)=>'<option value="'+esc(z)+'" '+(z===zone?'selected':'')+'>'+esc(labels[i]+' · '+z.replaceAll('_',' '))+'</option>').join('')}</select></label>
 <label>First due date<input name="first" type="date" required value="${next.slice(0,10)}"></label>
 <label>Due time in selected zone<input name="time" type="time" required value="${next.slice(11,16)}"></label></div>
 <label>Members · one per line<textarea name="roster" rows="4" required>${esc((w.plan?.members||[]).join('\n'))}</textarea></label>
 <output aria-live="polite"></output>
 <small>Repeats every seven days in the selected time zone. Everyone sees their own local time. Saving replaces future dates and their skips. Existing dues stay on the books.</small>
 <div class="fl-tools"><button>Save weekly schedule</button>${w.nextAt?'<button type="button" id="op-pause-dues">Pause future dues</button>':''}</div></form>
 <h3>Outstanding · ${cash(unpaid.reduce((s,x)=>s+x.amount,0))}</h3>
 <small>Confirm only cash already received. Skip excuses one person for one date without changing joint cash.</small>
 ${dueRows({...w,due:w.due.filter(x=>!earlier.includes(x))},true)||'<p>No payments due.</p>'}
 ${earlier.length?'<details><summary>Previous skips · '+earlier.length+'</summary>'+dueRows({due:earlier},true)+'</details>':''}
 ${w.nextAt?'<details><summary>Next deadline · skip members in advance</summary>'+dueRows(w,true,true)+'</details>':''}`;
}
function bindDues(root,w,save){
 const form=root.querySelector('#op-dues');
 if(!form)return;
 const f=form.elements,out=form.querySelector('output');
 const submit=body=>save({...body,id:makeRef(),actor:document.getElementById('rp-name').value.trim()||'Tiff'});
 const schedule=()=>({action:'weekly_plan',previous:w.plan?.id||'',zone:f.zone.value,time:f.time.value,date:f.first.value,amount:Number(f.rate.value),members:f.roster.value.split(/[\n,]+/).map(x=>x.trim()).filter(Boolean)});
 function preview(){
  const b=schedule();
  out.textContent='Choose a date and time to preview the deadline.';
  if(!b.date||!b.time)return false;
  const wall=Date.parse(b.date+'T'+b.time+':00Z'),at=duesInstant(wall,b.zone);
  if(duesLocal(at,b.zone)!==wall||at<=Date.now()){
   out.textContent='Choose a valid future time in the selected zone.';return false;
  }
  out.textContent='Every '+new Date(wall).toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long'})+' at '+b.time+' · '+b.zone+'\nFirst deadline in your time · '+dueLocal(at)+'\n'+b.members.length+' members · '+cash(Math.round(b.amount*100)*b.members.length)+' per week';
  return true;
 }
 form.oninput=preview;preview();
 form.onsubmit=e=>{
  e.preventDefault();
  if(preview()&&confirm(out.textContent+'\nReplace future dates and any future skips? Existing dues are unchanged.'))submit(schedule());
 };
 const pause=root.querySelector('#op-pause-dues');
 if(pause)pause.onclick=()=>{if(confirm('Pause future dues? Existing unpaid cash stays due.'))submit({...schedule(),members:[],amount:0});};
 root.querySelectorAll('[data-invoice]').forEach(btn=>btn.onclick=()=>{
  const x=[...w.due,...w.upcoming].find(item=>item.key===btn.dataset.invoice);
  const action=btn.dataset.dues,detail=x.member+' · '+cash(x.amount)+' · '+dueLocal(x.at);
  let reason='';
  if(action==='skip'){
   reason=prompt('Skip only this date? '+detail+'\nEnter a reason for Discord (180 characters max).')?.trim();
   if(!reason)return;
  }else if(!confirm(detail+(action==='paid'?'\nConfirm cash received and credit joint cash?':'\nUndo this skip and make the amount payable again?')))return;
  submit({action:'weekly_'+action,key:x.key,reason,confirmed:true});
 });
}
async function fieldAlerts(box){
 try{
  const {weekly,records:pending,housing}=await api('field-alerts');
  if(!box.isConnected)return;
  const unpaid=weekly.due.filter(x=>!x.paidBy&&!x.skippedBy);

  box.innerHTML=(weekly.nextAt?'<section class="fl-alert">Next weekly dues · <b>'+esc(dueLocal(weekly.nextAt))+'</b> · '+cash(weekly.plan.amountCents)+' per member</section>':'')+(unpaid.length?`<section class="fl-alert"><b>Weekly dues outstanding · ${cash(unpaid.reduce((s,x)=>s+x.amount,0))}</b>
  ${dueRows(weekly)}<button class="small-link" data-go="operations">Confirm in Tiff’s office ↗</button></section>`:'')+
  (pending.length?`<button class="fl-alert" data-go="container">Container reimbursements · ${fmt(pending.length*6000)} D due to ${pending.map(r=>esc(r.payee)).join(', ')} ↗</button>`:'');
  if(housing?.length)box.insertAdjacentHTML('beforeend',rentSummary(housing));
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
 if(!housing&&!move&&!data.runCash){root.textContent='Update the Worker and refresh to record family cash from runs.';return;}
 const rows=data.records.filter(r=>r.action===view);
 if(run)rows.sort((a,b)=>Number(!!a.reimbursement)-Number(!!b.reimbursement));
 const id=makeRef(),who=esc(NAME.value.trim());
 const person=(label,key,value=who)=>`<label>${label}<input required minlength="2" maxlength="50" list="known-members" name="${key}" value="${value}"></label>`;
 const from=move?`<label>From<select name="from" required><option value="">Select source</option>${data.unassigned>0?'<option value="__unassigned__">Unassigned · '+fmt(data.unassigned)+' D</option>':''}${holderOptions(data)}</select></label>`:'';
 const amount=`<label>${housing?'Amount spent ($)':move?'D transferred':'Completion fee ($)'}<input type="number" name="amount" required min="${move?1:housing?'0.01':0}" step="${move?1:'0.01'}" ${move||housing?'':'value="0"'}></label>`;
 root.innerHTML=`<div class="treasury-links">${Object.entries(fieldNames).map(([v,t])=>'<button type="button" data-go="'+v+'" '+(v===view?'aria-current="page"':'')+'>'+t+'</button>').join('')}</div>
 ${housing?rentSummary(data.housing):''}
 <div class="fl-layout"><section class="card card-pad"><h2 class="panel-title">${move?'Assign or transfer D':housing?'Record a housing payment':'File a completed run'}</h2>
 <p>${move?'Assign older D once, or move it between members. The total stays the same.':housing?'One-off costs only. Saving deducts cash immediately. Do not log a scheduled charge twice.':(run?'The runner spent 6,000 D personally. Confirm reimbursement below after a holder pays them. ':'')+'Enter the full cash take separately. 20% goes straight to joint cash. The runner fee is deducted only when paid. Use 0 for no fee.'}</p>
 ${move?holderList(data):''}
 <form id="fl-entry">
 ${from}${move?person('Received by','to',''):person(housing?'Who took the cash?':run?'Runner to reimburse':'Member owed the fee','person')}
 ${!housing&&!move?'<label>Total cash collected ($)<input type="number" name="collected" required min="0" step=".01" placeholder="Enter 0 if none"></label><output id="fl-credit" aria-live="polite">Family share · 20%</output>':''}
 ${amount}
 ${housing?'<label>Property<input name="property" maxlength="70" required></label><label>Expense<input name="reason" maxlength="150" required></label>':''}
 ${!housing&&!move?'<div id="fl-loot"></div><div class="fl-tools"><button type="button" data-add="gun">+ Gun</button><button type="button" data-add="item">+ Custom item</button></div><small id="fl-count">0 guns · 0 other items</small>':''}
 ${move?'':'<label>Notes (optional)<textarea name="notes" maxlength="300"></textarea></label>'}
 <button class="button">${move?'Record D handover':housing?'Confirm cash withdrawal':'Save report'}</button></form>
 </section><section class="card card-pad"><h2 class="panel-title">${move?'Current holders':housing?'Housing paid · '+cash(rows.reduce((s,r)=>s+r.amountCents,0)):'Run history'}</h2>
 ${move?holderList(data)+'<button data-go="ironcloud" class="small-link">IronCloud history ↗</button>':rows.map(r=>`<article class="fl-report">
 <b>${esc(r.payee||r.person)} · ${housing?esc(r.property):fmt(r.guns)+' guns'}</b>
 <small>${date(r.created)} · Signed by ${esc(r.actor)} · ${esc(r.id)}</small>
 ${housing?(esc(r.reason)+(r.scheduleId?' · Weekly · '+esc(r.scheduledFor):' · One-off')):(r.loot||[]).map(i=>'<div>'+fmt(i.quantity)+' × '+esc(i.item)+' → <b>'+esc(i.holder)+'</b></div>').join('')||'No items recovered'}
 ${r.collectedCents!=null?'<div>Cash collected · '+cash(r.collectedCents)+'<br><b>Joint cash credited · '+cash(r.runCashCents)+' (20%)</b></div>':''}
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
  form.elements.collected.oninput=()=>{$('fl-credit').textContent='Joint cash +'+cash(Math.round(cents(Number(form.elements.collected.value))/5))+' (20%)';};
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
  if(loot)fields.collected=Number(fields.collected);
  if(move&&fields.from==='__unassigned__')fields.from='';
  const body=runId?{action:'reimburse',runId,from:fields.from,id:makeRef()}:
   {...fields,id,action:move?'handover':view,amount:Number(fields.amount),items:Array.from(loot?.children||[],row=>({
    gun:row.dataset.gun==='true',item:row.querySelector('[name=item]').value,quantity:Number(row.querySelector('[name=quantity]').value),holder:row.querySelector('[name=holder]').value}))};
  const detail=runId?'Confirm '+fields.from+' has returned 6,000 D to '+rows.find(r=>r.id===runId).payee+'?':
   move?'Transfer '+fmt(body.amount)+' D from '+(body.from||'unassigned')+' to '+body.to+'?':
   housing?'Deduct '+cash(cents(body.amount))+' from joint cash?':
   'Credit '+cash(Math.round(cents(body.collected)/5))+' to joint cash (20% of '+cash(cents(body.collected))+') and record '+cash(cents(body.amount))+' fee owed to '+body.person+(run?' and 6,000 D pending':'')+'?';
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

function rentDate(ms){
 return new Date(ms).toLocaleString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UK';
}
function rentSummary(plans){
 if(!plans?.length)return '';
 const sum=plans.reduce((n,p)=>n+p.amountCents,0);
 return `<section class="fl-office rent-summary"><b>Upcoming housing · ${cash(sum)} per week</b>
 ${plans.map(p=>`<div class="fl-row"><div><b>${esc(p.property)}</b> · ${esc(p.reason)}<small>${rentDate(p.next)}</small></div><strong>${cash(p.amountCents)}</strong></div>`).join('')}
 <button type="button" data-go="operations">Manage in Tiff’s office ↗</button></section>`;
}
function rentOffice(root,plans,save){
 const panel=root.querySelector('#rent-office');
 if(!panel)return;
 const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
 const actor=()=>document.getElementById('rp-name').value.trim()||'Tiff';
 const total=plans.filter(p=>p.state==='active').reduce((n,p)=>n+p.amountCents,0);
 panel.innerHTML=`<h2>Weekly housing</h2><b>${cash(total)} per week · joint cash</b>
 <p>Record rent or bills here once. Each scheduled payment deducts cash and sends a Discord receipt. Use Housing expenses for separate one-off costs.</p>
 ${plans.map((p,i)=>`<article class="rent-item"><strong>${esc(p.property)} · ${esc(p.reason)}</strong>
 <div>${cash(p.amountCents)} · ${days[p.day]} at ${p.time} UK</div>
 <small>${p.state==='paused'?'Paused':'Next charge · '+rentDate(p.next)} · Set by ${esc(p.by)}</small>
 <div class="fl-tools">${['edit',p.state==='paused'?'resume':'pause','cancel'].map(mode=>`<button type="button" data-rent="${i}" data-mode="${mode}">${mode==='cancel'?'Cancel schedule':mode[0].toUpperCase()+mode.slice(1)}</button>`).join('')}</div></article>`).join('')}
 <button type="button" id="rent-new">+ Add weekly expense</button><div id="rent-editor"></div>`;
 const editor=panel.querySelector('#rent-editor');
 function edit(p){
  editor.innerHTML=`<form class="rent-form"><h3>${p?'Edit weekly expense':'New weekly expense'}</h3>
   <div class="op-grid">
   <label>Property<input name="property" maxlength="70" required placeholder="Property name" value="${esc(p?.property||'')}"></label>
   <label>Expense<input name="reason" maxlength="100" required value="${esc(p?.reason||'Rent')}"></label>
   <label>Weekly cash ($)<input type="number" name="amount" min="0.01" step=".01" required value="${p?p.amountCents/100:''}"></label>
   <label>Payment day<select name="day">${days.map((day,i)=>`<option value="${i}" ${i===(p?.day??0)?'selected':''}>${day}</option>`).join('')}</select></label>
   <label>UK time<input type="time" name="time" required value="${p?.time||'09:00'}"></label>
   <label>Start on or after (optional)<input type="date" name="start" value="${p?.start||''}"></label>
   </div>
   <output aria-live="polite"></output><small>Checks run every 10 minutes. Only one charge per schedule per Monday–Sunday week. Paused weeks are skipped.</small>
   <div class="fl-tools"><button type="submit">Save weekly expense</button><button type="button">Discard</button></div></form>`;
  const form=editor.querySelector('form'),f=form.elements;
  const read=()=>({property:f.property.value.trim(),reason:f.reason.value.trim(),amount:f.amount.valueAsNumber,day:+f.day.value,time:f.time.value,start:f.start.value});
  function preview(){
   const v=read(),out=form.querySelector('output');
   if(!v.time||!v.amount||v.amount<0){out.textContent='Enter a cost and time to see the next charge.';return;}
   const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts().map(x=>[x.type,x.value]));
   const first=Math.max(Date.UTC(parts.year,parts.month-1,parts.day,parts.hour,+parts.minute+1),v.start?Date.parse(v.start+'T00:00Z'):0);
   const at=new Date(first),[h,m]=v.time.split(':').map(Number);
   at.setUTCDate(at.getUTCDate()+(v.day+8-at.getUTCDay())%7);
   at.setUTCHours(h,m,0,0);
   if(+at<first)at.setUTCDate(at.getUTCDate()+7);
   if(p?.lastWeek!=null&&+at<p.lastWeek+604800000)at.setUTCDate(at.getUTCDate()+7);
   out.textContent=cash(Math.round(v.amount*100))+(p?.state==='paused'?' · Stays paused until resumed':' · Next deduction '+rentDate(+at));
  }
  form.oninput=preview;preview();
  form.querySelector('[type=button]').onclick=()=>editor.replaceChildren();
  form.onsubmit=e=>{
   e.preventDefault();preview();
   if(confirm('Save weekly housing for '+read().property+'?\n'+form.querySelector('output').textContent))
    save({action:'housing_schedule',mode:'save',id:p?.id||makeRef(),revision:p?.revision||0,actor:actor(),...read()});
  };
  f.property.focus();
 }
 panel.querySelector('#rent-new').onclick=()=>edit(null);
 panel.querySelectorAll('[data-rent]').forEach(btn=>btn.onclick=()=>{
  const p=plans[+btn.dataset.rent],mode=btn.dataset.mode;
  if(mode==='edit')return edit(p);
  const effect=mode==='resume'?'Restarts at the next future payment.':mode==='cancel'?'Stops future payments. Past deductions stay in the bank history.':'Skips payments until resumed.';
  if(confirm(mode.toUpperCase()+' '+p.property+' · '+p.reason+'?\n'+effect))
   save({action:'housing_schedule',mode,id:p.id,revision:p.revision,actor:actor()});
 });
}
