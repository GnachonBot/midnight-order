'use strict';
/* Estate interactions use existing pages and receipts. Shared additions are
   negotiated with the Worker so older deployments keep their normal controls. */
window.mountLiving=({gate,bar,welcome,roomName,reduced,sound,noise,effects,quick,hush,get,set,go,say,clock})=>{
 const $q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
 const who=()=>NAME.value.trim(),key=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
 function canonical(s){
  let k=key(s);
  for(let i=0;i<8;i++){const r=S.remote.memberAliases?.find(a=>key(a.alias)===k);if(!r)break;k=key(r.canonical);}
  return k;
 }
 const mine=s=>!!who()&&canonical(s)===canonical(who());
 const money=n=>'$'+(Number(n||0)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const stamp=t=>new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
 const post=(path,b)=>api(path,{method:'POST',body:JSON.stringify(b)});
 const btn=(cmd,label)=>'<button type="button" data-life="'+cmd+'">'+esc(label)+'</button>';
 const row=(a,b)=>'<div class="lv-row"><strong>'+esc(a)+'</strong><span>'+esc(b)+'</span></div>';
 const empty=s=>'<p class="lv-muted">'+esc(s)+'</p>';
 const panel=document.createElement('dialog'),flash=document.createElement('div');
 panel.className='lv-phone';panel.setAttribute('aria-label','Family phone');
 flash.className='lv-flash';flash.setAttribute('aria-hidden','true');
 document.body.append(panel,flash);
 const session=makeRef(),photos=Object.entries(DOSSIER_DEFAULT_PORTRAITS);
 let shared=false,online=who().length>=2&&get('presence')!=='hidden',ready=false,feed={people:[],messages:[],birthdays:[]},page='',revision=0,offset=0,last='',pending=false,queued=false,observed='',letterId='';
 const tabs={home:'My desk',chat:'Messages',people:'Presence',heists:'Heists',gear:'Loans',shop:'Shop limits',badges:'Honours',photos:'Photos'};
 const waiting='Shared features open after the Living Estate Worker is deployed.';
 const saved='Names are self-reported. Use character details only.';
 const sessionName=()=>canonical(who());
 function phase(){
  const d=new Date(),h=d.getHours(),m=d.getMonth()+1;
  const period=h<5?'small-hours':h<12?'morning':h<17?'afternoon':h<22?'evening':'midnight';
  document.body.dataset.light=period;
  const season=m===12?'winter':m===10?'halloween':m===2&&d.getDate()===14?'rose':'';
  document.body.dataset.season=season;
  const day=String(m).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const names=feed.birthdays.filter(b=>b.day===day).map(b=>b.member);
  for(const target of all('.lv-time'))target.textContent=clock()+' · '+period.replace('-',' ')+(season?{winter:'  ❄',halloween:'  ☾',rose:'  ♡'}[season]:'');
  for(const target of all('.lv-birthday'))target.textContent=names.length?'✦ Happy birthday, '+names.join(' & '):'';
 }
 function map(){
  const pins=[['operations','Tiff’s Operation Room'],['passage','Inspect clock'],['david',roomName('david')],['heists',roomName('heists')],['up','Climb stairs'],['greenhouse',roomName('greenhouse')],['bank',roomName('bank')],['home','Family phone'],['garage',roomName('garage')]];
  return '<div class="lv-map">'+pins.map(([k,label])=>'<button type="button" class="lv-object" data-life="'+k+'"><span>'+esc(label)+'</span></button>').join('')+
   '<button class="lv-painting" data-life="memory" aria-label="Inspect the painting" title="Inspect the painting">✧</button></div>'+
   '<div class="lv-shortcuts">'+btn('shop-room','Family Shop')+btn('armoury',roomName('armoury'))+btn('medical',roomName('medical'))+btn('molly',roomName('molly'))+btn('logistics',roomName('logistics'))+btn('ironcloud',roomName('ironcloud'))+'</div>';
 }
 function showMap(){
  const directory=gate.querySelector('.mo-directory');if(!directory)return;
  directory.classList.add('lv-exploring');
  directory.querySelector('.mo-doors').classList.remove('mo-all');
  directory.querySelector('.mo-doors').innerHTML=map();
  directory.querySelectorAll('[data-wing]').forEach(x=>x.setAttribute('aria-pressed','false'));
  directory.querySelector('[data-life="explore"]').setAttribute('aria-pressed','true');
  gate.scrollTop=0;phase();
 }
 function marker(){
  const bell='<button data-life="home" class="lv-bell">☏ Phone<span></span></button>';
  if(!bar.querySelector('.lv-bell'))bar.insertAdjacentHTML('beforeend',bell);
  if(gate.open&&!gate.querySelector('form')){
   const nav=gate.querySelector('.mo-wings');
   if(nav&&!nav.querySelector('[data-life]')){
    nav.insertAdjacentHTML('afterbegin',btn('explore','Explore'));
    nav.onclick=e=>{if(e.target.closest('[data-wing]')){nav.closest('.mo-directory').classList.remove('lv-exploring');nav.querySelector('[data-life]').setAttribute('aria-pressed','false');}};
    gate.querySelector('.mo-rim time').outerHTML='<span class="lv-time"></span>';
    nav.insertAdjacentHTML('beforebegin','<div class="lv-birthday"></div>');
    gate.querySelector('.mo-foot').insertAdjacentHTML('afterbegin',bell);
    showMap();
   }
  }
  if(!bar.querySelector('.lv-live'))bar.insertAdjacentHTML('beforeend','<button type="button" class="lv-live" data-life="people">Presence</button>');
  phase();indicate();if(online&&gate.open)void pulse();
 }
 const room=()=>gate.open?'hall':S.view;
 const age=p=>Math.max(0,Date.now()+offset-p.seen);
 function visitors(){
  const seen=new Set();
  return feed.people.filter(p=>{const k=canonical(p.member);if(seen.has(k))return false;seen.add(k);return true;});
 }
 function indicate(){
  const unread=feed.messages.filter(m=>m.stamp>Number(get('read-'+sessionName())||0)&&(!mine(m.actor)||m.official)).length;
  const bills=(S.remote.paymentLedger||[]).filter(r=>mine(r.person)&&r.paymentStatus!=='paid').length;
  const total=unread+bills;
  const summary=[unread?unread+' unread':'',bills?bills+' open payment'+(bills===1?'':'s'):''].filter(Boolean).join(' · ');
  all('.lv-bell').forEach(n=>{
   const badge=n.querySelector('span');if(!badge)return;
   badge.textContent=summary;
   n.dataset.life=unread?'chat':'home';
   n.classList.toggle('lv-alerting',total>0);
   n.title=summary||'Family phone';
  });
  const active=visitors().filter(p=>age(p)<95000).length;
  const live=bar.querySelector('.lv-live');
  if(live){
   live.textContent=!shared?'Presence':last?'Reconnecting…':(online?'● Live':'○ Hidden')+' · '+active+' online';
   live.title='Family presence · '+(online?'Your room is visible':'Your room is hidden');
  }
  const msgTab=panel.querySelector('[data-life="chat"]');
  if(msgTab)msgTab.textContent='Messages'+(unread?' ('+unread+')':'');
  const deskTab=panel.querySelector('[data-life="home"]');
  if(deskTab)deskTab.textContent='My desk'+(bills?' ('+bills+')':'');
  all('.lv-bell,.lv-object[data-life="home"]').forEach(n=>n.classList.toggle('lv-ringing',total>0));
  let strip=$q('.lv-here');
  if(!strip){strip=document.createElement('div');strip.className='lv-here';welcome.after(strip);}
  const here=visitors().filter(p=>!mine(p.member)&&age(p)<95000&&p.room===room());
  strip.innerHTML=here.length&&!quick()?'<span>Here now</span>'+here.map(p=>{
   const pic=DOSSIER_DEFAULT_PORTRAITS[key(p.member).split(' ')[0]];
   return (typeof pic==='string'?'<img alt="" src="'+esc(pic)+'">':'')+esc(p.member);
  }).join(' · '):'';
 }
 async function pulse(){
  if(!shared)return;
  if(pending){queued=true;return;}
  pending=true;
  try{
   const active=online&&who().length>=2;
   const data=await post('estate',active?{action:'visit',session,actor:who(),room:room()}:{action:'read'});
   if(active&&!online){await post('estate',{action:'leave',session});queued=true;return;}
   feed=data;offset=feed.now-Date.now();last='';
   const latest=feed.messages[0]?.id;
   if(online&&active&&!document.hidden&&feed.people.every(p=>!mine(p.member)))last='Updating your location…';
   if(latest&&observed&&observed!==latest&&!mine(feed.messages[0].actor)){
    if(!document.hidden&&effects())try{noise(3200,.17,.065);}catch{}
   }
   observed=latest||'-';
   if(panel.open&&page==='chat'&&!document.hidden)renderLetters();
   if(panel.open&&page==='people')people();
   phase();indicate();
  }catch(e){last=e.message;if(panel.open&&page==='people')people();}
  finally{pending=false;if(queued){queued=false;void pulse();}}
 }
 async function check(){
  try{shared=!!(await api('../health')).livingEstate;}catch{shared=false;}
  ready=true;if(shared)await pulse();
 }
 function people(){
  const out=panel.querySelector('.lv-content');if(!out)return;
  const v=visitors();
  out.innerHTML=empty('Your character and room are shared automatically while the site is open. Hide your room here on this device. The private office always shows as behind closed doors. Green means seen within 95 seconds.')+
    btn('share',online?'Hide my presence':'Show my presence')+empty(last||saved)+
    (v.map(p=>row((age(p)<95000?'🟢 ':'◌ ')+p.member,age(p)>=95000?'Last seen '+Math.floor(age(p)/60000)+' min ago':p.room==='private'?'Behind closed doors':p.room==='hall'?'Great Hall':roomName(p.room))).join('')||empty('No recent visitors sharing their location.'));
 }
 function renderLetters(){
  const n=panel.querySelector('.lv-letters');if(!n)return;
  n.innerHTML=feed.messages.map(m=>'<article class="'+(m.official?'lv-official':'')+'"><small>'+esc(m.official?'♛ THE DONNA · OFFICIAL':m.actor)+' · '+stamp(m.stamp)+'</small><p>'+esc(m.body)+'</p></article>').join('')||empty('No messages yet.');
  set('read-'+sessionName(),String(feed.messages[0]?.stamp||0));indicate();
 }
 function badgeView(data){
  const p=data.progress;
  return [['night','Night Owl','Production filed 00:00–04:59 UTC'],['reliable','Reliable Hands',p.jobs+' / 25 production reports'],['deep','Deep Pockets',money(p.deposits)+' / $10,000 deposited'],['collector','The Collector',p.collections+' / 5 D collections'],['trusted','Trusted by the Donna','Awarded by Tiff'],['standing','In Good Standing','At least one settled sale and no open purchase debt']].map(([id,title,detail])=>'<section class="lv-badge '+(data.badges.includes(id)?'won':'')+'"><b>'+(data.badges.includes(id)?'✦ ':'◇ ')+title+'</b><small>'+esc(detail)+'</small></section>').join('');
 }
 function personal(){
  const member=S.remote.memberEarnings?.find(m=>mine(m.person));
  const receipts=(S.remote.paymentLedger||[]).filter(r=>mine(r.person));
  const bonuses=(S.remote.events||[]).filter(r=>mine(r.details?.bonusFor));
  return '<div class="lv-birthday"></div>'+row('Signed as',who()||'Guest')+
   (!who()?empty('Sign your character name at the top of the ledger for personal records.'):
   (member?row('Jobs',member.jobs)+row('Wages recorded',money(member.wagesCents))+row('Wages due',money(member.owedCents)):'')+
   '<h3>Open payments</h3>'+(receipts.filter(r=>r.paymentStatus!=='paid').map(r=>row(r.direction==='in'?'You owe':'Owed to you',money(r.amountCents)+' · '+r.id)).join('')||empty('No open receipts found.'))+
   btn('payment','Open Payments')+'<h3>Recent entries</h3>'+
   bonuses.map(r=>row('✉ Bonus · '+stamp(r.createdAt),money(r.amountCents))).join('')+
   receipts.slice(0,7).map(r=>row(r.product||r.kind,r.paymentStatus+' · '+money(r.amountCents))).join(''))+
   empty(shared?'Family line connected. '+saved:waiting);
 }
 const memories={tiff:'A key rests between the pages of the Donna’s ledger. Nobody has labelled it.',rick:'Someone left a note on the workbench. “Hobo husband, bring the keys back. — Your hobo wife”',ana:'A road is traced in silver ink. The last bend disappears under a coffee ring.',david:'An old pinhole in the city map lines up with the clock in the hall.',megan:'On the back of a photograph, a crew split adds up to exactly one hundred.',tink:'There’s a tiny pressed violet tucked inside the medical register.'};
 async function phone(tab='home',person=''){
  hush();const my=++revision;page=tab;
  panel.innerHTML='<header><b>◈ &nbsp; MIDNIGHT ORDER</b>'+btn('close','Close ×')+'</header><div class="lv-tabs">'+Object.entries(tabs).map(([k,v])=>'<button data-life="'+k+'" aria-pressed="'+(tab===k)+'">'+v+'</button>').join('')+'</div><h2>'+esc(tabs[tab]||({passage:'Behind the clock',memory:'Behind the painting',up:'Upper landing',gallery:'The photograph',secret:'The violet room'}[tab]||'The estate'))+'</h2><div class="lv-content"></div><div class="lv-error" role="alert"></div>';
  if(!panel.open){letterId='';panel.showModal();}indicate();
  panel.scrollTop=0;
  const body=panel.querySelector('.lv-content');
  body.innerHTML=empty('Opening…');
  try{
   if(tab==='home'){body.innerHTML=personal();phase();return;}
   if(tab==='passage'){body.innerHTML=empty('The pendulum stops. Behind it, a narrow staircase leads down to a violet door.')+btn('secret','Follow the passage')+btn('operations','Tiff’s sealed file · locked');return;}
   if(tab==='secret'){set('passage','found');body.innerHTML='<div class="lv-secret">✦</div>'+empty('A silver inscription reads “Every move. Every number. On the record.” A packet of old photographs lies underneath.')+btn('photos','Unwrap the photographs');return;}
   if(tab==='memory'){set('painting','found');body.innerHTML=empty('A loose corner of the canvas hides a photograph. On the back, in faded ink, “The clock knows another way in.”')+btn('gallery:rick','Turn over the photograph');return;}
   if(tab==='up'){body.innerHTML=['operations','dossiers','david','names','activity'].map(id=>btn(id,roomName(id))).join('');return;}
   if(tab==='photos'){body.innerHTML='<div class="lv-photos">'+photos.map(([id,url])=>'<button data-life="gallery:'+id+'"><img src="'+esc(url)+'" alt="">'+esc(id)+'</button>').join('')+'</div>'+empty('Secrets found · '+[get('painting'),get('passage')].filter(Boolean).length+' / 2');return;}
   if(tab==='gallery'){body.innerHTML='<img class="lv-photo" alt="'+esc(person)+'" src="'+esc(DOSSIER_DEFAULT_PORTRAITS[person])+'">'+empty(memories[person])+btn('dossiers','Open Family dossiers');return;}
   if(['gear','heists'].includes(tab)){
    const d=await api(tab==='gear'?'armoury':'megan-heists');
    body.innerHTML=tab==='gear'?((d.loans.filter(x=>mine(x.person)&&x.remaining>0).map(x=>row(d.items.find(i=>i.id===x.itemId)?.title||'Loan',x.remaining+' out · '+stamp(x.outAt))).join('')||empty('No open loans for this name.'))+btn('armoury','Visit Rick’s Iron Armoury')):
     ((d.heists.filter(h=>h.status==='planning').map(h=>row(h.title,h.participants.some(p=>mine(p.name))?'On your crew list':'Planning')).join('')||empty('No heists in planning.'))+btn('go-heists','Open Megan’s Heist Ledger'));return;
   }
   if(!ready)await check();
   if(my!==revision)return;
   if(!shared){body.innerHTML=empty(waiting)+btn('reconnect','Check connection');return;}
   if(tab==='people'){people();void pulse();return;}
   if(tab==='chat'){
    letterId='';
    body.innerHTML=empty('Family board · visible to everyone with access and posted to Discord. Only crowned notices are verified.')+
     '<form><textarea required maxlength="450" aria-label="Family message" placeholder="Message the family"></textarea><button>Send to family & Discord</button></form><div class="lv-letters"></div>';
    const form=body.querySelector('form');
    form.oninput=()=>{letterId='';};
    form.onsubmit=async e=>{
     e.preventDefault();const actor=who(),message=form.querySelector('textarea').value.trim();
     if(!message||actor.length<2){error('Sign your name and enter a message.');return;}
     form.querySelector('button').disabled=true;form.querySelector('textarea').disabled=true;
     try{const result=await post('letter',{id:letterId||(letterId=makeRef()),actor,message});
      form.reset();letterId='';if(my===revision)error(result.discordPosted===false?'Saved. Discord delivery failed.':'Message filed.');await pulse();}
     catch(e){if(my===revision)error(e.message);}
     finally{form.querySelector('button').disabled=false;form.querySelector('textarea').disabled=false;}
    };
    renderLetters();void pulse();return;
   }
   if(!person&&!who()){body.innerHTML=empty('Sign your name first.');return;}
   if(tab==='badges'){
    const r=await post('honours',{member:person||who()});
    body.innerHTML='<h3>'+esc(r.member)+'</h3>'+badgeView(r)+empty('Standing follows current debts. Other awards stay in the archive.');return;
   }
   if(tab==='shop'){
    const r=await post('allowance',{buyer:who()});
    const goods=[{sku:'product:molly',name:'Molly Pills'},...CFG.medicalSupplies,...CFG.greenhouseJoints,...CFG.shopEquipment];
    if(my!==revision)return;
    const L=window.MO_LIMITS;
    body.innerHTML=L.header(r,who())+(L.pool in r.limits?row('All joints combined',L.summary(r,L.pool)):'')+
     goods.map(g=>row(g.name,L.shelf(r,g.sku))).join('')+btn('shop-room','Visit Family Shop');
    L.watch(body,r.window,()=>{if(my===revision)void phone('shop');});
   }
  }catch(e){if(my===revision)error(e.message);body.innerHTML=empty('Unable to load this section.');}
 }
 function error(message){panel.querySelector('.lv-error').textContent=message;}
 const conversations={
  armoury:[['I need to borrow something.','Choose your kit from the locker and I’ll bring up the issue slip.','[data-ia-tab="vault"]'],['Who’s still got gear out?','Here’s every name I’m waiting on.','[data-ia-tab="issued"]'],['What’s being repaired?','Come around to the workbench.','[data-ia-tab="repairs"]']],
  ironcloud:[['I collected D.','Tell me how much came in.','[data-ic-tab="collect"]'],['Show me the wallets.','Check the number against the name.','[data-ic-tab="wallets"]'],['Review run payouts.','Here are the claims.','[data-ic-tab="coke"]']],
  heists:[['Let’s plan a job.','Start with a name. We’ll sort the cuts next.','#mh-new'],['Any plans on the board?','I’ve put the open files on your phone.','phone:heists']],
  logistics:[['Write a new brief.','Start with the objective. I’ll get the manifest.','#logi-create'],['Check the shelves.','The stock ledger is open.','go:stock']],
  david:[['I saw something.','Start with the location.','#di-new-pin'],['Look up a lead.','Give me a name or a street.','#di-search']],
  garage:[['Mark a spot.','Tell me what I’ll see when I get there.','#ag-new'],['Find a vehicle.','Let’s check the map.','#ag-search-input']],
  molly:[['Log a batch.','How many did you finish?','#batch-count'],['What’s in the chest?','Check the count before we start.','go:stock']],
  greenhouse:[['Log the harvest.','We’ll need the figures from this grow.','#gh-grow-label'],['Bring in supplies.','Let’s put it on the books.','#gh-buy-payee']],
  medical:[['I took supplies.','Tell me what’s missing.','#medical-use-sku'],['I’ve brought a delivery.','Leave the receipt with me.','#medical-payee']],
  operations:[['Open the private office.','The key first, darling.','#op-lock input'],['Read family notices.','Check the messages with my seal.','phone:chat']]
 };
 function speakWith(){
  const choices=conversations[S.view];if(!choices)return false;
  const active=welcome.querySelector('.lv-replies');
  if(active){active.remove();return true;}
  welcome.insertAdjacentHTML('beforeend','<div class="lv-replies">'+choices.map(([label],i)=>btn('reply:'+i,label)).join('')+btn('reply:more','Just checking in.')+btn('dismiss','Goodbye')+'</div>');
  return true;
 }
 function reply(i){
  if(i==='more'){
   const first=key(who()).split(' ')[0];
   const rare=Math.random()<.13;
   const special=first==='tiff'&&['armoury','ironcloud'].includes(S.view)?'There’s my hobo wife. Did you come for the keys or the company?':
    first==='rick'&&['molly','operations'].includes(S.view)?'My hobo husband finally found his way upstairs. Come sit with me.':
    rare?'Between us, I’ve heard a second clock ticking behind the first.':'';
   say(special);return;
  }
  const [,answer,target]=conversations[S.view][Number(i)];
  say(answer);
  if(target.startsWith('go:')){go(target.slice(3));return;}
  if(target.startsWith('phone:')){void phone(target.slice(6));return;}
  const field=APP.querySelector(target);
  if(!field||field.disabled){say('That desk isn’t available right now. Check the open file below.');return;}
  if(field.tagName==='BUTTON')field.click();
  const focus=APP.querySelector(target)||field;
  focus.scrollIntoView({block:'center',behavior:reduced()?'instant':'smooth'});
  if(focus.tagName!=='BUTTON')focus.focus({preventScroll:true});
 }
 async function action(e){
  const button=e.target.closest('[data-life]');if(!button)return;
  const [cmd,arg]=button.dataset.life.split(':');
  if(cmd==='close'){panel.close();return;}
  if(cmd==='explore'){showMap();return;}
  if(cmd==='dismiss'){welcome.querySelector('.lv-replies')?.remove();return;}
  if(cmd==='reply'){reply(arg);return;}
  if(cmd==='share'){
   if(!online&&who().length<2){error('Sign your character name in the ledger before sharing.');return;}
   online=!online;set('presence',online?'live':'hidden');indicate();
   if(!online)try{await post('estate',{action:'leave',session});}catch{error('Presence will expire shortly.');}
   await pulse();return;
  }
  if(cmd==='reconnect'){await check();void phone(page);return;}
  if(Object.hasOwn(tabs,cmd)||['memory','up','gallery','passage','secret'].includes(cmd)){sound();void phone(cmd,arg);return;}
  if(S.busy)return;
  const dest=cmd==='shop-room'?'shop':cmd==='go-heists'?'heists':cmd;
  if(!Object.hasOwn(LABELS,dest))return;
  if(panel.open)panel.close();
  go(dest);
 }
 for(const n of [gate,bar,welcome,panel,APP])n.addEventListener('click',action);
 panel.onclose=()=>{revision++;letterId='';page='';panel.replaceChildren();};
 const fx=(type,text)=>{
  if(quick()||reduced()||gate.open||panel.open)return;
  flash.className='lv-flash';flash.textContent=text;void flash.offsetWidth;flash.classList.add(type);
  if(effects()){try{noise(type==='lv-paper'?3900:260,.22,.26);}catch{}}
 };
 function receipt(path,data,meta){
  if(data.alreadyProcessed||data.unchanged)return;
  const pair={
   payment:['lv-stamp',meta.paymentStatus==='paid'?'PAID':'PAYMENT UPDATED'],
   production:['lv-ink','Entry signed  ✒'],supplies:['lv-paper','RECEIPT FILED'], 'shop-buy':['lv-paper','ORDER FILED'],
   'armoury-checkout':['lv-locker','SIGNED OUT'],'armoury-checkin':['lv-locker','RETURNED'],
   'megan-heist-save':['lv-folder',meta.status==='completed'?'COMPLETED':'PLAN FILED'],
   'operations':meta.action==='bonus'?['lv-envelope','✉  BONUS PAID']:null
  }[path];
  if(pair)fx(...pair);
  if(shared&&path==='operations'&&['bulletin','birthday'].includes(meta.action))void pulse();
 }
 function changed(){
  marker();if(S.view==='dossiers')fx('lv-folder','FAMILY ARCHIVE');
  if(S.view==='operations')fx('lv-locker','PRIVATE OFFICE');
  if(online&&!gate.open)void pulse();
 }
 let activeName=who();
 function syncCharacter(){
  activeName=who();online=activeName.length>=2&&get('presence')!=='hidden';
  indicate();void pulse();
 }
 NAME.addEventListener('input',e=>{
  if(who()===activeName)return;
  const wasOnline=online;online=false;activeName=who();
  if(wasOnline&&shared)post('estate',{action:'leave',session}).catch(()=>{});
  indicate();
  if(!e.isTrusted)syncCharacter();
 });
 NAME.addEventListener('change',syncCharacter);
 NAME.addEventListener('keydown',e=>{if(e.key==='Enter')NAME.blur();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void pulse();});
 window.addEventListener('pageshow',e=>{if(e.persisted)void pulse();});
 setInterval(()=>{
  if(!document.hidden)phase();
  if(!shared){if(!document.hidden)void check();return;}
  if(online||!document.hidden)void pulse();
 },25000);
 let prior=null,paidBefore=null,ledgerOwner='';
 function ledger(){
  const received=(S.remote.events||[]).filter(e=>mine(e.details?.bonusFor));
  const next=new Set(received.map(e=>e.id));
  const paid=new Set((S.remote.paymentLedger||[]).filter(r=>mine(r.person)&&r.paymentStatus==='paid').map(r=>r.id));
  if(ledgerOwner===sessionName()&&prior&&received.some(e=>!prior.has(e.id)))fx('lv-envelope','✉  BONUS RECEIVED');
  else if(ledgerOwner===sessionName()&&paidBefore&&[...paid].some(id=>!paidBefore.has(id)))fx('lv-stamp','PAYMENT CONFIRMED');
  ledgerOwner=sessionName();paidBefore=paid;
  prior=next;indicate();
 }
 void check();phase();
 return {marker,changed,receipt,speakWith,ledger};
};
