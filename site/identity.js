// The character is a local convenience. A buyer, borrower or recipient may be someone else.
(()=>{
 const names=document.getElementById('known-members'),label=NAME.parentElement.querySelector('span');
 const store='mo-character-list';
 const own='#coke-run-payee,#batch-payee,#medical-payee,#gh-buy-payee,#purchase-payee,#shop-seller,#ic-wallet-member';
 const other='#shop-buyer,#ia-person,.mh-crew-name,#alias-canonical,#alias-nickname,#out-recipient,#ic-merchant';
 let recent=[],current=NAME.value.trim();
 try{const saved=JSON.parse(localStorage.getItem(store)||'[]');if(Array.isArray(saved))recent=saved.filter(x=>typeof x==='string').slice(0,20);}catch{}
 const normal=s=>String(s||'').trim().toLowerCase();
 function roster(){
  const members=[current,...recent,...(S.remote.memberAliases||[]).map(x=>x.canonical),...(S.remote.memberEarnings||[]).map(x=>x.person),...DOSSIER_ROSTER.map(x=>x.name)];
  const unique=new Map();
  for(const m of members)if(normal(m)&&!unique.has(normal(m)))unique.set(normal(m),m);
  names.replaceChildren(...Array.from(unique.values(),m=>new Option('',m)));
 }
 function remember(){
  current=NAME.value.trim();
  label.textContent=current.length>=2?'CHARACTER · SAVED HERE':'YOUR CHARACTER';
  try{
   if(current.length>=2){
    recent=[current,...recent.filter(x=>normal(x)!==normal(current))].slice(0,20);
    localStorage.setItem(store,JSON.stringify(recent));
   }
  }catch{label.textContent='CHARACTER · THIS VISIT';}
  roster();
 }
 function attach(el){if(el.matches(own+','+other))el.setAttribute('list','known-members');}
 const bind=node=>{
  if(node.nodeType!==1)return;
  if(node.tagName==='INPUT')attach(node);
  else if(node.childElementCount)node.querySelectorAll('input').forEach(attach);
 };
 new MutationObserver(changes=>changes.forEach(c=>c.addedNodes.forEach(bind))).observe(APP,{childList:true,subtree:true});
 NAME.addEventListener('input',e=>{
  const next=NAME.value.trim();
  APP.querySelectorAll(own).forEach(field=>{
   if(field.dataset.customName||normal(field.value)!==normal(current))return;
   field.value=next;
   if(field.id==='ic-wallet-member')field.oninput?.();
  });
  current=next;
  label.textContent='CHARACTER · EDITING';
  if(!e.isTrusted)remember();
 });
 NAME.addEventListener('change',remember);
 APP.addEventListener('input',e=>{
  if(e.target.matches(own))e.target.dataset.customName='yes';
 });
 window.addEventListener('mo-members',roster);
 bind(APP);remember();
})();
