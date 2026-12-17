(()=>{"use strict";
const S={api:null,actor:null,notify:null,esc:null,makeRef:null,connected:false,stock:null,refresh:null,config:null,
 filter:'all',items:[],saving:false};
const $=id=>document.getElementById(id),root=()=>$('family-shop-root'),safe=x=>S.esc(String(x??'')),
 money=x=>'$'+Number(x||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),
 fmt=x=>Number(x||0).toLocaleString('en-US');
const CATEGORIES=[['all','ALL GOODS'],['molly','MOLLY'],['medical','MEDICAL BAY'],['joints','JOINTS']];
function catalog(){
 const med=(S.config?.medicalSupplies||[]).map(x=>({sku:x.sku,name:x.name,group:'medical',price:50,tag:'TINK / APOTHECARY'}));
 const joints=(S.config?.greenhouseJoints||[]).map(x=>({sku:x.sku,name:x.name,group:'joints',price:10,tag:'GREENHOUSE / FAMILY'}));
 return [{sku:'product:molly',name:'Molly Pills',group:'molly',price:50,tag:'TIFF / ALCHEMIST'},...med,...joints];
}
function count(sku){return Number((typeof S.stock==='function'?S.stock():{})?.[sku]||0);}
function selected(){
 return [...root().querySelectorAll('[data-shop-qty]')].map(input=>{
  const line=S.items.find(x=>x.sku===input.dataset.shopQty);
  return {...line,quantity:Number(input.value||0)};
 }).filter(p=>p?.quantity>0);
}
function total(){
 return selected().reduce((sum,p)=>sum+p.price*p.quantity,0);
}
function update(){
 const results=selected(),amount=total();
 $('shop-lines').innerHTML=results.length?results.map(row=>
  '<div class="fs-basket-row"><span>'+safe(row.name)+' × '+fmt(row.quantity)+'</span><strong>'+money(row.price*row.quantity)+'</strong></div>').join(''):
  '<p class="fs-empty">Add stock from the shop shelves to build a receipt.</p>';
 $('shop-total').textContent=money(amount);
 const validation=results.length&&results.every(x=>Number.isInteger(x.quantity)&&x.quantity>0&&x.quantity<=count(x.sku));
 $('shop-submit').disabled=!validation||!S.connected||S.saving;
 $('shop-stock-count').textContent=fmt(S.items.reduce((sum,x)=>sum+Math.max(0,count(x.sku)),0));
 root().querySelectorAll('[data-shop-in-stock]').forEach(el=>el.textContent=fmt(count(el.dataset.shopInStock)));
 $('shop-help').textContent=validation?'Ready to record '+fmt(results.reduce((s,p)=>s+p.quantity,0))+
  ' items at fixed in-game prices. Unpaid is selected by default.':
  'Choose available items, using whole quantities no higher than the shared stock.';
}
function render(){
 const app=$('app');if(!app)return;
 S.items=catalog();
 app.innerHTML='<div class="fs-root" id="family-shop-root">'+
   '<header class="fs-hero"><div><span class="fs-overline">THE MIDNIGHT ORDER / FAMILY STOREFRONT</span>'+
   '<h1>THE <em>ORDER</em> SHOP</h1>'+
   '<p>One shared checkout for Tiff’s Molly, Tink’s Medical Bay supplies and the Greenhouse’s finished joints.</p>'+
   '<div class="fs-pricing"><span>◈ ALL JOINTS <b>$10 EACH</b></span>'+
    '<span>✚ MOLLY & MEDICAL <b>$50 EACH</b></span>'+
    '<span>✓ SHARED STOCK & BANK</span></div></div><div class="fs-shop-seal" aria-hidden="true">MO<small>SHOP</small></div></header>'+
   (!S.connected?'<div class="fs-warning">The Cloudflare Worker is disconnected; shopping receipts cannot be saved.</div>':'')+
   '<div class="fs-layout"><section class="fs-shelves"><nav class="fs-filters" aria-label="Filter shop goods">'+
     CATEGORIES.map(([key,label])=>'<button type="button" data-shop-filter="'+key+'" class="'+(S.filter===key?'active':'')+'">'+label+'</button>').join('')+'</nav>'+
   '<div class="fs-grid" id="shop-products"></div></section>'+
   '<aside class="fs-receipt"><span class="fs-receipt-subtitle">CLASSIFIED / CHECKOUT 001</span><h2>FAMILY RECEIPT</h2>'+
    '<div class="fs-basket" id="shop-lines"></div>'+
    '<div class="fs-total"><span>ORDER TOTAL</span><strong id="shop-total">$0.00</strong></div>'+
    '<label class="fs-field">BUYING RP MEMBER<input type="text" maxlength="80" id="shop-buyer" placeholder="Who is buying?" required></label>'+
    '<label class="fs-field">SELLING RP MEMBER<input type="text" maxlength="80" id="shop-seller" placeholder="Who made the sale?"></label>'+
    '<fieldset class="fs-payment"><legend>HAS THE GROUP RECEIVED PAYMENT?</legend>'+
      '<label class="fs-unpaid"><input name="shop-status" type="radio" value="unpaid" checked> <span>✕ NOT PAID • OWES THE GROUP</span></label>'+
      '<label class="fs-unpaid"><input name="shop-status" type="radio" value="pending"> <span>◷ PENDING • PAYMENT TO COME</span></label>'+
      '<label class="fs-paid"><input name="shop-status" type="radio" value="paid"> <span>✓ PAID • ALREADY SENT TO THE BANK</span></label>'+
    '</fieldset>'+
    '<label class="fs-field">RECEIPT NOTES (OPTIONAL)<input id="shop-notes" maxlength="400" placeholder="In-game sale details"></label>'+
    '<p class="fs-hint" id="shop-help"></p>'+
    '<button type="button" id="shop-submit" class="fs-checkout" disabled>◈ CONFIRM & RECORD PURCHASE</button>'+
    '<p class="fs-footnote">Paid sales credit the dollar bank once. Unpaid and pending orders are visible in Payments. Stock is removed as soon as the sale is recorded.</p>'+
    '<div class="fs-links"><button type="button" data-shop-go="payment">PAYMENTS ↗</button>'+
     '<button type="button" data-shop-go="stock">STOCK ↗</button>'+
     '<button type="button" data-shop-go="medical">MEDICAL BAY ↗</button></div>'+
   '</aside></div>'+
   '<p class="fs-disclaimer">Fictional GTA V roleplay shop only. No real goods, money transfers or medical advice.</p>'+
   '</div>';
 root().addEventListener('click',click);
 root().addEventListener('input',e=>{if(e.target.matches('[data-shop-qty]'))update();});
 $('shop-submit').addEventListener('click',()=>void submit());
 $('shop-seller').value=document.getElementById('rp-name')?.value||'';
 products();update();
}
function products(){
 const target=$('shop-products');
 target.innerHTML=S.items.filter(x=>S.filter==='all'||x.group===S.filter).map(x=>{
  const qty=Math.max(0,Math.floor(count(x.sku)));
  const icon=x.group==='joints'?'❧':x.group==='medical'?'✚':'⚗';
  return '<article class="fs-product '+safe(x.group)+'"><div class="fs-product-top"><span class="fs-item-icon">'+icon+'</span>'+
    '<span class="fs-item-group">'+safe(x.tag)+'</span></div>'+
    '<h3>'+safe(x.name)+'</h3><div class="fs-price">'+money(x.price)+' <small>/ EACH</small></div>'+
    '<div class="fs-product-bottom"><span>IN STOCK <b data-shop-in-stock="'+safe(x.sku)+'">'+fmt(qty)+'</b></span>'+
    '<label>QTY <input type="number" inputmode="numeric" min="0" max="'+qty+'" step="1" data-shop-qty="'+safe(x.sku)+'" value="0"'+(qty===0?' disabled':'')+'></label></div></article>';
 }).join('');
}
function click(e){
 const filter=e.target.closest('[data-shop-filter]')?.dataset.shopFilter;
 if(filter){
  // Save cart values before switching categories.
  const changes=selected().map(p=>({sku:p.sku,quantity:p.quantity}));
  S.filter=filter;root().querySelectorAll('[data-shop-filter]').forEach(b=>b.classList.toggle('active',b.dataset.shopFilter===filter));
  products();
  for(const item of changes){const input=root().querySelector('[data-shop-qty="'+item.sku+'"]');if(input)input.value=item.quantity;}
  update();return;
 }
 const go=e.target.closest('[data-shop-go]')?.dataset.shopGo;
 if(go){const btn=document.createElement('button');btn.dataset.go=go;root().appendChild(btn);btn.click();btn.remove();}
}
async function submit(){
 if(S.saving||!S.connected)return;
 const items=selected();
 if(!items.length||items.some(p=>!Number.isInteger(p.quantity)||p.quantity<1||p.quantity>count(p.sku))){
  S.notify('Choose available whole-number quantities before saving.','error');return;
 }
 const buyer=$('shop-buyer').value.trim(),seller=$('shop-seller').value.trim()||document.getElementById('rp-name').value.trim();
 const status=root().querySelector('[name="shop-status"]:checked')?.value||'unpaid';
 if(!buyer){S.notify('Enter the RP name of the member buying.','error');$('shop-buyer').focus();return;}
 const actor=S.actor();if(!actor)return;
 const totalValue=total();
 if(!confirm('RECORD FAMILY SHOP PURCHASE?\n\n'+items.map(p=>p.name+' × '+p.quantity+' = '+money(p.price*p.quantity)).join('\n')+
  '\n\nTOTAL: '+money(totalValue)+'\nPAID: '+status.toUpperCase()+
  '\n\nStock is deducted now. Only already-paid sales credit the joint bank.'))return;
 S.saving=true;update();
 try{
  const reply=await S.api('shop-buy',{method:'POST',body:JSON.stringify({
   id:S.makeRef(),actor,buyer,seller,items:items.map(x=>({sku:x.sku,quantity:x.quantity})),
   paymentStatus:status,notes:$('shop-notes').value.trim()
  })});
  S.notify('Shop receipt saved • '+money(reply.totalCents/100)+
   (reply.discordPosted?' • Discord confirmed':' • Discord delivery needs checking'),'success');
  if(S.refresh)await S.refresh(true);else render();
 }catch(e){S.notify('Shop purchase was not confirmed: '+e.message+' Check the report log before retrying.','error');}
 finally{S.saving=false;update();}
}
window.MIDNIGHT_FAMILY_SHOP=Object.freeze({mount:opts=>{Object.assign(S,opts);render();}});
})();