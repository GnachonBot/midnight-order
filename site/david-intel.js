(()=>{"use strict";
const CATS=[{"id":"handoff","name":"Gang hand-off","short":"HAND-OFF","icon":"⇄"},{"id":"turf","name":"Gang turf","short":"TURF","icon":"◆"},{"id":"selling","name":"Selling area","short":"SELLING","icon":"＄"},{"id":"meeting","name":"Meet-up","short":"MEETING","icon":"◎"},{"id":"safehouse","name":"Safehouse","short":"SAFE","icon":"⌂"},{"id":"business","name":"Business","short":"BUSINESS","icon":"▣"},{"id":"other","name":"Other intel","short":"INTEL","icon":"✧"}];
const STYLES={atlas:"Atlas",satelite:"Satellite",grid:"Grid"};
const ICONS=[{"id":"pin","name":"Map pin","path":"<path d=\"M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z\"/><circle cx=\"12\" cy=\"10\" r=\"2.5\"/>"},{"id":"house","name":"House / safehouse","path":"<path d=\"m3 10 9-7 9 7\"/><path d=\"M5 9v12h14V9\"/><path d=\"M9 21v-7h6v7\"/>"},{"id":"car","name":"Car / vehicle","path":"<path d=\"m5 11 2-6h10l2 6\"/><rect x=\"3\" y=\"10\" width=\"18\" height=\"9\" rx=\"2\"/><path d=\"M7 19v2m10-2v2M5 14h2m10 0h2\"/>"},{"id":"shop","name":"Shop / seller","path":"<path d=\"M3 9h18l-2-6H5L3 9Z\"/><path d=\"M4 9v12h16V9M9 21v-8h6v8\"/>"},{"id":"cash","name":"Money / sale","path":"<rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M5 12h2m10 0h2\"/>"},{"id":"package","name":"Package / hand-off","path":"<path d=\"m12 2 9 5v10l-9 5-9-5V7l9-5Z\"/><path d=\"m3 7 9 5 9-5M12 12v10M7.5 4.5l9 5\"/>"},{"id":"handshake","name":"Meeting / contact","path":"<path d=\"m2 10 5-5 5 2 3-2 7 6-4 8-4-2-2 2-3-2-2 1-5-5Z\"/><path d=\"m9 11 3-2 6 6m-6-1 4 3\"/>"},{"id":"shield","name":"Gang / turf","path":"<path d=\"M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z\"/><path d=\"m9 12 2 2 4-4\"/>"},{"id":"flag","name":"Flag / territory","path":"<path d=\"M5 22V3m0 1c5-3 9 3 14 0v10c-5 3-9-3-14 0\"/>"},{"id":"warehouse","name":"Warehouse / storage","path":"<path d=\"m2 9 10-6 10 6v12H2V9Z\"/><path d=\"M7 21v-9h10v9M7 15h10\"/>"},{"id":"star","name":"Important spot","path":"<path d=\"m12 2 3.1 6.4 7.1 1-5.1 5 1.2 7.1L12 18.2l-6.3 3.3 1.2-7.1-5.1-5 7.1-1L12 2Z\"/>"},{"id":"skull","name":"Danger / threat","path":"<path d=\"M12 2a9 9 0 0 0-9 9c0 4 2 6 5 7v4h8v-4c3-1 5-3 5-7a9 9 0 0 0-9-9Z\"/><circle cx=\"9\" cy=\"12\" r=\"1\"/><circle cx=\"15\" cy=\"12\" r=\"1\"/><path d=\"m12 14-1 2h2l-1-2ZM10 18v4m4-4v4\"/>"},{"id":"radio","name":"Radio / comms","path":"<rect x=\"5\" y=\"7\" width=\"14\" height=\"15\" rx=\"2\"/><path d=\"m7 7 9-5M9 11h6M9 16h2m4 0h1\"/>"},{"id":"eye","name":"Lookout / surveillance","path":"<path d=\"M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>"}];
const CATEGORY_STYLES={"handoff":{"icon":"package","color":"#e59f55"},"turf":{"icon":"shield","color":"#ca6475"},"selling":{"icon":"cash","color":"#4eb58f"},"meeting":{"icon":"handshake","color":"#62c4e2"},"safehouse":{"icon":"house","color":"#71b69c"},"business":{"icon":"shop","color":"#b68bd9"},"other":{"icon":"pin","color":"#6897d4"}};
const COLOUR_SWATCHES=["#e59f55","#ca6475","#4eb58f","#62c4e2","#71b69c","#b68bd9","#6897d4","#f3ce71","#e68faf","#ffffff"];
const MAX_PIN_ZOOM=6;
const iconById=id=>ICONS.find(item=>item.id===id)||ICONS[0];
const markerIconId=item=>iconById(item.icon||CATEGORY_STYLES[item.category]?.icon||'pin').id;
const markerColour=item=>/^#[\da-fA-F]{6}$/.test(item?.color||'')?item.color:CATEGORY_STYLES[item?.category]?.color||'#6897d4';
const diSvg=(id)=>'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+iconById(id).path+'</svg>';
const diMarkerMarkup=(item,selected=false)=>'<span class="di-map-pin'+(selected?' selected':'')+'" style="--di-pin-colour:'+markerColour(item)+'"><span class="di-map-pin-symbol">'+diSvg(markerIconId(item))+'</span></span>';

const D={api:null,actor:null,notify:null,page:null,offline:null,esc:null,makeRef:null,connected:false,
  pins:[],people:[],categories:[],loaded:false,loading:false,error:"",map:null,tiles:null,markers:null,pickMarker:null,placing:false,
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
const cat=id=>CATS.find(c=>c.id===id)||D.categories.find(c=>c.kind==='pin'&&c.id===id)||CATS.at(-1);
const pinCats=()=>[...CATS,...D.categories.filter(c=>c.kind==='pin')];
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
  D.map=null;D.tiles=null;D.markers=null;D.pickMarker=null;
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
    D.categories=nextCategories;
    D.loaded=true;D.error="";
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
        '<p>Shared GTA V field records • Everyone in the family can contribute</p></div>'+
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
        '<div class="di-map-footer"><span>Fictional RP scouting • GTA V map tiles by viruxe</span>'+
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
    scrollWheelZoom:true,maxBounds:[[-350,-350],[8542,8542]],maxBoundsViscosity:1});
  map.fitBounds(bounds);
  D.map=map;D.markers=L.layerGroup().addTo(map);
  diSetTiles(D.style);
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
  D.markers.clearLayers();
  const L=window.L;
  for(const pin of diFilteredPins()){
    const selected=D.kind==="pin"&&D.id===pin.id;
    const icon=L.divIcon({className:"di-leaflet-icon",html:diMarkerMarkup(pin,selected),
      iconSize:[36,44],iconAnchor:[18,42]});
    const marker=L.marker([pin.y,pin.x],{icon,title:pin.title,keyboard:true});
    marker.bindTooltip(safe(pin.title),{direction:"top",offset:[0,-28],opacity:.95});
    marker.on("click",()=>diOpen("pin",pin.id,true));
    marker.addTo(D.markers);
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
    const st=CATEGORY_STYLES[c.id]||CATEGORY_STYLES.other;
    return '<label class="di-layer-item"><input type="checkbox" data-di-layer="'+safe(c.id)+'"'+
      (D.visibleCategories.has(c.id)?' checked':'')+'>'+
      '<span class="di-layer-icon" style="--di-pin-colour:'+st.color+'">'+diSvg(st.icon)+'</span>'+
      '<span class="di-layer-name">'+safe(c.name)+'</span>'+
      '<small>'+D.pins.filter(p=>p.category===c.id).length+'</small></label>';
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
  if(D.tab==='pins'&&D.map)requestAnimationFrame(()=>D.map?.invalidateSize());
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
      return '<button class="di-record-card'+(D.kind===item.kind&&D.id===item.id?' active':'')+
        '" data-di-open="'+safe(item.id)+'" data-di-kind="'+item.kind+'" type="button">'+
        (firstPhoto?'<img class="di-record-photo" src="'+safe(firstPhoto)+'" alt="">':
        '<span class="di-record-icon'+(isPin?' di-custom-record-icon':' di-pin-person')+'"'+
        (isPin?' style="--di-pin-colour:'+markerColour(item)+'"':'')+'>'+indicator+'</span>')+
        '<span class="di-record-main"><strong>'+safe(item.title)+'</strong>'+
        '<small>'+safe(label)+' • '+safe(meta)+'</small></span>'+
        '<span class="di-record-arrow">↗</span></button>';
    }).join(''):'<div class="di-empty-list">Nothing recorded here yet. Use the Add button to create a file.</div>');
}

