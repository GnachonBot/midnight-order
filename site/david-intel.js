(()=>{"use strict";
const CATS=[{"id":"handoff","name":"Gang hand-off","short":"HAND-OFF","icon":"⇄"},{"id":"turf","name":"Gang turf","short":"TURF","icon":"◆"},{"id":"selling","name":"Selling area","short":"SELLING","icon":"＄"},{"id":"meeting","name":"Meet-up","short":"MEETING","icon":"◎"},{"id":"safehouse","name":"Safehouse","short":"SAFE","icon":"⌂"},{"id":"business","name":"Business","short":"BUSINESS","icon":"▣"},{"id":"other","name":"Other intel","short":"INTEL","icon":"✧"}];
const STYLES={atlas:"Atlas",satelite:"Satellite",grid:"Grid"};
const ICONS=[{"id":"pin","name":"Map pin","path":"<path d=\"M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z\"/><circle cx=\"12\" cy=\"10\" r=\"2.5\"/>"},{"id":"house","name":"House / safehouse","path":"<path d=\"m3 10 9-7 9 7\"/><path d=\"M5 9v12h14V9\"/><path d=\"M9 21v-7h6v7\"/>"},{"id":"car","name":"Car / vehicle","path":"<path d=\"m5 11 2-6h10l2 6\"/><rect x=\"3\" y=\"10\" width=\"18\" height=\"9\" rx=\"2\"/><path d=\"M7 19v2m10-2v2M5 14h2m10 0h2\"/>"},{"id":"shop","name":"Shop / seller","path":"<path d=\"M3 9h18l-2-6H5L3 9Z\"/><path d=\"M4 9v12h16V9M9 21v-8h6v8\"/>"},{"id":"cash","name":"Money / sale","path":"<rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M5 12h2m10 0h2\"/>"},{"id":"package","name":"Package / hand-off","path":"<path d=\"m12 2 9 5v10l-9 5-9-5V7l9-5Z\"/><path d=\"m3 7 9 5 9-5M12 12v10M7.5 4.5l9 5\"/>"},{"id":"handshake","name":"Meeting / contact","path":"<path d=\"m2 10 5-5 5 2 3-2 7 6-4 8-4-2-2 2-3-2-2 1-5-5Z\"/><path d=\"m9 11 3-2 6 6m-6-1 4 3\"/>"},{"id":"shield","name":"Gang / turf","path":"<path d=\"M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z\"/><path d=\"m9 12 2 2 4-4\"/>"},{"id":"flag","name":"Flag / territory","path":"<path d=\"M5 22V3m0 1c5-3 9 3 14 0v10c-5 3-9-3-14 0\"/>"},{"id":"warehouse","name":"Warehouse / storage","path":"<path d=\"m2 9 10-6 10 6v12H2V9Z\"/><path d=\"M7 21v-9h10v9M7 15h10\"/>"},{"id":"star","name":"Important spot","path":"<path d=\"m12 2 3.1 6.4 7.1 1-5.1 5 1.2 7.1L12 18.2l-6.3 3.3 1.2-7.1-5.1-5 7.1-1L12 2Z\"/>"},{"id":"skull","name":"Danger / threat","path":"<path d=\"M12 2a9 9 0 0 0-9 9c0 4 2 6 5 7v4h8v-4c3-1 5-3 5-7a9 9 0 0 0-9-9Z\"/><circle cx=\"9\" cy=\"12\" r=\"1\"/><circle cx=\"15\" cy=\"12\" r=\"1\"/><path d=\"m12 14-1 2h2l-1-2ZM10 18v4m4-4v4\"/>"},{"id":"radio","name":"Radio / comms","path":"<rect x=\"5\" y=\"7\" width=\"14\" height=\"15\" rx=\"2\"/><path d=\"m7 7 9-5M9 11h6M9 16h2m4 0h1\"/>"},{"id":"eye","name":"Lookout / surveillance","path":"<path d=\"M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>"},{"id":"medical","name":"Medical","path":"<path d=\"M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z\"/>"},{"id":"farming","name":"Farming","path":"<path d=\"M12 21V11M12 14Q3 14 3 5Q12 5 12 14ZM12 11Q12 3 21 3Q21 11 12 11ZM5 21Q12 16 19 21\"/>"},{"id":"guns","name":"Guns","path":"<path d=\"M2 5h19v5H10L8 20H3l3-10H2ZM10 14h4l1-4M5 5V3\"/>"},{"id":"people","name":"People","path":"<path d=\"M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 20a7 6 0 0 1 14 0M17 5a3 3 0 0 1 0 6M18 14q4 1 4 6\"/>"},{"id":"money","name":"Money bag","path":"<path d=\"M9 7 6 3h12l-3 4M8 7h8Q29 21 15 21H9Q-5 21 8 7ZM14 11h-3a1.5 1.5 0 0 0 0 3h2a1.5 1.5 0 0 1 0 3h-3M12 10v1m0 6v1\"/>"},{"id":"washing","name":"Washing","path":"<path d=\"M4 2h16v20H4ZM4 7h16M7 4.5h1m3 0h1M17 14a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM7 14q2-2 5 0t5 0\"/>"},{"id":"bank","name":"Bank","path":"<path d=\"M2 8l10-6 10 6H2ZM5 11v6m5-6v6m4-6v6m5-6v6M3 20h18\"/>"},{"id":"repair","name":"Mechanic","path":"<path d=\"M14 3a6 6 0 0 0-5 8L2 18l4 4 7-7a6 6 0 0 0 8-6l-4 3-5-5 3-4Z\"/>"},{"id":"fuel","name":"Fuel","path":"<path d=\"M3 21h12M5 21V3h9v18M5 10h9m0 3h2q2 0 2 2v2a2 2 0 0 0 4 0V8l-4-4m1 2v4h3\"/>"},{"id":"docks","name":"Docks","path":"<path d=\"M15 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM12 8v13M7 11h10M2 15q10 12 20 0M2 18v-4h4m12 0h4v4\"/>"},{"id":"food","name":"Food","path":"<path d=\"M4 3v6q3 4 6 0V3M7 3v18M19 3q-5 2-5 11h5M19 3v18\"/>"},{"id":"club","name":"Nightlife","path":"<path d=\"M2 4h20L12 14ZM7 9h10M12 14v7M7 21h10\"/>"},{"id":"air","name":"Airfield","path":"<path d=\"M10 9V4Q12 0 14 4v5l8 5v2l-8-2v4l3 3H7l3-3v-4l-8 2v-2Z\"/>"},{"id":"tools","name":"Workshop","path":"<path d=\"M3 8h18v13H3ZM8 8V4h8v4M3 13h18M8 12v3m8-3v3\"/>"}];
const CATEGORY_STYLES={"handoff":{"icon":"package","color":"#e59f55"},"turf":{"icon":"shield","color":"#ca6475"},"selling":{"icon":"cash","color":"#4eb58f"},"meeting":{"icon":"handshake","color":"#62c4e2"},"safehouse":{"icon":"house","color":"#71b69c"},"business":{"icon":"shop","color":"#b68bd9"},"other":{"icon":"pin","color":"#6897d4"}};
const COLOUR_SWATCHES=["#e59f55","#ca6475","#4eb58f","#62c4e2","#71b69c","#b68bd9","#6897d4","#f3ce71","#e68faf","#ffffff"];
const MAX_PIN_ZOOM=6;
const iconById=id=>ICONS.find(item=>item.id===id)||ICONS[0];
function categoryStyle(id){
  const base=Object.hasOwn(CATEGORY_STYLES,id)?CATEGORY_STYLES[id]:CATEGORY_STYLES.other;
  const category=D.categories.find(c=>c.kind==='pin'&&c.id===id);
  let icon=category?.defaultIcon;
  if(!icon)try{icon=localStorage.getItem('mo-map-icon-'+id);}catch{}
  return {...base,icon:iconById(icon||base.icon).id};
}
const markerIconId=item=>iconById(item.icon||categoryStyle(item.category).icon).id;
const markerColour=item=>/^#[\da-fA-F]{6}$/.test(item?.color||'')?item.color:CATEGORY_STYLES[item?.category]?.color||'#6897d4';
const diSvg=(id)=>'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+iconById(id).path+'</svg>';
const diMarkerMarkup=(item,selected=false)=>'<span class="di-map-pin'+(selected?' selected':'')+'" style="--di-pin-colour:'+markerColour(item)+'"><span class="di-map-pin-symbol">'+diSvg(markerIconId(item))+'</span></span>';

const D={api:null,actor:null,notify:null,page:null,offline:null,esc:null,makeRef:null,connected:false,
  pins:[],people:[],categories:[],supportsAdvanced:false,loaded:false,loading:false,error:"",map:null,tiles:null,markers:null,pickMarker:null,placing:false,
  style:"atlas",tab:"pins",visibleCategories:new Set(CATS.map(item=>item.id)),search:"",kind:"",id:"",mode:"list",draft:null,busy:false,
  typeFilter:"all",fileCategoryFilter:"all",layersExpanded:false};
try{const s=localStorage.getItem("midnight-order-david-map-style");if(STYLES[s])D.style=s;}catch{}
try{
  const raw=localStorage.getItem("midnight-order-david-visible-layers");
  if(raw!==null){
    const ids=JSON.parse(raw);
    if(Array.isArray(ids))D.visibleCategories=new Set(ids.filter(id=>CATS.some(c=>c.id===id)));
  }
}catch{}
const $=id=>document.getElementById(id);
const root=()=>document.getElementById("david-intel-root");
const safe=v=>D.esc(String(v??""));
const nowFmt=raw=>{try{return new Date(raw).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"});}catch{return "—";}};
const cat=id=>D.categories.find(c=>c.kind==='pin'&&c.id===id)||CATS.find(c=>c.id===id)||CATS.at(-1);
const pinCats=()=>[...CATS.map(c=>cat(c.id)),...D.categories.filter(c=>c.kind==='pin'&&!Object.hasOwn(CATEGORY_STYLES,c.id))];
const fileCats=()=>D.categories.filter(c=>c.kind==='file');
const entityType=item=>['person','gang','group'].includes(item?.entityType)?item.entityType:'person';
const distinct=arr=>[...new Set(arr||[])];
const getRecord=(kind,id)=>(kind==="pin"?D.pins:D.people).find(record=>record.id===id)||null;
function diMount(opt){
  Object.assign(D,opt);
  if(!D.loaded&&!D.loading)diLoad();
  diDraw();
  if(D.loaded&&!D.loading)void diLoad(true);
}

function diLeave(){
  D.placing=false;
  if(D.map){try{D.map.remove();}catch{}}
  D.map=null;D.tiles=null;D.markers=null;D.markerCache=null;D.pickMarker=null;
}

function diLoad(silent=false){
  if(D.loading)return;
  if(!D.connected){
    D.error="Cloudflare Worker is not connected. You can explore the map, but shared pins and files need the new Worker.";
    if(root())diUpdate();
    return;
  }
  D.loading=true;
  if(!silent)D.error="";
  if(root())diUpdate();
  D.api("david-intel").then(response=>{
    D.pins=Array.isArray(response.pins)?response.pins:[];
    D.people=Array.isArray(response.people)?response.people:[];
    const nextCategories=Array.isArray(response.categories)?response.categories:[];
    const known=new Set([...CATS.map(c=>c.id),...D.categories.filter(c=>c.kind==='pin').map(c=>c.id)]);
    for(const c of nextCategories)if(c.kind==='pin'&&!known.has(c.id))D.visibleCategories.add(c.id);
    D.categories=nextCategories;D.categoryIcons=response.categoryIcons===true;D.categoryEditing=response.categoryEditing===true;
    D.markerIcons=new Set(response.markerIcons||ICONS.slice(0,14).map(i=>i.id));
    D.supportsAdvanced=Array.isArray(response.categories);
    D.loaded=true;
    D.error=D.supportsAdvanced?'':
      'Cloudflare Worker update needed for custom pin categories and photo dossiers. Existing map records remain readable.';
  }).catch(error=>{
    D.error="Could not load David's shared files: "+error.message+". Deploy the latest Cloudflare Worker.";
  }).finally(()=>{
    D.loading=false;
    if(root())diUpdate();
  });
}

function diDraw(){
  diLeave();
  const app=$("app");if(!app)return;
  app.innerHTML=
    '<div id="david-intel-root" class="di-shell di-command" aria-label="David’s GTA V city intelligence command centre">'+
      '<header class="di-command-head"><div class="di-command-title">'+
        '<span class="di-kicker">MIDNIGHT ORDER / DAVID // SCOUT ARCHIVE</span>'+
        '<h2>CITY <em>INTELLIGENCE</em></h2>'+
        '<p>Put a pin where you saw it. Give me a name, a source and the details you’d trust your life to. — David</p></div>'+
        '<nav class="di-main-tabs" aria-label="Intelligence workspace">'+
          '<button class="di-main-tab" data-di-tab="pins" type="button">⌖ LIVE MAP</button>'+
          '<button class="di-main-tab" data-di-tab="people" type="button">♙ PEOPLE / GANGS / GROUPS</button>'+
        '</nav><div class="di-command-summary"><span><b id="di-count-pins">0</b> PINS</span>'+
          '<span><b id="di-count-people">0</b> FILES</span>'+
          '<span><b id="di-count-confirmed">0</b> CONFIRMED</span>'+
          '<button class="button button-quiet" id="di-sync" type="button">↻ Sync</button></div></header>'+
      '<div id="di-status" class="di-status" role="status" aria-live="polite"></div>'+
      '<div class="di-workspace"><section class="di-map-panel" aria-label="GTA V interactive map">'+
        '<div class="di-mapbar"><div class="di-mapbar-primary">'+
          '<button class="button di-primary-action" id="di-drop-pin" type="button">⌖ PLACE PIN ON MAP</button>'+
          '<button class="button button-quiet" id="di-new-pin" type="button">＋ Pin details</button>'+
          '<button class="button button-quiet" id="di-add-pin-category" type="button">＋ Map category</button>'+
        '</div><div class="di-map-controls"><label for="di-style">MAP</label>'+
          '<select id="di-style" class="form-select">'+Object.entries(STYLES).map(([key,label])=>
            '<option value="'+key+'"'+(key===D.style?' selected':'')+'>'+label+'</option>').join('')+
          '</select><button class="button button-quiet" id="di-fit" type="button">⌖ Reset</button></div></div>'+
        '<div id="di-map-wrap" class="di-map-wrap">'+
          '<div id="di-map" role="application" aria-label="GTA V map. Choose Place Pin, then select a position."></div>'+
          '<div id="di-map-fallback" class="di-map-fallback" hidden>Map tiles unavailable. Enter X/Y in Pin details.</div>'+
          '<div class="di-map-corner"><span class="di-live-dot"></span><span id="di-map-hint">CLICK PLACE PIN TO START</span></div></div>'+
        '<div class="di-map-footer"><span>Scroll wheel, + / − or pinch to zoom • GTA V map tiles by viruxe</span>'+
          '<a href="https://viruxe.github.io/gtav-map-tiles/" target="_blank" rel="noopener noreferrer">Map source ↗</a></div>'+
      '</section>'+
      '<aside class="di-rail" aria-label="Intelligence records">'+
        '<div class="di-search-row"><label for="di-search">SEARCH ALL FILES</label>'+
          '<input id="di-search" class="form-input" type="search" placeholder="Name, gang, category, place, source..." autocomplete="off" maxlength="160">'+
          '<div id="di-directory-tools" class="di-directory-tools" hidden>'+
            '<div class="di-directory-controls"><label for="di-type-filter">DOSSIER TYPE</label>'+
              '<select id="di-type-filter" class="form-select"><option value="all">All files</option>'+
              '<option value="person">People</option><option value="gang">Gangs</option><option value="group">Groups</option></select>'+
              '<label for="di-file-filter">CATEGORY</label><select id="di-file-filter" class="form-select">'+
              '<option value="all">All categories</option></select></div>'+
            '<div class="di-directory-buttons">'+
              '<button class="button" id="di-add-person" type="button">＋ New dossier</button>'+
              '<button class="button button-quiet" id="di-add-file-category" type="button">＋ Dossier category</button></div></div></div>'+
        '<section id="di-filter-row" class="di-layer-panel" aria-label="Map categories">'+
          '<div class="di-layer-heading"><strong>MAP LAYERS</strong><span id="di-visible-layer-count"></span></div>'+
          '<div class="di-layer-actions"><button type="button" data-di-layer-action="all">Show all</button>'+
          '<button type="button" data-di-layer-action="none">Hide all</button></div>'+
          '<div class="di-layer-list" id="di-layer-list"></div></section>'+
        '<div id="di-record-list" class="di-record-list"></div>'+
        '<div id="di-detail" class="di-detail"></div>'+
      '</aside></div>'+
      '<div id="di-image-lightbox" class="di-image-lightbox" hidden aria-label="Dossier image viewer">'+
        '<button type="button" data-di-lightbox-close class="di-lightbox-close">✕ CLOSE PHOTO</button>'+
        '<img id="di-image-full" alt="Enlarged dossier evidence photograph">'+
      '</div>'+
      '<div id="di-editor-modal" class="di-editor-modal" hidden role="dialog" aria-modal="true" aria-label="Edit shared intelligence">'+
        '<div class="di-editor-dialog"><div class="di-modal-top"><strong>CLASSIFIED // CREATE OR EDIT RECORD</strong>'+
          '<button type="button" class="di-modal-close" data-di-action="cancel" aria-label="Close dossier editor">✕</button></div>'+
          '<div id="di-editor-content" class="di-editor-content"></div></div></div>'+
      '<p class="di-disclaimer">Roleplay only: fictional GTA V locations and characters. RP author names are self-reported; no login verification. Do not store real-world personal information.</p>'+
    '</div>';
  diBind();diInitMap();diUpdate();
}

function diInitMap(){
  const container=$("di-map");
  if(!container)return;
  if(!window.L){
    $("di-map-fallback").hidden=false;
    $("di-map-fallback").textContent="Map library unavailable. Check your connection, or add pins using the X/Y fields in the editor.";
    return;
  }
  const L=window.L;
  const CRS=L.extend({},L.CRS.Simple,{transformation:new L.Transformation(1/32,0,1/32,0)});
  const bounds=[[0,0],[8192,8192]];
  const map=L.map(container,{crs:CRS,minZoom:0,maxZoom:MAX_PIN_ZOOM,zoomControl:true,attributionControl:false,
    scrollWheelZoom:false,zoomSnap:0,zoomDelta:0.5,maxBounds:[[-350,-350],[8542,8542]],maxBoundsViscosity:1});
  map.fitBounds(bounds);
  D.map=map;D.markerCache=new Map();D.markers=L.layerGroup().addTo(map);
  diSetTiles(D.style);
  // Smooth fractional wheel zoom, anchored to the cursor.
  let wheelFrame=0,targetZoom=map.getZoom(),anchorPoint=null,anchorLatLng=null;
  const stopWheel=()=>{if(wheelFrame)cancelAnimationFrame(wheelFrame);wheelFrame=0;targetZoom=map.getZoom();};
  const stepWheel=()=>{
    wheelFrame=0;
    const current=map.getZoom(),remaining=targetZoom-current;
    const next=Math.abs(remaining)<0.005?targetZoom:current+remaining*0.24;
    const offset=anchorPoint.subtract(map.getSize().divideBy(2));
    const center=map.unproject(map.project(anchorLatLng,next).subtract(offset),next);
    map.setView(center,next,{animate:false});
    if(Math.abs(targetZoom-map.getZoom())>0.005)wheelFrame=requestAnimationFrame(stepWheel);
  };
  const onWheel=e=>{
    e.preventDefault();
    if(!wheelFrame)targetZoom=map.getZoom();
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?map.getSize().y:1);
    targetZoom=Math.max(map.getMinZoom(),Math.min(map.getMaxZoom(),targetZoom-Math.max(-120,Math.min(120,delta))/600));
    anchorPoint=map.mouseEventToContainerPoint(e);
    anchorLatLng=map.containerPointToLatLng(anchorPoint);
    if(!wheelFrame)wheelFrame=requestAnimationFrame(stepWheel);
  };
  container.addEventListener("wheel",onWheel,{passive:false});
  map.on("dragstart",stopWheel);
  map.on("unload",()=>{stopWheel();container.removeEventListener("wheel",onWheel);});
  map.on("click",e=>{
    if(D.placing){
      D.placing=false;
      const x=Math.round(Math.max(0,Math.min(8192,e.latlng.lng))*100)/100,
        y=Math.round(Math.max(0,Math.min(8192,e.latlng.lat))*100)/100;
      diOpenEditor("pin",null,{x,y});
      diDrawPickMarker(x,y);
      $("di-map-hint").textContent="PIN POSITION CAPTURED • SAVE TO CONFIRM";
    }
  });
}

function diSetTiles(style){
  if(!D.map||!window.L||!STYLES[style])return;
  const L=window.L;
  if(D.tiles)D.map.removeLayer(D.tiles);
  D.style=style;
  try{localStorage.setItem("midnight-order-david-map-style",style);}catch{}
  D.tiles=L.tileLayer("https://viruxe.github.io/gtav-map-tiles/"+style+"/{z}/{x}-{y}.webp",{
    minZoom:0,maxZoom:MAX_PIN_ZOOM,maxNativeZoom:5,tileSize:256,noWrap:true,bounds:[[0,0],[8192,8192]],
    errorTileUrl:"",className:"di-map-tile"});
  D.tiles.addTo(D.map);
}

function diDrawPickMarker(x,y){
  if(!D.map||!window.L)return;
  if(D.pickMarker)D.map.removeLayer(D.pickMarker);
  D.pickMarker=window.L.circleMarker([y,x],{
    radius:11,color:"#f8d895",fillColor:"#eac070",fillOpacity:.55,
    weight:3,dashArray:"4 3",className:"di-pick-marker"}).addTo(D.map);
}

function diFilteredPins(){
  const q=D.search.trim().toLowerCase();
  return D.pins.filter(pin=>D.visibleCategories.has(pin.category)&&
    (!q||[pin.title,cat(pin.category).name,pin.category,pin.district,pin.faction,pin.details,pin.sourceInfo,...(pin.tags||[])]
      .some(value=>String(value||"").toLowerCase().includes(q))));
}

function diFilteredPeople(){
  const q=D.search.trim().toLowerCase();
  return D.people.filter(person=>{
    if(D.typeFilter!=='all'&&entityType(person)!==D.typeFilter)return false;
    if(D.fileCategoryFilter!=='all'&&!(person.categories||[]).includes(D.fileCategoryFilter))return false;
    return !q||[person.title,person.alias,person.faction,person.entityType,
      person.description,person.details,person.lastSeen,
      ...(person.categories||[]).map(id=>fileCats().find(c=>c.id===id)?.name||id)]
      .some(value=>String(value||"").toLowerCase().includes(q));
  });
}

function diUpdateMarkers(){
  if(!D.markers||!window.L)return;
  const L=window.L;
  const cache=D.markerCache||(D.markerCache=new Map());
  const visible=new Set();
  for(const pin of diFilteredPins()){
    visible.add(pin.id);
    const selected=D.kind==="pin"&&D.id===pin.id;
    const html=diMarkerMarkup(pin,selected);
    const old=cache.get(pin.id);
    if(old&&old.title===pin.title&&old.x===pin.x&&old.y===pin.y){
      if(old.html!==html){
        old.marker.setIcon(L.divIcon({className:"di-leaflet-icon",html,iconSize:[36,44],iconAnchor:[18,42]}));
        old.html=html;
      }
      continue;
    }
    if(old)D.markers.removeLayer(old.marker);
    const icon=L.divIcon({className:"di-leaflet-icon",html,iconSize:[36,44],iconAnchor:[18,42]});
    const marker=L.marker([pin.y,pin.x],{icon,title:pin.title,keyboard:true});
    marker.bindTooltip(safe(pin.title),{direction:"top",offset:[0,-28],opacity:.95});
    marker.on("click",()=>diOpen("pin",pin.id,true));
    marker.addTo(D.markers);
    cache.set(pin.id,{marker,html,title:pin.title,x:pin.x,y:pin.y});
  }
  for(const [id,entry] of cache){
    if(!visible.has(id)){D.markers.removeLayer(entry.marker);cache.delete(id);}
  }
}

function diStatus(){
  const panel=$("di-status");if(!panel)return;
  if(D.error){panel.className="di-status di-status-error";panel.textContent=D.error;}
  else if(D.loading){panel.className="di-status di-status-loading";panel.textContent="Synchronising David’s shared scouting files…";}
  else if(!D.connected){panel.className="di-status di-status-error";panel.textContent="The map works, but saving shared files requires the updated Cloudflare Worker.";}
  else {panel.className="di-status";panel.textContent="CITY SCAN ONLINE • Map markers and people files are crew-maintained. "+(D.loaded?"Shared records synchronised.":"Connecting to database…");}
}

function diRenderLayers(){
  const list=$("di-layer-list");if(!list)return;
  list.innerHTML=pinCats().map(c=>{
    const st=categoryStyle(c.id);
    return '<div class="di-layer-entry"><label class="di-layer-item"><input type="checkbox" data-di-layer="'+safe(c.id)+'"'+
      (D.visibleCategories.has(c.id)?' checked':'')+'>'+
      '<span class="di-layer-icon" style="--di-pin-colour:'+st.color+'">'+diSvg(st.icon)+'</span>'+
      '<span class="di-layer-name">'+safe(c.name)+'</span>'+
      '<small>'+D.pins.filter(p=>p.category===c.id).length+'</small></label>'+
      '<button type="button" class="di-layer-edit" data-di-edit-category="'+safe(c.id)+'" aria-label="Edit category — '+safe(c.name)+'">Edit</button></div>';
  }).join('');
  $("di-visible-layer-count").textContent=D.visibleCategories.size+' / '+pinCats().length+' ON';
}
function diUpdate(){
  if(!root())return;
  root().classList.toggle('di-directory-mode',D.tab==='people');
  root().classList.toggle('di-editing',D.mode==='edit');
  $("di-count-pins").textContent=String(D.pins.length);
  $("di-count-people").textContent=String(D.people.length);
  $("di-count-confirmed").textContent=String([...D.pins,...D.people].filter(x=>x.confidence==='confirmed').length);
  $("di-search").value=D.search;
  $("di-filter-row").hidden=D.tab!=='pins';
  $("di-directory-tools").hidden=D.tab!=='people';
  root().querySelectorAll("[data-di-tab]").forEach(b=>{
    const active=b.dataset.diTab===D.tab;
    b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
  });
  $("di-type-filter").value=D.typeFilter;
  $("di-file-filter").innerHTML='<option value="all">All categories</option>'+
    fileCats().map(c=>'<option value="'+safe(c.id)+'"'+(D.fileCategoryFilter===c.id?' selected':'')+'>'+safe(c.name)+'</option>').join('');
  diRenderLayers();
  const place=$("di-drop-pin");place.classList.toggle("di-placing",D.placing);
  place.textContent=D.placing?"◎ SELECT A POINT ON THE MAP":"⌖ PLACE PIN ON MAP";
  $("di-editor-modal").hidden=D.mode!=='edit';
  diStatus();diRenderList();diRenderDetail();diUpdateMarkers();
  if(D.tab==='pins'&&D.map){const map=D.map;requestAnimationFrame(()=>{if(D.map===map)map.invalidateSize({pan:false,debounceMoveend:true});});}
}

function diRenderList(){
  const target=$("di-record-list");if(!target)return;
  const pins=D.tab==="pins",records=pins?diFilteredPins():diFilteredPeople();
  target.innerHTML='<div class="di-list-heading"><strong>'+(pins?'PIN REGISTRY':'DOSSIER INDEX')+
    '</strong><span>'+records.length+' RECORDS</span></div>'+
    (records.length?records.slice(0,300).map(item=>{
      const isPin=item.kind==='pin',category=isPin?cat(item.category):null,
        categoryLabel=isPin?category.name:entityType(item).toUpperCase(),
        indicator=isPin?diSvg(markerIconId(item)):'♙',
        label=isPin?categoryLabel:(item.categories||[]).map(id=>fileCats().find(c=>c.id===id)?.name||id).join(' • ')||categoryLabel,
        meta=isPin?(item.district||item.faction||'Location'):(item.faction||'Independent');
      const firstPhoto=!isPin&&(item.photos||[])[0];
      const card='<button class="di-record-card'+(D.kind===item.kind&&D.id===item.id?' active':'')+
        '" data-di-open="'+safe(item.id)+'" data-di-kind="'+item.kind+'" type="button">'+
        (firstPhoto?'<img class="di-record-photo" src="'+safe(firstPhoto)+'" alt="">':
        '<span class="di-record-icon'+(isPin?' di-custom-record-icon':' di-pin-person')+'"'+
        (isPin?' style="--di-pin-colour:'+markerColour(item)+'"':'')+'>'+indicator+'</span>')+
        '<span class="di-record-main"><strong>'+safe(item.title)+'</strong>'+
        '<small>'+safe(label)+' • '+safe(meta)+'</small></span>'+
        '<span class="di-record-arrow">↗</span></button>';
      if(!isPin)return card;
      return '<div class="di-pin-entry">'+card+
        '<button type="button" class="di-pin-edit" data-di-edit-pin="'+safe(item.id)+'" aria-label="Edit pin — '+safe(item.title)+'">✎ Edit pin</button></div>';
    }).join(''):'<div class="di-empty-list">Nothing recorded here yet. Use the Add button to create a file.</div>');
}

function diOpen(kind,id,fly){
  const item=getRecord(kind,id);if(!item)return;
  D.kind=kind;D.id=id;D.mode="view";D.draft=null;D.placing=false;
  D.tab=kind==="pin"?"pins":"people";
  if(D.pickMarker&&D.map){D.map.removeLayer(D.pickMarker);D.pickMarker=null;}
  diUpdate();
  if($('di-detail'))$('di-detail').scrollTop=0;
  if(fly&&kind==="pin"&&D.map){
    const targetZoom=Math.min(MAX_PIN_ZOOM,D.map.getMaxZoom());
    const prefersReducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if(prefersReducedMotion)D.map.setView([item.y,item.x],targetZoom,{animate:false});
    else D.map.flyTo([item.y,item.x],targetZoom,{animate:true,duration:.8});
  }
}

function diOpenEditor(kind,item,position){
  if(!D.connected||!D.supportsAdvanced){
    D.notify("Update the Cloudflare Worker before editing full intelligence dossiers, to avoid losing new fields.", "error");return;
  }
  D.mode="edit";D.kind=kind;D.id=item?.id||"";D.placing=false;
  D.tab=kind==="pin"?"pins":"people";
  D.draft=item?JSON.parse(JSON.stringify(item)):
    kind==="pin"?{kind:"pin",title:"",category:"other",x:position?.x??4096,y:position?.y??4096,
      district:"",faction:"",details:"",sourceInfo:"",tags:[],confidence:"reported",revision:0,
      icon:categoryStyle('other').icon,color:CATEGORY_STYLES.other.color}:
      {kind:"person",entityType:"person",title:"",alias:"",faction:"",description:"",details:"",lastSeen:"",
      categories:[],linkedPins:[],linkedRecords:[],photos:[],references:[],confidence:"reported",revision:0};
  D.editorCategory=D.draft.category||'other';
  D.iconOverride=!!item&&item.icon!==categoryStyle(D.editorCategory).icon;
  diUpdate();
  $("di-editor-content")?.scrollTo({top:0});
}

function diRenderDetail(){
  const target=$("di-detail"),modal=$("di-editor-content");if(!target||!modal)return;
  if(D.mode==="edit"&&D.draft){modal.innerHTML=diEditorMarkup();return;}
  modal.innerHTML="";
  const item=D.id?getRecord(D.kind,D.id):null;
  if(!item){
    target.innerHTML='<div class="di-empty-detail"><span>◈</span><strong>CHOOSE A FILE</strong>'+
      '<p>'+(D.tab==='people'?'Open a person, gang or group to see its dossier, photos and every linked record.':
        'Choose a pin to inspect its source and scouting notes.')+'</p></div>';return;
  }
  const isPin=item.kind==="pin";
  const tags=values=>values?.length?'<div class="di-tags">'+values.map(x=>'<span>'+safe(x)+'</span>').join('')+'</div>':'';
  const pinConnections=isPin?D.people.filter(p=>(p.linkedPins||[]).includes(item.id)):[];
  const pinRows='<div class="di-detail-grid"><div><small>CATEGORY</small><strong>'+safe(cat(item.category).name)+'</strong></div>'+
    '<div><small>AREA</small><strong>'+safe(item.district||"Not recorded")+'</strong></div>'+
    '<div><small>FACTION</small><strong>'+safe(item.faction||"Unspecified")+'</strong></div>'+
    '<div><small>MAP POSITION</small><strong>'+Number(item.x).toFixed(1)+', '+Number(item.y).toFixed(1)+'</strong></div></div>'+
    '<div class="di-pin-style-detail"><span class="di-style-detail-pin" style="--di-pin-colour:'+markerColour(item)+'">'+
      diSvg(markerIconId(item))+'</span><span><small>MARKER</small><strong>'+safe(iconById(markerIconId(item)).name)+
      '</strong><small>'+safe(markerColour(item).toUpperCase())+'</small></span></div>'+
    '<div class="di-brief"><strong>WHAT THE SCOUT KNOWS</strong><p>'+safe(item.details||'No scouting notes recorded yet.')+'</p></div>'+
    '<div class="di-brief di-source-brief"><strong>HOW THIS INTELLIGENCE WAS OBTAINED</strong><p>'+
      safe(item.sourceInfo||'Source has not yet been recorded.')+'</p></div>'+tags(item.tags?.map(t=>'#'+t))+
    '<section class="di-dossier-section"><h4>CONNECTED DOSSIERS · '+pinConnections.length+'</h4>'+
      (pinConnections.length?'<div class="di-link-grid">'+pinConnections.map(p=>
        '<button class="di-linked-pin" type="button" data-di-related="'+safe(p.id)+'">♙ '+
        safe(p.title)+' <small>'+safe(entityType(p).toUpperCase())+'</small> ↗</button>').join('')+'</div>':
        '<p>No people or groups linked to this location yet.</p>')+'</section>';
  const photos=item.photos||[];
  const photoMarkup=photos.length?'<div class="di-dossier-gallery">'+photos.map((url,i)=>
      '<figure><button type="button" class="di-photo-preview" data-di-photo-preview="'+i+'" aria-label="Enlarge dossier photograph '+(i+1)+'">'+
      '<img src="'+safe(url)+'" alt="'+safe(item.title)+' dossier photo '+(i+1)+'" loading="lazy"></button>'+
      '<figcaption>EVIDENCE PHOTO / '+String(i+1).padStart(2,'0')+'</figcaption></figure>').join('')+'</div>':
    '<div class="di-no-photo">NO REFERENCE PHOTOGRAPH ON FILE</div>';
  const related=[...(item.linkedRecords||[])].map(id=>getRecord('person',id)).filter(Boolean);
  const backlinks=D.people.filter(p=>p.id!==item.id&&(p.linkedRecords||[]).includes(item.id));
  const allRelated=[...new Map([...related,...backlinks].map(p=>[p.id,p])).values()];
  const connectedPins=[...(item.linkedPins||[])].map(id=>getRecord('pin',id)).filter(Boolean);
  const peopleRows=photoMarkup+
    '<div class="di-detail-grid di-dossier-facts">'+
      '<div><small>FILE TYPE</small><strong>'+safe(entityType(item).toUpperCase())+'</strong></div>'+
      '<div><small>ALIAS / CALLSIGN</small><strong>'+safe(item.alias||'None filed')+'</strong></div>'+
      '<div><small>FACTION / AFFILIATION</small><strong>'+safe(item.faction||'Unknown')+'</strong></div>'+
      '<div><small>LAST KNOWN AREA</small><strong>'+safe(item.lastSeen||'Not recorded')+'</strong></div></div>'+
    '<section class="di-dossier-section"><h4>CLASSIFICATION</h4>'+
      tags((item.categories||[]).map(id=>fileCats().find(c=>c.id===id)?.name||id))+
      (!(item.categories||[]).length?'<p>No categories filed yet.</p>':'')+'</section>'+
    '<section class="di-dossier-section"><h4>PERSONNEL / GROUP OVERVIEW</h4>'+
      '<p>'+safe(item.description||'No profile recorded yet.')+'</p></section>'+
    '<section class="di-dossier-section"><h4>FIELD NOTES & CONTACT HISTORY</h4>'+
      '<p>'+safe(item.details||'No scouting notes yet.')+'</p></section>'+
    '<section class="di-dossier-section"><h4>CONNECTED PEOPLE, GANGS & GROUPS · '+allRelated.length+'</h4>'+
      (allRelated.length?'<div class="di-link-grid">'+allRelated.map(p=>
        '<button class="di-linked-pin" type="button" data-di-related="'+safe(p.id)+'">♙ '+
        safe(p.title)+' <small>'+safe(entityType(p).toUpperCase())+'</small> ↗</button>').join('')+'</div>':
        '<p>No linked dossiers yet.</p>')+'</section>'+
    '<section class="di-dossier-section"><h4>LINKED MAP LOCATIONS · '+connectedPins.length+'</h4>'+
      (connectedPins.length?'<div class="di-link-grid">'+connectedPins.map(p=>
        '<button class="di-linked-pin" type="button" data-di-linked="'+safe(p.id)+'">⌖ '+safe(p.title)+' ↗</button>').join('')+'</div>':
        '<p>No connected pins yet.</p>')+'</section>'+
    '<section class="di-dossier-section"><h4>EXTERNAL REFERENCE LINKS · '+(item.references||[]).length+'</h4>'+
      ((item.references||[]).length?'<div class="di-link-grid">'+item.references.map((url,i)=>
        '<a class="di-linked-pin" href="'+safe(url)+'" target="_blank" rel="noopener noreferrer">↗ Source '+(i+1)+
        ' <small>'+safe(url)+'</small></a>').join('')+'</div>':'<p>No external sources attached.</p>')+'</section>';
  target.innerHTML='<article class="di-file '+(isPin?'di-map-file':'di-dossier-file')+'">'+
    '<div class="di-file-head"><div><span class="di-kicker">MIDNIGHT ORDER // '+
      (isPin?'PIN INTELLIGENCE':'CLASSIFIED '+entityType(item).toUpperCase()+' DOSSIER')+'</span>'+
      '<h3>'+safe(item.title)+'</h3></div><span class="di-confidence di-confidence-'+safe(item.confidence)+'">'+
      safe(item.confidence.toUpperCase())+'</span></div>'+
    (isPin?pinRows:peopleRows)+
    '<div class="di-file-foot"><span>OPENED '+safe(item.createdBy||'Unknown')+' • '+nowFmt(item.createdAt)+'</span>'+
      '<span>UPDATED '+safe(item.updatedBy||'Unknown')+' • '+nowFmt(item.updatedAt)+'</span></div>'+
    '<div class="di-file-actions">'+
      (D.tab==='pins'?'<button class="button button-quiet" id="di-back-list" type="button">← All pins</button>':'')+
      '<button class="button" id="di-edit" type="button">✎ '+(isPin?'Edit pin':'Edit dossier')+'</button>'+
      '<button class="button button-quiet" id="di-delete" type="button">Delete</button>'+
      (isPin?'<button class="button button-quiet" id="di-focus" type="button">⌖ Locate</button>':'')+
    '</div></article>';
}

function diEditorMarkup(){
  const r=D.draft,people=r.kind==="person";
  const input=(id,label,value,max=110,placeholder="")=>'<label class="di-form-field"><span>'+label+'</span>'+
    '<input class="form-input" id="'+id+'" maxlength="'+max+'" value="'+safe(value??"")+'" placeholder="'+safe(placeholder)+'"></label>';
  const area=(id,label,value,max=4000,placeholder="")=>'<label class="di-form-field"><span>'+label+'</span>'+
    '<textarea id="'+id+'" rows="3" maxlength="'+max+'" placeholder="'+safe(placeholder)+'">'+safe(value||"")+'</textarea></label>';
  const opts=(items,current)=>items.map(([id,label])=>'<option value="'+safe(id)+'"'+(current===id?" selected":"")+'>'+safe(label)+'</option>').join("");
  const common='<div class="di-form-grid">'+input("di-title",people?'DOSSIER NAME *':'PIN NAME *',r.title,100,
      people?'Person, gang or group name':'Give this location a name')+
    '<label class="di-form-field"><span>CONFIDENCE</span><select id="di-confidence" class="form-select">'+
      opts([["reported","Reported"],["confirmed","Confirmed"],["outdated","Outdated"]],r.confidence)+'</select></label></div>';
  const chosenIcon=markerIconId(r),chosenColour=markerColour(r);
  const markerPicker='<details class="di-marker-editor"><summary>⌖ EDIT MAP MARKER APPEARANCE'+
      '<span id="di-pin-preview" class="di-pin-preview">'+diMarkerMarkup(r,true)+'</span></summary>'+
    '<div class="di-icon-picker" role="radiogroup" aria-label="Map marker symbol">'+ICONS.map(icon=>
      '<label class="di-icon-choice" title="'+safe(icon.name)+'">'+
        '<input type="radio" name="di-icon" value="'+safe(icon.id)+'"'+(chosenIcon===icon.id?' checked':'')+'>'+
        '<span class="di-icon-art">'+diSvg(icon.id)+'</span><span>'+safe(icon.name)+'</span></label>').join('')+'</div>'+
    '<div class="di-colour-editor"><label class="di-form-field" for="di-pin-color"><span>PIN COLOUR</span>'+
      '<input id="di-pin-color" type="color" value="'+chosenColour+'" aria-label="Custom pin colour"></label>'+
      '<strong id="di-color-hex">'+safe(chosenColour.toUpperCase())+'</strong>'+
      '<div class="di-colour-swatches">'+COLOUR_SWATCHES.map(colour=>
        '<button type="button" class="di-colour-swatch" data-di-swatch="'+colour+
        '" style="--di-pin-colour:'+colour+'" aria-label="Set pin colour '+colour+'"></button>').join('')+
      '</div></div></details>';
  const pinfields='<div class="di-form-grid"><label class="di-form-field"><span>PIN CATEGORY</span>'+
      '<select id="di-category" class="form-select">'+opts(pinCats().map(c=>[c.id,c.name]),r.category)+'</select></label>'+
      input("di-district","NEIGHBOURHOOD / AREA",r.district,110,"e.g. Mirror Park")+
      input("di-faction","GANG / FACTION",r.faction,110,"Crew or faction")+'</div>'+
    '<div class="di-inline-action di-default-row">'+
      '<button type="button" class="button" id="di-use-default">↺ Use category default</button>'+
      '<span id="di-pin-look" role="status">'+diPinLook(r.category,chosenIcon,chosenColour)+'</span>'+
      '<button type="button" class="button button-quiet" id="di-editor-add-map-category">＋ New pin category</button></div>'+
    '<div class="di-form-grid">'+input("di-x","MAP X (0–8192)",r.x,12)+
      input("di-y","MAP Y (0–8192)",r.y,12)+'</div>'+
    '<p class="di-form-hint">Map pixel positions (not in-game coordinates). Use Place Pin above the map to choose a point.</p>'+
    area("di-description","INTELLIGENCE / WHAT HAPPENS HERE",r.details,3500,"What did your RP character see or learn?")+
    area("di-source-info","HOW DID YOU FIND OUT? / SOURCE OF INTEL",r.sourceInfo,1200,
      "Witnessed it yourself? Heard it from a contact? Which encounter or report?")+
    input("di-tags","SEARCH TAGS (comma separated)",(r.tags||[]).join(", "),600,"handoff, gang, vehicle")+
    markerPicker;
  const catChoices=fileCats().map(c=>
    '<label class="di-multi-option"><input type="checkbox" data-di-file-category="'+safe(c.id)+'"'+
      ((r.categories||[]).includes(c.id)?' checked':'')+'><span>'+safe(c.name)+'</span></label>').join('');
  const connectedPins=D.pins.map(pin=>
    '<label class="di-multi-option"><input type="checkbox" data-di-link="'+safe(pin.id)+'"'+
      ((r.linkedPins||[]).includes(pin.id)?' checked':'')+'><span>⌖ '+safe(pin.title)+'</span></label>').join('');
  const connectedPeople=D.people.filter(p=>p.id!==r.id).map(p=>
    '<label class="di-multi-option"><input type="checkbox" data-di-record-link="'+safe(p.id)+'"'+
      ((r.linkedRecords||[]).includes(p.id)?' checked':'')+'><span>♙ '+safe(p.title)+
      ' <small>'+safe(entityType(p))+'</small></span></label>').join('');
  const existingPhotos=(r.photos||[]).map((url,i)=>
    '<label class="di-photo-keep"><img src="'+safe(url)+'" alt="Existing dossier photo '+(i+1)+'">'+
      '<span><input type="checkbox" data-di-photo-keep="'+i+'" checked> Keep photo '+(i+1)+'</span></label>').join('');
  const personfields='<div class="di-form-grid"><label class="di-form-field"><span>FILE TYPE</span>'+
      '<select id="di-entity-type" class="form-select">'+opts([['person','Person'],['gang','Gang'],['group','Group / organisation']],entityType(r))+
      '</select></label>'+input("di-alias","ALIASES / NICKNAMES",r.alias,110,"Also known as")+
      input("di-faction","GANG / ASSOCIATION",r.faction,110,"Relationship or parent organisation")+'</div>'+
    input("di-last-seen","LAST SEEN / AREA",r.lastSeen,150,"In-game location")+
    '<section class="di-editor-section"><div class="di-editor-section-head"><strong>CLASSIFY THIS DOSSIER · SELECT MULTIPLE</strong>'+
      '<button type="button" class="button button-quiet" id="di-editor-add-file-category">＋ New category</button></div>'+
      '<div class="di-multi-grid" id="di-file-categories">'+(catChoices||'<p>No custom categories yet. Add your first above.</p>')+
      '</div></section>'+
    '<section class="di-editor-section"><strong>PHOTOGRAPHIC EVIDENCE · UP TO 4</strong>'+
      '<div class="di-photo-keep-list">'+existingPhotos+'</div>'+
      '<label class="di-form-field"><span>ADD PHOTOS FROM YOUR DEVICE</span>'+
        '<input id="di-photo-upload" class="form-input" type="file" accept="image/jpeg,image/png,image/webp" multiple>'+
      '</label>'+
      area("di-photo-urls","OR ADD IMAGE LINKS (ONE HTTPS URL PER LINE)","",4000,"https://example.com/image.webp")+
      '<p class="di-form-hint">New uploads are reduced to a safe size for Cloudflare. Existing images stay unless unticked.</p></section>'+
    area("di-description","PERSON / GANG / GROUP PROFILE",r.description,3200,"Appearance, history, leadership or organisation")+
    area("di-notes","INTELLIGENCE NOTES / HOW YOU KNOW THEM",r.details,4000,"Encounters, reliability, alliances, observations")+
    '<section class="di-editor-section"><strong>LINK TO MAP PINS · MULTIPLE</strong>'+
      '<div class="di-multi-grid">'+(connectedPins||'<p>No pins filed yet.</p>')+'</div></section>'+
    '<section class="di-editor-section"><strong>LINK TO PEOPLE, GANGS & GROUPS · MULTIPLE</strong>'+
      '<div class="di-multi-grid">'+(connectedPeople||'<p>No other dossiers yet.</p>')+'</div></section>'+
    area("di-reference-urls","REFERENCE LINKS (ONE HTTPS URL PER LINE)",(r.references||[]).join("\n"),8000,
      "https://example.com/roleplay-report");
  return '<form class="di-editor" id="di-editor-form"><div class="di-editor-title">'+
    '<span class="di-kicker">DAVID // '+(r.revision?"UPDATE INTELLIGENCE":"NEW CLASSIFIED ENTRY")+'</span>'+
    '<h3>'+(people?"People, gangs & groups dossier":"Map pin intelligence")+'</h3>'+
    '<p>Sign your report. If someone got there first, read their changes before filing yours.</p></div>'+
    common+(people?personfields:pinfields)+
    '<div class="di-editor-actions"><button class="button" id="di-save" type="submit">✓ '+(!people&&r.id?'Save pin changes':'Save intelligence')+'</button>'+
      '<button class="button button-quiet" data-di-action="cancel" type="button">Cancel</button></div></form>';
}

function diReadForm(){
  const r=D.draft;
  const str=id=>$(id)?.value?.trim()||"";
  const base={id:r.id||D.makeRef(),kind:r.kind,revision:r.revision||0,
    title:str("di-title"),confidence:str("di-confidence"),actor:D.actor()};
  if(!base.actor)throw Error("Enter your RP name in the top bar.");
  if(!base.title)throw Error("Please enter a name for this file.");
  if(r.kind==="pin"){
    const tags=str("di-tags").split(",").map(x=>x.trim()).filter(Boolean);
    const x=Number(str("di-x")),y=Number(str("di-y"));
    if(str("di-x")===""||str("di-y")===""||![x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=8192))
      throw Error("Choose a location on the map or enter valid X and Y coordinates from 0 to 8192.");
    if(tags.length>12)throw Error("Use no more than 12 search tags.");
    return {...base,category:str("di-category"),x,y,district:str("di-district"),faction:str("di-faction"),
      details:str("di-description"),sourceInfo:str("di-source-info"),tags,
      icon:root()?.querySelector('input[name="di-icon"]:checked')?.value||'pin',
      color:str('di-pin-color')};
  }
  const checked=selector=>[...root().querySelectorAll(selector)].map(x=>x.dataset[Object.keys(x.dataset)[0]]);
  const linkedPins=[...root().querySelectorAll("[data-di-link]:checked")].map(x=>x.dataset.diLink);
  const linkedRecords=[...root().querySelectorAll("[data-di-record-link]:checked")].map(x=>x.dataset.diRecordLink);
  const categories=[...root().querySelectorAll("[data-di-file-category]:checked")].map(x=>x.dataset.diFileCategory);
  const retainedPhotos=[...root().querySelectorAll("[data-di-photo-keep]:checked")].map(x=>r.photos[Number(x.dataset.diPhotoKeep)]);
  const photoLinks=str("di-photo-urls").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const references=str("di-reference-urls").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  return {...base,entityType:str("di-entity-type"),alias:str("di-alias"),faction:str("di-faction"),
    lastSeen:str("di-last-seen"),description:str("di-description"),
    details:str("di-notes"),linkedPins,linkedRecords,categories,
    photos:[...retainedPhotos,...photoLinks],references};
}

async function diCompactPhoto(file){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Use PNG, JPEG or WebP photographs.');
  if(file.size>12*1024*1024)throw Error('Choose an image smaller than 12 MB.');
  const blob=URL.createObjectURL(file);
  try{
    const img=new Image();
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Cannot read photo.'));img.src=blob;});
    const scale=Math.min(1,900/img.naturalWidth,1050/img.naturalHeight);
    const canvas=document.createElement('canvas');canvas.width=Math.round(img.naturalWidth*scale)||1;
    canvas.height=Math.round(img.naturalHeight*scale)||1;
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    for(const q of [.83,.72,.59,.46,.36]){
      const data=canvas.toDataURL('image/webp',q);
      if(data.length<80000)return data;
    }
    throw Error('Picture is too complex for shared storage. Use a hosted HTTPS photo link instead.');
  }finally{URL.revokeObjectURL(blob);}
}
async function diSave(){
  if(D.busy)return;
  let body;
  try{
    body=diReadForm();
    if(body.kind==='pin'&&D.markerIcons&&!D.markerIcons.has(body.icon))
      throw Error('Update the Cloudflare Worker to save this new icon. Your pin is still here.');
    if(body.kind==='person'){
      const selected=[...($('di-photo-upload')?.files||[])];
      if(body.photos.length+selected.length>4)throw Error('Keep no more than four dossier photos.');
      for(const file of selected)body.photos.push(await diCompactPhoto(file));
      if(body.photos.reduce((total,p)=>total+p.length,0)>250000)
        throw Error('Dossier images exceed the storage limit. Use smaller images or hosted links.');
    }
  }catch(error){D.notify(error.message,'error');return;}
  D.busy=true;
  if($("di-save"))$("di-save").disabled=true;
  try{
    const response=await D.api("david-save",{method:"POST",body:JSON.stringify(body)});
    const record=response.record;
    const list=record.kind==="pin"?D.pins:D.people;
    const i=list.findIndex(x=>x.id===record.id);
    if(i===-1)list.unshift(record);else list[i]=record;
    D.id=record.id;D.kind=record.kind;D.tab=record.kind==="pin"?"pins":"people";
    D.mode="view";D.draft=null;
    if(D.pickMarker&&D.map){D.map.removeLayer(D.pickMarker);D.pickMarker=null;}
    diUpdate();
    D.notify("Intelligence file saved to the shared city archive.","success");
  }catch(error){D.notify("Save failed: "+error.message,"error");}
  finally{D.busy=false;if($("di-save"))$("di-save").disabled=false;}
}

async function diDelete(){
  const r=getRecord(D.kind,D.id);if(!r||D.busy)return;
  if(!window.confirm('Delete "'+r.title+'" from the shared city intelligence files? This does not change bank or stock.'))return;
  const actor=D.actor();if(!actor)return;
  D.busy=true;
  try{
    await D.api("david-delete",{method:"POST",body:JSON.stringify({id:r.id,kind:r.kind,revision:r.revision,actor})});
    if(r.kind==="pin")D.pins=D.pins.filter(item=>item.id!==r.id);
    else D.people=D.people.filter(item=>item.id!==r.id);
    D.kind="";D.id="";D.mode="list";diUpdate();
    D.notify("Shared intelligence record deleted.","success");
  }catch(error){D.notify("Delete failed: "+error.message,"error");}
  finally{D.busy=false;}
}

function diSetVisibleCategories(categories){
  D.visibleCategories=new Set(categories.filter(id=>pinCats().some(c=>c.id===id)));
  try{localStorage.setItem('midnight-order-david-visible-layers',
    JSON.stringify([...D.visibleCategories]));}catch{}
  if(root())diUpdate();
}
function diPinLook(category,icon,colour){
  const style=categoryStyle(category);
  const matches=style.icon===icon&&style.color.toLowerCase()===colour.toLowerCase();
  return '<span style="background:'+colour+'">'+diSvg(icon)+'</span>'+
    (matches?'Default':'Custom')+' · '+safe(iconById(icon).name)+' · '+colour.toUpperCase();
}
function diUpdateMarkerPreview(){
  const preview=$('di-pin-preview');
  const colorInput=$('di-pin-color');
  if(!preview||!colorInput)return;
  const icon=root().querySelector('input[name="di-icon"]:checked')?.value||'pin';
  const colour=colorInput.value;
  preview.innerHTML=diMarkerMarkup({icon,color:colour},true);
  if($('di-pin-look'))$('di-pin-look').innerHTML=diPinLook($('di-category').value,icon,colour);
  if($('di-color-hex'))$('di-color-hex').textContent=colour.toUpperCase();
  root().querySelectorAll('[data-di-swatch]').forEach(button=>
    button.classList.toggle('active',button.dataset.diSwatch.toLowerCase()===colour.toLowerCase()));
}
function diCategoryStyleChanged(nextCategory,reset=false){
  if(reset)D.iconOverride=false;
  const newStyle=categoryStyle(nextCategory);
  const old=categoryStyle(D.editorCategory);
  const input=$('di-pin-color');
  const selected=root()?.querySelector('input[name="di-icon"]:checked');
  if(input&&(reset||input.value.toLowerCase()===old.color.toLowerCase()))input.value=newStyle.color;
  if(selected&&!D.iconOverride){
    const next=root().querySelector('input[name="di-icon"][value="'+newStyle.icon+'"]');
    if(next)next.checked=true;
  }
  D.editorCategory=nextCategory;
  diUpdateMarkerPreview();
}

function diMapCategoryDialog(current=null){
  const selected=current?categoryStyle(current.id).icon:'pin';
  const blocked=current&&!D.categoryEditing;
  return new Promise(resolve=>{
    const box=document.createElement('dialog');
    box.className='di-category-dialog';
    box.setAttribute('aria-labelledby','di-category-heading');
    box.innerHTML='<form method="dialog"><h2 id="di-category-heading">'+(current?'Edit map category':'New map category')+'</h2>'+
      '<label>Category name<input name="label" class="form-input" maxlength="45" minlength="2" required autofocus placeholder="e.g. Lookout points"></label>'+
      '<fieldset><legend>Default icon</legend><div class="di-icon-picker">'+ICONS.map(i=>
        '<label class="di-icon-choice"><input type="radio" name="symbol" value="'+safe(i.id)+'" '+(i.id===selected?'checked':'')+'>'+
        '<span class="di-icon-art">'+diSvg(i.id)+'</span><span>'+safe(i.name)+'</span></label>').join('')+
      '</div></fieldset><p>New pins start with this icon. You can change it on any pin.</p>'+
      (current?'<p>Renaming updates the label on all linked pins. Saved pin icons stay the same.</p>':'')+
      (blocked?'<p role="status">Update the Cloudflare Worker to enable category editing.</p>':'')+
      (!current&&D.markerIcons?.size<ICONS.length?'<p>New icons require the latest Cloudflare Worker.</p>':'')+
      (current||D.categoryIcons?'':'<p>Until the Worker is updated, the default is saved in this browser only.</p>')+
      '<footer><button type="button" class="button button-quiet">Cancel</button><button class="button" type="submit" value="save" '+(blocked?'disabled':'')+'>'+(current?'Save category changes':'Create category')+'</button></footer></form>';
    document.body.append(box);
    const form=box.querySelector('form');
    box.querySelector('button[type=button]').onclick=()=>box.close();
    if(current)form.elements.label.value=current.name;
    form.elements.label.oninput=()=>form.elements.label.setCustomValidity('');
    form.onsubmit=e=>{
      if(blocked){e.preventDefault();return;}
      const label=form.elements.label,name=label.value.trim().replace(/\s+/g,' ');
      if(name.length<2||pinCats().some(c=>c.id!==current?.id&&c.name.toLowerCase()===name.toLowerCase())){
        e.preventDefault();
        label.setCustomValidity(name.length<2?'Enter at least two characters.':'This map category already exists.');
        label.reportValidity();return;
      }
      if(D.markerIcons&&!D.markerIcons.has(form.elements.symbol.value)){
        e.preventDefault();
        const warning=form.querySelector('p:last-of-type');
        warning.textContent='Update the Cloudflare Worker to save this icon, or choose one of the first 14 icons.';
        warning.setAttribute('role','alert');
        warning.scrollIntoView({block:'center'});
      }
    };
    box.onclose=()=>{
      const value=box.returnValue==='save'?{title:form.elements.label.value,defaultIcon:form.elements.symbol.value}:null;
      box.remove();resolve(value);
    };
    box.showModal();
  });
}
async function diEditCategory(id){
  const current=pinCats().find(c=>c.id===id);
  if(!current||D.loading||D.mode==='edit')return;
  const choice=await diMapCategoryDialog(current);
  if(!choice||!D.categoryEditing)return;
  const actor=D.actor();if(!actor)return;
  const name=choice.title.trim().replace(/\s+/g,' ');
  try{
    const result=await D.api('david-category-save',{method:'POST',body:JSON.stringify({
      kind:'pin-edit',id,actor,name,defaultIcon:choice.defaultIcon
    })});
    const c=result.category;
    const existing=D.categories.find(x=>x.id===id);
    if(existing)Object.assign(existing,c);else D.categories.push(c);
    diUpdate();
    D.notify('Map category updated · '+c.name,'success');
  }catch(error){D.notify('Category not updated · '+error.message,'error');}
}
async function diAddCategory(kind){
  if(!D.connected||!D.supportsAdvanced){
    D.notify('Deploy the latest Cloudflare Worker before creating shared categories.','error');return;
  }
  const choice=kind==='pin'?await diMapCategoryDialog():{title:window.prompt('Name your new person, gang or group category:')};
  if(!choice||choice.title===null)return;
  const {title,defaultIcon}=choice;
  const name=title.trim().replace(/\s+/g,' ');
  if(name.length<2||name.length>45){D.notify('Category names must be between 2 and 45 characters.','error');return;}
  const actor=D.actor();if(!actor)return;
  try{
    const result=await D.api('david-category-save',{method:'POST',body:JSON.stringify({name,kind,actor,defaultIcon})});
    const c=result.category;
    const existing=D.categories.find(x=>x.id===c.id);
    let localOnly=false;
    if(kind==='pin'&&!c.defaultIcon&&!existing){
      c.defaultIcon=defaultIcon;localOnly=true;
      try{localStorage.setItem('mo-map-icon-'+c.id,defaultIcon);}catch{}
    }
    if(!existing)D.categories.push(c);
    else if(c.defaultIcon)existing.defaultIcon=c.defaultIcon;
    if(kind==='pin')D.visibleCategories.add(c.id);
    if(D.mode==='edit'){
      if(kind==='pin'){
        const select=$('di-category');
        if(select&&!Array.from(select.options).some(o=>o.value===c.id)){
          select.add(new Option(c.name,c.id));
        }
        if(select){select.value=c.id;diCategoryStyleChanged(c.id);}
      }else{
        const panel=$('di-file-categories');
        if(panel){
          panel.querySelector('p')?.remove();
          const label=document.createElement('label');
          label.className='di-multi-option';
          const input=document.createElement('input');input.type='checkbox';input.checked=true;
          input.dataset.diFileCategory=c.id;
          const caption=document.createElement('span');caption.textContent=c.name;
          label.append(input,caption);panel.appendChild(label);
        }
      }
      diRenderLayers();
    }else diUpdate();
    D.notify((result.alreadyProcessed||existing?'Existing category selected: ':'Category created: ')+c.name+(localOnly?' · Icon saved on this device only.':''),'success');
  }catch(error){D.notify('Category not saved: '+error.message,'error');}
}

function diBind(){
  root().addEventListener("click",e=>{
    const action=e.target.closest("[data-di-action]")?.dataset.diAction;
    if(action==="cancel"){
      D.mode=D.id&&getRecord(D.kind,D.id)?"view":"list";D.draft=null;D.placing=false;
      if(D.pickMarker&&D.map){D.map.removeLayer(D.pickMarker);D.pickMarker=null;}
      diUpdate();return;
    }
    if(e.target.closest('#di-use-default')){
      diCategoryStyleChanged($('di-category').value,true);return;
    }
    const editCategory=e.target.closest('[data-di-edit-category]');
    if(editCategory){void diEditCategory(editCategory.dataset.diEditCategory);return;}
    const layerAction=e.target.closest('[data-di-layer-action]')?.dataset.diLayerAction;
    if(layerAction){diSetVisibleCategories(layerAction==='all'?pinCats().map(c=>c.id):[]);return;}
    const swatch=e.target.closest('[data-di-swatch]')?.dataset.diSwatch;
    if(swatch&&$('di-pin-color')){$('di-pin-color').value=swatch;diUpdateMarkerPreview();return;}
    const tab=e.target.closest("[data-di-tab]")?.dataset.diTab;
    if(tab){
      D.tab=tab;D.mode="list";D.id="";D.kind="";D.draft=null;D.placing=false;
      diUpdate();return;
    }
    const editPin=e.target.closest('[data-di-edit-pin]');
    if(editPin){
      const pin=getRecord('pin',editPin.dataset.diEditPin);
      if(pin)diOpenEditor('pin',pin);
      return;
    }
    const card=e.target.closest("[data-di-open]");
    if(card){diOpen(card.dataset.diKind,card.dataset.diOpen,true);return;}
    const photoButton=e.target.closest('[data-di-photo-preview]');
    if(photoButton){
      const current=getRecord(D.kind,D.id),n=Number(photoButton.dataset.diPhotoPreview);
      const url=current?.photos?.[n];
      if(url){
        $('di-image-full').src=url;
        $('di-image-full').alt=current.title+' — evidence photograph '+(n+1);
        $('di-image-lightbox').hidden=false;
      }
      return;
    }
    if(e.target.closest('[data-di-lightbox-close]')||e.target.id==='di-image-lightbox'){
      $('di-image-lightbox').hidden=true;$('di-image-full').removeAttribute('src');return;
    }
    const related=e.target.closest('[data-di-related]')?.dataset.diRelated;
    if(related){diOpen('person',related,false);return;}
    const linked=e.target.closest("[data-di-linked]")?.dataset.diLinked;
    if(linked){
      const pin=getRecord('pin',linked);
      if(pin){
        D.visibleCategories.add(pin.category);
        D.search='';diOpen('pin',pin.id,true);
      }
      return;
    }
    if(e.target.closest('#di-add-pin-category')||e.target.closest('#di-editor-add-map-category')){
      void diAddCategory('pin');return;
    }
    if(e.target.closest('#di-add-file-category')||e.target.closest('#di-editor-add-file-category')){
      void diAddCategory('file');return;
    }
    if(e.target.closest('#di-back-list')){
      D.kind='';D.id='';D.mode='list';diUpdate();return;
    }
    if(e.target.closest("#di-edit")){
      const item=getRecord(D.kind,D.id);if(item)diOpenEditor(item.kind,item);return;
    }
    if(e.target.closest("#di-delete")){void diDelete();return;}
    if(e.target.closest("#di-focus")){
      const pin=getRecord("pin",D.id);if(pin)diOpen("pin",pin.id,true);
      return;
    }
  });
  root().addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(!$('di-image-lightbox').hidden){
      $('di-image-lightbox').hidden=true;$('di-image-full').removeAttribute('src');return;
    }
    if(D.mode==='edit'){
      D.mode=D.id&&getRecord(D.kind,D.id)?'view':'list';
      D.draft=null;D.placing=false;diUpdate();
    }
  });
  $("di-search").addEventListener("input",e=>{D.search=e.target.value;diRenderList();diUpdateMarkers();});
  $("di-type-filter").addEventListener("change",e=>{D.typeFilter=e.target.value;diRenderList();});
  $("di-file-filter").addEventListener("change",e=>{D.fileCategoryFilter=e.target.value;diRenderList();});
  root().addEventListener('change',e=>{
    const layer=e.target.closest('[data-di-layer]');
    if(layer){
      const selected=new Set(D.visibleCategories);
      if(layer.checked)selected.add(layer.dataset.diLayer);else selected.delete(layer.dataset.diLayer);
      diSetVisibleCategories([...selected]);return;
    }
    if(e.target.id==='di-category'){diCategoryStyleChanged(e.target.value);return;}
    if(e.target.name==='di-icon')D.iconOverride=e.target.value!==categoryStyle(D.editorCategory).icon;
    if(e.target.name==='di-icon'||e.target.id==='di-pin-color')diUpdateMarkerPreview();
  });
  root().addEventListener('input',e=>{
    if(e.target.id==='di-pin-color')diUpdateMarkerPreview();
  });
  $("di-style").addEventListener("change",e=>diSetTiles(e.target.value));
  $("di-fit").addEventListener("click",()=>D.map?.fitBounds([[0,0],[8192,8192]]));
  $("di-sync").addEventListener("click",()=>diLoad());
  $("di-new-pin").addEventListener("click",()=>diOpenEditor("pin",null,{x:4096,y:4096}));
  $("di-drop-pin").addEventListener("click",()=>{
    if(!D.connected){D.notify("Connect to Cloudflare before adding shared map pins.","error");return;}
    if(!D.map){
      diOpenEditor("pin",null,{x:4096,y:4096});
      D.notify("Map tiles unavailable. Enter the X/Y location manually.");
      return;
    }
    D.placing=!D.placing;
    $("di-map-hint").textContent=D.placing?"POSITIONING MODE • CLICK THE MAP":"CLICK PLACE PIN TO START";
    if(D.placing)D.notify("Click a location on the GTA V map to add your intel pin.");
    diUpdate();
  });
  $("di-add-person").addEventListener("click",()=>diOpenEditor("person"));
  root().addEventListener("submit",e=>{
    if(e.target.id==="di-editor-form"){e.preventDefault();void diSave();}
  });
}

function diRefresh(connected){
  const was=D.connected;
  D.connected=!!connected;
  if(!was&&D.connected)diLoad(true);
  if(root())diStatus();
}
window.MIDNIGHT_DAVID_INTEL=Object.freeze({mount:diMount,leave:diLeave,refresh:diRefresh});
})();