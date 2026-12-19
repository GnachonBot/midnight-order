// The Worker chooses the window. Only presentation uses the device's local zone.
window.MO_LIMITS=(()=>{
 const pool='group:joints';
 function local(iso){
  return new Intl.DateTimeFormat(undefined,{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(iso));
 }
 function period(w){
  const min=Math.round((Date.parse(w.end)-Date.parse(w.start))/60000);
  return min===1440?'Daily limits':min===30?'30-minute limits':(min/60)+'-hour limits';
 }
 function countdown(end,now=Date.now()){
  const min=Math.ceil((Date.parse(end)-now)/60000);
  return min<=0?'Reset due':min<60?'in '+min+' min':'in '+Math.floor(min/60)+' hr '+min%60+' min';
 }
 function summary(a,sku,quantity=0){
  if(!Object.hasOwn(a.limits,sku))return 'Unlimited';
  const cap=a.limits[sku],used=a.used[sku]||0,left=Math.max(0,cap-used);
  return 'Limit '+cap+' · '+used+' bought · '+left+' left'+(quantity>0?
   ' · '+quantity+' in basket · '+(quantity>left?'Remove '+(quantity-left):left-quantity+' after checkout'):'');
 }
 function shelf(a,sku,qty=0){
  const shared=sku.startsWith('joint:')&&pool in a.limits;
  if(!shared)return summary(a,sku,qty);
  const remaining=Math.max(0,a.limits[pool]-(a.used[pool]||0));
  return (sku in a.limits?'Variety · '+summary(a,sku,qty)+' / ':'')+remaining+' left across all joints';
 }
 function header(a,buyer){
  return '<strong>'+esc(period(a.window))+' · '+esc(buyer)+'</strong><div>Next reset in your time · <time datetime="'+esc(a.window.end)+'">'+esc(local(a.window.end))+'</time> <b data-countdown>'+countdown(a.window.end)+'</b></div>';
 }
 function watch(box,w,refresh){
  clearInterval(box.limitTimer);
  const tick=()=>{
   if(!box.isConnected){clearInterval(box.limitTimer);return;}
   if(document.hidden)return;
   const now=Date.now();
   if(now>=Date.parse(w.end)){clearInterval(box.limitTimer);refresh();return;}
   const counter=box.querySelector('[data-countdown]'),time=box.querySelector('time');
   if(counter&&counter.textContent!==countdown(w.end,now))counter.textContent=countdown(w.end,now);
   if(time&&time.textContent!==local(w.end))time.textContent=local(w.end);
  };
  box.limitTimer=setInterval(tick,1000);
 }
 return {pool,local,period,countdown,summary,shelf,header,watch};
})();