function diOpen(kind,id,fly){
  const item=getRecord(kind,id);if(!item)return;
  D.kind=kind;D.id=id;D.mode="view";D.draft=null;D.placing=false;
  D.tab=kind==="pin"?"pins":"people";
  if(D.pickMarker&&D.map){D.map.removeLayer(D.pickMarker);D.pickMarker=null;}
  diUpdate();
  if(fly&&kind==="pin"&&D.map){
    const targetZoom=Math.min(MAX_PIN_ZOOM,D.map.getMaxZoom());
    const prefersReducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if(prefersReducedMotion)D.map.setView([item.y,item.x],targetZoom,{animate:false});
    else D.map.flyTo([item.y,item.x],targetZoom,{animate:true,duration:.8});
  }
}

function diOpenEditor(kind,item,position){
  if(!D.connected){
    D.notify("Shared intel files require the connected Cloudflare Worker.", "error");return;
  }
  D.mode="edit";D.kind=kind;D.id=item?.id||"";D.placing=false;
  D.tab=kind==="pin"?"pins":"people";
  D.draft=item?JSON.parse(JSON.stringify(item)):
    kind==="pin"?{kind:"pin",title:"",category:"other",x:position?.x??4096,y:position?.y??4096,
      district:"",faction:"",details:"",tags:[],confidence:"reported",revision:0,
      icon:CATEGORY_STYLES.other.icon,color:CATEGORY_STYLES.other.color}:
      {kind:"person",title:"",alias:"",faction:"",description:"",details:"",lastSeen:"",
      linkedPins:[],confidence:"reported",revision:0};
  D.editorCategory=D.draft.category||'other';
  diUpdate();
  $("di-detail")?.scrollIntoView({behavior:"smooth",block:"nearest"});
}

