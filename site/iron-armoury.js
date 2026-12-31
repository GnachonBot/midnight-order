(()=>{"use strict";
const A={api:null,actor:null,notify:null,makeRef:null,esc:null,connected:false,
 data:null,ready:false,error:'',tab:'vault',query:'',category:'all',type:'all',
 selected:'',modal:null,busy:false};
const TYPES=[['weapon','WEAPONS','⚔'],['armour','BODY ARMOUR','⛨'],
 ['ammo','AMMUNITION','◉'],['attachment','ATTACHMENTS','✧'],
 ['repair','REPAIR GEAR','⚒'],['other','OTHER','▣']];
const $=id=>document.getElementById(id),root=()=>$('iron-armoury-root');
const esc=x=>A.esc(String(x??'')),num=n=>Number(n||0).toLocaleString('en-GB');
const datum=()=>A.data||{items:[],categories:[],loans:[],repairs:[],events:[]};
const date=s=>s?new Date(s).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—';
const icon=kind=>TYPES.find(x=>x[0]===kind)?.[2]||'▣';
const category=k=>datum().categories.find(c=>c.id===k)?.name||k;
const selected=()=>datum().items.find(x=>x.id===A.selected);
const goods=()=>datum().items.filter(x=>(A.category==='all'||A.category===x.category)&&
 (A.type==='all'||A.type===x.type)&&
 (!A.query||[x.title,x.type,category(x.category),x.serial,x.location,x.notes,
 ...(x.attachments||[])].join(' ').toLowerCase().includes(A.query.toLowerCase())));
const pending=()=>datum().loans.filter(x=>x.remaining>0);
const servicing=()=>datum().repairs.filter(x=>x.status==='open');
const option=(v,label,current)=>'<option value="'+esc(v)+'"'+(v===current?' selected':'')+'>'+esc(label)+'</option>';
const gearCount=sku=>Number(A.stock?.()?.[sku]??0);
function syncGear(){
 for(const {sku} of A.shopGear||[]){
  const count=$('ia-count-'+sku);
  if(count)count.textContent=num(gearCount(sku));
 }
}
function gearButtons(){
 return (A.shopGear||[]).map(({sku,name,price})=>{
  const kit=sku==='gear:armour_repair_kit',enabled=!kit||A.hasRepairKits?.();
  return '<button type="button" class="ia-button" data-ia-gear="'+esc(sku)+'" title="'+esc(name)+' · $'+num(price)+' each" '+(enabled&&A.ready?'':'disabled')+'>'+
   (kit?'⚒ Repair kits':'⛨ Shop plates')+' · '+(enabled?'<strong id="ia-count-'+esc(sku)+'">'+num(gearCount(sku))+'</strong> · Edit':'Update Worker')+'</button>';
 }).join('');
}
async function countGear(sku){
 const item=A.shopGear.find(x=>x.sku===sku);
 if(!item)return;
 if(A.busy||!A.connected||!A.ready)return;
 const actor=A.actor();if(!actor)return;
 const expectedQuantity=gearCount(sku);
 const input=prompt(item.name+' · enter the exact number in shared shop stock.',String(expectedQuantity));
 if(input===null)return;
 const exactQuantity=Number(input);
 if(!input.trim()||!Number.isInteger(exactQuantity)||exactQuantity<0||exactQuantity>1000000)return A.notify('Enter a whole count from 0 to 1,000,000.','error');
 if(exactQuantity===expectedQuantity)return;
 if(!confirm('Update Family Shop '+item.name+' from '+expectedQuantity+' to '+exactQuantity+'? This changes shared stock and sends a Discord receipt.'))return;
 A.busy=true;
 try{
  const result=await A.api('stock-set',{method:'POST',body:JSON.stringify({actor,id:A.makeRef(),sku,exactQuantity,expectedQuantity,reason:'Iron Armoury · '+item.name+' count'})});
  A.notify(item.name+(result.discordPosted?' updated in the shop and sent to Discord.':' saved. Check Discord delivery.'),result.discordPosted?'success':'info');
 }catch(e){A.notify(e.message,'error');}
 finally{
  A.busy=false;
  try{await A.syncStock();syncGear();}catch{A.notify('Reload the vault to verify shared shop counts.','error');}
 }
}
function activate(opts){Object.assign(A,opts);A.ready=false;A.error='';render();void load();}
async function load(){
 if(!A.connected){A.ready=false;A.error='Cloudflare disconnected. The Armoury needs the updated Worker.';render();return;}
 try{
  const result=await A.api('armoury');
  if(!root())return;
  if(result.armouryVersion!=='vault-v1')throw Error('The Armoury backend is outdated');
  A.data=result;A.ready=true;A.error='';
  if(A.selected&&!result.items.some(x=>x.id===A.selected))A.selected='';
 }catch(e){A.ready=false;A.error='The updated Cloudflare Worker must be deployed before shared Armoury records can be saved: '+e.message;}
 if(root())render();
}
function render(){
 const app=$('app');if(!app)return;
 const d=datum(),stored=d.items.reduce((s,x)=>s+x.total,0),
   available=d.items.reduce((s,x)=>s+x.available,0),
   outstanding=d.items.reduce((s,x)=>s+x.out,0),
   repairs=d.items.reduce((s,x)=>s+x.repairing,0);
 app.innerHTML='<main id="iron-armoury-root" class="ia-root">'+
  '<header class="ia-head"><div><span class="ia-kicker">MIDNIGHT ORDER // RICK / IRONKEEPER</span>'+
   '<h1>THE <em>IRON</em> ARMOURY</h1>'+
   '<p>My rule’s simple. If you walk out with it, I want your name on it. Bring it back broken and we’ll talk. — Rick</p></div>'+
   '<div class="ia-security"><span>⌬</span><strong>IRONKEEPER</strong><small>VAULT LOG // SIGNED</small></div></header>'+
  '<section class="ia-metrics" aria-label="Armoury inventory totals">'+
  [['LOCKER INVENTORY',stored,'▣'],['READY TO ISSUE',available,'✧'],
   ['CLOCKED OUT',outstanding,'⇢'],['UNDER REPAIR',repairs,'⚒']].map((x,i)=>
    '<div class="ia-metric ia-metric-'+i+'"><span>'+x[2]+' '+x[0]+'</span><strong>'+num(x[1])+'</strong></div>').join('')+'</section>'+
  (A.error?'<div class="ia-warning">'+esc(A.error)+'</div>':'')+
  '<div class="ia-tools"><div class="ia-actions">'+
   '<button type="button" class="ia-button primary" id="ia-new">＋ NEW EQUIPMENT</button>'+
   '<button type="button" class="ia-button" id="ia-category-add">◇ CUSTOM CATEGORY</button>'+
   '<button type="button" class="ia-button" id="ia-sync">↻ RELOAD VAULT</button></div>'+
   '<div class="ia-status"><span class="ia-led"></span>'+(A.ready?'D1 VAULT SYNCED':'ARCHIVE NOT CONNECTED')+
   '<small>Body armour loans · Family Shop</small></div>'+
   '<div class="ia-actions">'+gearButtons()+
   '<button type="button" class="ia-button primary" data-go="shop">Family Shop ↗</button></div></div>'+
  '<nav class="ia-tabs" aria-label="Armoury sections">'+
   [['vault','▣ THE VAULT'],['issued','⇢ OUT ON LOAN'],['repairs','⚒ REPAIR BAY'],
    ['history','☷ VAULT AUDIT']].map(([id,label])=>
     '<button type="button" data-ia-tab="'+id+'" class="'+(A.tab===id?'active':'')+'">'+label+
     (id==='issued'&&pending().length?' <b>'+pending().length+'</b>':
      id==='repairs'&&servicing().length?' <b>'+servicing().length+'</b>':'')+'</button>').join('')+
  '</nav>'+
  '<div class="ia-work">'+(A.tab==='vault'?vault():A.tab==='issued'?issued():A.tab==='repairs'?workshop():history())+'</div>'+
  '<footer class="ia-footer">THE IRONKEEPER • EVERY PIECE SIGNED OUT / EVERY RETURN ACCOUNTED FOR / NO REAL-WORLD WEAPON INFORMATION</footer>'+
  '<div class="ia-modal" id="ia-modal" hidden role="dialog" aria-modal="true" aria-label="Edit Armoury records"><div class="ia-dialog">'+
   '<div class="ia-dialog-bar"><span>⌘ IRON ARMOURY // CLASSIFIED FILE</span><button type="button" data-ia-close aria-label="Close editor">✕</button></div>'+
   '<div class="ia-dialog-scroll" id="ia-form-wrap"></div></div></div></main>';
 root().addEventListener('click',click);
 root().addEventListener('input',input);
 root().addEventListener('change',change);
 root().addEventListener('submit',e=>{if(e.target.id==='ia-form'){e.preventDefault();void save();}});
 root().addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('ia-modal').hidden)close();});
 if(A.modal)showModal();
}
function vault(){
 const d=datum(),item=selected(),list=goods();
 return '<div class="ia-vault-grid"><section class="ia-collection">'+
 '<div class="ia-filters"><label>SEARCH VAULT<input id="ia-search" type="search" maxlength="140" placeholder="Item, category, attachment, locker…" value="'+esc(A.query)+'"></label>'+
 '<label>ITEM TYPE<select id="ia-type-filter">'+option('all','ALL TYPES',A.type)+
   TYPES.map(t=>option(t[0],t[1],A.type)).join('')+'</select></label>'+
 '<label>CATEGORY<select id="ia-category-filter">'+option('all','ALL CATEGORIES',A.category)+
  d.categories.map(c=>option(c.id,c.name,A.category)).join('')+'</select></label></div>'+
 '<div class="ia-list-heading"><span>REGISTERED EQUIPMENT</span><small>'+list.length+' FILES • '+d.items.length+' TOTAL</small></div>'+
 '<div class="ia-card-grid">'+(list.length?list.map(x=>
  '<button type="button" class="ia-equipment '+esc(x.type)+(A.selected===x.id?' selected':'')+
  '" data-ia-item="'+esc(x.id)+'"><div class="ia-item-crest"><span>'+icon(x.type)+'</span><small>'+esc(category(x.category))+'</small></div>'+
  '<strong>'+esc(x.title)+'</strong><small class="ia-item-serial">'+esc(x.serial||x.id)+'</small>'+
  '<div class="ia-item-metrics"><span><b>'+num(x.available)+'</b> READY</span>'+
  '<span><b>'+num(x.out)+'</b> OUT</span><span><b>'+num(x.repairing)+'</b> REPAIR</span></div>'+
  '<em class="'+(!x.active?'retired':x.available>0?'ready':'empty')+'">'+
  (!x.active?'ARCHIVED':x.available>0?'ISSUE READY':'NONE AVAILABLE')+'</em></button>').join(''):
  '<div class="ia-empty">No equipment files found. Add the first item to open the vault.</div>')+'</div></section>'+
 '<aside class="ia-info">'+(item?details(item):'<div class="ia-empty ia-empty-file"><span>⌬</span><h3>SELECT AN EQUIPMENT FILE</h3>'+
  '<p>Choose an item in the locker to see attachments, current stock, who has it, and any workshop repairs.</p></div>')+'</aside></div>';
}
function details(item){
 const all=datum(),issued=all.loans.filter(x=>x.itemId===item.id&&x.remaining>0),
   works=all.repairs.filter(x=>x.itemId===item.id&&x.status==='open');
 return '<article class="ia-file"><span class="ia-file-kicker">IRONKEEPER / '+esc(item.type.toUpperCase())+'</span>'+
   '<div class="ia-file-crest">'+icon(item.type)+'</div><h2>'+esc(item.title)+'</h2>'+
   '<div class="ia-chip-list"><span>'+esc(category(item.category))+'</span><span>'+esc(item.condition.toUpperCase())+'</span>'+
     (item.serial?'<span>ASSET '+esc(item.serial)+'</span>':'')+'</div>'+
   '<div class="ia-file-stats"><div><b>'+num(item.total)+'</b><small>OWNED</small></div>'+
     '<div><b>'+num(item.available)+'</b><small>READY</small></div>'+
     '<div><b>'+num(item.out)+'</b><small>OUT</small></div>'+
     '<div><b>'+num(item.repairing)+'</b><small>REPAIR</small></div></div>'+
   '<h3>REGISTERED ATTACHMENTS</h3>'+
     (item.attachments?.length?'<div class="ia-mods">'+item.attachments.map(x=>'<span>✧ '+esc(x)+'</span>').join('')+'</div>':
       '<p class="ia-muted">No modifications recorded.</p>')+
   '<h3>LOCKER / NOTES</h3><p class="ia-file-note">'+esc(item.location||'No locker noted')+'</p>'+
   '<p class="ia-file-note">'+esc(item.notes||'No additional information recorded.')+'</p>'+
   '<h3>CURRENT CUSTODY</h3>'+
     (issued.length?issued.map(x=>'<div class="ia-file-line"><b>'+esc(x.person)+'</b><span>'+num(x.remaining)+' checked out</span></div>').join(''):
       '<p class="ia-muted">Nobody currently has this item checked out.</p>')+
   '<h3>REPAIR QUEUE</h3>'+(works.length?works.map(x=>'<div class="ia-file-line"><b>'+esc(x.problem)+'</b><span>×'+num(x.quantity)+'</span></div>').join(''):
      '<p class="ia-muted">No items under repair.</p>')+
   '<div class="ia-file-actions"><button type="button" class="ia-button primary" data-ia-op="checkout"'+(item.available<1||!item.active?' disabled':'')+'>⇢ CLOCK OUT</button>'+
     '<button type="button" class="ia-button" data-ia-op="stock">▣ SET TOTAL</button>'+
     '<button type="button" class="ia-button" data-ia-op="repair"'+(item.available<1||!item.active?' disabled':'')+'>⚒ SEND TO REPAIRS</button>'+
     '<button type="button" class="ia-button" data-ia-op="file">✎ EDIT FILE</button></div>'+
   '<p class="ia-file-meta">UPDATED BY '+esc(item.updatedBy)+' • '+date(item.updatedAt)+'</p></article>';
}
function issued(){
 const rows=[...datum().loans].sort((a,b)=>(a.remaining>0?0:1)-(b.remaining>0?0:1));
 return '<section class="ia-ledger-panel"><header><span>ISSUE COUNTER // PERSONNEL CUSTODY</span><h2>CHECKED OUT EQUIPMENT</h2>'+
  '<p>Clock items out to a character and check them back in, including partial returns. Each movement stays in the audit.</p></header>'+
  '<div class="ia-rows">'+(rows.length?rows.map(x=>{
    const item=datum().items.find(i=>i.id===x.itemId);
    return '<article class="ia-record"><div class="ia-record-icon">⇢</div><div class="ia-record-info"><strong>'+esc(item?.title||'Unknown equipment')+
      '</strong><small>'+esc(x.person)+' • ISSUED BY '+esc(x.outBy)+' • '+date(x.outAt)+'</small>'+
      (x.purpose?'<p>'+esc(x.purpose)+'</p>':'')+'</div><div class="ia-record-count"><b>'+num(x.remaining)+'</b><small>OF '+num(x.quantity)+' OUT</small></div>'+
      (x.remaining>0?'<button type="button" class="ia-button primary" data-ia-return="'+esc(x.id)+'">↵ CLOCK IN</button>':
      '<span class="ia-done">✓ RETURNED</span>')+'</article>';
  }).join(''):'<div class="ia-empty">No gear has been checked out yet. Issue an item from the Vault.</div>')+'</div></section>';
}
function workshop(){
 const rows=[...datum().repairs].sort((a,b)=>(a.status==='open'?0:1)-(b.status==='open'?0:1));
 return '<section class="ia-ledger-panel"><header><span>IRONKEEPER // MAINTENANCE DOCKET</span><h2>THE REPAIR BAY</h2>'+
   '<p>Items being repaired are locked out of the available stock until someone marks the repair complete.</p></header>'+
   '<div class="ia-rows">'+(rows.length?rows.map(x=>{
     const item=datum().items.find(i=>i.id===x.itemId);
     return '<article class="ia-record"><div class="ia-record-icon">⚒</div><div class="ia-record-info">'+
     '<strong>'+esc(item?.title||'Unknown equipment')+'</strong><small>STARTED BY '+esc(x.startedBy)+' • '+date(x.startedAt)+'</small>'+
     '<p>'+esc(x.problem)+'</p>'+(x.resolution?'<small>FINISHED: '+esc(x.resolution)+'</small>':'')+'</div>'+
     '<div class="ia-record-count"><b>'+num(x.quantity)+'</b><small>IN SERVICE</small></div>'+
     (x.status==='open'?'<button type="button" class="ia-button primary" data-ia-fix="'+esc(x.id)+'">✓ FINISH REPAIR</button>':
      '<span class="ia-done">✓ REPAIRED</span>')+'</article>';
   }).join(''):'<div class="ia-empty">No repairs recorded. Select equipment and open a workshop job.</div>')+'</div></section>';
}
function history(){
 const names={created:'FILE OPENED',stock:'STOCK CHANGED',checkout:'CLOCKED OUT',checkin:'CLOCKED IN',
  repair_start:'TO REPAIRS',repair_done:'REPAIR COMPLETE'};
 return '<section class="ia-ledger-panel"><header><span>ARMOURY / LIVE AUDIT RECORD</span><h2>THE LOCKER LOGBOOK</h2>'+
 '<p>Stock adjustments, custody hand-offs, returns and completed repairs remain in the shared history.</p></header>'+
 '<div class="ia-rows">'+(datum().events.length?datum().events.map(e=>{
   const item=datum().items.find(x=>x.id===e.itemId);
   return '<article class="ia-record ia-audit"><div class="ia-record-icon">'+(e.kind==='repair_start'||e.kind==='repair_done'?'⚒':
    e.kind==='checkin'?'↵':e.kind==='checkout'?'⇢':'▣')+'</div>'+
    '<div class="ia-record-info"><strong>'+esc(names[e.kind]||e.kind)+' • '+esc(item?.title||'Equipment')+'</strong>'+
    '<small>'+date(e.createdAt)+' • '+esc(e.actor)+(e.person?' • '+esc(e.person):'')+'</small>'+
    (e.details?'<p>'+esc(e.details)+'</p>':'')+'</div>'+
    '<div class="ia-record-count"><b>'+((e.kind==='stock'&&e.quantity>0)?'+':'')+num(e.quantity)+'</b><small>ITEMS</small></div></article>';
 }).join(''):'<div class="ia-empty">The first equipment record will start the permanent logbook.</div>')+'</div></section>';
}
function input(e){
 if(e.target.id==='ia-search'){A.query=e.target.value;const el=root()?.querySelector('.ia-card-grid');if(el){
  // Preserve the search input and rerender only the gear grid.
  const focusStart=e.target.selectionStart;const focusEnd=e.target.selectionEnd;
  const filtered=goods(),previous=A.query;
  render();const inp=$('ia-search');if(inp){inp.focus();try{inp.setSelectionRange(focusStart,focusEnd);}catch{}}
  A.query=previous;
 }return;}
}
function change(e){
 if(e.target.id==='ia-category-filter'){A.category=e.target.value;render();}
 if(e.target.id==='ia-type-filter'){A.type=e.target.value;render();}
}
function click(e){
 const tab=e.target.closest('[data-ia-tab]')?.dataset.iaTab;
 if(tab){A.tab=tab;render();return;}
 const item=e.target.closest('[data-ia-item]')?.dataset.iaItem;
 if(item){A.selected=item;render();return;}
 const gear=e.target.closest('[data-ia-gear]');
 if(gear){void countGear(gear.dataset.iaGear);return;}
 if(e.target.closest('#ia-sync')){void A.syncStock().then(syncGear).catch(()=>A.notify('Shop counts unavailable.','error'));void load();return;}
 if(e.target.closest('#ia-new')){open('file');return;}
 if(e.target.closest('#ia-category-add')){void addCategory();return;}
 const op=e.target.closest('[data-ia-op]')?.dataset.iaOp;
 if(op){const item=selected();if(item)open(op,item);return;}
 const returnId=e.target.closest('[data-ia-return]')?.dataset.iaReturn;
 if(returnId){const loan=datum().loans.find(x=>x.id===returnId);if(loan)open('checkin',loan);return;}
 const repairId=e.target.closest('[data-ia-fix]')?.dataset.iaFix;
 if(repairId){const repair=datum().repairs.find(x=>x.id===repairId);if(repair)open('repair-finish',repair);return;}
 if(e.target.closest('[data-ia-close]')){close();}
}
function open(mode,record=null){
 if(!A.ready){A.notify('The updated Cloudflare Armoury Worker is required before editing shared records.','error');return;}
 A.modal={mode,record:record?structuredClone(record):null,ref:A.makeRef()};
 showModal();
}
function close(){A.modal=null;if($('ia-modal'))$('ia-modal').hidden=true;}
function field(id,label,val='',type='text',attrs=''){
 return '<label class="ia-field"><span>'+label+'</span><input id="'+id+'" type="'+type+'" value="'+esc(val??'')+'" '+attrs+'></label>';
}
function area(id,label,val='',limit=800){
 return '<label class="ia-field"><span>'+label+'</span><textarea id="'+id+'" rows="3" maxlength="'+limit+'">'+esc(val??'')+'</textarea></label>';
}
function showModal(){
 const m=A.modal,box=$('ia-modal'),pane=$('ia-form-wrap');if(!m||!box||!pane)return;
 box.hidden=false;const item=m.mode==='file'?m.record:(
    m.mode==='checkin'?datum().items.find(x=>x.id===m.record.itemId):
    m.mode==='repair-finish'?datum().items.find(x=>x.id===m.record.itemId):m.record);
 const title=({file:item?'EDIT EQUIPMENT':'NEW EQUIPMENT FILE',stock:'SET TOTAL OWNED',
  checkout:'CLOCK OUT EQUIPMENT',checkin:'CLOCK EQUIPMENT BACK IN',
  repair:'OPEN REPAIR JOB','repair-finish':'COMPLETE WORKSHOP REPAIR'})[m.mode];
 let html='<form id="ia-form" class="ia-form"><div class="ia-form-head"><span>IRONKEEPER / '+esc(m.mode.toUpperCase())+
  '</span><h2>'+title+'</h2><p>'+esc(item?.title||'New family vault entry')+'</p></div>';
 if(m.mode==='file'){
  const d=m.record||{title:'',type:'weapon',category:'sidearms',serial:'',
   attachments:[],condition:'ready',location:'',notes:'',initialStock:0,active:true};
  html+='<div class="ia-form-grid">'+field('ia-title','EQUIPMENT NAME *',d.title,'text','maxlength="95" required')+
   '<label class="ia-field"><span>EQUIPMENT TYPE</span><select id="ia-type">'+TYPES.map(t=>option(t[0],t[1],d.type)).join('')+'</select></label></div>'+
   '<div class="ia-form-grid"><label class="ia-field"><span>CATEGORY</span><select id="ia-file-category">'+
     datum().categories.map(c=>option(c.id,c.name,d.category)).join('')+'</select></label>'+
      field('ia-serial','IN-GAME SERIAL / ASSET TAG',d.serial,'text','maxlength="90"')+'</div>'+
   '<div class="ia-form-grid"><label class="ia-field"><span>CONDITION</span><select id="ia-condition">'+
     [['ready','Ready'],['used','Used'],['damaged','Damaged']].map(([v,l])=>option(v,l,d.condition)).join('')+'</select></label>'+
     field('ia-location','LOCKER / STORAGE LOCATION',d.location,'text','maxlength="100"')+'</div>'+
   field('ia-attachments','ATTACHMENTS / MODS (COMMA SEPARATED)',(d.attachments||[]).join(', '),'text','maxlength="1300"')+
   area('ia-notes','EQUIPMENT NOTES',d.notes,1200)+
   (m.record?'<label class="ia-check"><input type="checkbox" id="ia-active"'+(d.active?' checked':'')+'> ACTIVE EQUIPMENT FILE</label>':
    field('ia-opening','INITIAL STOCK (WHOLE ITEMS)','0','number','min="0" max="1000000" step="1"'));
 }else if(m.mode==='stock'){
   const reserved=item.out+item.repairing;
   html+='<p class="ia-form-note">'+num(item.out)+' out · '+num(item.repairing)+' in repair. Include these in the total.</p>'+
     field('ia-quantity','TOTAL OWNED',item.total,'number','required min="'+reserved+'" max="1000000" step="1"')+
     '<p class="ia-form-note" id="ia-ready-count" aria-live="polite"></p>'+
     area('ia-reason','NOTE (OPTIONAL)','',280);
 }else if(m.mode==='checkout'){
   html+='<p class="ia-form-note">'+num(item.available)+' items available to issue.</p>'+
    field('ia-person','ISSUED TO / MEMBER','', 'text','maxlength="70" required')+
    field('ia-quantity','QUANTITY TO CLOCK OUT',1,'number','min="1" max="'+item.available+'" step="1"')+
    area('ia-purpose','REASON / ASSIGNMENT','',400);
 }else if(m.mode==='checkin'){
   html+='<p class="ia-form-note">Currently held by '+esc(m.record.person)+'. '+num(m.record.remaining)+' left to return.</p>'+
     field('ia-quantity','QUANTITY COMING BACK',m.record.remaining,'number','min="1" max="'+m.record.remaining+'" step="1"')+
     area('ia-notes-return','RETURN NOTES / CONDITION','',300);
 }else if(m.mode==='repair'){
   html+='<p class="ia-form-note">'+num(item.available)+' ready for servicing. Reserved items disappear from available inventory until repaired.</p>'+
    field('ia-quantity','QUANTITY TO SERVICE',1,'number','min="1" max="'+item.available+'" step="1"')+
    area('ia-problem','REPAIR ISSUE *','',500)+area('ia-repair-notes','WORKSHOP NOTES','',600);
 }else if(m.mode==='repair-finish'){
   html+='<p class="ia-form-note">Closing a '+num(m.record.quantity)+'-item workshop job returns those items to available stock.</p>'+
     '<div class="ia-form-notice">'+esc(m.record.problem)+'</div>'+
     area('ia-resolution','WHAT WAS FIXED?','',550);
 }
 html+='<div class="ia-form-actions"><button type="submit" class="ia-button primary" id="ia-save">✦ CONFIRM & SAVE</button>'+
   '<button type="button" class="ia-button" data-ia-close>CANCEL</button></div></form>';
 pane.innerHTML=html;pane.scrollTop=0;
 pane.querySelector('input:not([type=checkbox])')?.focus();
 if(m.mode==='stock'){
   const input=$('ia-quantity');
   input.oninput=()=>{
     const valid=input.validity.valid;
     $('ia-ready-count').textContent=valid?num(input.valueAsNumber-item.out-item.repairing)+' ready after saving':'Enter a whole total from '+num(input.min)+' to 1,000,000.';
     $('ia-save').disabled=!valid||input.valueAsNumber===item.total||A.busy;
   };
   input.oninput();input.select();
 }
}
function get(id){return $(id)?.value?.trim()||'';}
function number(id){return Number(get(id));}
async function save(){
 if(A.busy||!A.modal||!A.ready)return;
 const who=A.actor();if(!who)return;
 const m=A.modal,body={actor:who,id:m.ref},q=number('ia-quantity');
 let action;
 if(m.mode==='file'){
  const title=get('ia-title'),type=get('ia-type'),cat=get('ia-file-category'),
   raw=get('ia-attachments'),attachments=raw.split(',').map(x=>x.trim()).filter(Boolean);
  if(!title||!cat||attachments.length>16||new Set(attachments.map(x=>x.toLowerCase())).size!==attachments.length){
   A.notify('Add a name and category with up to 16 unique attachments.','error');return;
  }
  const stock=m.record?0:number('ia-opening');
  if(!m.record&&(!Number.isInteger(stock)||stock<0||stock>1000000)){
   A.notify('Initial stock must be a whole quantity.','error');return;
  }
  action='armoury-item';
  Object.assign(body,{id:m.record?.id||m.ref,revision:m.record?.revision||0,
   title,type,category:cat,serial:get('ia-serial'),
   condition:get('ia-condition'),location:get('ia-location'),notes:get('ia-notes'),
   attachments,active:m.record?!!$('ia-active').checked:true,initialStock:stock});
 }else if(m.mode==='stock'){
  const item=m.record,delta=q-item.total;
  if(!get('ia-quantity')||!Number.isInteger(q)||q<item.out+item.repairing||q>1000000||!delta){
   A.notify('Enter a different whole total that covers all loans and repairs.','error');return;
  }
  const reason=('Stock count '+item.total+' → '+q+' '+get('ia-reason')).trim();
  action='armoury-stock';Object.assign(body,{itemId:item.id,revision:item.revision,delta,reason});
 }else if(m.mode==='checkout'){
  const person=get('ia-person');if(!person||!Number.isInteger(q)||q<1||q>m.record.available){
   A.notify('Enter a name and a quantity within available inventory.','error');return;
  }
  action='armoury-checkout';Object.assign(body,{itemId:m.record.id,person,quantity:q,purpose:get('ia-purpose')});
 }else if(m.mode==='checkin'){
  if(!Number.isInteger(q)||q<1||q>m.record.remaining){A.notify('Enter a valid return quantity.','error');return;}
  action='armoury-checkin';Object.assign(body,{loanId:m.record.id,revision:m.record.revision,
   quantity:q,notes:get('ia-notes-return')});
 }else if(m.mode==='repair'){
  const problem=get('ia-problem');if(!problem||!Number.isInteger(q)||q<1||q>m.record.available){
   A.notify('Enter the problem and a valid quantity.','error');return;
  }
  action='armoury-repair-start';Object.assign(body,{itemId:m.record.id,quantity:q,
   problem,notes:get('ia-repair-notes')});
 }else if(m.mode==='repair-finish'){
  action='armoury-repair-finish';Object.assign(body,{repairId:m.record.id,
    revision:m.record.revision,resolution:get('ia-resolution')});
 }else return;
 A.busy=true;if($('ia-save'))$('ia-save').disabled=true;
 try{
  await A.api(action,{method:'POST',body:JSON.stringify(body)});
  if(action==='armoury-item')A.selected=body.id;
  close();A.notify('Armoury record saved in the shared vault.','success');
  await load();
 }catch(e){A.notify('Armoury save could not be confirmed: '+e.message+'. Check the vault before retrying.','error');}
 finally{A.busy=false;if($('ia-save'))$('ia-save').disabled=false;}
}
async function addCategory(){
 if(!A.ready){A.notify('Deploy the updated Armoury Worker first.','error');return;}
 const raw=prompt('NEW VAULT CATEGORY\n\nEnter a category name (e.g. Elite Gear, Crew Ammo):');
 if(raw===null)return;const label=raw.trim();
 if(!label){A.notify('Enter a category name.','error');return;}
 const who=A.actor();if(!who)return;
 try{
  await A.api('armoury-category',{method:'POST',body:JSON.stringify({actor:who,name:label})});
  A.notify('Custom Armoury category registered.','success');await load();
 }catch(e){A.notify('Cannot add category: '+e.message,'error');}
}
window.MIDNIGHT_IRON_ARMOURY=Object.freeze({mount:activate,syncGear});
})();