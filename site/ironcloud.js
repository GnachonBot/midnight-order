(()=>{"use strict";
const C={api:null,actor:null,notify:null,makeRef:null,esc:null,connected:false,
 data:null,loading:false,error:'',tab:'overview',busy:false};
const $=id=>document.getElementById(id),root=()=>$('ironcloud-root');
const safe=x=>C.esc(String(x??''));
const fmt=n=>Number(n||0).toLocaleString('en-US');
const when=x=>x?new Date(x).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—';
function list(){return C.data||{balance:0,events:[],wallets:[],claims:[],lastCollection:null};}
function countdown(){
 const last=list().lastCollection;
 if(!last)return 'NO COLLECTION ON FILE';
 if(last.reminded_at)return 'NEXT COLLECTION DUE • '+when(last.due_at);
 return new Date(last.due_at)<=new Date()?'COLLECTION OVERDUE • '+when(last.due_at):
  'NEXT COLLECTION • '+when(last.due_at);
}
function html(){
 const app=$('app');if(!app)return;
 const d=list(),received=d.events.filter(e=>e.delta>0).reduce((a,e)=>a+e.delta,0),
   spent=d.events.filter(e=>e.delta<0).reduce((a,e)=>a-e.delta,0),
   pending=d.claims.filter(e=>e.status==='pending').reduce((a,e)=>a+e.amount,0);
 app.innerHTML='<div class="ic-root" id="ironcloud-root" aria-label="Rick’s IronCloud Delirium command terminal">'+
  '<div class="ic-scanlines" aria-hidden="true"></div>'+
  '<header class="ic-head"><div><span class="ic-eyebrow">MIDNIGHT_ORDER://IRONKEEPER/RICK</span>'+
   '<h1>IRON<span>CLOUD</span><small> v.DLR</small></h1>'+
   '<p>INTERNAL DELIRIUM NETWORK // ENCRYPTED RP TREASURY ARCHIVE</p></div>'+
   '<div class="ic-head-status"><span class="ic-led"></span> '+(C.error?'LINK FAILURE':'SYSTEM READY')+
   '<small>DEFICTIONALISED RP TERMINAL • NO REAL WALLETS</small></div></header>'+
  '<section class="ic-overview">'+
   '<article class="ic-balance"><div><span>SHARED DELIRIUM VAULT</span><small>LIVE RECONCILED D1 LEDGER</small></div>'+
    '<strong>'+fmt(d.balance)+' <em>D</em></strong><small>AVAILABLE • '+fmt(Math.max(0,d.balance-pending))+
     ' D AFTER ALL UNPAID COKE REQUESTS</small></article>'+
   '<article class="ic-stat"><span>TOTAL CREDITED (RECENT)</span><strong>+'+fmt(received)+' D</strong><small>Heists, collections, deposits</small></article>'+
   '<article class="ic-stat"><span>TOTAL DEBITED (RECENT)</span><strong>−'+fmt(spent)+' D</strong><small>Checkouts and confirmed Coke pay</small></article>'+
   '<article class="ic-stat ic-liability"><span>COKE CLAIMS UNPAID</span><strong>'+fmt(pending)+' D</strong><small>800 D for each requested run</small></article>'+
  '</section>'+
  (C.error?'<div class="ic-alert">⚠ '+safe(C.error)+'</div>':'')+
  '<div class="ic-menu" role="tablist" aria-label="IronCloud controls">'+
   [['overview','⌘ CONSOLE'],['wallets','▣ WALLETS'],['collect','◷ COLLECT D'],
    ['checkout','¤ CHECKOUT'],['coke','◆ COKE PAYOUTS']].map(([id,t])=>
    '<button type="button" role="tab" data-ic-tab="'+id+'" aria-selected="'+(C.tab===id)+
      '" class="'+(C.tab===id?'on':'')+'">'+t+'</button>').join('')+
   '<button type="button" id="ic-sync" class="ic-refresh">↻ SYNC</button></div>'+
  '<div class="ic-workspace"><div id="ic-panel" class="ic-panel"></div>'+
   '<aside class="ic-stream"><div class="ic-stream-title"><span>REAL-TIME / TRANSACTION FEED</span><b>● LIVE</b></div>'+
    '<div class="ic-ledger">'+(d.events.length?d.events.map(e=>
     '<article class="ic-event"><span class="ic-flow '+(e.delta>=0?'credit':'debit')+'">'+
      (e.delta>=0?'+':'−')+fmt(Math.abs(e.delta))+' D</span>'+
     '<div><strong>'+safe(e.title)+'</strong><small>'+safe(e.kind.toUpperCase())+' • '+safe(e.person||e.actor)+
     '</small><small>'+when(e.createdAt)+' • '+safe(e.sourceId)+'</small></div></article>').join(''):
     '<p class="ic-empty">No Delirium transactions recorded. The ledger starts at 0 D.</p>')+
    '</div></aside></div>'+
  '<footer class="ic-foot">[ IRONCLOUD :: RP NAMES ARE SELF-REPORTED ] &nbsp; // &nbsp; NO DOLLAR BANK TRANSFERS &nbsp; // &nbsp; NEVER ENTER REAL CRYPTO KEYS</footer></div>';
 root().addEventListener('click',handleClick);
 root().addEventListener('submit',e=>{if(e.target.id==='ic-form'){e.preventDefault();void submit();}});
 panel();
}
function panel(){
 const box=$('ic-panel');if(!box)return;
 const d=list();
 if(C.tab==='overview'){
  const last=d.lastCollection;
  box.innerHTML='<div class="ic-panel-head"><span>SYS.DASHBOARD</span><h2>THE IRONKEEPER’S VAULT</h2>'+
   '<p>Delirium is recorded in whole units, separately from dollar cash and stock.</p></div>'+
   '<div class="ic-dashboard-grid"><article><small>COLLECTION TIMER</small><strong>'+safe(countdown())+'</strong>'+
    '<button type="button" class="ic-action" data-ic-tab="collect">LOG COLLECTION ↗</button></article>'+
    '<article><small>REGISTERED WALLETS</small><strong>'+d.wallets.length+'</strong>'+
    '<button type="button" class="ic-action" data-ic-tab="wallets">WALLET DIRECTORY ↗</button></article>'+
    '<article><small>PENDING COKE RUN CLAIMS</small><strong>'+d.claims.filter(c=>c.status==='pending').length+'</strong>'+
    '<button type="button" class="ic-action" data-ic-tab="coke">REVIEW PAYOUTS ↗</button></article>'+
    '<article><small>CUSTOM CHECKOUT</small><strong>RICK / IRONKEEPER</strong>'+
    '<button type="button" class="ic-action" data-ic-tab="checkout">SPEND DELIRIUM ↗</button></article></div>'+
   '<p class="ic-footnote">New heists credit only The Family’s Delirium share here (20% by default). Crew Delirium stays outside this vault; old sealed heists keep their original credits. Coke requests are deducted only after payment is marked sent.</p>';
 }else if(C.tab==='wallets'){
  box.innerHTML='<div class="ic-panel-head"><span>SYS.IDENTITY/V1</span><h2>RP WALLET DIRECTORY</h2>'+
    '<p>Everyone can submit their in-game Delirium wallet number. This is a directory, not real wallet authentication.</p></div>'+
   '<form id="ic-form" data-action="wallet" class="ic-form">'+
    '<label>CHARACTER / RP NAME<input id="ic-wallet-member" maxlength="70" placeholder="e.g. Rick"></label>'+
    '<label>IN-GAME WALLET NUMBER<input id="ic-wallet-num" maxlength="110" placeholder="RP-DLR-12345" spellcheck="false" autocomplete="off"></label>'+
    '<input type="hidden" id="ic-wallet-revision" value="0"><button class="ic-action primary" type="submit">✦ SUBMIT / UPDATE WALLET</button>'+
    '<p class="ic-footnote">Only public in-game wallet references. Never enter actual passwords, recovery phrases or private keys.</p></form>'+
   '<section class="ic-wallet-grid">'+(d.wallets.length?d.wallets.map(w=>
    '<button type="button" class="ic-wallet" data-ic-wallet="'+safe(w.member)+'">'+
    '<span>◈ '+safe(w.member)+'</span><strong>'+safe(w.walletNumber)+'</strong>'+
    '<small>REV '+w.revision+' • UPDATED '+when(w.updatedAt)+'</small></button>').join(''):
    '<p class="ic-empty">No wallets registered yet.</p>')+'</section>';
 }else if(C.tab==='collect'){
  box.innerHTML='<div class="ic-panel-head"><span>SYS.COLLECTION/5H</span><h2>DELIRIUM COLLECTION</h2>'+
   '<p>The existing Collect D timer, Discord notice and five-hour reminder are preserved.</p></div>'+
   '<div class="ic-timer">'+safe(countdown())+'</div>'+
   '<form id="ic-form" data-action="collect" class="ic-form">'+
    '<label>DELIRIUM RECEIVED <small>WHOLE D UNITS</small><input id="ic-collect-amount" type="number" min="0" max="100000000" step="1" value="0" required></label>'+
    '<label>COLLECTION NOTES<input id="ic-collect-notes" maxlength="300" placeholder="Where the Delirium was collected"></label>'+
    '<button type="submit" class="ic-action primary">◷ CONFIRM COLLECTION & START 5-HOUR TIMER</button>'+
    '<p class="ic-footnote">This action posts the existing Collect D Discord reminder and credits the entered Delirium amount exactly once. Use 0 D for reminder-only collections.</p></form>';
 }else if(C.tab==='checkout'){
  box.innerHTML='<div class="ic-panel-head"><span>SYS.MARKET/SHOP</span><h2>RICK’S CUSTOM CHECKOUT</h2>'+
   '<p>Enter any RP supply or service Rick buys with Delirium. Spending removes it from the shared vault only after confirmation.</p></div>'+
   '<form id="ic-form" data-action="checkout" class="ic-form">'+
    '<label>ITEM / SERVICE NAME<input id="ic-item" maxlength="100" placeholder="e.g. Encrypted server parts" required></label>'+
    '<div class="ic-form-two"><label>PRICE IN DELIRIUM<input id="ic-cost" type="number" min="1" max="100000000" step="1" required></label>'+
    '<label>RP SELLER / PERSON<input id="ic-merchant" maxlength="70" placeholder="In-game supplier"></label></div>'+
    '<label>CHECKOUT NOTES<input id="ic-checkout-notes" maxlength="400" placeholder="Optional details"></label>'+
    '<button class="ic-action primary" type="submit">¤ CONFIRM DELIRIUM CHECKOUT</button></form>'+
   '<details class="ic-adjust"><summary>♙ Enter an existing opening balance / manual adjustment</summary>'+
     '<form id="ic-adjust-form" class="ic-form"><p class="ic-footnote">Use a manual deposit only when reconciling a documented RP amount. All adjustments appear in the audit trail.</p>'+
     '<label>DOCUMENTED REASON<input id="ic-adjust-reason" maxlength="100" placeholder="Existing in-game Delirium" required></label>'+
     '<label>AMOUNT TO CREDIT (D)<input id="ic-adjust-amount" type="number" min="1" max="100000000" step="1" required></label>'+
     '<button type="submit" class="ic-action" id="ic-adjust-save">＋ CREDIT OPENING BALANCE</button></form></details>';
   $('ic-adjust-form')?.addEventListener('submit',e=>{e.preventDefault();void submitAdjustment();});
 }else if(C.tab==='coke'){
  const claims=[...d.claims].sort((a,b)=>(a.status==='pending'?0:1)-(b.status==='pending'?0:1));
  box.innerHTML='<div class="ic-panel-head"><span>SYS.PAYABLES/COKE</span><h2>800 D COKE RUN CLAIMS</h2>'+
    '<p>Runner requests appear here. Confirm payment to deduct exactly 800 D, once, from the IronCloud vault.</p></div>'+
    '<div class="ic-claims">'+(claims.length?claims.map(c=>
      '<article class="ic-claim"><div><strong>'+safe(c.person)+'</strong>'+
      '<small>'+safe(c.runId)+' • REQUESTED '+when(c.claimedAt)+'</small>'+
      (c.paidAt?'<small>PAID BY '+safe(c.paidBy)+' • '+when(c.paidAt)+'</small>':'')+'</div>'+
      '<span class="ic-payout">'+fmt(c.amount)+' D</span>'+
      (c.status==='pending'?'<button type="button" class="ic-action" data-ic-pay="'+safe(c.runId)+'">✓ MARK PAID</button>':
        '<b class="ic-paid">✓ PAID</b>')+'</article>').join(''):
      '<p class="ic-empty">No Coke Run Delirium payment requests yet.</p>')+'</div>';
 }
}
async function load(){
 if(!C.connected){C.error='Cloudflare Worker is not connected. Deploy the latest Worker for IronCloud.';html();return;}
 C.loading=true;
 try{
  const r=await C.api('ironcloud');C.data=r;C.error='';
 }catch(e){C.error='IronCloud requires the updated Cloudflare Worker: '+e.message;}
 finally{C.loading=false;html();}
}
function handleClick(e){
 const tab=e.target.closest('[data-ic-tab]')?.dataset.icTab;
 if(tab){C.tab=tab;root().querySelectorAll('[data-ic-tab]').forEach(b=>{b.classList.toggle('on',b.dataset.icTab===tab);b.setAttribute('aria-selected',String(b.dataset.icTab===tab));});panel();return;}
 if(e.target.closest('#ic-sync')){void load();return;}
 const w=e.target.closest('[data-ic-wallet]')?.dataset.icWallet;
 if(w){
  const found=list().wallets.find(x=>x.member===w);
  if(found){$('ic-wallet-member').value=found.member;$('ic-wallet-num').value=found.walletNumber;
   $('ic-wallet-revision').value=found.revision;$('ic-wallet-member').focus();}
 }
 const run=e.target.closest('[data-ic-pay]')?.dataset.icPay;
 if(run)void pay(run);
}
async function call(path,body,success){
 if(C.busy)return;
 if(!C.connected||C.error||!C.data){
   C.notify('IronCloud is read-only until the new Cloudflare Worker responds successfully.','error');return;
 }
 C.busy=true;
 try{
  await C.api(path,{method:'POST',body:JSON.stringify(body)});
  C.notify(success,'success');await load();
 }catch(e){C.notify('IronCloud save failed: '+e.message,'error');}
 finally{C.busy=false;}
}
async function submit(){
 const form=$('ic-form');if(!form||C.busy)return;
 const actor=C.actor();if(!actor)return;
 const value=id=>$(id)?.value?.trim()||'';
 if(form.dataset.action==='wallet'){
  if(!value('ic-wallet-member')||!value('ic-wallet-num')){C.notify('Enter a member and in-game wallet number.','error');return;}
  await call('ironcloud-wallet',{member:value('ic-wallet-member'),walletNumber:value('ic-wallet-num'),
    actor,revision:Number(value('ic-wallet-revision')||0)},'Wallet directory entry saved.');
 }else if(form.dataset.action==='collect'){
  const amount=Number(value('ic-collect-amount'));
  if(!Number.isSafeInteger(amount)||amount<0){C.notify('Enter a whole Delirium amount.','error');return;}
  if(!confirm('CONFIRM D COLLECTION?\n\nAdd '+fmt(amount)+' D to IronCloud and restart the existing five-hour collection reminder?'))return;
  await call('d-collect',{id:C.makeRef(),actor,notes:value('ic-collect-notes'),
    deliriumAmount:amount},'D collection logged and IronCloud updated.');
 }else if(form.dataset.action==='checkout'){
  const amount=Number(value('ic-cost'));
  if(!Number.isSafeInteger(amount)||amount<=0||!value('ic-item')){C.notify('Enter an item and a whole Delirium price.','error');return;}
  if(!confirm('SPEND '+fmt(amount)+' D?\n\n'+value('ic-item')+'\n\nThis deducts currency from the shared IronCloud balance.'))return;
  await call('ironcloud-checkout',{id:C.makeRef(),actor,kind:'checkout',amount,
   title:value('ic-item'),person:value('ic-merchant'),notes:value('ic-checkout-notes')},
   'Rick’s checkout recorded; Delirium deducted.');
 }
}
async function submitAdjustment(){
 if(C.busy)return;
 const actor=C.actor();if(!actor)return;
 const reason=$('ic-adjust-reason')?.value?.trim()||'',amount=Number($('ic-adjust-amount')?.value);
 if(!reason||!Number.isSafeInteger(amount)||amount<=0){C.notify('Enter a reason and whole-number amount.','error');return;}
 if(!confirm('CREDIT '+fmt(amount)+' D to the existing IronCloud balance?\nReason: '+reason+
  '\n\nThis is recorded as a manual RP adjustment.'))return;
 await call('ironcloud-checkout',{id:C.makeRef(),actor,kind:'deposit',amount,
   title:reason,person:'IRONCLOUD OPENING BALANCE',notes:'Documented RP manual reconciliation'},
   'Opening Delirium credited in the audit ledger.');
}
async function pay(run){
 if(C.busy)return;
 const claim=list().claims.find(c=>c.runId===run);
 if(!claim)return;
 const actor=C.actor();if(!actor)return;
 if(!confirm('CONFIRM COKE PAYOUT?\n\n'+claim.person+' • '+fmt(claim.amount)+
  ' D\n\nThis deducts from the shared IronCloud balance and marks the request PAID.'))return;
 await call('ironcloud-pay',{runId:run,actor},'Coke Run payout marked paid exactly once.');
}
window.MIDNIGHT_IRONCLOUD=Object.freeze({mount:options=>{Object.assign(C,options);html();void load();}});
})();