function diRenderDetail(){
  const target=$("di-detail");if(!target)return;
  if(D.mode==="edit"&&D.draft){target.innerHTML=diEditorMarkup();return;}
  const item=D.id?getRecord(D.kind,D.id):null;
  if(!item){target.innerHTML='<div class="di-empty-detail"><span>◈</span><strong>SELECT AN INTEL FILE</strong><p>Click a map pin or a file in the list to open its full report. To add information, use the controls above.</p></div>';return;}
  const rows=item.kind==="pin"?
    '<div class="di-detail-grid"><div><small>CATEGORY</small><strong>'+safe(cat(item.category).name)+'</strong></div>'+
    '<div><small>AREA</small><strong>'+safe(item.district||"Not recorded")+'</strong></div>'+
    '<div><small>GANG / FACTION</small><strong>'+safe(item.faction||"Unknown")+'</strong></div>'+
    '<div><small>MAP COORDINATES</small><strong>'+Number(item.x).toFixed(1)+', '+Number(item.y).toFixed(1)+'</strong></div></div>'+
    '<div class="di-pin-style-detail"><span class="di-style-detail-pin" style="--di-pin-colour:'+markerColour(item)+'">'+
      diSvg(markerIconId(item))+'</span><span><small>MAP MARKER</small><strong>'+safe(iconById(markerIconId(item)).name)+
      '</strong><small>'+safe(markerColour(item).toUpperCase())+'</small></span></div>'+
    '<div class="di-brief"><strong>SCOUT NOTES</strong><p>'+safe(item.details||"No notes yet.")+'</p></div>'+
    (item.tags?.length?'<div class="di-tags">'+item.tags.map(x=>'<span>#'+safe(x)+'</span>').join("")+'</div>':""):
    '<div class="di-detail-grid"><div><small>KNOWN ALIAS</small><strong>'+safe(item.alias||"None recorded")+'</strong></div>'+
    '<div><small>ASSOCIATION</small><strong>'+safe(item.faction||"Unknown")+'</strong></div>'+
    '<div><small>LAST KNOWN RP AREA</small><strong>'+safe(item.lastSeen||"Not recorded")+'</strong></div>'+
    '<div><small>MAP CONNECTIONS</small><strong>'+((item.linkedPins||[]).length)+' PINS</strong></div></div>'+
    '<div class="di-brief"><strong>PERSON DESCRIPTION</strong><p>'+safe(item.description||"No description yet.")+'</p></div>'+
    '<div class="di-brief"><strong>INTELLIGENCE NOTES</strong><p>'+safe(item.details||"No notes yet.")+'</p></div>'+
    '<div class="di-linked"><strong>LINKED MAP LOCATIONS</strong>'+((item.linkedPins||[]).length?
      item.linkedPins.map(id=>{const pin=getRecord("pin",id);return pin?'<button class="di-linked-pin" type="button" data-di-linked="'+safe(id)+'">⌖ '+safe(pin.title)+' ↗</button>':'';}).join(""):"<p>None linked yet.</p>")+'</div>';
  target.innerHTML='<article class="di-file"><div class="di-file-head">'+
    '<div><span class="di-kicker">DAVID // '+(item.kind==="pin"?"MAPPED INTELLIGENCE":"PERSONNEL INTELLIGENCE")+'</span>'+
    '<h3>'+safe(item.title)+'</h3></div><span class="di-confidence di-confidence-'+safe(item.confidence)+'">'+safe(item.confidence.toUpperCase())+'</span></div>'+
    rows+'<div class="di-file-foot"><span>CREATED '+safe(item.createdBy)+' • '+nowFmt(item.createdAt)+'</span>'+
    '<span>LAST EDIT '+safe(item.updatedBy)+' • '+nowFmt(item.updatedAt)+'</span></div>'+
    '<div class="di-file-actions"><button class="button" id="di-edit" type="button">✎ Edit file</button>'+
    '<button class="button button-quiet" id="di-delete" type="button">Delete</button>'+
    (item.kind==="pin"?'<button class="button button-quiet" id="di-focus" type="button">⌖ Show on map</button>':'')+'</div></article>';
}

