(()=>{"use strict";
const TYPES=[
 {id:'drop',name:'Vehicle drop-off',symbol:'⬡',colour:'#aa65f8'},
 {id:'pickup',name:'Pickup point',symbol:'◆',colour:'#ce87eb'},
 {id:'jump',name:'Jump / shortcut',symbol:'↗',colour:'#f0af6c'},
 {id:'rats',name:'Rat / lookout spot',symbol:'◉',colour:'#f083b7'},
 {id:'garage',name:'Garage / workshop',symbol:'⚒',colour:'#b29bff'},
 {id:'storage',name:'Vehicle storage',symbol:'▣',colour:'#85a2ed'},
 {id:'route',name:'Route / escape',symbol:'⇢',colour:'#b57df4'},
 {id:'other',name:'Other garage intel',symbol:'✦',colour:'#d79ce9'}
];
const STYLES={atlas:'Atlas',satelite:'Satellite',grid:'Grid'};
const G={api:null,actor:null,notify:null,esc:null,makeRef:null,connected:false,
 pins:[],categories:[],map:null,layer:null,tiles:null,pick:null,placing:false,
 mapStyle:'atlas',search:'',filter:'all',selected:'',draft:null,loaded:false,error:'',busy:false};
const $=id=>document.getElementById(id),root=()=>$('ana-garage-root');
const safe=x=>G.esc(String(x??''));
const category=id=>TYPES.find(c=>c.id===id)||G.categories.find(c=>c.id===id)||TYPES.at(-1);
const categories=()=>[...TYPES,...G.categories];
const styleOf=id=>TYPES.find(c=>c.id===id)||TYPES.at(-1);
const stamp=s=>s?new Date(s).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}):'–';
function symbol(pin,selected=false){
 const c=styleOf(pin.category);
 return '<span class="ag-map-pin'+(selected?' selected':'')+'" style="--ag-color:'+c.colour+'">'+
   '<b>'+safe(c.symbol)+'</b></span>';
}
function ensureMap(){
 if(!window.L){
   $('ag-map-error').hidden=false;
   $('ag-map-error').textContent='Map tiles are unavailable. You can enter map coordinates manually in a drop-spot file.';
   return;
 }
 const L=window.L;
 const crs=L.extend({},L.CRS.Simple,{transformation:new L.Transformation(1/32,0,1/32,0)});
 G.map=L.map('ag-map',{crs,minZoom:0,maxZoom:6,scrollWheelZoom:true,
   attributionControl:false,maxBounds:[[-350,-350],[8542,8542]],maxBoundsViscosity:1});
 G.map.fitBounds([[0,0],[8192,8192]]);
 G.layer=L.layerGroup().addTo(G.map);
 tiles(G.mapStyle);
 G.map.on('click',e=>{
   if(!G.placing)return;
   G.placing=false;
   const x=Math.round(Math.max(0,Math.min(8192,e.latlng.lng))*100)/100;
   const y=Math.round(Math.max(0,Math.min(8192,e.latlng.lat))*100)/100;
   openEditor(null,{x,y});
   G.pick=L.circleMarker([y,x],{color:'#ebc2ff',fillColor:'#aa60f5',
     weight:3,radius:10,fillOpacity:.6}).addTo(G.map);
   $('ag-map-hint').textContent='LOCATION CAPTURED • SAVE THE GARAGE FILE';
 });
}
function tiles(style){
 if(!G.map||!window.L||!STYLES[style])return;
 G.mapStyle=style;
 if(G.tiles)G.map.removeLayer(G.tiles);
 G.tiles=window.L.tileLayer('https://viruxe.github.io/gtav-map-tiles/'+style+'/{z}/{x}-{y}.webp',
  {minZoom:0,maxZoom:6,maxNativeZoom:5,tileSize:256,noWrap:true,
   bounds:[[0,0],[8192,8192]],className:'ag-tiles'}).addTo(G.map);
}
function filtered(){
 const query=G.search.trim().toLowerCase();
 return G.pins.filter(p=>(G.filter==='all'||p.category===G.filter)&&
   (!query||[p.title,category(p.category).name,p.expected,p.instructions,p.approach,
       p.caution,p.contact,...(p.tags||[])].some(x=>String(x||'').toLowerCase().includes(query))));
}
function drawMarkers(){
 if(!G.layer||!window.L)return;
 G.layer.clearLayers();
 for(const p of filtered()){
   const icon=window.L.divIcon({className:'ag-marker-wrap',
     html:symbol(p,p.id===G.selected),iconSize:[40,45],iconAnchor:[20,40]});
   const marker=window.L.marker([p.y,p.x],{icon,title:p.title});
   marker.bindTooltip(safe(p.title),{direction:'top',offset:[0,-28]});
   marker.on('click',()=>select(p.id,true));marker.addTo(G.layer);
 }
}
function render(){
 const app=$('app');if(!app)return;
 app.innerHTML='<div class="ag-shell" id="ana-garage-root">'+
   '<header class="ag-header"><div><span class="ag-overline">THE MIDNIGHT ORDER • ANA DEXTER / THE KNIGHTMARE</span>'+
     '<h1>THE <em>GARAGE</em> ATLAS</h1>'+
     '<p>A purple-lit GTA V map for vehicle drops, pickups, jumps and danger spots. Everyone can add RP scouting files.</p></div>'+
     '<div class="ag-head-badge" aria-hidden="true"><span>🏁</span><small>OUTRIDER / GARAGE</small></div></header>'+
   '<div class="ag-toolbar"><div class="ag-tool-left">'+
     '<button type="button" class="ag-btn primary" id="ag-place">⌖ PLACE A PIN</button>'+
     '<button type="button" class="ag-btn" id="ag-new">＋ Write a spot file</button>'+
     '<button type="button" class="ag-btn" id="ag-new-category">＋ Custom pin category</button></div>'+
     '<div class="ag-tool-right"><label for="ag-style">MAP</label><select id="ag-style">'+
       Object.entries(STYLES).map(([id,label])=>'<option value="'+id+'"'+(id===G.mapStyle?' selected':'')+'>'+label+'</option>').join('')+
     '</select><button type="button" class="ag-btn" id="ag-reset">⌖ Centre</button>'+
     '<button type="button" class="ag-btn" id="ag-sync">↻ Sync</button></div></div>'+
   '<div id="ag-status" class="ag-status" role="status" aria-live="polite">SYNCHRONISING GARAGE FILES</div>'+
   '<div class="ag-workspace"><section class="ag-map-column" aria-label="GTA V vehicle drop-off map">'+
     '<div class="ag-map-wrap"><div id="ag-map" role="application" aria-label="GTA V map of garage locations. Place a pin to add a location."></div>'+
       '<div id="ag-map-error" class="ag-map-error" hidden></div>'+
       '<span id="ag-map-hint" class="ag-map-hint">KNIGHTMARE // FIELD MAP ONLINE</span></div>'+
     '<footer class="ag-map-footer"><span>Fictional GTA V RP map • viruxe fan-hosted tiles</span>'+
       '<a target="_blank" rel="noopener noreferrer" href="https://viruxe.github.io/gtav-map-tiles/">MAP SOURCE ↗</a></footer></section>'+
   '<aside class="ag-rail" aria-label="Vehicle intel files"><div class="ag-search">'+
     '<label for="ag-search-input">SEARCH ANA’S GARAGE</label>'+
     '<input id="ag-search-input" type="search" placeholder="Car, location, jump, warning, contact..." maxlength="160" autocomplete="off">'+
     '<div class="ag-count"><b id="ag-count-pins">0</b> LOCATIONS • <b id="ag-count-watch">0</b> WATCHED</div>'+
     '<div class="ag-category-bar" id="ag-category-bar"></div></div>'+
     '<div id="ag-list" class="ag-list"></div><div id="ag-detail" class="ag-detail"></div></aside></div>'+
   '<section id="ag-modal" class="ag-modal" hidden role="dialog" aria-modal="true" aria-label="Garage location dossier">'+
     '<div class="ag-dialog"><div class="ag-dialog-top"><b>✦ THE KNIGHTMARE / GARAGE FILE</b>'+
       '<button type="button" class="ag-modal-close" id="ag-close" aria-label="Close garage editor">✕</button></div>'+
     '<div class="ag-dialog-content" id="ag-editor"></div></div></section>'+
   '<p class="ag-disclaimer">GTA V roleplay only; do not add real-world sensitive locations or personal information. Authors are RP names, not verified logins.</p>'+
   '</div>';
 bind();ensureMap();update();void load();
}
async function load(){
 if(!G.connected){G.error='Cloudflare is not connected. Deploy the updated Worker to save shared garage locations.';update();return;}
 try{
   const result=await G.api('ana-garage');
   G.pins=Array.isArray(result.pins)?result.pins:[];
   G.categories=Array.isArray(result.categories)?result.categories:[];
   G.loaded=true;G.error='';
 }catch(e){G.error='The shared garage map requires the new Cloudflare Worker: '+e.message;}
 update();
}
function update(){
 if(!root())return;
 $('ag-count-pins').textContent=G.pins.length;
 $('ag-count-watch').textContent=G.pins.filter(x=>x.status==='watch').length;
 $('ag-status').textContent=G.error||'MAP LINK ONLINE • Shared garage files saved to Cloudflare D1 • No joint-bank movements';
 $('ag-status').classList.toggle('error',!!G.error);
 $('ag-place').textContent=G.placing?'◎ CLICK THE MAP TO PLACE':'⌖ PLACE A PIN';
 $('ag-place').classList.toggle('placing',G.placing);
 $('ag-category-bar').innerHTML='<button class="ag-cat'+(G.filter==='all'?' active':'')+
   '" data-ag-filter="all">ALL <span>'+G.pins.length+'</span></button>'+
   categories().map(c=>'<button class="ag-cat'+(G.filter===c.id?' active':'')+'" data-ag-filter="'+safe(c.id)+'">'+
     safe(c.name)+' <span>'+G.pins.filter(p=>p.category===c.id).length+'</span></button>').join('');
 $('ag-list').innerHTML='<div class="ag-list-title">GARAGE INTELLIGENCE <span>'+filtered().length+' ENTRIES</span></div>'+
   (filtered().length?filtered().map(p=>{
     const c=styleOf(p.category);
     return '<button class="ag-row'+(G.selected===p.id?' active':'')+'" data-ag-select="'+safe(p.id)+'">'+
       '<span class="ag-row-icon" style="--ag-color:'+c.colour+'">'+safe(c.symbol)+'</span>'+
       '<span><b>'+safe(p.title)+'</b><small>'+safe(category(p.category).name)+
       (p.expected?' • '+safe(p.expected.slice(0,60)):'')+'</small></span>'+
       '<em class="ag-tag '+safe(p.status)+'">'+safe(p.status.toUpperCase())+'</em></button>';
   }).join(''):'<div class="ag-empty">No matching spots. Add a drop-off, jump or lookout to start the map.</div>');
 const p=G.pins.find(x=>x.id===G.selected);
 const detail=$('ag-detail');
 if(!p){detail.innerHTML='<div class="ag-detail-empty"><span>◇</span><strong>OPEN A GARAGE FILE</strong>'+
   '<p>Select a location on the map or in the list for its vehicle details and instructions.</p></div>';}
 else{
  const field=(label,content)=>'<div class="ag-info-block"><small>'+label+'</small><p>'+safe(content||'Not yet recorded')+'</p></div>';
  detail.innerHTML='<article class="ag-file"><div class="ag-file-head"><span>CLASSIFIED • '+safe(category(p.category).name.toUpperCase())+'</span>'+
    '<h2>'+safe(p.title)+'</h2><em class="ag-tag '+safe(p.status)+'">'+safe(p.status.toUpperCase())+'</em></div>'+
    '<div class="ag-info-grid">'+field('VEHICLES / WHAT SHOULD BE HERE',p.expected)+
      field('CONTACT / WHO TO ASK',p.contact)+'</div>'+
    field('DROP-OFF / PICKUP INSTRUCTIONS',p.instructions)+
    field('APPROACH / JUMPS / ROUTES',p.approach)+
    field('RAT SPOTS / RISKS / WARNINGS',p.caution)+
    (p.tags?.length?'<div class="ag-tags">'+p.tags.map(t=>'<span>#'+safe(t)+'</span>').join('')+'</div>':'')+
    '<div class="ag-file-foot"><small>LOCATION '+Number(p.x).toFixed(1)+', '+Number(p.y).toFixed(1)+
      '</small><small>UPDATED BY '+safe(p.updatedBy||'Unknown')+' • '+stamp(p.updatedAt)+'</small></div>'+
    '<div class="ag-file-actions"><button type="button" class="ag-btn" id="ag-back">← All garage spots</button>'+
    '<button type="button" class="ag-btn primary" id="ag-edit">✎ Edit file</button>'+
    '<button type="button" class="ag-btn" id="ag-show">⌖ Zoom here</button>'+
    '<button type="button" class="ag-btn danger" id="ag-delete">Delete</button></div></article>';
 }
 drawMarkers();
}
function select(id,zoom=false){
 const p=G.pins.find(x=>x.id===id);if(!p)return;
 G.selected=id;G.placing=false;
 update();
 if($('ag-detail'))$('ag-detail').scrollTop=0;
 if(zoom&&G.map)G.map.flyTo([p.y,p.x],Math.min(5,G.map.getMaxZoom()),{animate:false});
}
function openEditor(item=null,pos=null){
 if(!G.connected||!G.loaded){G.notify('The updated Cloudflare Worker is required before saving garage spots.','error');return;}
 const d=item?structuredClone(item):{id:'',revision:0,category:'drop',title:'',
   x:pos?.x??4096,y:pos?.y??4096,expected:'',instructions:'',
   approach:'',caution:'',contact:'',tags:[],status:'active'};
 G.draft=d;G.placing=false;$('ag-modal').hidden=false;
 const select=values=>values.map(([id,label])=>'<option value="'+safe(id)+'"'+(d.category===id?' selected':'')+'>'+safe(label)+'</option>').join('');
 const input=(id,label,val,max=150)=>'<label class="ag-form-field"><span>'+label+'</span><input id="'+id+
   '" maxlength="'+max+'" value="'+safe(val??'')+'"></label>';
 const area=(id,label,val,max=2000)=>'<label class="ag-form-field"><span>'+label+'</span><textarea id="'+id+
   '" maxlength="'+max+'" rows="3">'+safe(val||'')+'</textarea></label>';
 $('ag-editor').innerHTML='<form id="ag-form" class="ag-form"><div class="ag-form-head"><span>GARAGE RECORD / '+
   (d.revision?'UPDATE LOCATION':'NEW SPOT')+'</span><h2>'+(d.title?safe(d.title):'Mark the city')+'</h2>'+
   '<p>Give the spot a clear name, then describe the car or items expected and what crew should know.</p></div>'+
   '<div class="ag-form-grid">'+input('ag-title','PIN NAME *',d.title,100)+
     '<label class="ag-form-field"><span>PIN TYPE</span><select id="ag-category">'+
       select(categories().map(c=>[c.id,c.name]))+'</select></label></div>'+
   '<div class="ag-form-grid">'+input('ag-x','MAP X (0–8192)',d.x,12)+
     input('ag-y','MAP Y (0–8192)',d.y,12)+'</div>'+
   area('ag-expected','WHAT CARS OR ITEMS SHOULD BE HERE?',d.expected,900)+
   area('ag-instructions','DROP / PICKUP INSTRUCTIONS',d.instructions,2200)+
   area('ag-approach','APPROACH / JUMP / ESCAPE ROUTE',d.approach,1000)+
   area('ag-caution','RATS / LOOKOUTS / WARNINGS',d.caution,1000)+
   '<div class="ag-form-grid">'+input('ag-contact','CONTACT / ASSIGNED RP NAME',d.contact,100)+
   '<label class="ag-form-field"><span>LOCATION STATUS</span><select id="ag-status-choice">'+
     [['active','Active'],['watch','On watch'],['retired','Retired']].map(([key,name])=>
       '<option value="'+key+'"'+(d.status===key?' selected':'')+'>'+name+'</option>').join('')+'</select></label></div>'+
   input('ag-tags','SEARCH TAGS • COMMA SEPARATED',(d.tags||[]).join(', '),600)+
   '<div class="ag-form-actions"><button class="ag-btn primary" type="submit" id="ag-save">✦ Save to shared map</button>'+
   '<button class="ag-btn" type="button" id="ag-cancel">Cancel</button></div></form>';
 $('ag-editor').scrollTop=0;$('ag-title').focus();
}
function closeEditor(){
 $('ag-modal').hidden=true;G.draft=null;
 if(G.pick&&G.map){G.map.removeLayer(G.pick);G.pick=null;}
 update();
}
async function save(){
 if(G.busy||!G.draft)return;
 const d=G.draft,actor=G.actor();if(!actor)return;
 const val=id=>$(id)?.value?.trim()||'';
 const tags=val('ag-tags').split(',').map(x=>x.trim()).filter(Boolean);
 const x=Number(val('ag-x')),y=Number(val('ag-y'));
 if(!val('ag-title')||!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>8192||y<0||y>8192||
    !val('ag-x')||!val('ag-y')||tags.length>12){
   G.notify('Enter a name, a valid map position and up to 12 tags.','error');return;
 }
 const body={id:d.id||G.makeRef(),revision:d.revision||0,
   title:val('ag-title'),category:val('ag-category'),x,y,expected:val('ag-expected'),
   instructions:val('ag-instructions'),approach:val('ag-approach'),caution:val('ag-caution'),
   contact:val('ag-contact'),tags,status:val('ag-status-choice'),actor};
 G.busy=true;if($('ag-save'))$('ag-save').disabled=true;
 try{
   const response=await G.api('ana-garage-save',{method:'POST',body:JSON.stringify(body)});
   const rec=response.record,i=G.pins.findIndex(p=>p.id===rec.id);
   if(i>=0)G.pins[i]=rec;else G.pins.unshift(rec);
   G.selected=rec.id;closeEditor();G.notify('Location recorded in Ana’s shared garage atlas.','success');
 }catch(e){G.notify('Cannot save garage spot: '+e.message,'error');}
 finally{G.busy=false;if($('ag-save'))$('ag-save').disabled=false;}
}
async function del(){
 const p=G.pins.find(x=>x.id===G.selected);
 if(!p||!confirm('Delete '+p.title+' from the shared garage map?'))return;
 const actor=G.actor();if(!actor)return;
 try{
   await G.api('ana-garage-delete',{method:'POST',body:JSON.stringify({id:p.id,revision:p.revision,actor})});
   G.pins=G.pins.filter(x=>x.id!==p.id);G.selected='';update();G.notify('Location deleted.','success');
 }catch(e){G.notify('Cannot delete spot: '+e.message,'error');}
}
async function addCategory(){
 const label=prompt('Create a new garage map category:');if(label===null)return;
 const actor=G.actor();if(!actor)return;
 try{
   const r=await G.api('ana-garage-category',{method:'POST',
     body:JSON.stringify({name:label.trim(),actor})});
   if(!G.categories.some(c=>c.id===r.category.id))G.categories.push(r.category);
   update();G.notify('Garage pin category added.','success');
 }catch(e){G.notify('Category could not be saved: '+e.message,'error');}
}
function bind(){
 root().addEventListener('click',e=>{
   const filter=e.target.closest('[data-ag-filter]')?.dataset.agFilter;
   if(filter){G.filter=filter;update();return;}
   const row=e.target.closest('[data-ag-select]')?.dataset.agSelect;
   if(row){select(row,true);return;}
   if(e.target.closest('#ag-place')){
     if(!G.loaded){G.notify('Deploy the latest Cloudflare Worker first.','error');return;}
     if(!G.map){openEditor(null,{x:4096,y:4096});return;}
     G.placing=!G.placing;$('ag-map-hint').textContent=G.placing?'CLICK YOUR LOCATION ON THE MAP':'KNIGHTMARE // FIELD MAP ONLINE';
     update();return;
   }
   if(e.target.closest('#ag-new')){openEditor();return;}
   if(e.target.closest('#ag-new-category')){void addCategory();return;}
   if(e.target.closest('#ag-sync')){void load();return;}
   if(e.target.closest('#ag-reset')){G.map?.fitBounds([[0,0],[8192,8192]]);return;}
   if(e.target.closest('#ag-back')){G.selected='';update();return;}
   if(e.target.closest('#ag-edit')){const p=G.pins.find(x=>x.id===G.selected);if(p)openEditor(p);return;}
   if(e.target.closest('#ag-show')){select(G.selected,true);return;}
   if(e.target.closest('#ag-delete')){void del();return;}
   if(e.target.closest('#ag-cancel,#ag-close')){closeEditor();return;}
 });
 $('ag-search-input').addEventListener('input',e=>{G.search=e.target.value;update();});
 $('ag-style').addEventListener('change',e=>tiles(e.target.value));
 root().addEventListener('submit',e=>{if(e.target.id==='ag-form'){e.preventDefault();void save();}});
 root().addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('ag-modal').hidden)closeEditor();});
}
function leave(){
 if(G.map){G.map.remove();G.map=null;}
 G.layer=null;G.tiles=null;G.pick=null;G.placing=false;
}
window.MIDNIGHT_ANA_GARAGE=Object.freeze({mount:opts=>{leave();Object.assign(G,opts);render();},leave});
})();