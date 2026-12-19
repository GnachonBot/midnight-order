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
function total(){
 return selected().reduce((sum,p)=>sum+p.price*p.quantity,0);
}
function showAllowance(results){
 const a=S.allowance,hint=$('shop-allowance');
 if(!a||!hint)return;
 const lines=S.items.filter(i=>i.sku in a.limits).map(i=>i.name+' '+Math.max(0,a.limits[i.sku]-(a.used[i.sku]||0))+' left');
 const pool='group:joints';
 if(pool in a.limits){
  const left=Math.max(0,a.limits[pool]-(a.used[pool]||0));
  const qty=results.filter(i=>i.group==='joints').reduce((n,i)=>n+i.quantity,0);
  lines.unshift('All joints combined · '+left+' of '+a.limits[pool]+' left · '+qty+' in basket · '+(qty>left?'Remove '+(qty-left)+' to stay within the limit':(left-qty)+' after checkout'));
 }
 hint.textContent=lines.length?lines.join(' • ')+' · Resets '+new Date(a.window.end).toLocaleString():'No limits on this name.';
}
function update(){
 const results=selected(),amount=total();
 showAllowance(results);
 $('shop-lines').innerHTML=results.length?results.map(row=>
  '<div class="fs-basket-row"><span>'+safe(row.name)+' × '+fmt(row.quantity)+'</span><strong>'+money(row.price*row.quantity)+'</strong></div>').join(''):
  '<p class="fs-empty">Add stock from the shop shelves to build a receipt.</p>';
 $('shop-total').textContent=money(amount);
 const validation=results.length&&results.every(x=>Number.isInteger(x.quantity)&&x.quantity>0&&x.quantity<=count(x.sku));
 $('shop-submit').disabled=!validation||!S.connected||!S.ready||S.saving;
 const freeOrder=results.length>0&&amount===0;
 $('shop-submit').textContent=freeOrder?'✚ CONFIRM FREE BANDAGES':'◈ CONFIRM & RECORD PURCHASE';
 // Free-only bandage orders never create a payable balance.
 root().querySelector('.fs-payment').style.display=freeOrder?'none':'';
 $('shop-stock-count').textContent=fmt(S.items.reduce((sum,x)=>sum+Math.max(0,count(x.sku)),0));
 root().querySelectorAll('[data-shop-in-stock]').forEach(el=>el.textContent=fmt(count(el.dataset.shopInStock)));
 $('shop-help').textContent=validation?(freeOrder?
  'Bandages are FREE. This records the stock deduction with no payment or bank change.':
  'Ready to record '+fmt(results.reduce((s,p)=>s+p.quantity,0))+
  ' items at fixed in-game prices. Unpaid is selected by default.'):
  'Choose available items, using whole quantities no higher than the shared stock.';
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
    '<span>⛨ ARMOUR PLATES <b>$900 EACH</b></span>'+ 
    '<span>✚ OTHER MEDICAL <b>$50 EACH</b></span>'+ 
    '<span>✚ BANDAGES <b>FREE</b></span>'+
    '<span>✓ SHARED STOCK & BANK</span><span>◫ STOCK ON HAND <b id="shop-stock-count">0</b></span></div></div><div class="fs-shop-seal" aria-hidden="true">MO<small>SHOP</small></div></header>'+
   '<div id="shop-backend-status" class="fs-warning">'+
     (!S.connected?'The Cloudflare Worker is disconnected; shopping receipts cannot be saved.':
       S.error||'Checking the updated shop backend before enabling checkout…')+'</div>'+
   '<div class="fs-layout"><section class="fs-shelves"><nav class="fs-filters" aria-label="Filter shop goods">'+
     CATEGORIES.map(([key,label])=>'<button type="button" data-shop-filter="'+key+'" class="'+(S.filter===key?'active':'')+'">'+label+'</button>').join('')+'</nav>'+
   '<div class="fs-grid" id="shop-products"></div></section>'+
   '<aside class="fs-receipt"><span class="fs-receipt-subtitle">CLASSIFIED / CHECKOUT 001</span><h2>FAMILY RECEIPT</h2>'+
    '<div class="fs-basket" id="shop-lines"></div>'+
    '<div class="fs-total"><span>ORDER TOTAL</span><strong id="shop-total">$0.00</strong></div>'+
    '<label class="fs-field">BUYER<input type="text" maxlength="80" id="shop-buyer" placeholder="Who is buying?" required></label>'+
    '<label class="fs-field">SELLING RP MEMBER<input type="text" maxlength="80" id="shop-seller" placeholder="Who made the sale?"></label>'+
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
 root().addEventListener('click',click);
 root().addEventListener('input',e=>{
  if(e.target.matches('[data-shop-qty]')){
   S.cart.set(e.target.dataset.shopQty,Number(e.target.value||0));update();
  }
 });
 $('shop-submit').addEventListener('click',()=>void submit());
 const input=$('shop-buyer'),hint=document.createElement('p');
 S.allowance=null;hint.id='shop-allowance';hint.setAttribute('aria-live','polite');input.parentElement.after(hint);
 let timer;
 input.oninput=()=>{
  clearTimeout(timer);S.allowance=null;hint.textContent='';
  const buyer=input.value.trim();if(!buyer||!S.allowances)return;
  timer=setTimeout(async()=>{
   try{
    const a=await S.api('allowance',{method:'POST',body:JSON.stringify({buyer})});
    if(!input.isConnected||input.value.trim()!==buyer)return;
    S.allowance=a;showAllowance(selected());
    const delay=Date.parse(a.window.end)-Date.now();
    if(delay>0)timer=setTimeout(()=>{if(input.isConnected)input.oninput();},delay+500);
   }catch{if(input.value.trim()===buyer)hint.textContent='Allowances will be checked at the counter.';}
  },350);
 };
 $('shop-seller').value=document.getElementById('rp-name')?.value||'';
 products();update();
}
function products(){
 const target=$('shop-products');
 target.innerHTML=S.items.filter(x=>S.filter==='all'||x.group===S.filter).map(x=>{
  const qty=Math.max(0,Math.floor(count(x.sku)));
  const icon=x.group==='joints'?'❧':x.group==='medical'?'✚':x.group==='gear'?'⛨':'⚗';
  return '<article class="fs-product '+safe(x.group)+(x.price===0?' fs-free':'')+'"><div class="fs-product-top"><span class="fs-item-icon">'+icon+'</span>'+
    '<span class="fs-item-group">'+safe(x.tag)+'</span></div>'+
    '<h3>'+safe(x.name)+'</h3><div class="fs-price">'+(x.price===0?'FREE':money(x.price))+
    (x.price===0?' <small>/ BANDAGE</small>':' <small>/ EACH</small>')+'</div>'+
    '<div class="fs-product-bottom"><span>IN STOCK <b data-shop-in-stock="'+safe(x.sku)+'">'+fmt(qty)+'</b></span>'+
    '<label>QTY <input type="number" inputmode="numeric" min="0" max="'+qty+'" step="1" data-shop-qty="'+safe(x.sku)+'" value="'+(S.cart.get(x.sku)||0)+'"'+(qty===0?' disabled':'')+'></label></div></article>';
 }).join('');
}
async function verify(){
 S.ready=false;update();
 if(!S.connected){S.error='Cloudflare is disconnected; shop checkout cannot save.';}
 else try{
   const v=await S.api('shop-catalog');
   S.allowances=v.allowances===true;if($('shop-buyer')?.value)$('shop-buyer').oninput();
   S.ready=v.priceRulesVersion==='armour-plates-900-v1'&&
     S.items.every(item=>v.prices?.[item.sku]===item.price*100);
   S.error=S.ready?'':'The Cloudflare Worker has outdated Family Shop prices. Checkout is disabled until Armour Plates are $900, Molly $100 and bandages free on the server.';
 }catch(e){S.error='The updated Family Shop Worker has not been deployed. Checkout is disabled to prevent an incorrect charge: '+e.message;}
 const banner=$('shop-backend-status');
 if(banner){banner.textContent=S.error||(S.ready?'✓ Prices checked • the shelves and books are open.':'');banner.classList.toggle('fs-backend-ok',S.ready);}
 update();
}
function click(e){
 const filter=e.target.closest('[data-shop-filter]')?.dataset.shopFilter;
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
 const totalValue=total();
 if(!confirm('RECORD FAMILY SHOP PURCHASE?\n\n'+items.map(p=>p.name+' × '+p.quantity+' = '+money(p.price*p.quantity)).join('\n')+
  '\n\nTOTAL: '+money(totalValue)+(totalValue===0?'\nFREE • NO PAYMENT DUE':'\nPAID: '+status.toUpperCase())+
  '\n\nStock is deducted now. Only already-paid non-free sales credit the joint bank.'))return;
 S.saving=true;update();
 try{
  const reply=await S.api('shop-buy',{method:'POST',body:JSON.stringify({
   id:S.pendingId||(S.pendingId=S.makeRef()),actor,buyer,seller,items:items.map(x=>({sku:x.sku,quantity:x.quantity})),
   paymentStatus:status,notes:$('shop-notes').value.trim()
  })});
  S.pendingId='';S.cart.clear();
  S.notify('Shop receipt saved • '+money((reply.totalCents||0)/100)+
   (reply.discordPosted?' • Discord confirmed':' • Discord delivery needs checking'),'success');
  if(S.refresh)await S.refresh(true);else render();
 }catch(e){S.notify('Shop purchase was not confirmed: '+e.message+' Check the report log before retrying.','error');}
 finally{S.saving=false;update();}
}
window.MIDNIGHT_FAMILY_SHOP=Object.freeze({mount:opts=>{
  Object.assign(S,opts);S.ready=false;S.error='';render();void verify();
}});
})();