function diEditorMarkup(){
  const r=D.draft,people=r.kind==="person";
  const input=(id,label,value,max=110,placeholder="")=>'<label class="di-form-field"><span>'+label+'</span>'+
    '<input class="form-input" id="'+id+'" maxlength="'+max+'" value="'+safe(value||"")+'" placeholder="'+safe(placeholder)+'"></label>';
  const area=(id,label,value,max=4000,placeholder="")=>'<label class="di-form-field"><span>'+label+'</span>'+
    '<textarea id="'+id+'" rows="4" maxlength="'+max+'" placeholder="'+safe(placeholder)+'">'+safe(value||"")+'</textarea></label>';
  const opts=(items,current)=>items.map(([id,label])=>'<option value="'+safe(id)+'"'+(current===id?" selected":"")+'>'+safe(label)+'</option>').join("");
  const common='<div class="di-form-grid">'+input("di-title",people?"PERSON NAME *":"PLACE / PIN NAME *",r.title,100,people?"Person's RP name":"e.g. East Los Santos")+
    '<label class="di-form-field"><span>RELIABILITY</span><select id="di-confidence" class="form-select">'+opts([["reported","Reported"],["confirmed","Confirmed"],["outdated","Outdated"]],r.confidence)+'</select></label></div>';
  const chosenIcon=markerIconId(r),chosenColour=markerColour(r);
  const markerPicker='<section class="di-marker-editor">'+
    '<div class="di-marker-heading"><div><strong>PIN SYMBOL & COLOUR</strong>'+
      '<p>Choose what the marker looks like on the map. Each pin can have its own design.</p></div>'+
      '<span id="di-pin-preview" class="di-pin-preview">'+diMarkerMarkup(r,true)+'</span></div>'+
    '<div class="di-icon-picker" role="radiogroup" aria-label="Map marker symbol">'+ICONS.map(icon=>
      '<label class="di-icon-choice" title="'+safe(icon.name)+'">'+
        '<input type="radio" name="di-icon" value="'+safe(icon.id)+'"'+(chosenIcon===icon.id?' checked':'')+'>'+
        '<span class="di-icon-art">'+diSvg(icon.id)+'</span>'+
        '<span>'+safe(icon.name)+'</span></label>').join('')+'</div>'+
    '<div class="di-colour-editor"><label class="di-form-field" for="di-pin-color"><span>PIN COLOUR</span>'+
      '<input id="di-pin-color" type="color" value="'+chosenColour+'" aria-label="Custom pin colour"></label>'+
      '<strong id="di-color-hex">'+safe(chosenColour.toUpperCase())+'</strong>'+
      '<div class="di-colour-swatches" aria-label="Quick pin colours">'+COLOUR_SWATCHES.map(colour=>
        '<button type="button" class="di-colour-swatch" data-di-swatch="'+colour+
        '" style="--di-pin-colour:'+colour+'" aria-label="Set pin colour '+colour+'"></button>').join('')+
      '</div></div></section>';
  const pinfields='<div class="di-form-grid"><label class="di-form-field"><span>INTEL TYPE</span><select id="di-category" class="form-select">'+
    opts(CATS.map(c=>[c.id,c.name]),r.category)+'</select></label>'+
    input("di-district","NEIGHBOURHOOD / AREA",r.district,110,"e.g. Mirror Park")+
    input("di-faction","GANG / FACTION (optional)",r.faction,110,"Crew or gang name")+'</div>'+
    '<div class="di-form-grid">'+input("di-x","MAP X (0–8192)",r.x,12)+input("di-y","MAP Y (0–8192)",r.y,12)+'</div>'+
    markerPicker+
    '<p class="di-form-hint">For exact placement choose “Drop a map pin” and click the map. The coordinates here are map pixel positions, not in-game world coordinates.</p>'+
    area("di-description","INTELLIGENCE / WHAT HAPPENS HERE",r.details,3500,"Write what your character learned and how reliable it is.")+
    input("di-tags","SEARCH TAGS (comma separated)",(r.tags||[]).join(", "),600,"e.g. gangs, nighttime, deliveries");
  const personfields='<div class="di-form-grid">'+
    input("di-alias","ALIASES / NICKNAMES",r.alias,110,"Known RP name")+
    input("di-faction","GANG / ASSOCIATION",r.faction,110,"Affiliation, if known")+'</div>'+
    input("di-last-seen","LAST KNOWN RP AREA",r.lastSeen,150,"An in-game area")+
    area("di-description","PERSON DESCRIPTION",r.description,3200,"Appearance and public RP background")+
    area("di-notes","SCOUT NOTES",r.details,4000,"Interactions, rumours, relationships, observations")+
    '<div class="di-form-field"><span>LINK THIS PERSON TO MAP PINS</span>'+
      (D.pins.length?'<div class="di-pin-checklist">'+D.pins.slice(0,100).map(pin=>
      '<label><input type="checkbox" data-di-link="'+safe(pin.id)+'"'+((r.linkedPins||[]).includes(pin.id)?" checked":"")+'><span>'+safe(pin.title)+'</span></label>').join("")+'</div>':
      '<p class="di-form-hint">Add map pins first to link this person to specific places.</p>')+'</div>';
  return '<form class="di-editor" id="di-editor-form"><div class="di-editor-title"><span class="di-kicker">DAVID // '+(r.revision?"UPDATE FILE":"NEW ENTRY")+'</span>'+
    '<h3>'+(people?"Person intelligence file":"Map pin intelligence")+'</h3><p>Every crew member can contribute. Your RP name will appear on the saved entry.</p></div>'+
    common+(people?personfields:pinfields)+
    '<div class="di-editor-actions"><button class="button" id="di-save" type="submit">✓ Save to shared files</button>'+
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
      details:str("di-description"),tags,icon:root()?.querySelector('input[name="di-icon"]:checked')?.value||'pin',
      color:str('di-pin-color')};
  }
  const linkedPins=[...root().querySelectorAll("[data-di-link]:checked")].map(x=>x.dataset.diLink);
  return {...base,alias:str("di-alias"),faction:str("di-faction"),
    lastSeen:str("di-last-seen"),description:str("di-description"),
    details:str("di-notes"),linkedPins};
}

