(()=>{"use strict";
const S={api:null,actor:null,notify:null,esc:null,makeRef:null,connected:false,stock:null,refresh:null,config:null,
 filter:'all',items:[],cart:new Map(),pendingId:'',saving:false,ready:false,error:''};
const $=id=>document.getElementById(id),root=()=>$('family-shop-root'),safe=x=>S.esc(String(x??'')),
 money=x=>'$'+Number(x||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),
 fmt=x=>Number(x||0).toLocaleString('en-US');
const CATEGORIES=[['all','ALL GOODS'],['molly','MOLLY'],['medical','MEDICAL BAY'],['gear','ARMOUR'],['joints','JOINTS']];
function catalog(){
 const med=(S.config?.medicalSupplies||[]).map(x=>({sku:x.sku,name:x.name,group:'medical',price:x.sku==='med:bandages'?0:50,tag:'TINK / APOTHECARY'}));
 const gear=(S.config?.shopEquipment||[]).map(x=>({sku:x.sku,name:x.name,group:'gear',price:x.price,tag:'IRONKEEPER / EQUIPMENT'}));
 const joints=(S.config?.greenhouseJoints||[]).map(x=>({sku:x.sku,name:x.name,group:'joints',price:10,tag:'GREENHOUSE / FAMILY'}));
 return [{sku:'product:molly',name:'Molly Pills',group:'molly',price:100,tag:'TIFF / ALCHEMIST'},...med,...gear,...joints];
}
function count(sku){return Number((typeof S.stock==='function'?S.stock():{})?.[sku]||0);}
function selected(){
 return S.items.map(line=>({...line,quantity:Number(S.cart.get(line.sku)||0)}))
   .filter(p=>p.quantity>0);
}
function mission(){return !!(S.missions&&$('shop-mission')?.checked);}
function total(){
 if(mission())return 0;
 return selected().reduce((sum,p)=>sum+p.price*p.quantity,0);
}
function showAllowance(results){
 const a=S.allowance,hint=$('shop-allowance'),L=window.MO_LIMITS;
 if(!hint)return;
 const quantities=new Map(results.map(i=>[i.sku,i.quantity]));
 root().querySelectorAll('[data-shelf-limit]').forEach(el=>{
  const sku=el.dataset.shelfLimit;
  el.textContent=a?L.shelf(a,sku,quantities.get(sku)):'';
 });
 const receipt=$('shop-receipt-limit');
 receipt.textContent='';
 if(!a)return;
 const lines=[];
 if(L.pool in a.limits){
  const qty=results.filter(i=>i.group==='joints').reduce((n,i)=>n+i.quantity,0);
  lines.push('All joints combined · '+L.summary(a,L.pool,qty));
 }
 for(const i of S.items)if(i.sku in a.limits)lines.push(i.name+' · '+L.summary(a,i.sku,quantities.get(i.sku)));
 hint.innerHTML=(!$('shop-buyer').value.trim()?'<small>YOUR LIMITS · Enter a buyer to check their allowance.</small>':'')+L.header(a,S.limitName)+lines.map(t=>'<p>'+safe(t)+'</p>').join('')+(lines.length?'':'<p>No purchase limits set.</p>');
 receipt.textContent=($('shop-buyer').value.trim()?'Buyer · ':'Buyer not set. Showing limits for ')+S.limitName+' · Resets '+L.local(a.window.end);
}
function update(){
 if(!root())return;
 const results=selected(),amount=total();
 showAllowance(results);
 $('shop-lines').innerHTML=results.length?results.map(row=>
  '<div class="fs-basket-row"><span>'+safe(row.name)+' × '+fmt(row.quantity)+'</span><strong>'+money(mission()?0:row.price*row.quantity)+'</strong></div>').join(''):
  '<p class="fs-empty">Add stock from the shop shelves to build a receipt.</p>';
 $('shop-total').textContent=money(amount);
 const validation=results.length&&results.every(x=>Number.isInteger(x.quantity)&&x.quantity>0&&x.quantity<=count(x.sku));
 $('shop-submit').disabled=!validation||!S.connected||!S.ready||S.saving;
 const freeOrder=results.length>0&&amount===0;
 $('shop-submit').textContent=mission()?'CONFIRM FREE MISSION ISSUE':freeOrder?'✚ CONFIRM FREE BANDAGES':'◈ CONFIRM & RECORD PURCHASE';
 // Free-only bandage orders never create a payable balance.
 root().querySelector('.fs-payment').style.display=freeOrder?'none':'';
 $('shop-stock-count').textContent=fmt(S.items.reduce((sum,x)=>sum+Math.max(0,count(x.sku)),0));
 root().querySelectorAll('[data-shop-in-stock]').forEach(el=>el.textContent=fmt(count(el.dataset.shopInStock)));
 $('shop-help').textContent=validation?(mission()?'Mission issue · no charge or payment due. Stock and limits still apply.':freeOrder?
  'Bandages are FREE. This records the stock deduction with no payment or bank change.':
  'Ready to record '+fmt(results.reduce((s,p)=>s+p.quantity,0))+
  ' items at fixed in-game prices. Unpaid is selected by default.'):
  'Choose available items, using whole quantities no higher than the shared stock.';
}
// Loans use the vault ledger and never enter a sales receipt.
function armouryDesk(){
 const form=$('fs-loan'),weapon=$('fs-weapon'),qty=$('fs-qty'),person=$('fs-member'),
   save=$('fs-issue'),status=$('fs-loan-status'),refresh=$('fs-reload');
 person.value=($('shop-buyer').value.trim()||$('rp-name').value.trim()).slice(0,70);
 let items=[],busy=false;
 function validate(){
   const item=items.find(i=>i.id===weapon.value);
   qty.max=item?.available||0;
   save.disabled=busy||!item||!person.value.trim()||!qty.validity.valid;
 }
 async function loadEquipment(message=''){
   const previous=weapon.value;
   items=[];weapon.disabled=refresh.disabled=true;validate();
   status.textContent=message||'Checking the Armoury…';
   try{
     const data=await S.api('armoury');
     if(!form.isConnected)return;
     items=data.items.filter(i=>['weapon','armour'].includes(i.type)&&i.active&&i.condition!=='damaged'&&i.available>0)
       .sort((a,b)=>a.title.localeCompare(b.title));
     weapon.replaceChildren(new Option(items.length?'Select equipment':'None available',''));
     for(const [type,label] of [['armour','Body armour'],['weapon','Weapons']]){
       const group=document.createElement('optgroup');
       group.label=label;
       for(const i of items.filter(i=>i.type===type))group.append(new Option(i.title+' · '+(i.serial||i.location||i.id.slice(-6))+' · '+fmt(i.available)+' ready',i.id));
       if(group.children.length)weapon.append(group);
     }
     if(items.some(i=>i.id===previous))weapon.value=previous;
     weapon.disabled=!items.length;
     status.textContent=message||'Loan only · Return in Iron Armoury. No charge.';
   }catch{status.textContent=(message+' Could not refresh equipment. Check the Armoury.').trim();}
   finally{refresh.disabled=false;validate();}
 }
 refresh.onclick=()=>void loadEquipment();
 form.oninput=validate;
 form.onsubmit=async e=>{
   e.preventDefault();validate();
   if(save.disabled)return;
   const actor=S.actor();if(!actor)return;
   const item=items.find(i=>i.id===weapon.value),quantity=qty.valueAsNumber,member=person.value.trim();
   busy=true;save.disabled=refresh.disabled=weapon.disabled=qty.disabled=person.disabled=true;
   status.textContent='Recording loan…';
   try{
     const response=await S.api('armoury-checkout',{method:'POST',body:JSON.stringify({
       id:S.makeRef(),actor,itemId:item.id,quantity,person:member,purpose:'Family Shop'
     })});
     const msg='Checked out '+quantity+' × '+item.title+' to '+member+'.';
     S.notify(response.discordPosted===false?msg+' Check Discord delivery.':msg,response.discordPosted===false?'info':'success');qty.value='1';weapon.value='';
     await loadEquipment(msg);
   }catch(err){
     items=[];refresh.disabled=false;
     status.textContent='Loan unconfirmed. Check Iron Armoury before retrying. '+err.message;
   }finally{busy=qty.disabled=person.disabled=false;validate();}
 };
 if(S.connected)void loadEquipment();
 else status.textContent='Connect to the Armoury to check out equipment.';
}
function render(){
 const app=$('app');if(!app)return;
 S.items=catalog();
 app.innerHTML='<div class="fs-root" id="family-shop-root">'+
   '<header class="fs-hero"><div><span class="fs-overline">THE MIDNIGHT ORDER / FAMILY STOREFRONT</span>'+
   '<h1>FAMILY <em>SHOP</em></h1>'+
   '<p>One basket, one buyer, one receipt. Check the order before signing.</p>'+
   '<div class="fs-pricing"><span>◈ ALL JOINTS <b>$10 EACH</b></span>'+
    '<span>⚗ MOLLY <b>$100 EACH</b></span>'+
    '<span>⛨ ARMOUR PLATES <b>$900 EACH</b></span><span>⚒ ARMOUR REPAIR KITS <b>$900 EACH</b></span>'+ 
    '<span>✚ OTHER MEDICAL <b>$50 EACH</b></span>'+ 
    '<span>✚ BANDAGES <b>FREE</b></span>'+
    '<span>✓ SHARED STOCK & BANK</span><span>◫ STOCK ON HAND <b id="shop-stock-count">0</b></span></div></div><div class="fs-shop-seal" aria-hidden="true">MO<small>SHOP</small></div></header>'+
   '<form id="fs-loan" aria-label="Weapon and body armour checkout">'+
    '<div><b>RICK’S ARMOURY · WEAPONS &amp; BODY ARMOUR</b><small id="fs-loan-status" role="status"></small></div>'+
    '<label>LOAN EQUIPMENT<select id="fs-weapon" required disabled></select></label>'+
    '<label>ISSUE TO<input id="fs-member" list="known-members" maxlength="70" required></label>'+
    '<label>QTY<input id="fs-qty" type="number" min="1" step="1" required value="1"></label>'+
    '<button id="fs-issue" type="submit" disabled>Check out</button>'+
    '<button type="button" id="fs-reload" disabled aria-label="Refresh equipment">↻</button>'+
    '<button type="button" data-go="armoury">Armoury ↗</button></form>'+
   '<div id="shop-backend-status" class="fs-warning">'+
     (!S.connected?'The Cloudflare Worker is disconnected; shopping receipts cannot be saved.':
       S.error||'Checking the updated shop backend before enabling checkout…')+'</div>'+
   '<section class="fs-limits" aria-label="Shop limits"><div><label class="fs-field">BUYER<input type="text" maxlength="80" id="shop-buyer" list="known-members" placeholder="Choose or type a buyer" required></label>'+
   '<button type="button" id="shop-self">Use my name</button> <button type="button" id="shop-check">Refresh limits</button></div><div id="shop-allowance" role="status">Checking limits…</div></section>'+
   '<div class="fs-layout"><section class="fs-shelves"><nav class="fs-filters" aria-label="Filter shop goods">'+
     CATEGORIES.map(([key,label])=>'<button type="button" data-shop-filter="'+key+'" class="'+(S.filter===key?'active':'')+'">'+label+'</button>').join('')+'</nav>'+
   '<div class="fs-grid" id="shop-products"></div></section>'+
   '<aside class="fs-receipt"><span class="fs-receipt-subtitle">CHECKOUT • CURRENT ORDER</span><h2>FAMILY RECEIPT</h2>'+
    '<div class="fs-basket" id="shop-lines"></div>'+
    '<div class="fs-total"><span>ORDER TOTAL</span><strong id="shop-total">$0.00</strong></div>'+
    '<div id="shop-receipt-limit"></div><button type="button" id="shop-edit-buyer">Set or change buyer ↑</button>'+
    '<label class="fs-field">SELLER<input type="text" maxlength="80" id="shop-seller" placeholder="Who made the sale?"></label>'+
    '<div id="shop-mission-wrap" hidden><label><input type="checkbox" id="shop-mission"> Free checkout for mission supplies</label><label class="fs-field">MISSION NAME<input id="shop-mission-name" maxlength="90" disabled></label></div>'+
    '<fieldset class="fs-payment"><legend>HAS THE GROUP RECEIVED PAYMENT?</legend>'+
      '<label class="fs-unpaid"><input name="shop-status" type="radio" value="unpaid" checked> <span>✕ NOT PAID • OWES THE GROUP</span></label>'+
      '<label class="fs-unpaid"><input name="shop-status" type="radio" value="pending"> <span>◷ PENDING • PAYMENT TO COME</span></label>'+
      '<label class="fs-paid"><input name="shop-status" type="radio" value="paid"> <span>✓ PAID • ALREADY SENT TO THE BANK</span></label>'+
    '</fieldset>'+
    '<label class="fs-field">RECEIPT NOTES (OPTIONAL)<input id="shop-notes" maxlength="400" placeholder="In-game sale details"></label>'+
    '<p class="fs-hint" id="shop-help"></p>'+
    '<button type="button" id="shop-submit" class="fs-checkout" disabled>◈ CONFIRM & RECORD PURCHASE</button>'+
    '<p class="fs-footnote">Free bandages never create a bill. Paid sales credit the dollar bank once; unpaid and pending charges appear in Payments. Stock is removed when a sale or free issue is recorded.</p>'+
    '<div class="fs-links"><button type="button" data-go="payment">PAYMENTS ↗</button>'+
     '<button type="button" data-go="stock">STOCK ↗</button>'+
     '<button type="button" data-go="medical">MEDICAL BAY ↗</button></div>'+
   '</aside></div>'+
   '<p class="fs-disclaimer">Fictional GTA V roleplay shop only. No real goods, money transfers or medical advice.</p>'+
   '</div>';
 $('shop-mission').onchange=()=>{$('shop-mission-name').disabled=!mission();update();};
 root().addEventListener('click',click);
 root().addEventListener('input',e=>{
  if(e.target.matches('[data-shop-qty]')){
   S.cart.set(e.target.dataset.shopQty,Number(e.target.value||0));update();
  }
 });
 $('shop-submit').addEventListener('click',()=>void submit());
 const input=$('shop-buyer'),hint=$('shop-allowance'),sign=$('rp-name');
 S.allowance=null;S.allowances=false;
 let timer,version=0;
 const load=()=>{
  const request=++version;
  clearTimeout(timer);clearInterval(hint.limitTimer);
  S.allowance=null;showAllowance(selected());
  const buyer=input.value.trim()||sign.value.trim();
  if(!S.allowances){hint.textContent='Limits unavailable until the updated Worker is connected.';return;}
  if(!buyer){hint.textContent='Enter a buyer above or sign your name to see your limits and local reset time.';return;}
  hint.textContent='Checking limits…';
  timer=setTimeout(async()=>{
   try{
    const a=await S.api('allowance',{method:'POST',body:JSON.stringify({buyer})});
    if(!input.isConnected||request!==version)return;
    S.limitName=buyer;S.allowance=a;showAllowance(selected());
    window.MO_LIMITS.watch(hint,a.window,load);
   }catch{if(request===version)hint.textContent='Could not load limits. Refresh limits to try again.';}
  },320);
 };
 input.oninput=load;
 $('shop-self').onclick=()=>{
  if(sign.value.trim().length<2){sign.focus();S.notify('Enter your character name once at the top.','error');return;}
  input.value=sign.value.trim();load();
 };
 $('shop-check').onclick=load;
 $('shop-edit-buyer').onclick=()=>input.focus();
 $('shop-edit-buyer').textContent='Set or change buyer ↑';
 $('shop-seller').value=document.getElementById('rp-name')?.value||'';
 products();update();armouryDesk();
}
function products(){
 const target=$('shop-products');
 target.innerHTML=(S.filter==='gear'?'<article class="fs-product gear"><span class="fs-item-group">RICK’S IRON ARMOURY</span><h3>Body armour</h3><div class="fs-price">LOAN</div><p>Return through Rick’s Armoury.</p><button type="button" class="button" id="fs-borrow">Choose armour ↑</button></article>':'')+S.items.filter(x=>S.filter==='all'||x.group===S.filter).map(x=>{
  const qty=Math.max(0,Math.floor(count(x.sku)));
  const icon=x.group==='joints'?'❧':x.group==='medical'?'✚':x.group==='gear'?'⛨':'⚗';
  return '<article class="fs-product '+safe(x.group)+(x.price===0?' fs-free':'')+'"><div class="fs-product-top"><span class="fs-item-icon">'+icon+'</span>'+
    '<span class="fs-item-group">'+safe(x.tag)+'</span></div>'+
    '<h3>'+safe(x.name)+'</h3><div class="fs-price">'+(x.price===0?'FREE':money(x.price))+
    (x.price===0?' <small>/ BANDAGE</small>':' <small>/ EACH</small>')+'</div>'+
    '<div class="fs-shelf-limit" data-shelf-limit="'+safe(x.sku)+'"></div>'+
    '<div class="fs-product-bottom"><span>IN STOCK <b data-shop-in-stock="'+safe(x.sku)+'">'+fmt(qty)+'</b></span>'+
    '<label>QTY <input type="number" inputmode="numeric" min="0" max="'+qty+'" step="1" data-shop-qty="'+safe(x.sku)+'" value="'+(S.cart.get(x.sku)||0)+'"'+(qty===0?' disabled':'')+'></label></div></article>';
 }).join('');
}
async function verify(){
 S.ready=false;update();
 if(!S.connected){$('shop-buyer')?.oninput();S.error='Cloudflare is disconnected; shop checkout cannot save.';}
 else try{
   const original=root(),v=await S.api('shop-catalog');if(original!==root())return;
   S.missions=v.missions===true;$('shop-mission-wrap').hidden=!S.missions;
   S.allowances=v.allowances===true;$('shop-buyer')?.oninput();
   // Keep existing checkout working during the separate Worker rollout.
   S.items=S.items.filter(i=>!['med:medical_kit','med:trauma_kit','gear:armour_repair_kit'].includes(i.sku)||i.sku in (v.prices||{}));
   products();
   S.ready=v.priceRulesVersion==='armour-plates-900-v1'&&
     S.items.every(item=>v.prices?.[item.sku]===item.price*100);
   S.error=S.ready?'':'The Cloudflare Worker has outdated Family Shop prices. Checkout is disabled until armour plates and repair kits are $900, Molly $100 and bandages free on the server.';
 }catch(e){$('shop-buyer')?.oninput();S.error='The updated Family Shop Worker has not been deployed. Checkout is disabled to prevent an incorrect charge: '+e.message;}
 const banner=$('shop-backend-status');
 if(banner){banner.textContent=S.error||(S.ready?'✓ Prices checked • the shelves and books are open.':'');banner.classList.toggle('fs-backend-ok',S.ready);}
 update();
}
function click(e){
 const filter=e.target.closest('[data-shop-filter]')?.dataset.shopFilter;
 if(e.target.closest('#fs-borrow')){
  $('fs-loan').scrollIntoView({block:'center'});
  if(!$('fs-weapon').disabled)$('fs-weapon').focus();
  return;
 }
 if(filter){
  S.filter=filter;root().querySelectorAll('[data-shop-filter]').forEach(b=>b.classList.toggle('active',b.dataset.shopFilter===filter));
  products();update();return;
 }
}
async function submit(){
 if(S.saving||!S.connected||!S.ready){
   if(!S.ready)S.notify('Checkout requires the updated Cloudflare Worker to confirm all Family Shop prices, including $900 Armour Plates.','error');
   return;
 }
 const items=selected();
 if(!items.length||items.some(p=>!Number.isInteger(p.quantity)||p.quantity<1||p.quantity>count(p.sku))){
  S.notify('Choose available whole-number quantities before saving.','error');return;
 }
 const buyer=$('shop-buyer').value.trim(),seller=$('shop-seller').value.trim()||document.getElementById('rp-name').value.trim();
 const status=total()===0?'na':root().querySelector('[name="shop-status"]:checked')?.value||'unpaid';
 if(!buyer){S.notify('Enter the RP name of the member buying.','error');$('shop-buyer').focus();return;}
 const actor=S.actor();if(!actor)return;
 const totalValue=total(),missionName=mission()?$('shop-mission-name').value.trim():'';
 if(mission()&&!missionName){S.notify('Enter the mission name.','error');return;}
 if(!confirm((mission()?'FREE MISSION ISSUE · '+missionName+' FOR ':'RECORD FAMILY SHOP PURCHASE FOR ')+buyer+'?\n\n'+items.map(p=>p.name+' × '+p.quantity+' = '+money(mission()?0:p.price*p.quantity)).join('\n')+
  '\n\nTOTAL: '+money(totalValue)+(totalValue===0?'\nFREE • NO PAYMENT DUE':'\nPAID: '+status.toUpperCase())+
  '\n\nStock is deducted now. Only already-paid non-free sales credit the joint bank.'))return;
 S.saving=true;update();
 try{
  const reply=await S.api('shop-buy',{method:'POST',body:JSON.stringify({
   id:S.pendingId||(S.pendingId=S.makeRef()),actor,buyer,seller,items:items.map(x=>({sku:x.sku,quantity:x.quantity})),
   mission:mission(),missionName,paymentStatus:status,notes:$('shop-notes').value.trim()
  })});
  S.pendingId='';S.cart.clear();
  S.notify('Shop receipt saved • '+money((reply.totalCents||0)/100)+
   (reply.discordPosted?' • Discord confirmed':' • Discord delivery needs checking'),'success');
  if(S.refresh)await S.refresh(true);else render();
 }catch(e){$('shop-buyer')?.oninput();S.notify('Shop purchase was not confirmed: '+e.message.replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z/g,window.MO_LIMITS.local)+' Check the report log before retrying.','error');}
 finally{S.saving=false;update();}
}
document.addEventListener('input',e=>{
 if(e.target.id==='rp-name'&&root()&&!$('shop-buyer').value.trim())$('shop-buyer').oninput();
});
window.MIDNIGHT_FAMILY_SHOP=Object.freeze({mount:opts=>{
  Object.assign(S,opts);S.ready=false;S.error='';render();void verify();
}});
})();