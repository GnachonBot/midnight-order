(()=>{
'use strict';
window.mountOrders=({app,api,esc,makeRef,notify,refresh})=>{
 app.innerHTML='<section class="orders"></section>';
 const root=app.firstElementChild;
 let password='',days=7,selected='',busy=false,ref=makeRef(),timer;
 const header='<small>THE MIDNIGHT ORDER &nbsp; / &nbsp; PRIVATE OFFICE</small><h1>Tiff’s Operation Room</h1>';
 const cash=n=>'$'+(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const date=s=>new Date(s).toLocaleString('en-GB',{timeZone:'UTC',dateStyle:'medium',timeStyle:'short'})+' UTC';
 const clock=n=>[Math.floor(n/60),n%60].map(x=>String(x).padStart(2,'0')).join(':');
 const options=(obj,current)=>Object.entries(obj).map(([key,label])=>'<option value="'+esc(key)+'" '+(String(current)===key?'selected':'')+'>'+esc(label)+'</option>').join('');
 const find=id=>root.querySelector('#op-'+id);
 const lock=()=>{
  password='';clearTimeout(timer);
  root.innerHTML=header+'<form id="op-lock"><b>For the Donna’s eyes only</b><p>Leave the books on my desk. I’ll decide who gets what tonight.</p><label>Passphrase<input type="password" required autocomplete="off" maxlength="128"></label><button>Unlock the office</button><p role="alert"></p></form>';
  find('lock').onsubmit=e=>{e.preventDefault();if(busy)return;password=e.target.querySelector('input').value;e.target.reset();load();};
 };
 const request=payload=>api('operations',{method:'POST',body:JSON.stringify({...payload,password})});
 async function load(change){
  if(busy)return;
  busy=true;
  const alert=root.querySelector('[role=alert]');
  alert.textContent='Opening the books…';
  const key=password;
  try{
   if(change){
    const result=await request(change);
    if(change.action==='bonus')ref=makeRef();
    notify(result.scheduleSaved?'Housing schedule saved.':result.alreadyProcessed?'Already recorded.':result.discordPosted?'Filed and sent to Discord.':'Filed. Discord delivery failed.','info');
    if(change.action==='bonus'||change.action==='weekly_paid')void refresh(false);
   }
   if(!root.isConnected||key!==password)return;
   const data=await request({action:'read',days});
   if(!root.isConnected||key!==password)return;
   draw(data);
   clearTimeout(timer);timer=setTimeout(lock,600000);
  }catch(e){alert.textContent=e.message==='Route not found'?'The office is waiting for the new Worker.':e.message;}
  finally{busy=false;}
 }
 function draw({housing,weekly,jobs,goods,groups={},policy:p,activity:a,window:w}){
  const allowances={...goods,...groups};
  const names=Object.fromEntries(a.members.map(m=>[m.name,m.name]));
  const target='<label>Applies to<select name="scope"><option value="family">Everyone · per person</option><option value="one">One member</option></select></label><label hidden>Member<input name="member" list="op-names" maxlength="80" disabled></label>';
  const rules=p.rules.map((r,i)=>'<div class="op-row"><div><strong>'+esc(r.member||'Everyone')+'</strong> · '+esc(jobs[r.key]||allowances[r.key]||'Clock')+' · '+esc(String(r.key==='clock'?r.value.minutes+' min from '+clock(r.value.reset)+' UTC':r.value===true?'Open':r.value===false?'Paused':r.value))+'</div><button data-lift="'+i+'">Lift</button></div>').join('');
  root.innerHTML=header+`
  <div class="op-row"><p>My word stands until I lift it. A personal order takes priority over a family rule. — Tiff</p><button id="op-close">Lock room</button></div>
  <p role="alert"></p>
  ${housing?'<section id="rent-office" class="fl-office"></section>':''}
  ${weekly?`<section class="fl-office"><h2>Weekly cash dues</h2>
  <p>Weeks start Monday at 00:00 UTC. The first schedule starts this week. Edits apply next Monday. Unpaid weeks stay on Overview.</p>
  <form id="op-dues"><label>Weekly cash per member ($)<input name="rate" type="number" min="0" step=".01" required value="${(weekly.plan?.amountCents||0)/100}"></label>
  <label>Members · one per line<textarea name="roster" rows="4">${esc((weekly.plan?.members||[]).join('\n'))}</textarea></label>
  <button>Set weekly dues</button></form><small>To pause, clear the names and enter 0. Confirm only cash already received. Each confirmation credits the bank once.</small>
  ${dueRows(weekly,true)||'<p>No payments due.</p>'}</section>`:''}
  <datalist id="op-names">${options(names)}</datalist>
  <div class="op-grid">
   <form id="op-stock"><small>01 / THE COUNTER</small><h2>Shop allowances</h2>${target}
    <label>Item or group<select name="key">${groups['group:joints']?'<optgroup label="Shared allowance">'+options(groups)+'</optgroup>':''}<optgroup label="Individual items">${options(goods)}</optgroup></select></label>
    <p>${groups['group:joints']?'All joints combined gives each buyer one limit across all five varieties. Individual limits still apply within it.':'Deploy the latest Worker to set one limit across all joints.'}</p>
    <label>Units per person per cycle · 0 closes the shelf<input name="cap" type="number" min="0" max="1000000" required></label>
    <label><input type="checkbox" name="free"> Unlimited</label><button>Set allowance</button>
   </form>
   <form id="op-jobs"><small>02 / THE ROSTER</small><h2>Job orders</h2>${target}
    <label>Assignment<select name="key">${options(jobs)}</select></label>
    <label>Permission<select name="mode"><option value="stop">Pause</option><option value="open">Allow</option></select></label>
    <p>Pausing a job blocks new reports. It leaves the books and outstanding payments intact.</p><button>Issue order</button>
   </form>
   <form id="op-clock"><small>03 / THE CLOCK</small><h2>Allowance reset</h2>${target}
    <label>Repeat every<select name="minutes">${options(Object.fromEntries([30,60,120,180,240,360,480,720,1440].map(n=>[n,n===30?'30 minutes':n/60+' hr'])),p.minutes)}</select></label>
    <label>Daily anchor · UTC<input type="time" name="resetAt" required value="${clock(p.reset)}"></label>
    <p>Next family reset in your time · ${esc(window.MO_LIMITS.local(w.end))}. Changing the clock recounts purchases in the new cycle for the selected names.</p><button>Set clock</button>
   </form>
  </div>
  <article><h2>The Donna’s correspondence</h2>
  <div class="op-grid">
   <form id="op-letter"><label>Official notice · family phone and Discord<textarea required maxlength="450" rows="3"></textarea></label><button>Post to family &amp; Discord</button></form>
   <form id="op-trust"><label>Trusted by the Donna<input name="member" list="op-names" maxlength="80" required></label><button>Award insignia</button></form>
   <form id="op-day"><label>Character name<input name="member" list="op-names" maxlength="80" required></label><label>Character birthday · MM-DD<input name="day" placeholder="05-27" maxlength="5"></label><p>Leave the date empty to remove it. Use fictional dates only.</p><button>Update calendar</button></form>
  </div><button id="op-unseal">✦ Open sealed dossier</button>
  <form id="op-seal" hidden><p>Visible to anyone with the office passphrase. Only the update notice goes to Discord.</p><textarea required maxlength="1800" rows="6" aria-label="Sealed dossier"></textarea><button>Save &amp; seal</button></form></article>
  <article><h2>Standing orders</h2>${rules||'<p>All shelves and jobs are open.</p>'}</article>
  <article><div class="op-row"><h2>Who’s been on shift?</h2><select id="op-days" aria-label="Activity period">${options({1:'Past 24 hours',7:'Past week',30:'Past 30 days',90:'Past 90 days'},days)}</select><button id="op-sync">Refresh</button></div>
   <p>Signed entries and credited work, including purchases. Active days use UTC. Room edits count from the day this office opened. ${a.failed} failed Discord deliveries. ${a.truncated?'Showing only the latest 5,001 records per register.':''}</p>
   <div class="op-list"><table><thead><tr><th>Member</th><th>Active days</th><th>Signed</th><th>Coke runs</th><th>Batches</th><th>Shop orders ($)</th><th>Bonuses</th><th>Last entry</th></tr></thead><tbody>${a.members.map((m,i)=>`<tr><td><button data-person="${i}">${esc(m.name)}</button></td><td>${m.days}</td><td>${m.signed}</td><td>${m.runs}</td><td>${m.batches}</td><td>${cash(m.spent)}</td><td>${cash(m.bonus)}</td><td>${date(m.recent[0].time)}</td></tr>`).join('')}</tbody></table></div>
   <div id="op-file"></div></article>
  <form id="op-bonus"><small>04 / JOINT BANK</small><h2>Record a paid bonus</h2>
   <div class="op-grid"><label>Recipient<input name="member" list="op-names" maxlength="80" required></label>
   <label>Cash paid ($)<input type="number" name="amount" step=".01" min=".01" required></label>
   <label>Reason<input name="reason" maxlength="100" required></label></div>
   <p>Hand over the cash first. This entry deducts it from the joint bank and sends a receipt to Discord.</p><button>Review bonus</button></form>`;
  find('close').onclick=lock;
  if(housing)rentOffice(root,housing,load);
  if(weekly){
   find('dues').onsubmit=e=>{
    e.preventDefault();const f=e.target.elements,amount=Number(f.rate.value),members=f.roster.value.split(/[\n,]+/).map(x=>x.trim()).filter(Boolean);
    if(confirm('Set '+cash(Math.round(amount*100))+' per week for '+members.length+' members '+(weekly.plan?'from next Monday':'starting this week')+'?'))load({action:'weekly_plan',actor:document.getElementById('rp-name').value.trim()||'Tiff',previous:weekly.plan?.id||'',members,amount,id:makeRef()});
   };
   root.querySelectorAll('[data-week-paid]').forEach(btn=>btn.onclick=()=>{
    const row=weekly.due.find(x=>x.key===btn.dataset.weekPaid);
    if(confirm('Confirm '+cash(row.amount)+' received from '+row.member+' for '+row.week+'? This credits joint cash.'))load({action:'weekly_paid',actor:document.getElementById('rp-name').value.trim()||'Tiff',id:makeRef(),key:row.key,confirmed:true});
   });
  }
  const letter=makeRef();
  find('letter').onsubmit=e=>{e.preventDefault();load({action:'bulletin',id:letter,message:e.target.querySelector('textarea').value});};
  find('trust').onsubmit=e=>{e.preventDefault();const member=e.target.elements.member.value.trim();if(confirm('Award Trusted by the Donna to '+member+'?'))load({action:'trust',member});};
  find('day').onsubmit=e=>{e.preventDefault();const f=e.target.elements;load({action:'birthday',member:f.member.value.trim(),day:f.day.value.trim()});};
  find('unseal').onclick=async e=>{
   const form=find('seal'),btn=e.target;
   try{
    btn.disabled=true;
    const record=await request({action:'unseal'});
    if(!form.isConnected||!password)return;
    btn.hidden=true;form.hidden=false;
    form.querySelector('textarea').value=record.note;
    form.onsubmit=ev=>{ev.preventDefault();load({action:'seal',version:record.revision,note:form.querySelector('textarea').value});};
   }catch(e){notify(e.message,'error');}finally{btn.disabled=false;}
  };
  find('sync').onclick=()=>load();
  find('days').onchange=e=>{days=Number(e.target.value);load();};
  function show(m){
   if(!m)return;
   selected=m.name;find('bonus').elements.member.value=m.name;
   const stats=obj=>Object.entries(obj).map(([k,v])=>esc(goods[k]||k)+' × '+v).join(' &nbsp; • &nbsp; ');
   find('file').innerHTML='<h2>'+esc(m.name)+'</h2><p>'+stats(m.counts)+'</p><p>Heists · '+m.heists+' complete · '+cash(m.cuts)+' / '+m.delirium+' D in crew cuts</p><p>Basket · '+(stats(m.items)||'No purchases')+'</p><p>Net bank movement signed · '+cash(m.bank)+'</p><h3>Latest entries · up to 30</h3>'+m.recent.map(r=>'<p><small>'+date(r.time)+'</small> '+esc(r.line)+'</p>').join('');
  }
  show(a.members.find(m=>m.name===selected));
  root.querySelectorAll('[data-person]').forEach(el=>el.onclick=()=>show(a.members[el.dataset.person]));
  root.querySelectorAll('[data-lift]').forEach(el=>el.onclick=()=>{const r=p.rules[el.dataset.lift];if(confirm('Lift this order for '+(r.member||'everyone')+'?'))load({...r,action:'rule',value:null,revision:p.revision});});
  for(const form of [find('jobs'),find('stock'),find('clock')]){
   const f=form.elements;
   f.scope.onchange=()=>{const one=f.scope.value==='one';f.member.disabled=f.member.parentElement.hidden=!one;f.member.required=one;};
   if(form===find('clock'))continue;
   if(f.free)f.free.onchange=()=>f.cap.disabled=f.free.checked;
   form.onsubmit=e=>{
    e.preventDefault();
    const member=f.member.disabled?'':f.member.value.trim();
    if(!f.member.disabled&&!member)return;
    const value=f.mode?f.mode.value==='open':f.free.checked?'unlimited':Number(f.cap.value);
    if(confirm('Apply '+f.key.selectedOptions[0].textContent+' to '+(member||'everyone')+' · '+(f.mode?f.mode.selectedOptions[0].textContent:value)+'?'))load({action:'rule',revision:p.revision,key:f.key.value,member,value});
   };
  }
  find('clock').onsubmit=e=>{e.preventDefault();const f=e.target.elements,[h,m]=f.resetAt.value.split(':').map(Number);if(!f.member.disabled&&!f.member.value.trim())return;load({action:'clock',member:f.member.disabled?'':f.member.value.trim(),minutes:Number(f.minutes.value),reset:h*60+m,revision:p.revision});};
  find('bonus').onsubmit=e=>{
   e.preventDefault();const f=e.target.elements,member=f.member.value.trim(),amount=Number(f.amount.value),reason=f.reason.value.trim();
   if(confirm('Confirm '+member+' received '+cash(amount*100)+' for '+reason+'? Deduct this from the joint bank now?'))load({action:'bonus',id:ref,confirmed:true,member,amount,reason});
  };
 }
 lock();
};
})();

