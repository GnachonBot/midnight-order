(()=>{
'use strict';
// The number stamped on the guard is permanent, even when a gift changes hands.
const pieces=[
 ["The Widow's Mercy", "Silver · Black lace", "#ef7983", "♜", "M360 113 Q540 115 674 98 L805 130 Q707 187 360 162Z", "“She wore black long before he died.”\n\nOrigin: Sicily, 1923\nPrevious owner: Isabella Moretti\nAcquired through: Blood inheritance\n\nIsabella Moretti was married into one of Sicily's most feared crime families. For seventeen years, she sat silently beside her husband as he ordered the deaths of men, women and members of his own bloodline.\n\nWhen he ordered the execution of their youngest son for suspected betrayal, Isabella finally spoke.\n\nThe following morning, her husband was found seated at the head of the dining table, a silver-handled blade buried beneath his ribs. His breakfast remained untouched. Isabella was already dressed for his funeral.\n\nShe carried the knife until her death at ninety-one.\n\nIt was passed through generations of women who understood that sometimes protecting the family meant removing the man leading it.\n\nThe blade eventually found its way into the hands of the Midnight Order, wrapped in the same black lace Isabella wore to her husband's funeral.\n\nInscription: Even mercy has an ending."],
 ["The Gravedigger", "Gate steel · Coffin oak", "#eeb16d", "⚿", "M360 110 H678 L786 153 Q729 184 360 165Z", "“Some men bury secrets. Others become them.”\n\nOrigin: Chicago, 1936\nPrevious owner: Vincent \"The Undertaker\" Russo\nAcquired through: Recovered from a buried coffin\n\nVincent Russo operated a respectable funeral home during the height of organised crime. Behind closed doors, he provided a much quieter service to the families of Chicago.\n\nIt was said that Vincent buried more men than the city's cemeteries ever recorded.\n\nHis personal knife was forged from the steel of an old cemetery gate, its handle carved from the oak of a coffin belonging to his father.\n\nOne winter evening, Vincent disappeared.\n\nDecades later, during the excavation of an abandoned family estate, members of the Order discovered a coffin beneath the cellar floor. Inside lay Vincent, still wearing his wedding suit, his fingers wrapped tightly around the knife.\n\nScratched into the underside of the coffin lid were thirteen names.\n\nTwelve belonged to known associates.\n\nThe thirteenth remains in the Donna's private records.\n\nInscription: The earth remembers."],
 ["The Last Confession", "Amethyst · Silver", "#c298ff", "✝", "M360 115 L610 108 L813 136 L610 165 L360 159Z", "“God heard him. We answered.”\n\nOrigin: Palermo, 1948\nPrevious owner: Father Antonio Bellini\nAcquired through: Taken from a corrupt priest\n\nFather Bellini spent thirty years listening to the confessions of criminals, murderers and powerful men.\n\nHe also spent thirty years selling their secrets.\n\nEntire families disappeared because of what was whispered behind the wooden screen of his confessional. Men went to him seeking forgiveness and returned home to find their children missing.\n\nWhen an ancestor of the Order discovered his arrangement, he visited the church shortly before midnight.\n\nThe priest was found the following morning, kneeling before the altar. His collection of stolen jewellery, money and confidential letters had been laid out before him.\n\nAmong his possessions was a beautifully crafted blade concealed inside a hollowed-out Bible.\n\nThe Order took the knife and burned the letters.\n\nThe church bells rang thirteen times that night, despite the bell ropes having been removed years earlier.\n\nInscription: Forgiveness is not ours to give."],
 ["Blood Debt", "Turquoise · Notched grip", "#5de2d6", "♦", "M360 111 Q666 152 798 59 Q746 190 360 164Z", "“Every debt is collected eventually.”\n\nOrigin: New York, 1962\nPrevious owner: Salvatore De Luca\nAcquired through: Taken during a family execution\n\nSalvatore was a debt collector who believed money was the least valuable thing a man could lose.\n\nThose who failed to pay often received a small wooden box containing something belonging to a loved one. A wedding ring. A child's tooth. A lock of hair.\n\nHis reputation made him wealthy. His cruelty made him careless.\n\nOne evening, Salvatore accepted a contract against a family connected to the early foundations of the Midnight Order.\n\nThree days later, a wooden box arrived at his employer's doorstep.\n\nInside was Salvatore's personal knife, his gold signet ring and a handwritten receipt.\n\nPAID IN FULL.\n\nThe knife was reclaimed shortly afterwards and has remained within the family ever since. Small notches run along its handle, each supposedly representing a debt Salvatore collected.\n\nThe final notch was added by the Order.\n\nInscription: Nothing remains unpaid."],
 ["The Black Rose", "Black enamel · Silver roses", "#fcaabf", "❀", "M360 120 H700 Q774 120 792 136 Q760 156 692 156 H360Z", "“Beautiful things often grow from rotten soil.”\n\nOrigin: Marseille, 1954\nPrevious owner: Élodie Laurent\nAcquired through: Gifted by a dying assassin\n\nÉlodie Laurent was known throughout the criminal underworld as a woman who never carried a weapon.\n\nNobody who discovered otherwise lived long enough to correct the rumour.\n\nHer blade was commissioned by a lover who believed himself immune to her profession. Its handle was decorated with delicate silver roses, each petal engraved by hand.\n\nHe became its first victim.\n\nFor twenty-three years, a single black rose appeared beside every body attributed to her.\n\nWhen illness finally caught up with Élodie, she summoned an old friend of the Order to her bedside. She handed him the knife and requested that it be given to someone who understood the difference between kindness and weakness.\n\nShe died that evening.\n\nA fresh black rose was discovered on her pillow the following morning.\n\nNobody admitted to placing it there.\n\nInscription: Every rose draws blood."],
 ["The Hound's Tooth", "Moonstone · Scarred ash", "#a6cafa", "◆", "M360 116 L674 104 L785 93 L708 165 H360Z", "“Loyalty survives where men do not.”\n\nOrigin: Naples, 1971\nPrevious owner: Marco Ferraro\nAcquired through: Recovered after a massacre\n\nMarco Ferraro served as the personal protector of a powerful Italian crime boss. For twenty years, he stood between his employer and anyone who wished him harm.\n\nDuring a meeting arranged under the promise of peace, Marco's employer secretly negotiated his death in exchange for territory.\n\nThe meeting ended with nine dead men.\n\nWhen reinforcements arrived, Marco was discovered leaning against the entrance, barely breathing, his knife still in his hand.\n\nBehind him, the children of the man who had betrayed him were hiding beneath a table.\n\nHe had protected them until his final breath.\n\nThe surviving children kept his blade for decades before entrusting it to the Midnight Order.\n\nIts handle bears deep teeth marks. According to those who found him, Marco held the knife between his teeth while carrying the youngest child to safety.\n\nInscription: My loyalty was never yours to sell."],
 ["The Saint of Midnight", "Jade · Green enamel", "#7edeac", "✦", "M360 123 Q597 62 802 129 Q613 208 360 154Z", "“At the stroke of twelve, even saints become sinners.”\n\nOrigin: Unknown, believed to be late 1800s\nPrevious owner: Unknown\nAcquired through: Found beneath the original family estate\n\nDuring renovations beneath an old property belonging to the family, a sealed chamber was discovered behind a false stone wall.\n\nInside stood a circular table surrounded by twelve chairs.\n\nEleven contained human remains.\n\nThe twelfth was empty.\n\nAt the centre of the table rested a blackened steel knife, surrounded by melted candles, faded photographs and a pocket watch permanently stopped at midnight.\n\nCarved into the stone above the empty chair was a symbol almost identical to the modern crest of the Midnight Order.\n\nNo surviving family records acknowledge the chamber.\n\nThe Donna ordered everything inside to be preserved, with one exception.\n\nThe knife was removed.\n\nTo this day, nobody knows who occupied the twelfth chair, or why their place was left waiting.\n\nInscription: The twelfth shall return."],
 ["The Rat King", "Lapis · Gunmetal", "#87a0ff", "♚", "M360 120 Q560 164 712 88 L800 94 Q600 211 360 163Z", "“A traitor always believes he is the cleverest man in the room.”\n\nOrigin: Las Venturas, 1987\nPrevious owner: Anthony \"Three Fingers\" Caruso\nAcquired through: Confiscated from a family informant\n\nAnthony Caruso spent eleven years earning the trust of everyone around him.\n\nHe attended weddings, stood beside hospital beds and carried the coffins of men whose deaths he had personally arranged.\n\nFor every secret he sold, he purchased another small diamond to be embedded into the handle of his favourite knife.\n\nThere were twenty-seven diamonds when the Order discovered the truth.\n\nAnthony was invited to one final family dinner. His chair was placed at the head of the table, and twenty-seven photographs were laid before him.\n\nHe recognised every face.\n\nBy sunrise, Anthony had disappeared, and the diamonds had been removed from his knife and distributed among the families of the dead.\n\nThe empty sockets remain as a permanent reminder of what betrayal costs.\n\nInscription: Twenty-seven reasons."],
 ["Winter's Silence", "Opal · Smoked steel", "#e6a0ff", "❄", "M360 110 H520 L542 122 H642 L664 105 H787 L740 163 H360Z", "“The cold keeps its promises.”\n\nOrigin: Northern Russia, 1943\nPrevious owner: Nikolai Volkov\nAcquired through: Recovered from a frozen vehicle\n\nNikolai Volkov was a smuggler responsible for moving people across borders during one of Europe's darkest periods.\n\nHe was paid generously to transport thirteen members of a wealthy family to safety.\n\nOnly Nikolai reached the destination.\n\nFor decades, rumours circulated that he had abandoned his passengers in the snow and stolen everything they carried.\n\nIn 1998, an unusually warm summer exposed an old vehicle beneath a frozen lake.\n\nInside was Nikolai, perfectly preserved, his personal knife resting across his lap.\n\nIn the back seat were thirteen empty pairs of shoes.\n\nA descendant of the missing family, now associated with the Order, claimed the blade.\n\nThe original leather sheath still bears the initials of every passenger.\n\nInscription: Thirteen went into the snow."],
 ["The Hangman's Promise", "Fire opal · Bronze", "#ff905e", "⌁", "M360 116 Q587 115 673 85 L794 138 Q638 194 360 158Z", "“He always left enough rope.”\n\nOrigin: London, 1911\nPrevious owner: Arthur Blackwell\nAcquired through: Stolen from a private collection\n\nArthur Blackwell was an executioner who developed a disturbing habit of keeping something from every man he condemned.\n\nButtons, coins, cufflinks and wedding bands were carefully catalogued inside his home.\n\nHis knife was used to cut the ropes after each execution.\n\nFollowing his death, investigators discovered that several men who had supposedly died by his hand had never appeared in official prison records.\n\nArthur had been performing private executions for wealthy clients.\n\nThe blade eventually entered a collector's possession, where it remained displayed alongside other objects of considerable historical value.\n\nWhen the collector refused to return a family heirloom belonging to the Order, his entire collection disappeared overnight.\n\nOnly one item was kept by the family.\n\nThe knife came with a small leather notebook containing names, dates and payments.\n\nThe final page bears a familiar family surname.\n\nInscription: We all hang for something."],
 ["The Forgotten Son", "Amber · Walnut", "#f9cd90", "✧", "M360 115 L485 121 Q700 105 798 114 L730 157 Q535 190 360 156Z", "“Blood makes you related. Loyalty makes you family.”\n\nOrigin: Los Santos, 1996\nPrevious owner: Daniel Moretti\nAcquired through: Inherited from a fallen brother\n\nDaniel was the illegitimate son of a powerful crime boss who refused to acknowledge his existence.\n\nHe spent his entire life attempting to earn a place at a table where a chair had never been offered.\n\nWhen his father's organisation collapsed, every legitimate son fled with whatever money they could carry.\n\nDaniel stayed.\n\nHe defended the family home, evacuated the household and returned for the father who had spent twenty-eight years pretending he did not exist.\n\nNeither man survived.\n\nWhen the Order entered the ruined estate, Daniel was found beside his father's chair. His knife lay on the table, alongside a handwritten document finally recognising him as a son.\n\nThe document had been signed minutes before their deaths.\n\nThe Order buried Daniel under the family name he had always deserved.\n\nThey kept his blade.\n\nInscription: I stayed."],
 ["The Donna's Decree", "Royal amethyst · Gold", "#e4bcfe", "♛", "M360 114 Q495 128 688 91 L812 137 L688 177 Q550 147 360 162Z", "“There are decisions only one person can make.”\n\nOrigin: Classified\nPrevious owner: The previous head of the family\nAcquired through: Succession\n\nUnlike the other blades within the collection, the history of the Donna's Decree is deliberately incomplete.\n\nIts existence predates the current leadership of the Midnight Order.\n\nThe blade has been present at the signing of alliances, the declaration of wars and the removal of those who once believed themselves untouchable.\n\nEvery leader who has carried it has added their initials beneath the handle, hidden from public view.\n\nTradition dictates that the blade may only change hands under three circumstances.\n\nDeath. Abdication. Betrayal.\n\nWhen the current Donna received it, the knife arrived inside a black velvet case containing a single folded piece of paper.\n\nWritten upon it were seven words.\n\n“May they fear what you must become.”\n\nThe remainder of its history is accessible only through the Donna's private office.\n\nInscription: My word is final."]
];
// Gifting saved a copy of both original fields. Only replace exact defaults.
const previous=[["The Widow’s Hour", "The night the Order took its name, the Donna stopped the parlour clock at twelve. She sent its two hands to a widowed jeweller in the old quarter. He forged them into a single blade, then set his wife’s last garnet where the hands had crossed.\n\nThere is a curious clause in his receipt. Once a year, the bearer owes him an hour of company. The family still sets two places by the clock."], ["Keeper of Keys", "Rick kept the key to every house the family ever lost. When the ring grew too heavy for his belt, he took it down to the foundry. The smith forged the iron keys together and left a brass tooth visible for every door.\n\nAt the first supper in the new house, the blade appeared beside an empty plate. Whoever takes that seat has to stay up until the last person comes home."], ["The Silent Tenth", "A consigliere once balanced the books of nine rival houses. Each sent her a silver coin for her discretion. The tenth sent a little box of ashes.\n\nShe had the coins set into a blade forged from the steel spine of her ledger. Under the purple stone the smith tucked a pinch of ash. Asked which house had paid her best, she tapped the stone."], ["Last Train South", "The last train out of the county left without its brass whistle. A rider had traded the engineer her horse for it so he could get his children over the hills.\n\nYears later, he forged this curved blade from a retired carriage spring and gave it a collar of whistle brass. The turquoise came from the rider’s saddle. It arrived at the estate wrapped in a one-way ticket."], ["Saint of Small Mercies", "For years, the night clinic charged a single button to anyone who came in broke. When it closed, the apothecary found three jars full and a note asking her to keep the doors open.\n\nA smith forged the clinic sign into a slender blade. A dressmaker laid the pearl buttons into its grip. Each time a debt is forgiven, the bearer sews a new button onto the velvet case."], ["Winter Vespers", "On the coldest night in memory the greenhouse roof came down. The botanist spent until dawn carrying seedlings indoors, still wearing a dinner jacket.\n\nBy spring the roof ribs had been forged into a blade as pale as the first frost. The handle came from the only tree lost that night. In December, a tiny white flower opens in the seam of its scabbard."], ["The Glass Orchard", "There used to be an orchard behind the glassworks. Its owner turned down every offer the city made until the Order offered him something else entirely. A cutting of every tree would live on.\n\nHe forged this leaf-shaped blade from his old iron gate. Its green enamel holds a sliver of orchard glass. The first fruit of each summer goes to his granddaughter."], ["No Witness but the Moon", "A scout drew the whole city on the back of a theatre bill and left one alley blank. At its end an old moonlighter worked a forge that only opened when the street lamps went out.\n\nHe made the scout a blade from the frame of a broken telescope. Look along its spine and the nine blue marks line up with the lamps on the way home."], ["The Missing Digit", "The safe at the freight office had ten figures on its dial until the night the number seven disappeared. Every manifest after that came up one crate short.\n\nA machinist forged this stepped blade from the old safe door and inlaid the seven beneath an opal. The first crate finally arrived at the estate on a Sunday. Inside were nine birthday presents and a bill for storage."], ["Blood of the Bell", "When the chapel bell cracked, the neighbourhood expected silence. Instead, every kitchen rang a spoon against a glass at midnight until the new bell came.\n\nThe smith forged the old iron clapper into this blade and cast a bronze guard from the rim. The Donna keeps it for someone who answers the call before anyone thinks to ask."]];
const oath="This blade belonged to another before you.\n It has witnessed things that history has forgotten, carried secrets that men have died protecting, and survived hands that are now nothing more than bone.\n\n Tonight, it becomes yours.\n\n Carry it with honour. Guard it with loyalty. Never draw it against the blood that gifted it to you.\n\n You are now a chapter in its history.\n\n Should you fall, the family will reclaim it.\n Should you betray us, the family will collect it.\n\n And when your time comes, another shall carry your story into the darkness.\n\n Until the final midnight.";
const roman='I II III IV V VI VII VIII IX X XI XII'.split(' ');
const collection=rows=>pieces.map(([title,metal,tint,mark,path,lore],i)=>{
 const saved=rows.find(r=>r.id===i+1);
 const x={id:i+1,title,metal,tint,mark,path,lore,recipient:'',revision:0,...saved};
 if(previous[i]?.[0]===x.title)x.title=title;
 if(previous[i]?.[1]===x.lore)x.lore=lore;
 return x;
});
function story(lore,esc){
 const blocks=lore.split(/\n{2,}/);
 return blocks.map((block,i)=>{
  if(!i&&block.startsWith('“'))return '<blockquote>'+esc(block)+'</blockquote>';
  if(block.startsWith('Origin: ')&&block.includes('\nPrevious owner: ')&&block.includes('\nAcquired through: '))
   return '<dl>'+block.split('\n').map(line=>{
    const pos=line.indexOf(': ');
    return '<div><dt>'+esc(pos<0?'':line.slice(0,pos))+'</dt><dd>'+esc(pos<0?line:line.slice(pos+2))+'</dd></div>';
   }).join('')+'</dl>';
  if(block.startsWith('Inscription: '))return '<aside><small>Inscription</small><blockquote>'+esc(block.slice(13))+'</blockquote></aside>';
  return '<p>'+esc(block)+'</p>';
 }).join('');
}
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
  panel.innerHTML=`<div class="bk-case"><div class="bk-no"><small>№ ${roman[at]} &nbsp; / &nbsp; XII</small><div><button aria-label="Previous knife" data-turn="-1">←</button><button aria-label="Next knife" data-turn="1">→</button></div></div>
  <div class="bk-art">${art(x,'case')}</div><small>${x.metal}</small></div>
  <div class="bk-story"><small>${x.recipient?'Gifted to '+esc(x.recipient):'Awaiting a bearer'}</small><h2>${esc(x.title)}</h2>
  <div class="bk-rule">${x.mark}</div>${story(x.lore,esc)}
  <details class="bk-oath"><summary>The Midnight Oath · Ceremony of Gifting</summary><p>${esc(oath)}</p></details></div>`;
 }
 root.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  at=b.dataset.turn?(at+Number(b.dataset.turn)+list.length)%list.length:Number(b.dataset.index);
  draw();
  const active=rail.children[at];
  (b.dataset.turn?panel.querySelector('[data-turn="'+b.dataset.turn+'"]'):active).focus({preventScroll:true});
  if(rail.scrollWidth>rail.clientWidth)rail.scrollLeft+=active.getBoundingClientRect().left-rail.getBoundingClientRect().left;
  else rail.scrollTop+=active.getBoundingClientRect().top-rail.getBoundingClientRect().top-rail.clientHeight/2+active.offsetHeight/2;
  if(panel.getBoundingClientRect().top<0||panel.getBoundingClientRect().top>window.innerHeight)panel.scrollIntoView({block:'start'});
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
 catch(e){root.textContent='Cannot open the gift register. '+(e.message==='Route not found'?'Install Worker 2027.01.02.2 to enable editing.':e.message);return;}
 function render(i,message=''){
  if(!root.isConnected)return;
  const x=list[i];
  root.innerHTML=`<form><h2>The Donna’s gift register</h2>
  <label>Choose a knife<select name="piece">${list.map((p,j)=>`<option value="${j}" ${i===j?'selected':''}>${roman[j]} · ${esc(p.title)} — ${esc(p.recipient||'In the case')}</option>`).join('')}</select></label>
  <div class="bk-mini" style="--gem:${x.tint}">${art(x,'desk')}</div>
  <div class="op-grid"><label>Knife name<input name="title" maxlength="64" required value="${esc(x.title)}"></label>
  <label>Gifted to<input name="recipient" list="op-names" maxlength="50" placeholder="In the case" value="${esc(x.recipient)}"></label></div>
  <p>One knife per member. Clear the recipient and save to return a gift to the case.</p>
  <label>History, provenance and inscription<textarea required rows="16" maxlength="1800" name="lore">${esc(x.lore)}</textarea></label>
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
