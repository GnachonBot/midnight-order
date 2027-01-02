/* The estate is a presentation layer. All work still goes through app.js. */
(()=>{
'use strict';
const wings=[
 ['Family & Heists',['dashboard','operations','heists','dossiers','blades','names']],
 ['Armoury, Maps & Logistics',['armoury','ironcloud','garage','david','logistics']],
 ['Production & Runs',['molly','medical','greenhouse','handoff','container','coke']],
 ['Shop & Stock',['shop','stock','supplies']],
 ['Bank & Reports',['bank','payment','housing','holders','audit','activity']]
];
// Reuse the visible navigation labels, excluding icons and status badges.
const roomNames=new Map(Array.from(document.querySelectorAll('#nav button[data-view]'),button=>
 [button.dataset.view,button.querySelector('.nav-icon + span')?.textContent.trim()]));
const roomName=view=>roomNames.get(view)||LABELS[view]||view;
// Host, interior, activity hint, two alternate lines. Rooms share the same keys as navigation.
// A null host gives shared pages an unsigned noticeboard and no character voice.
const places={
 blades:[null,1,'The knife collection','Every knife carries a story.','The Donna records each gift in her private office.'],
 handoff:[null,2,'Gang hand-off','List what was collected and who took it.','Record the completion fee.'],
 container:[null,2,'Container runs','Record the haul.','Confirm who returned the 6,000 D.'],
 housing:[null,0,'Housing expenses','Record cash already spent.','Include the property and reason.'],
 holders:[null,1,'D holders','Check who holds the family D.','Record transfers between members.'],
 dashboard:[null,0,'Family totals','The ledger brings together stock, payments and the joint bank.','Check the latest entries before filing a second receipt.'],
 operations:['Tiff',0,'Locked · Limits & bonuses','Close the door behind you. What happens here is my business.','If you’re here for a favour, I hope you brought a good reason.'],
 heists:['Megan',2,'Crew & cuts','Pull up a chair. I want every name on the board before we split a penny.','The family takes twenty percent unless we agree otherwise. That goes for D too.'],
 dossiers:[null,8,'Family files','The archive holds the family’s photographs and histories.','Open a file to read the member’s story.'],
 names:[null,8,'Link nicknames','Link a nickname to the member’s preferred name to group their records.','Original receipts keep the name that was signed.'],
 armoury:['Rick',1,'Gear & repairs','If it leaves my wall, I want a name on the hook.','Bring the gear back to me. If it needs work, leave it on the bench.'],
 ironcloud:['Rick',7,'Delirium','I’ve got the family’s D in here. Your personal cut stays with you.','Check the name twice. I don’t fancy chasing down a missing payment tonight.'],
 garage:['Ana',5,'Vehicle locations','Keys are on the bench. Show me where we’re going.','If the road turns ugly, mark it for the next driver. I’d like my car back in one piece.'],
 david:['David',8,'Map pins & files','Pull that map closer. Where were you standing when you saw it?','A rumour’s worth writing down. Just tell me whose mouth it came out of.'],
 logistics:['Glitch',2,'Jobs & equipment','I’ve laid the kit out on paper. You still need to sign it out.','Check the manifest once for me and once for whoever’s carrying it.'],
 molly:['Tiff',4,'Molly and meth production','Watch your sleeves near the glass, darling. Now, what did we finish?','Leave the count on my desk. I’ll see the right person gets paid.'],
 medical:['Tink',6,'Medical supplies','Clean hands, please. I’ve only just put everything back in order.','The bandages are free. That doesn’t mean they grow back on the shelf.'],
 greenhouse:['Ice & Frost',3,'Grows & joints','Shut the door, you’re letting the heat out. Come see what we’ve got.','Tink’s looking at the same shelves we are. One count keeps us all straight.'],
 meth:[null,4,'Production','Record completed batches and the name of the person owed pay.','Check the batch count before signing the work log.'],
 coke:[null,5,'Run reports','Record the hand-in and the name of the person who made the run.','Estimated bags stay separate from confirmed counts.'],
 shop:[null,0,'Purchases','Enter the buyer’s name to start a family order.','Leave the order unpaid until the cash comes in.'],
 stock:[null,1,'Stock counts','Record the reason for any difference between the shelf and the ledger.','For a delivery, add only the new arrivals.'],
 supplies:[null,1,'Purchase receipts','Record who covered the cost so the right person can be reimbursed.','Leave delivery off the bill if it was free.'],
 bank:[null,7,'Balance','Record a reason for every movement of family cash.','Outstanding receipts are separate from the bank balance.'],
 payment:[null,7,'Settle receipts','Check the name and reference before settling a receipt.','Only mark a receipt paid once the cash has changed hands.'],
 audit:[null,7,'Check balances','Trace the entries back to the first difference in the balance.','Compare the cash on hand with the recorded balance.'],
 activity:[null,8,'History','The latest reports appear first.','Check the report log before filing a second receipt.']
};
const get=k=>{try{return localStorage.getItem('mo-estate-'+k)}catch{return null}};
const set=(k,v)=>{try{localStorage.setItem('mo-estate-'+k,v)}catch{}};
const pref=matchMedia('(prefers-reduced-motion: reduce)');
// Every visit starts at the desk, including browsers that saved an older mode.
let quick=true,motion=get('motion')!=='off',effects=false,voice=false;
let wing=0,scene='',host='Tiff',line='',atDoor=true,ctx,rain,speaking=false;
const counts=new Map();
const reduced=()=>!motion||pref.matches;
const el=(tag,cls)=>{const n=document.createElement(tag);n.className=cls;return n;};
const gate=el('dialog','mo-house'),bar=el('div','mo-travel'),welcome=el('aside','mo-welcome'),curtain=el('div','mo-curtain');
gate.setAttribute('aria-label','Midnight Order estate');
bar.setAttribute('aria-label','Estate controls');
curtain.setAttribute('aria-hidden','true');
document.body.append(gate,curtain);
APP.before(bar,welcome);
const owner=(name)=>{
 const portrait=DOSSIER_DEFAULT_PORTRAITS[name.toLowerCase()];
 return portrait?'<img class="mo-face" alt="" src="'+esc(portrait)+'">':'<span class="mo-face mo-seal">'+(name==='Glitch'?'G':'I·F')+'</span>';
};
const name=()=>NAME.value.trim();
const clock=()=>new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
function homeLine(){
 const first=name().split(/\s+/)[0];
 const message={rick:'Rick, the keys are on my desk. Have you checked the vault?',megan:'Megan, tell me you’ve got a plan. I’ve cleared the table.',tink:'Tink, you’ll find the fresh supplies downstairs.',ana:'Ana, darling, I heard that engine two streets away.',david:'David, come in. What have you heard out there?',tiff:'My house. My rules. Let’s see the books.',frost:'Frost, I left the glasshouse lights on for you.',ice:'Ice, come through. How’s the greenhouse looking?',glitch:'Glitch, I hope you’ve brought the manifest.'};
 return Object.hasOwn(message,first.toLowerCase())?message[first.toLowerCase()]:first?'Welcome home, '+first+'. Where shall we start?':'The house is yours. Where shall we start?';
}
function dispatch(){
 const b=S.remote.bank||{};
 if(!S.connected)return '';
 if(b.owedCents>0||b.receivableCents>0)return '<button class="mo-alert" data-place="payment">✦ &nbsp; Open Payments / Who is Paid? &nbsp; →</button>';
 if(!Number(S.remote.stock?.['gear:armour_plate']||0))return '<button class="mo-alert" data-place="stock">✦ &nbsp; No plates on the shop shelf · Open Stock inventory →</button>';
 return '';
}
function greeting(){
 const h=new Date().getHours(),old=Number(get('visit'));
 if(old&&Date.now()-old>86400000)return 'There you are. I was beginning to think you’d forgotten the way home.';
 if(h<5)return 'Still awake? Good. It’s quiet enough to get some work done.';
 if(h<12)return 'Morning, darling. The house is just waking up.';
 if(h<18)return 'Come in. You’ve caught me between appointments.';
 return 'There you are, darling. Come inside. We’ve got business to attend to.';
}
function report(view){
 if(!S.connected)return '';
 const b=S.remote.bank||{},stock=S.remote.stock||{};
 const dollars=n=>'$'+(n/100).toLocaleString('en-US',{maximumFractionDigits:2});
 if(['dashboard','payment','bank','audit'].includes(view)&&b.owedCents>0)return 'The family still owes '+dollars(b.owedCents)+'. Check outstanding payments.';
 if(['dashboard','payment','bank','audit'].includes(view)&&b.receivableCents>0)return 'Outstanding payments due to the family total '+dollars(b.receivableCents)+'. Check the names before you close the book.';
 if(view==='shop'||view==='stock'){
  const plates=Number(stock['gear:armour_plate']||0);
  return plates<=0?'Armour plates are out of stock. Armoury loans are tracked separately.':plates+' armour plate'+(plates===1?'':'s')+' on the shop shelf. Armoury loans are tracked separately.';
 }
 if(view==='medical')return Number(stock['med:bandages']||0)>0?'I’ve got '+stock['med:bandages']+' bandages left. I’d like to keep it that way.':'My bandage drawer is empty. Can someone put that on the supply list?';
 if(view==='greenhouse')return 'We’ve got '+Number(stock['ing:rolling_paper']||0)+' rolling papers in the cupboard. Check the count for us.';
 if(view==='activity'&&S.remote.events?.length)return 'The latest page is signed by '+S.remote.events[0].actor+'. Want to look back further?';
 return '';
}
function phrase(view){
 const n=counts.get(view)||0;counts.set(view,n+1);
 const p=places[view],lines=[report(view),...p.slice(3)].filter(Boolean);
 return lines[n%lines.length];
}
// Noise envelopes only: rain, two soft footsteps and a latch.
function noise(hz,duration,gain,delay=0,loop=false){
 const b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate),d=b.getChannelData(0);
 for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),level=ctx.createGain();
 source.buffer=b;source.loop=loop;filter.frequency.value=hz;
 const t=ctx.currentTime+delay;level.gain.setValueAtTime(gain,t);
 if(!loop)level.gain.exponentialRampToValueAtTime(.0001,t+duration);
 source.connect(filter).connect(level).connect(ctx.destination);source.start(t);return source;
}
function sound(){
 if(!effects||!ctx||document.hidden)return;
 try{void ctx.resume();noise(185,.28,.52);noise(230,.23,.38,.23);noise(2900,.09,.1,.44);}catch{}
}
function ambience(){
 if(rain){rain.stop();rain=null;}
 if(!effects||document.hidden||!gate.open)return;
 try{ctx=ctx||new AudioContext();void ctx.resume();rain=noise(2350,2,.028,0,true);}catch{effects=false;}
}
function hush(){if(speaking)window.speechSynthesis?.cancel();speaking=false;}
function speak(){
 hush();if(!host||!voice||document.hidden||!line)return;
 const u=new SpeechSynthesisUtterance(line);
 const voices=speechSynthesis.getVoices().filter(v=>v.localService&&/^en/i.test(v.lang));
 if(!voices.length){voice=false;sync();const note=gate.open?gate.querySelector('.mo-note'):bar.querySelector('.mo-note');if(note)note.textContent='No local English voice available.';return;}
 u.voice=voices[(Object.keys(DOSSIER_ROLES).indexOf(host.toLowerCase())+voices.length)%voices.length];
 u.rate=.96;u.pitch=({Rick:.79,David:.88,Tiff:.98,Megan:1.1,Ana:1.03})[host]||1;
 speaking=true;speechSynthesis.speak(u);
}
function settings(){
 return '<button data-house="sound"></button><button data-house="voice"></button><button data-house="motion"></button><span class="mo-note" role="status"></span>';
}
function sync(){
 document.body.classList.toggle('mo-fast',quick);
 document.body.classList.toggle('mo-still',reduced());
 for(const parent of [bar,gate]){
  for(const [key,label,on] of [['sound','Effects',effects],['voice','Voice',voice],['motion','Motion',!reduced()]]){
   const btn=parent.querySelector('[data-house="'+key+'"]');if(!btn)continue;
   btn.textContent=label+' '+(on?'on':'off');btn.setAttribute('aria-pressed',String(on));
   btn.disabled=(key==='voice'&&(!window.speechSynthesis||!window.SpeechSynthesisUtterance))||(key==='motion'&&pref.matches);
  }
 }
}
const tile=i=>'--mx:'+((i%3)*50)+'%;--my:'+(Math.floor(i/3)*50)+'%';
function portrait(){
 if(!host)return '<div class="mo-speaking"><div><b>Family noticeboard</b><p aria-live="polite">'+esc(line)+'</p></div></div>';
 return '<div class="mo-speaking">'+owner(host)+'<div><b>'+esc(host)+(host==='Tiff'?' &nbsp; / &nbsp; The Donna':'')+'</b><p aria-live="polite">“'+esc(line)+'”</p></div></div>';
}
let life;
function drawBar(){
 bar.innerHTML=quick?'<button data-house="mode">♜ &nbsp; Estate Mode</button>':
 '<button class="mo-home" data-house="hall">♜ &nbsp; Great Hall</button><div class="mo-options">'+settings()+'</div><button data-house="mode">Quick Mode</button>';
 sync();life?.marker();
}
function showWing(){
 const list=gate.querySelector('.mo-doors');
 const all=wing===-1;
 list.classList.toggle('mo-all',all);
 const views=all?wings.flatMap(([,keys])=>keys).sort((a,b)=>roomName(a).localeCompare(roomName(b))):wings[wing][1];
 list.innerHTML=views.map(view=>{
  const p=places[view];
  return '<button data-place="'+view+'" style="'+tile(p[1])+'"><span class="mo-picture"></span><strong>'+esc(roomName(view))+'</strong><small>'+esc(p[2])+'</small><span class="mo-arrow" aria-hidden="true">↗</span></button>';
 }).join('');
 gate.querySelectorAll('[data-wing]').forEach(n=>n.setAttribute('aria-pressed',String(Number(n.dataset.wing)===wing)));
}
function hall(door=false){
 atDoor=door;host='Tiff';line=door?greeting():homeLine();
 const current=wings.findIndex(([,views])=>views.includes(S.view));if(current>=0)wing=current;
 gate.innerHTML=`<div class="mo-hall ${door?'mo-entry':'mo-map'}">
  <div class="mo-weather" aria-hidden="true"></div>
  <div class="mo-rim"><span>♜ &nbsp; MIDNIGHT ORDER</span><time>${clock()}</time><button data-house="${door?'mode':'return'}">${door?'Quick Mode':'Back to '+esc(roomName(S.view))+' ×'}</button></div>
  ${door?`<div class="mo-checkin"><div class="mo-kicker">T H E &nbsp; E S T A T E</div>
   <h1>Midnight Order</h1>${portrait()}
   <form><label for="mo-sign">Sign the guest book</label><div><input id="mo-sign" maxlength="50" placeholder="Your character’s name" autocomplete="nickname"><button class="mo-enter">Enter the estate &nbsp; →</button></div></form>
   <button data-house="guest">Enter without signing</button></div>`:
   `<div class="mo-directory"><div class="mo-kicker">MIDNIGHT ORDER &nbsp; / &nbsp; RESIDENCE</div><h1>The Great Hall</h1>
   ${portrait()}<div class="mo-wings"><button data-wing="-1">All rooms</button>${wings.map(([title],i)=>'<button data-wing="'+i+'">'+title+'</button>').join('')}</div>
   <div class="mo-doors"></div><div class="mo-dispatch">${dispatch()}</div></div>`}
   <div class="mo-foot">${settings()}</div></div>`;
 if(door){
  const input=gate.querySelector('input');input.value=name();
  input.oninput=()=>input.setCustomValidity('');
  gate.querySelector('form').onsubmit=e=>{
   e.preventDefault();
   if(input.value.trim().length<2){input.setCustomValidity('Sign with at least two characters or enter without signing.');input.reportValidity();return;}
   sign(input.value.trim());arrive();
  };
 }else showWing();
 if(!gate.open)gate.showModal();
 gate.scrollTop=0;document.body.classList.add('mo-inside');sync();ambience();
 if(!door){life?.marker();gate.querySelector('[data-life=explore], [data-wing][aria-pressed=true]')?.focus({preventScroll:true});}
 speak();
}
function sign(value){NAME.value=value;NAME.dispatchEvent(new Event('input',{bubbles:true}));}
function arrive(){set('visit',Date.now());sound();hall();}
function exit(){
 gate.close();document.body.classList.remove('mo-inside');ambience();hush();
}
function travel(view){
 if(quick||reduced())return;
 curtain.textContent=roomName(view);
 curtain.classList.remove('mo-moving');void curtain.offsetWidth;curtain.classList.add('mo-moving');
}
function drawWelcome(){
 welcome.hidden=quick||!places[scene]||scene==='dossiers';
 if(welcome.hidden)return;
 const index=places[scene][1],title=roomName(scene);
 welcome.innerHTML='<div class="mo-venue" style="'+tile(index)+'"><span class="mo-picture"></span><strong>'+esc(title)+'</strong></div>'+portrait()+'<button data-house="talk">'+(host?'Talk':'Next note')+' ↻</button>';
}
function room(view,force=false){
 if(gate.open&&!atDoor&&gate.querySelector('.mo-dispatch'))gate.querySelector('.mo-dispatch').innerHTML=dispatch();
 if(!force&&scene===view)return;
 const moving=!!scene&&!gate.open&&!quick;
 scene=view;host=places[view]?.[0]??null;line=places[view]?phrase(view):'';
 drawWelcome();
 life?.changed();
 if(moving){sound();travel(view);if(view!=='dossiers')speak();else hush();}
}
function action(e){
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.wing!==undefined){wing=Number(b.dataset.wing);showWing();return;}
 if(b.dataset.place){
  const dest=b.dataset.place;
  if(S.busy)return;
  exit();
  if(dest===S.view)room(dest,true);else open(dest);
  APP.focus({preventScroll:true});return;
 }
 const cmd=b.dataset.house;
 if(cmd==='mode'){
  if(gate.open&&atDoor&&gate.querySelector('input').value.trim().length>=2)sign(gate.querySelector('input').value.trim());
  quick=!quick;exit();drawBar();
  if(quick){effects=false;voice=false;welcome.hidden=true;}
  else{room(S.view,true);hall(!name());}
 }else if(cmd==='hall')hall();
 else if(cmd==='guest'){sign('');arrive();}
 else if(cmd==='return'){exit();room(S.view,true);}
 else if(cmd==='talk'){if(host&&life?.speakWith())return;line=phrase(scene);drawWelcome();speak();welcome.querySelector('button').focus({preventScroll:true});}
 else if(cmd==='voice'){voice=!voice;speak();}
 else if(cmd==='sound'){effects=!effects;ambience();if(effects&&!ctx){try{ctx=new AudioContext();}catch{effects=false;}}sound();}
 else if(cmd==='motion'){motion=!motion;set('motion',motion?'on':'off');}
 sync();
}
for(const parent of [bar,welcome,gate])parent.addEventListener('click',action);
gate.addEventListener('cancel',e=>{e.preventDefault();exit();room(S.view,true);});
pref.addEventListener?.('change',sync);
document.addEventListener('visibilitychange',()=>{if(document.hidden)hush();ambience();});
setInterval(()=>{if(gate.open)gate.querySelector('time').textContent=clock();},15000);
try{
 life=window.mountLiving?.({gate,bar,welcome,roomName,reduced,sound,noise,effects:()=>effects,quick:()=>quick,hush,get,set,clock,
  go:dest=>{if(gate.open)exit();if(dest===S.view)room(dest,true);else open(dest);APP.focus({preventScroll:true});},
  say:message=>{line=message||phrase(scene);drawWelcome();speak();}
 });
}catch(e){console.warn('Estate extras unavailable',e);}
window.MidnightEstate={room,ledger:()=>life?.ledger(),receipt(path,data,meta={}){
 life?.receipt(path,data,meta);
 if(quick||gate.open||welcome.hidden||data.alreadyProcessed||data.unchanged)return;
 const reply={'shop-buy':'That’s in the book. Keep the receipt.','payment':'Receipt updated. Check the balance before you go.','megan-heist-save':'That one’s on the board. I’ve got the crew list.','armoury-checkout':'Signed out. I want it back in one piece.','armoury-checkin':'Back on the rack. We’re square.','david-save':'Filed. I’ll keep an eye on that one.','ana-garage-save':'I’ve marked it on my map.','stock':'Count updated. That’s one less shelf to worry about.','production':'Production report filed.'}[path];
 if(reply){line=reply;drawWelcome();speak();}
}};
window.speechSynthesis?.getVoices();
drawBar();room(S.view);counts.clear();
})();

