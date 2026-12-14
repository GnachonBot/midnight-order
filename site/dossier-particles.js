"use strict";
/* Decorative, motion-sensitive CSS-only atmospheric particles; no timers, canvas or APIs. */
(function midnightParticleSystem(){
  // Seeded and deterministic: moving between chapters does not change the star/dust arrangement.
  const scenes={
    tiff:"office",rick:"workshop",megan:"heist",ana:"garage",
    tink:"clinic",frost:"greenhouse",ice:"greenhouse",david:"recon"
  };
  function randomGenerator(seed){
    let state=2166136261;
    for(let i=0;i<seed.length;i++)state=Math.imul(state^seed.charCodeAt(i),16777619)>>>0;
    return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
  }
  function particleMarkup(key,count){
    const rand=randomGenerator(key),results=[];
    for(let i=0;i<count;i++){
      const x=(5+rand()*90).toFixed(2),y=(6+rand()*85).toFixed(2);
      const driftX=(-22+rand()*44).toFixed(1),driftY=(-25-rand()*65).toFixed(1);
      const size=(1.3+rand()*2.8).toFixed(1);
      const duration=(12+rand()*16).toFixed(1);
      const delay=(-rand()*27).toFixed(1);
      const strength=(0.2+rand()*0.32).toFixed(2);
      const style=`--p-x:${x}%;--p-y:${y}%;--p-dx:${driftX}px;--p-dy:${driftY}px;--p-size:${size}px;--p-duration:${duration}s;--p-delay:${delay}s;--p-alpha:${strength}`;
      results.push(`<i class="mo-particle" style="${style}"></i>`);
    }
    return results.join("");
  }
  function archive(){
    return `<div class="mo-archive-particles" aria-hidden="true">${particleMarkup("archive-dust",19)}</div>`;
  }
  function room(id){
    const scene=scenes[id]||"office";
    return `<div class="mo-room-particles mo-room-particles-${scene}" aria-hidden="true">${particleMarkup("room-"+id,scene==="greenhouse"?18:scene==="workshop"||scene==="garage"?13:14)}</div>`;
  }
  window.MIDNIGHT_DOSSIER_PARTICLES=Object.freeze({archive,room});
})();