async function diSave(){
  if(D.busy)return;
  let body;
  try{body=diReadForm();}catch(error){D.notify(error.message,"error");return;}
  D.busy=true;
  if($("di-save"))$("di-save").disabled=true;
  try{
    const response=await D.api("david-save",{method:"POST",body:JSON.stringify(body)});
    const record=response.record;
    const list=record.kind==="pin"?D.pins:D.people;
    const i=list.findIndex(x=>x.id===record.id);
    if(i===-1)list.unshift(record);else list[i]=record;
    D.id=record.id;D.kind=record.kind;D.tab=record.kind==="pin"?"pins":"people";D.mode="view";D.draft=null;
    if(D.pickMarker&&D.map){D.map.removeLayer(D.pickMarker);D.pickMarker=null;}
    diUpdate();
    D.notify("Intelligence file saved to the shared city archive.","success");
  }catch(error){
    D.notify("Save failed: "+error.message,"error");
  }finally{
    D.busy=false;if($("di-save"))$("di-save").disabled=false;
  }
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
  D.visibleCategories=new Set(categories.filter(id=>CATS.some(c=>c.id===id)));
  try{localStorage.setItem('midnight-order-david-visible-layers',
    JSON.stringify([...D.visibleCategories]));}catch{}
  if(root())diUpdate();
}
function diUpdateMarkerPreview(){
  const preview=$('di-pin-preview');
  const colorInput=$('di-pin-color');
  if(!preview||!colorInput)return;
  const icon=root().querySelector('input[name="di-icon"]:checked')?.value||'pin';
  const colour=colorInput.value;
  preview.innerHTML=diMarkerMarkup({icon,color:colour},true);
  if($('di-color-hex'))$('di-color-hex').textContent=colour.toUpperCase();
  root().querySelectorAll('[data-di-swatch]').forEach(button=>
    button.classList.toggle('active',button.dataset.diSwatch.toLowerCase()===colour.toLowerCase()));
}
function diCategoryStyleChanged(nextCategory){
  if(!CATEGORY_STYLES[nextCategory])return;
  const old=CATEGORY_STYLES[D.editorCategory]||CATEGORY_STYLES.other;
  const input=$('di-pin-color');
  const selected=root()?.querySelector('input[name="di-icon"]:checked');
  if(input&&selected&&selected.value===old.icon&&
      input.value.toLowerCase()===old.color.toLowerCase()){
    input.value=CATEGORY_STYLES[nextCategory].color;
    const next=root().querySelector('input[name="di-icon"][value="'+CATEGORY_STYLES[nextCategory].icon+'"]');
    if(next)next.checked=true;
  }
  D.editorCategory=nextCategory;
  diUpdateMarkerPreview();
}

