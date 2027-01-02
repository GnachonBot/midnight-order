(()=>{
'use strict';
// The number stamped on the guard is permanent, even when a gift changes hands.
const pieces=[
 ['The Widow’s Hour','Garnet · Black lacquer','#ef7983','♛','M360 113 Q540 115 674 98 L805 130 Q707 187 360 162Z',
 'The night the Order took its name, the Donna stopped the parlour clock at twelve. She sent its two hands to a widowed jeweller in the old quarter. He forged them into a single blade, then set his wife’s last garnet where the hands had crossed.\n\nThere is a curious clause in his receipt. Once a year, the bearer owes him an hour of company. The family still sets two places by the clock.'],
 ['Keeper of Keys','Brass · Bog oak','#eeb16d','⚿','M360 110 H678 L786 153 Q729 184 360 165Z',
 'Rick kept the key to every house the family ever lost. When the ring grew too heavy for his belt, he took it down to the foundry. The smith forged the iron keys together and left a brass tooth visible for every door.\n\nAt the first supper in the new house, the blade appeared beside an empty plate. Whoever takes that seat has to stay up until the last person comes home.'],
 ['The Silent Tenth','Amethyst · Silver','#c298ff','♦','M360 115 L610 108 L813 136 L610 165 L360 159Z',
 'A consigliere once balanced the books of nine rival houses. Each sent her a silver coin for her discretion. The tenth sent a little box of ashes.\n\nShe had the coins set into a blade forged from the steel spine of her ledger. Under the purple stone the smith tucked a pinch of ash. Asked which house had paid her best, she tapped the stone.'],
 ['Last Train South','Turquoise · Saddle leather','#5de2d6','✦','M360 111 Q666 152 798 59 Q746 190 360 164Z',
 'The last train out of the county left without its brass whistle. A rider had traded the engineer her horse for it so he could get his children over the hills.\n\nYears later, he forged this curved blade from a retired carriage spring and gave it a collar of whistle brass. The turquoise came from the rider’s saddle. It arrived at the estate wrapped in a one-way ticket.'],
 ['Saint of Small Mercies','Rose quartz · Pearl','#fcaabf','✚','M360 120 H700 Q774 120 792 136 Q760 156 692 156 H360Z',
 'For years, the night clinic charged a single button to anyone who came in broke. When it closed, the apothecary found three jars full and a note asking her to keep the doors open.\n\nA smith forged the clinic sign into a slender blade. A dressmaker laid the pearl buttons into its grip. Each time a debt is forgiven, the bearer sews a new button onto the velvet case.'],
 ['Winter Vespers','Moonstone · White ash','#a6cafa','❄','M360 116 L674 104 L785 93 L708 165 H360Z',
 'On the coldest night in memory the greenhouse roof came down. The botanist spent until dawn carrying seedlings indoors, still wearing a dinner jacket.\n\nBy spring the roof ribs had been forged into a blade as pale as the first frost. The handle came from the only tree lost that night. In December, a tiny white flower opens in the seam of its scabbard.'],
 ['The Glass Orchard','Jade · Green enamel','#7edeac','❧','M360 123 Q597 62 802 129 Q613 208 360 154Z',
 'There used to be an orchard behind the glassworks. Its owner turned down every offer the city made until the Order offered him something else entirely. A cutting of every tree would live on.\n\nHe forged this leaf-shaped blade from his old iron gate. Its green enamel holds a sliver of orchard glass. The first fruit of each summer goes to his granddaughter.'],
 ['No Witness but the Moon','Lapis · Gunmetal','#87a0ff','☽','M360 120 Q560 164 712 88 L800 94 Q600 211 360 163Z',
 'A scout drew the whole city on the back of a theatre bill and left one alley blank. At its end an old moonlighter worked a forge that only opened when the street lamps went out.\n\nHe made the scout a blade from the frame of a broken telescope. Look along its spine and the nine blue marks line up with the lamps on the way home.'],
 ['The Missing Digit','Opal · Smoked steel','#e6a0ff','⌁','M360 110 H520 L542 122 H642 L664 105 H787 L740 163 H360Z',
 'The safe at the freight office had ten figures on its dial until the night the number seven disappeared. Every manifest after that came up one crate short.\n\nA machinist forged this stepped blade from the old safe door and inlaid the seven beneath an opal. The first crate finally arrived at the estate on a Sunday. Inside were nine birthday presents and a bill for storage.'],
 ['Blood of the Bell','Fire opal · Bronze','#ff905e','♢','M360 116 Q587 115 673 85 L794 138 Q638 194 360 158Z',
 'When the chapel bell cracked, the neighbourhood expected silence. Instead, every kitchen rang a spoon against a glass at midnight until the new bell came.\n\nThe smith forged the old iron clapper into this blade and cast a bronze guard from the rim. The Donna keeps it for someone who answers the call before anyone thinks to ask.']
];
const roman='I II III IV V VI VII VIII IX X'.split(' ');
const collection=rows=>pieces.map(([title,metal,tint,mark,path,lore],i)=>({
 id:i+1,title,metal,tint,mark,path,lore,recipient:'',revision:0,...rows.find(r=>r.id===i+1)
}));
function art(x,prefix){
 const id=prefix+x.id,url=k=>'url(#'+id+k+')';
 const gradient=(key,colors)=>`<linearGradient id="${id+key}" x2="0" y2="1">${colors.map((color,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;
 return `<svg viewBox="0 0 870 280" aria-hidden="true" focusable="false">
 <defs>
 ${gradient('steel',['#171520','#777589','#fdf6e3','#6d7083','#303345','#dad9df','#fff9e2'])}
 ${gradient('gold',['#5a341b','#fff2bc','#bb7846','#704127','#fbe3a1','#66341c'])}
 ${gradient('grip',['#090910',x.tint,'#473446','#16101e','#06060c','#49364a','#07070a'])}
 <clipPath id="${id}edge"><path d="${x.path}"/></clipPath>
 </defs>
 <g transform="rotate(-9 435 140)" stroke-linejoin="round">
 <path d="${x.path}" fill="${url('steel')}" stroke="#fff0ce" stroke-width="1.6"/>
 <g clip-path="${url('edge')}">
 <path d="M350 140 L810 130 L800 46 H350Z" fill="#0b1026" opacity=".46"/>
 ${Array.from({length:13},(_,i)=>`<path d="M353 ${101+i*5} q85 ${x.id*2} 156 2 t146 -2 t164 1" fill="none" stroke="white" opacity=".13"/>`).join('')}
 <path d="M392 131 L685 126 L401 136Z" fill="#22202b"/>
 <path d="M395 136 L680 126" stroke="${x.tint}"/>
 <text x="406" y="153" font-size="11" letter-spacing="5" fill="#fff2cc">M ✧ O • ${roman[x.id-1]}</text></g>
 <path d="M85 110 Q190 127 335 109 V168 Q191 150 85 166Z" fill="${url('grip')}" stroke="#b99a71"/>
 ${Array.from({length:13},(_,i)=>`<path d="M${105+i*16} 117 l-10 21 10 22 10-22Z" stroke="#e4be86" stroke-opacity=".48" fill="none"/>`).join('')}
 <path d="M103 107 Q56 86 42 138 Q56 183 103 169Z M305 109 H368 V167 H305Z" fill="${url('gold')}"/>
 <path d="M313 55 Q364 68 354 137 Q344 195 389 217 Q310 222 323 138 Q335 82 313 55Z" fill="${url('gold')}" stroke="#edcb96"/>
 <circle cx="338" cy="138" r="29" fill="#16111d" stroke="${url('gold')}" stroke-width="6"/>
 <text x="338" y="149" font-size="32" text-anchor="middle" fill="${x.tint}">${x.mark}</text>
 <path d="M53 138 L74 116 94 138 74 159Z" fill="${x.tint}" stroke="#fce1ac" stroke-width="3"/>
 <path d="M53 138 H94 L74 159Z" opacity=".52"/>
 </g></svg>`;
}
function gallery(app,api,esc){
 let list=collection([]),at=0;
 app.innerHTML=`<section class="bk"><header><div><small>Midnight Order &nbsp; ✦ &nbsp; Family heirlooms</small><h1>Knives of the Order</h1></div><output>Opening the register…</output></header>
 <div class="bk-layout"><div class="bk-index" aria-label="Choose a knife"></div><article aria-live="polite"></article></div></section>`;
 const root=app.firstElementChild,rail=root.querySelector('.bk-index'),panel=root.querySelector('article');
 function draw(){
  const x=list[at];
  rail.innerHTML=list.map((p,i)=>`<button type="button" data-index="${i}" style="--gem:${p.tint}" aria-pressed="${at===i}">${art(p,'rail')}<span>${esc(p.title)}<em>${roman[i]} · ${esc(p.recipient||'In the case')}</em></span></button>`).join('');
  panel.style.setProperty('--gem',x.tint);
  panel.innerHTML=`<div class="bk-case"><div class="bk-no"><small>№ ${roman[at]} &nbsp; / &nbsp; X</small><div><button aria-label="Previous knife" data-turn="-1">←</button><button aria-label="Next knife" data-turn="1">→</button></div></div>
  <div class="bk-art">${art(x,'case')}</div><small>${x.metal}</small></div>
  <div class="bk-story"><small>${x.recipient?'Gifted to '+esc(x.recipient):'Awaiting a bearer'}</small><h2>${esc(x.title)}</h2>
  <div class="bk-rule">${x.mark}</div><p>${esc(x.lore)}</p></div>`;
 }
 root.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  at=b.dataset.turn?(at+Number(b.dataset.turn)+list.length)%list.length:Number(b.dataset.index);
  draw();
  const active=rail.children[at];
  (b.dataset.turn?panel.querySelector('[data-turn="'+b.dataset.turn+'"]'):active).focus({preventScroll:true});
  if(rail.scrollWidth>rail.clientWidth)rail.scrollLeft+=active.getBoundingClientRect().left-rail.getBoundingClientRect().left;
  else rail.scrollTop+=active.getBoundingClientRect().top-rail.getBoundingClientRect().top-rail.clientHeight/2+active.offsetHeight/2;
  if(panel.getBoundingClientRect().top<0)panel.scrollIntoView({block:'start'});
 };
 draw();
 api('blades').then(data=>{
  if(!root.isConnected)return;
  list=collection(data.blades);draw();
  root.querySelector('output').textContent=list.filter(x=>x.recipient).length+' of '+list.length+' gifted';
 }).catch(()=>{root.querySelector('output').textContent='Preview · Shared gift register unavailable';});
}
async function office(root,api,request,esc){
 root.textContent='Opening the gift register…';
 let list;
 try{list=collection((await api('blades')).blades);}
 catch(e){root.textContent='Cannot open the gift register. '+(e.message==='Route not found'?'Install Worker 2027.01.02.1 to enable editing.':e.message);return;}
 function render(i,message=''){
  if(!root.isConnected)return;
  const x=list[i];
  root.innerHTML=`<form><h2>The Donna’s gift register</h2>
  <label>Choose a knife<select name="piece">${list.map((p,j)=>`<option value="${j}" ${i===j?'selected':''}>${roman[j]} · ${esc(p.title)} — ${esc(p.recipient||'In the case')}</option>`).join('')}</select></label>
  <div class="bk-mini" style="--gem:${x.tint}">${art(x,'desk')}</div>
  <div class="op-grid"><label>Knife name<input name="title" maxlength="64" required value="${esc(x.title)}"></label>
  <label>Gifted to<input name="recipient" list="op-names" maxlength="50" placeholder="In the case" value="${esc(x.recipient)}"></label></div>
  <p>One knife per member. Clear the recipient and save to return a gift to the case.</p>
  <label>Forging story<textarea required rows="8" maxlength="1800" name="lore">${esc(x.lore)}</textarea></label>
  <button>Save to family collection</button> <output role="status">${esc(message)}</output></form>`;
  const form=root.querySelector('form'),fields=form.elements;
  let dirty=false;
  form.oninput=e=>{if(e.target!==fields.piece){dirty=true;form.querySelector('output').textContent='Unsaved changes';}};
  fields.piece.onchange=()=>{
   if(dirty&&!confirm('Discard unsaved changes to this knife?'))fields.piece.value=i;
   else render(Number(fields.piece.value));
  };
  form.onsubmit=async e=>{
   e.preventDefault();
   const payload={action:'blade',id:x.id,revision:x.revision,title:fields.title.value,lore:fields.lore.value,recipient:fields.recipient.value};
   for(const el of fields)el.disabled=true;
   form.querySelector('output').textContent='Saving…';
   try{
    list=collection((await request(payload)).blades);
    render(i,'Saved to the family collection.');
   }catch(error){form.querySelector('output').textContent=error.message;}
   finally{for(const el of fields)el.disabled=false;}
  };
 }
 render(0);
}
window.OrderBlades={gallery,office};
})();
