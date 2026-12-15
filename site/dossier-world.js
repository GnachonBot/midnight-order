"use strict";
/* Decorative RP room dioramas. No bank, stock or external network changes. */
(function dossierWorld(){
  const rooms={
    tiff:{scene:"office",role:"Alchemist",title:"THE DONNA'S OFFICE",subtitle:"The final word belongs to her.",detail:"Behind these doors, every family decision carries weight.",object:"THE DONNA'S DESK",objectText:"A place for difficult decisions, sealed letters and the family's next move.",icon:"♛"},
    rick:{scene:"workshop",role:"Ironkeeper",title:"THE IRON WORKSHOP",subtitle:"If it breaks, Rick makes it right.",detail:"A working bench, carefully organised tools and equipment under constant repair.",object:"THE WORKBENCH",objectText:"Tools, spare parts and an endless queue of equipment to keep ready.",icon:"⚙"},
    megan:{scene:"heist",role:"Quartermaster",title:"THE GLITCH’S PLANNING ROOM",subtitle:"Many colours. One allegiance.",detail:"A quiet command room for the family’s Quartermaster and Consigliere. Plans, resource lists and carefully considered routes cover the board.",object:"THE PLAN BOARD",objectText:"Megan Dexter listens, studies and remembers. Every decision on this board carries purpose.",icon:"⌖"},
    ana:{scene:"garage",role:"Outrider",title:"THE GETAWAY GARAGE",subtitle:"The engine is already running.",detail:"The family's best driver keeps the vehicles tuned, fueled and ready.",object:"THE GETAWAY CAR",objectText:"Ana knows every shortcut and every noise a car makes before it needs attention.",icon:"⛽"},
    tink:{scene:"clinic",role:"Apothecary",title:"THE FAMILY INFIRMARY",subtitle:"Always ready when the crew returns.",detail:"Neatly stocked shelves and familiar lights inside the private clinic.",object:"THE MEDICAL CABINET",objectText:"Tink keeps the treatment supplies counted and the family looked after.",icon:"✚"},
    frost:{scene:"greenhouse",role:"Botanist",title:"THE GROW ROOM",subtitle:"Growth takes patience and a steady hand.",detail:"Leaves sway beneath warm lamps while moisture hangs in the air.",object:"THE CULTIVATION BENCH",objectText:"Frost tends the plants, checks the growth and keeps the greenhouse alive.",icon:"❧"},
    ice:{scene:"greenhouse",role:"Botanist",title:"THE GREENHOUSE",subtitle:"Life grows quietly behind the glass.",detail:"A humid room full of glowing grow lamps, dark soil and green life.",object:"THE NURSERY",objectText:"Ice watches the plants closely and keeps every growing space cared for.",icon:"❧"},
    david:{scene:"recon",role:"Scout",title:"THE INTELLIGENCE DEN",subtitle:"Eyes out. Ears open.",detail:"Maps, quietly glowing monitors and information gathered from the streets.",object:"THE INTELLIGENCE BOARD",objectText:"David tracks developments, scouts locations and brings the family the information it needs.",icon:"◉"}
  };
  const sceneMarkup={
    office:`<div class="world-office-window"><i></i><i></i><i></i><i></i></div><div class="world-office-curtain left"></div><div class="world-office-curtain right"></div><div class="world-office-pendant"></div><div class="world-office-chair"></div><div class="world-office-desk"><span class="world-office-ledger"></span><span class="world-office-lamp"></span><span class="world-office-glass"></span></div><div class="world-office-smoke"></div>`,
    garage:`<div class="world-garage-shutter"></div><div class="world-garage-stripe"></div><div class="world-garage-hanger"></div><div class="world-garage-car"><div class="world-car-cabin"></div><div class="world-car-body"></div><div class="world-car-headlight"></div><div class="world-car-wheel wheel-left"></div><div class="world-car-wheel wheel-right"></div></div><div class="world-garage-exhaust"></div><div class="world-garage-tool tool-one"></div><div class="world-garage-tool tool-two"></div>`,
    workshop:`<div class="world-work-pegboard"></div><div class="world-work-rack"><i></i><i></i><i></i></div><div class="world-work-gear gear-one">⚙</div><div class="world-work-gear gear-two">⚙</div><div class="world-work-light"></div><div class="world-work-bench"><span class="world-work-parts"></span><span class="world-work-vise"></span></div><div class="world-work-sparks"><i></i><i></i><i></i></div>`,
    greenhouse:`<div class="world-green-window"></div><div class="world-green-lamp l1"></div><div class="world-green-lamp l2"></div><div class="world-green-lamp l3"></div><div class="world-green-bench"></div><div class="world-green-plants">${Array.from({length:9},(_,i)=>`<span class="world-plant plant-${i%3}"><i class="leaf-a"></i><i class="leaf-b"></i><i class="leaf-c"></i></span>`).join("")}</div><div class="world-green-mist"></div>`,
    clinic:`<div class="world-med-backlit"></div><div class="world-med-sign">✚</div><div class="world-med-cabinet"><span></span><span></span><span></span><span></span><span></span><span></span></div><div class="world-med-monitor"><svg viewBox="0 0 160 70" aria-hidden="true"><polyline points="0,40 28,40 36,34 44,48 52,6 63,62 74,40 160,40"></polyline></svg></div><div class="world-med-counter"></div><div class="world-med-led"></div>`,
    recon:`<div class="world-recon-clock">23:47:09</div><div class="world-recon-monitors"><div class="world-recon-monitor map"><span></span></div><div class="world-recon-monitor radar"><i></i></div><div class="world-recon-monitor data"><b>RECON // 04</b><b>FIELD // LIVE</b><b>STATUS // CLEAR</b></div></div><div class="world-recon-desk"></div><div class="world-recon-scan"></div>`,
    heist:`<div class="world-heist-bulb"></div><div class="world-heist-board"><div class="world-heist-grid"></div><svg viewBox="0 0 240 150" preserveAspectRatio="none" aria-hidden="true"><polyline points="20,122 68,104 106,120 146,58 220,35"></polyline><circle cx="20" cy="122" r="4"></circle><circle cx="106" cy="120" r="4"></circle><circle cx="146" cy="58" r="4"></circle><circle cx="220" cy="35" r="6"></circle></svg><span class="world-heist-stamp">PLAN 07 • CLASSIFIED</span></div><div class="world-heist-table"><span class="world-heist-paper"></span><span class="world-heist-pin"></span></div>`
  };
  function get(id){return rooms[id]||rooms.tiff;}
  function render(id){
    const data=get(id);
    return `<div class="mo-world mo-world-${data.scene}" aria-hidden="true">
       <div class="world-room-backdrop"></div>
       <div class="world-room-glow"></div>
       <div class="world-room-wall"></div>
       <div class="world-room-floor"></div>
       <div class="world-room-stage">${sceneMarkup[data.scene]||""}</div>
       <div class="world-room-vignette"></div>
       <div class="world-room-title"><small>MIDNIGHT ORDER / PRIVATE QUARTERS</small><strong>${data.title}</strong><span>${data.subtitle}</span></div>
     </div>`;
  }
  window.MIDNIGHT_DOSSIER_ROOMS=Object.freeze({get,render,rooms});
})();