function diBind(){
  root().addEventListener("click",e=>{
    const action=e.target.closest("[data-di-action]")?.dataset.diAction;
    if(action==="cancel"){
      D.mode=D.id&&getRecord(D.kind,D.id)?"view":"list";D.draft=null;D.placing=false;
      if(D.pickMarker&&D.map){D.map.removeLayer(D.pickMarker);D.pickMarker=null;}
      diUpdate();return;
    }
    const layerAction=e.target.closest('[data-di-layer-action]')?.dataset.diLayerAction;
    if(layerAction){
      diSetVisibleCategories(layerAction==='all'?CATS.map(c=>c.id):[]);return;
    }
    const swatch=e.target.closest('[data-di-swatch]')?.dataset.diSwatch;
    if(swatch&&$('di-pin-color')){$('di-pin-color').value=swatch;diUpdateMarkerPreview();return;}
    const tab=e.target.closest("[data-di-tab]")?.dataset.diTab;
    if(tab){D.tab=tab;D.mode="list";D.id="";D.kind="";D.draft=null;diUpdate();return;}
    const card=e.target.closest("[data-di-open]");
    if(card){diOpen(card.dataset.diKind,card.dataset.diOpen,true);return;}
    const linked=e.target.closest("[data-di-linked]");
    if(linked){
      const pin=getRecord('pin',linked.dataset.diLinked);
      if(pin){D.visibleCategories.add(pin.category);
        try{localStorage.setItem('midnight-order-david-visible-layers',JSON.stringify([...D.visibleCategories]));}catch{}
        D.search='';diOpen('pin',pin.id,true);
      }
      return;
    }
  });
  $("di-search").addEventListener("input",e=>{D.search=e.target.value;diRenderList();diUpdateMarkers();});
  root().addEventListener('change',e=>{
    const layer=e.target.closest('[data-di-layer]');
    if(layer){
      const selected=new Set(D.visibleCategories);
      if(layer.checked)selected.add(layer.dataset.diLayer);
      else selected.delete(layer.dataset.diLayer);
      diSetVisibleCategories([...selected]);return;
    }
    if(e.target.id==='di-category'){diCategoryStyleChanged(e.target.value);return;}
    if(e.target.name==='di-icon'||e.target.id==='di-pin-color')diUpdateMarkerPreview();
  });
  root().addEventListener('input',e=>{
    if(e.target.id==='di-pin-color')diUpdateMarkerPreview();
  });
  $("di-style").addEventListener("change",e=>diSetTiles(e.target.value));
  $("di-fit").addEventListener("click",()=>D.map?.fitBounds([[0,0],[8192,8192]]));
  $("di-sync").addEventListener("click",()=>diLoad());
  $("di-drop-pin").addEventListener("click",()=>{
    if(!D.connected){D.notify("Connect to Cloudflare before adding shared map pins.","error");return;}
    if(!D.map){
      diOpenEditor("pin",null,{x:4096,y:4096});
      D.notify("Map tiles unavailable. Enter the X/Y location manually in the new pin form.");
      return;
    }
    D.placing=!D.placing;
    $("di-map-hint").textContent=D.placing?"POSITIONING MODE • CLICK ANYWHERE ON THE MAP":"PIN NETWORK // STANDBY";
    if(D.placing)D.notify("Click a location on the GTA V map to place your intel pin.");
    diUpdate();
  });
  $("di-add-person").addEventListener("click",()=>diOpenEditor("person"));
  root().addEventListener("click",e=>{
    if(e.target.closest("#di-edit")){const record=getRecord(D.kind,D.id);if(record)diOpenEditor(record.kind,record);}
    else if(e.target.closest("#di-delete"))void diDelete();
    else if(e.target.closest("#di-focus")){const r=getRecord("pin",D.id);if(r)diOpen("pin",r.id,true);}
  });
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