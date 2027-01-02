/** Midnight Order RP — Cloudflare Worker.
 * Public, name-based reporting (NO logins). Database D1; Discord webhook secret.
 * Production increases reported stock. Withdrawals decrease reported stock.
 * A payment confirmation links to and updates an original sale report.
 * All names and payment statuses are SELF-REPORTED and not identity verification.
 */
const MAX_BODY = 18000;
const MAX_QUANTITY = 1000000;
const MAX_UNIT_PRICE = 1000000000;
const MAX_TOTAL_CENTS = 100000000000000;
const INGREDIENT_COUNT = {meth:5,weed:2,molly:3};
const ITEMS = {meth:"Meth",weed:"Weed",molly:"Molly"};
const allowedPayment = new Set(["paid","unpaid","pending"]);
const ID_PATTERN = /^(?:MO|PC)-\d{8}-[A-Z2-9]{6}$/;
function fail(message,status=422){const err=new Error(message);err.status=status;throw err;}
function assert(ok,message,status=422){if(!ok)fail(message,status);}
function text(raw,max,label,{required=true}={}){
  assert(typeof raw==="string",`Invalid ${label}`);
  const value=raw.trim().replace(/[\x00-\x08\x0B-\x1F\x7F]/g,"");
  assert(value.length<=max,`${label} is too long`);
  if(required)assert(value.length>0,`Enter ${label}`);
  return value;
}
function name(raw){const value=text(raw,50,"RP name");assert(value.length>=2,"Your RP name must be at least 2 characters");return value;}
function ref(raw,prefix="MO"){
  const v=text(raw,32,"report reference").toUpperCase();
  assert(ID_PATTERN.test(v)&&v.startsWith(prefix+"-"),`Invalid ${prefix} report reference`);
  return v;
}
function product(raw,allowMeth=true){assert(Object.prototype.hasOwnProperty.call(INGREDIENT_COUNT,raw) && (allowMeth||raw!=="meth"),"Choose a valid product");return raw;}
function integer(raw,label){assert(typeof raw==="number"&&Number.isInteger(raw)&&raw>=1&&raw<=MAX_QUANTITY,`${label} must be a whole number between 1 and ${MAX_QUANTITY}`);return raw;}
function amount(raw,label){assert(typeof raw==="number"&&Number.isFinite(raw)&&raw>=0&&raw<=MAX_QUANTITY,`Invalid ${label}`);assert(Math.abs(raw*1000-Math.round(raw*1000))<.0001,`${label} accepts up to three decimal places`);return raw;}
function unitPrice(raw){assert(typeof raw==="number"&&Number.isFinite(raw)&&raw>=0&&raw<=MAX_UNIT_PRICE,"Unit cost is out of range");assert(Math.abs(raw*100-Math.round(raw*100))<.0001,"Unit cost must have no more than two decimal places");return raw;}
function paymentAmount(raw){assert(typeof raw==="number"&&Number.isFinite(raw)&&raw>=0&&raw<=MAX_TOTAL_CENTS/100,"Payment amount is out of range");assert(Math.abs(raw*100-Math.round(raw*100))<.001,"Payment amount accepts two decimal places");return raw;}
const cents = x => Math.round((x+Number.EPSILON)*100);
const money = n => "$"+(n/100).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const md = s => String(s).replace(/([*_`~|\\])/g,"\\$1").replace(/@/g,"@\u200b");
function safeNote(raw,label="notes",max=400){return text(raw??"",max,label,{required:false});}
function json(data,status=200,origin="",headers={}){
  const resHeaders={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Vary":"Origin",...headers};
  if(origin)resHeaders["Access-Control-Allow-Origin"]=origin;
  return new Response(JSON.stringify(data),{status,headers:resHeaders});
}
function corsHeaders(origin){return {
  "Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":"Content-Type","Access-Control-Max-Age":"600", "Vary":"Origin"
};}
async function parseBody(req,maxLength=MAX_BODY){
  assert((req.headers.get("Content-Type")||"").includes("application/json"),"Content-Type must be application/json",415);
  const raw=await req.text();assert(raw.length<=maxLength,"Request is too large",413);
  let body;try{body=JSON.parse(raw);}catch{fail("Invalid JSON",400);}
  assert(body&&typeof body==="object"&&!Array.isArray(body),"Invalid request body");return body;
}
function validateProduction(body){
  const id=ref(body.id),actor=name(body.actor),p=product(body.product),made=integer(body.made,"Items made");
  assert(Array.isArray(body.ingredients)&&body.ingredients.length===INGREDIENT_COUNT[p],`${ITEMS[p]} requires exactly ${INGREDIENT_COUNT[p]} ingredient rows`);
  let totalCents=0,hasUsed=false;
  const ingredients=body.ingredients.map((l,i)=>{
    assert(l&&typeof l==="object",`Invalid ingredient ${i+1}`);
    const label=text(l.name,55,`ingredient ${i+1} name`);
    const qty=amount(l.quantity,`ingredient ${i+1} quantity`);
    const cost=unitPrice(l.unitCost);
    if(qty>0)hasUsed=true;
    const subtotal=cents(qty*cost);
    assert(Number.isSafeInteger(subtotal)&&subtotal<=MAX_TOTAL_CENTS,"Ingredient total is too large");
    totalCents+=subtotal;
    return {name:label,quantity:qty,unitCost:cost,lineCents:subtotal};
  });
  assert(hasUsed,"Enter an amount used for at least one ingredient");
  assert(Number.isSafeInteger(totalCents)&&totalCents<=MAX_TOTAL_CENTS,"Total cost is too large");
  assert(typeof body.clientTotal==="number"&&Math.abs(cents(body.clientTotal)-totalCents)<=1,"Client/server totals do not match. Check the ingredient prices.");
  return {id,actor,product:p,made,ingredients,totalCents,batchLabel:safeNote(body.batchLabel,"batch label",65),notes:safeNote(body.notes)};
}
function validateWithdrawal(body){
  const id=ref(body.id),actor=name(body.actor),p=product(body.product,false),action=body.action;
  assert(action==="sell"||action==="use","Choose selling or using");
  const quantity=integer(body.quantity,"Quantity taken");
  const price=action==="sell"?unitPrice(body.unitPrice):0;
  const paymentStatus=action==="sell"?body.paymentStatus:"na";
  assert(action!=="sell"||allowedPayment.has(paymentStatus),"Choose paid, unpaid, or pending");
  const totalCents=cents(price*quantity);
  assert(Number.isSafeInteger(totalCents)&&totalCents<=MAX_TOTAL_CENTS,"Sale total is too large");
  return {id,actor,product:p,action,quantity,unitPrice:price,totalCents,paymentStatus,
    destination:safeNote(body.destination,"destination",75),notes:safeNote(body.notes)};
}
function validatePayment(body){
  const id=ref(body.id,"PC"),actor=name(body.actor),relatedId=ref(body.reportId);
  const paymentStatus=body.paymentStatus;
  assert(paymentStatus==="paid"||paymentStatus==="unpaid","Choose Paid or Not paid");
  const amountPaid=body.amountPaid===null||body.amountPaid===undefined?null:paymentAmount(body.amountPaid);
  return {id,actor,relatedId,paymentStatus,amountPaidCents:amountPaid===null?null:cents(amountPaid),note:safeNote(body.note,"confirmation note",100),notes:safeNote(body.notes)};
}
async function postDiscord(env,embed){
  if(!env.DISCORD_WEBHOOK_URL)return false;
  const body={username:"Midnight Order • Dispatch",allowed_mentions:{parse:[]},embeds:[embed]};
  try{const response=await fetch(env.DISCORD_WEBHOOK_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});if(!response.ok)console.error('Discord webhook returned HTTP',response.status,(await response.text()).slice(0,300));return response.ok;}
  catch(error){console.error("Discord delivery error",String(error));return false;}
}
function baseEmbed(title,color,fields,description=""){
  return {title,description:description.slice(0,3900),color,fields:fields.slice(0,25),timestamp:new Date().toISOString(),footer:{text:"MIDNIGHT ORDER • FAMILY RECORDS"}};
}
const F=(name,value,inline=false)=>({name,value:String(value||"—").slice(0,1024),inline});
function productionEmbed(d){
  const items=d.ingredients.map(i=>`• **${md(i.name)}** — ${i.quantity} × ${money(cents(i.unitCost))} = **${money(i.lineCents)}**`).join("\n");
  const fields=[F("Reported by",md(d.actor),true),F("Items made",String(d.made),true),F("Total spent",money(d.totalCents),true),F("Cost per item",money(Math.round(d.totalCents/d.made)),true),F("Reported stock change",`+${d.made} ${ITEMS[d.product]}`,true),F("Reference",d.id,true)];
  if(d.batchLabel)fields.push(F("Batch",md(d.batchLabel)));
  if(d.notes)fields.push(F("Notes",md(d.notes)));
  return baseEmbed(`🌙 MIDNIGHT ORDER • ${ITEMS[d.product].toUpperCase()} PRODUCTION`,0x9A60C8,fields,`**Ingredient spending**\n${items}`);
}
function withdrawalEmbed(d){
  const selling=d.action==="sell",paymentText={paid:"✅ PAID",unpaid:"❌ NOT PAID",pending:"⏳ PENDING",na:"N/A"}[d.paymentStatus];
  const fields=[F("Reported by",md(d.actor),true),F("Product",ITEMS[d.product],true),F("Quantity out",String(d.quantity),true),F("Purpose",selling?"Taken to sell":"Taken for use",true),F("Stock change",`−${d.quantity} ${ITEMS[d.product]}`,true),F("Reference",d.id,true)];
  if(selling){fields.push(F("Price per item",money(cents(d.unitPrice)),true));fields.push(F("Expected total",money(d.totalCents),true));fields.push(F("Payment status",paymentText,true));}
  if(d.destination)fields.push(F("Recipient / destination",md(d.destination)));
  if(d.notes)fields.push(F("Notes",md(d.notes)));
  return baseEmbed(`↗ MIDNIGHT ORDER • ${ITEMS[d.product].toUpperCase()} ${selling?"TAKEN TO SELL":"TAKEN FOR USE"}`,selling?(d.paymentStatus==='paid'?0xD4AF37:0xE24A4A):0x77728B,fields, selling?`**Sale status: ${paymentText}**\nReference this report ID when confirming payment.`:"Stock taken for RP use. No payment required.");
}
function paymentEmbed(d,original){
  const paid=d.paymentStatus==="paid";
  const fields=[F("Submitted by",md(d.actor),true),F("New status",paid?"✅ PAID":"❌ NOT PAID",true),F("Original report",original.id,true),F("Product",ITEMS[original.product],true),F("Original withdrawal",`${original.quantity} units`,true),F("Expected sale total",money(original.total_cents),true),F("Amount reportedly paid",d.amountPaidCents===null?"Not specified":money(d.amountPaidCents),true),F("Confirmation ID",d.id,true)];
  if(d.note)fields.push(F("Paid to / confirmation note",md(d.note)));
  if(d.notes)fields.push(F("Notes",md(d.notes)));
  return baseEmbed(`🌙 MIDNIGHT ORDER • PAYMENT ${paid?"CONFIRMED":"NOT PAID"}`,paid?0xD4AF37:0xE24A4A,fields,"Payment status has been **self-reported** and linked to the original stock-out report. This does not verify a bank or in-game transfer.");
}
const INSERT = `INSERT INTO reports(id,type,product,actor,action,quantity,movement,total_cents,payment_status,related_id,amount_paid_cents,details_json)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`;
async function existingReport(env,id){return await env.DB.prepare("SELECT id,discord_status,type FROM reports WHERE id=?").bind(id).first();}
async function insertOne(env,args){
  try{await env.DB.prepare(INSERT).bind(...args).run();return {inserted:true};}
  catch(error){const exists=await existingReport(env,args[0]);if(exists)return {inserted:false,existing:exists};throw error;}
}
async function finish(env,id,embed,origin){
  const posted=await postDiscord(env,embed);
  await env.DB.prepare("UPDATE reports SET discord_status=? WHERE id=?").bind(posted?"posted":"failed",id).run();
  return json({ok:true,recorded:true,discordPosted:posted,reportId:id},200,origin);
}
function duplicateResponse(existing,id,origin){return json({ok:true,recorded:true,discordPosted:existing.discord_status==="posted",alreadyProcessed:true,reportId:id},200,origin);}
async function handleProduction(env,body,origin){
  const d=validateProduction(body);
  const result=await insertOne(env,[d.id,"production",d.product,d.actor,"",d.made,d.made,d.totalCents,"na",null,null,JSON.stringify(d)]);
  if(!result.inserted)return duplicateResponse(result.existing,d.id,origin);
  return finish(env,d.id,productionEmbed(d),origin);
}
async function handleWithdrawal(env,body,origin){
  const d=validateWithdrawal(body);
  const result=await insertOne(env,[d.id,"withdrawal",d.product,d.actor,d.action,d.quantity,-d.quantity,d.totalCents,d.paymentStatus,null,null,JSON.stringify(d)]);
  if(!result.inserted)return duplicateResponse(result.existing,d.id,origin);
  return finish(env,d.id,withdrawalEmbed(d),origin);
}
async function handlePayment(env,body,origin){
  const d=validatePayment(body);
  const existing=await existingReport(env,d.id);
  if(existing)return duplicateResponse(existing,d.id,origin);
  const original=await env.DB.prepare("SELECT id,type,product,action,quantity,total_cents FROM reports WHERE id=?").bind(d.relatedId).first();
  assert(original&&original.type==="withdrawal"&&original.action==="sell","This reference is not a recorded sale. Use the ID from Stock taken out.",404);
  try{
    await env.DB.batch([
      env.DB.prepare(INSERT).bind(d.id,"payment",original.product,d.actor,"",0,0,d.amountPaidCents||0,d.paymentStatus,d.relatedId,d.amountPaidCents,JSON.stringify(d)),
      env.DB.prepare("UPDATE reports SET payment_status=? WHERE id=? AND type='withdrawal' AND action='sell'").bind(d.paymentStatus,d.relatedId)
    ]);
  }catch(error){const old=await existingReport(env,d.id);if(old)return duplicateResponse(old,d.id,origin);throw error;}
  return finish(env,d.id,paymentEmbed(d,original),origin);
}
async function state(env,origin){
  const sums=await env.DB.prepare("SELECT product,COALESCE(SUM(movement),0) AS balance FROM reports WHERE type IN ('production','withdrawal') GROUP BY product").all();
  const totals={meth:0,weed:0,molly:0};
  for(const r of sums.results||[])if(r.product in totals)totals[r.product]=Number(r.balance)||0;
  const unpaid=await env.DB.prepare("SELECT COUNT(*) AS n FROM reports WHERE type='withdrawal' AND action='sell' AND payment_status IN ('pending','unpaid')").first();
  const list=await env.DB.prepare("SELECT id,type,product,actor,action,quantity,movement,total_cents,payment_status,related_id,amount_paid_cents,created_at,discord_status FROM reports ORDER BY created_at DESC,id DESC LIMIT 100").all();
  const reports=(list.results||[]).map(r=>({id:r.id,type:r.type,product:r.product,actor:r.actor,action:r.action,quantity:r.quantity,movement:r.movement,totalCents:r.total_cents,paymentStatus:r.payment_status,relatedId:r.related_id,amountPaidCents:r.amount_paid_cents,createdAt:r.created_at?.includes("T")?r.created_at:r.created_at?.replace(" ","T")+"Z",discordPosted:r.discord_status==="posted"}));
  return json({ok:true,totals,pending:Number(unpaid?.n)||0,reports},200,origin);
}
// v2 public RP ledger: cash is an accounting *record*, not a bank integration.
const MO2_PRODUCTS = {meth:'Meth',weed:'Weed',molly:'Molly',coke:'Coke'};
const MO2_WAGES = {meth:30000,molly:10000,weed:0,coke:50000}; // Coke is $500 per run/report; others per batch
const MO2_FIXED_YIELD = {meth:12,molly:10};
const MO2_MOLLY_BUY_CENTS = 10000; // $100 per pill
const MO2_RECIPES = {
  meth:['ing:preservative','ing:bulk_gelatin','ing:caffeine_pills','ing:baggie','ing:vacuum_seal'],
  weed:['ing:water','ing:plant_nutrition'],
  molly:['product:meth','ing:pill_bottle','product:coke'],
  coke:['ing:powdered_milk','ing:brick']
};
const MO2_MEDICAL_CATALOG = Object.freeze({
  'med:medical_kit':'Medical Kits',
  'med:trauma_kit':'Trauma Kits',
  'med:bandages':'Bandages',
  'med:oxy':'Oxy',
  'med:morphine':'Morphine',
  'med:xanax':'Xanax',
  'med:ephedriane':'Ephedriane',
  'med:promethazine':'Promethazine'
});
const MO2_MEDICAL_SKUS = new Set(Object.keys(MO2_MEDICAL_CATALOG));
const MO2_GREENHOUSE_JOINTS = Object.freeze({
  'joint:og_kush':'OG Kush Joints',
  'joint:gelato':'Gelato Joints',
  'joint:shake':'Shake Joints',
  'joint:ak47':'AK47 Joint',
  'joint:purple_haze':'Purple Haze Joint'
});
const MO2_GREENHOUSE_JOINT_SKUS = new Set(Object.keys(MO2_GREENHOUSE_JOINTS));
// This rule is never a product. Only real varieties can be sold or stocked.
const JOINT_POOL='group:joints',JOINT_LABEL='All joints combined';
const MO2_GREENHOUSE_SUPPLIES = new Set(['ing:rolling_paper','ing:water','ing:plant_nutrition']);
const MO2_SHOP_EQUIPMENT=Object.freeze({'gear:armour_plate':'Armour Plates','gear:armour_repair_kit':'Armour Repair Kits'});
const MO2_SHOP_EQUIPMENT_SKUS=new Set(Object.keys(MO2_SHOP_EQUIPMENT));
const MO2_SKUS = new Set([...Object.values(MO2_RECIPES).flat(),'product:weed','product:molly','ing:rolling_paper',...MO2_MEDICAL_SKUS,...MO2_GREENHOUSE_JOINT_SKUS,...MO2_SHOP_EQUIPMENT_SKUS]);
const MO_SHOP_PRICES=Object.freeze({
  'product:molly':10000,
  ...Object.fromEntries([...MO2_MEDICAL_SKUS].map(sku=>[sku,5000])),
  'med:bandages':0, // Bandages are free to members at the Family Shop.
  'gear:armour_repair_kit':90000,
  'gear:armour_plate':90000, // GTA RP Armour Plates are $900 each.
  ...Object.fromEntries([...MO2_GREENHOUSE_JOINT_SKUS].map(sku=>[sku,1000]))
});
const MO2_EVENT_INSERT = `INSERT INTO mo_events(id,kind,product,actor,action,quantity,amount_cents,bank_delta_cents,payment_status,related_id,details_json)
VALUES(?,?,?,?,?,?,?,?,?,?,?)`;
const MO2_STOCK_INSERT = 'INSERT INTO mo_stock_moves(event_id,sku,delta) VALUES(?,?,?)';
const MO2_MAX_COST = 100000000000; // $1 billion cents
function mo2Cents(value,label='Amount'){
  assert(typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=MO2_MAX_COST/100,`${label} must be a non-negative amount`);
  assert(Math.abs(value*100-Math.round(value*100))<0.0001,`${label} must use two decimal places or fewer`);
  return Math.round(value*100);
}
function mo2Count(x,label='Quantity',allowZero=false){
  assert(typeof x==='number'&&Number.isFinite(x)&&x>= (allowZero?0:0.001)&&x<=1000000,`Invalid ${label}`);
  assert(Math.abs(x*1000-Math.round(x*1000))<0.00001,`${label} accepts at most 3 decimal places`);
  return x;
}
function mo2Product(p){assert(p in MO2_PRODUCTS,'Choose Meth, Weed, Molly or Coke');return p;}
function mo2Sku(s){assert(typeof s==='string'&&MO2_SKUS.has(s),'Unknown stock ingredient or product');return s;}
function mo2Status(raw){assert(['paid','pending','unpaid'].includes(raw),'Choose paid, pending or unpaid');return raw;}
function mo2Text(raw,max,label,required=false){return text(raw??'',max,label,{required});}
function mo2Rows(raw,skus=null){
  assert(Array.isArray(raw)&&raw.length>=1&&raw.length<=20,'Choose between 1 and 20 stock items');
  const seen=new Set();let total=0;
  const items=raw.map((o,i)=>{
    assert(o&&typeof o==='object',`Invalid item ${i+1}`);
    const sku=mo2Sku(o.sku);
    assert(!skus||skus.includes(sku),`Ingredient ${sku} is not in this recipe`);
    assert(!seen.has(sku),'An item appears twice');seen.add(sku);
    const name=mo2Text(o.name,55,'item name',true);
    const quantity=mo2Count(o.quantity,'Item quantity');
    if(MO2_MEDICAL_SKUS.has(sku)||MO2_GREENHOUSE_JOINT_SKUS.has(sku)||MO2_SHOP_EQUIPMENT_SKUS.has(sku)||sku==='ing:rolling_paper')assert(Number.isInteger(quantity),'Medical and greenhouse stock items require whole item counts');
    const unitCents=mo2Cents(o.unitCost,'Unit cost');
    const lineCents=Math.round(quantity*unitCents);
    assert(Number.isSafeInteger(lineCents),'Total is too large');total+=lineCents;
    return {sku,name,quantity,unitCents,lineCents};
  });
  assert(total<=MO2_MAX_COST,'Total spending too large');
  return {items,total};
}
function mo2NewId(raw){return ref(raw);}
function mo2Money(n){return money(n);}
function mo2Signed(n){return (n<0?'-':'+')+mo2Money(Math.abs(n));}
const MO_RECEIPT_UNPAID_RED=0xE24A4A;
const MO_RECEIPT_PAID_GOLD=0xD4AF37;
const MO_RECEIPT_NEUTRAL_PURPLE=0x9460B3;
function mo2Receipt(title,d,summary,stock='',details=''){
  const hasPayment=['production','supplies','molly_buy','withdrawal','payment'].includes(d.kind)
    &&(Number(d.amountCents)||0)>0
    &&(d.kind!=='withdrawal'||d.action==='sell');
  const status=hasPayment?d.status:'na';
  const color=status==='paid'?MO_RECEIPT_PAID_GOLD:
    (status==='unpaid'||status==='pending'?MO_RECEIPT_UNPAID_RED:MO_RECEIPT_NEUTRAL_PURPLE);
  const label=status==='paid'?'✓ PAID • Money confirmed':
    status==='pending'?'✕ NOT PAID • Still pending':
    status==='unpaid'?'✕ NOT PAID • No money received / sent':'';
  const fields=[F('Reported by',md(d.actor),true),F('Reference',d.id,true)];
  if(label)fields.push(F('PAYMENT STATUS',label,true));
  fields.push(F('Joint bank',summary,true));
  if(stock)fields.push(F('Stock change',stock));
  if(d.relatedId)fields.push(F('Related report',d.relatedId));
  if(d.notes)fields.push(F('Notes',md(d.notes)));
  const tint=/GREENHOUSE/i.test(title)?0x5ea35a:/MEDICAL BAY/i.test(title)?0xe095c7:/STOCK •/.test(title)?0x568aa1:color;
  return baseEmbed('🌙 MIDNIGHT ORDER • '+title,hasPayment?color:tint,fields,details);
}
function mo2ItemLines(items){return items.map(x=>`• **${md(x.name)}** — ${x.quantity} × ${mo2Money(x.unitCents)} = **${mo2Money(x.lineCents)}**`).join('\n').slice(0,3800);}
function mo2StockDescription(moves){return moves.map(x=>`${x.delta>0?'+':''}${x.delta} ${MO2_MEDICAL_CATALOG[x.sku]||MO2_GREENHOUSE_JOINTS[x.sku]||MO2_SHOP_EQUIPMENT[x.sku]||MO_SKU_LABELS[x.sku]||x.sku.replace(/^(ing|product|joint):/,'')}`).join(' • ').slice(0,1024);}
async function mo2Existing(env,id){return env.DB.prepare('SELECT id,discord_status FROM mo_events WHERE id=?').bind(id).first();}
function mo2Duplicate(x,id,origin){return json({ok:true,recorded:true,reportId:id,alreadyProcessed:true,discordPosted:x.discord_status==='posted'},200,origin);}

// The group's RP planning rules: one Molly batch makes 10 pills and uses
// 1 Meth bag + 1 Pill Bottle + 1 Coke bag. A Coke brick is budgeted at 10
// bags (actual 9–12); every tenth bag used consumes one *estimated* brick
// equivalent. Physical chest brick records are NOT silently changed.
const MO_TARGET_MOLLY=500,MO_TARGET_METH_BAGS=100,MO_COKE_PLANNING_YIELD=10;
const MO_SKU_LABELS={
  ...MO2_SHOP_EQUIPMENT,
  ...MO2_MEDICAL_CATALOG,
  'joint:og_kush':'OG Kush Joints','joint:gelato':'Gelato Joints','joint:shake':'Shake Joints',
  'joint:ak47':'AK47 Joint','joint:purple_haze':'Purple Haze Joint',
  'ing:rolling_paper':'Rolling Paper',
  'product:meth':'Meth Bags','product:weed':'Weed','product:molly':'Molly Pills',
  'product:coke':'Counted Coke Bags','ing:brick':'Coke Bricks (chest)',
  'ing:preservative':'Preservative','ing:bulk_gelatin':'Bulk Gelatin',
  'ing:caffeine_pills':'Caffeine Pills','ing:baggie':'Baggies',
  'ing:vacuum_seal':'Vacuum Seals','ing:pill_bottle':'Pill Bottles',
  'ing:powdered_milk':'Powdered Milk','ing:water':'Water',
  'ing:plant_nutrition':'Plant Nutrition'
};
function moInventoryReadiness(stock,olderUncountedBricks=0){
  const raw=sku=>Number(stock[sku])||0;
  const have=sku=>Math.max(0,raw(sku));
  const bricks=Math.max(0,Math.floor(raw('ing:brick')))+Math.max(0,Math.floor(olderUncountedBricks));
  const cokeRaw=raw('product:coke');
  const cokePlan=Math.max(0,MO_COKE_PLANNING_YIELD*bricks+cokeRaw);
  const cokeMin=Math.max(0,9*bricks+cokeRaw),cokeMax=Math.max(0,12*bricks+cokeRaw);
  // Negative counted Coke includes all old usage; subtract it exactly ONCE.
  const estimatedUse=Math.max(0,-cokeRaw);
  const consumedBrickEquivalents=Math.floor(Math.min(estimatedUse,bricks*10)/10);
  const partialBrickBags=Math.min(estimatedUse,bricks*10)%10;
  const batchesFor100=Math.ceil(MO_TARGET_METH_BAGS/12);
  const methReady=have('product:meth'),methShort=Math.max(0,50-methReady);
  const batchesForMolly=Math.ceil(methShort/12);
  // Maintain at least 100 finished Meth bags in chest. Separately keep
  // enough Meth ingredients for another 100 bags (9 batches -> 108 bags)
  // plus extra batches if the 500-Molly recipe lacks ready-to-use Meth.
  const reserveBatches=batchesFor100+batchesForMolly;
  const methRecipe=[
    {sku:'ing:preservative',perBatch:3},
    {sku:'ing:bulk_gelatin',perBatch:3},
    {sku:'ing:caffeine_pills',perBatch:5},
    {sku:'ing:baggie',perBatch:1},
    {sku:'ing:vacuum_seal',perBatch:1}
  ];
  const craftBatches=Math.min(...methRecipe.map(r=>Math.floor(have(r.sku)/r.perBatch)));
  const craftableMeth=methReady+craftBatches*12;
  const neededMollyBatches=MO_TARGET_MOLLY/10;
  const shortages=[];
  const add=(key,label,h,need,scope)=>{
    if(h+0.00001<need)shortages.push({key,label,have:h,need,missing:Number((need-h).toFixed(3)),scope});
  };
  add('ing:pill_bottle','Pill Bottles',have('ing:pill_bottle'),neededMollyBatches,'500 Molly');
  add('estimated:coke','Estimated Coke Bags (10 per brick)',cokePlan,neededMollyBatches,'500 Molly');
  add('product:meth','Meth Bags physically in stock',methReady,MO_TARGET_METH_BAGS,'Keep 100 Meth bags in chest');
  add('potential:meth','Meth Bags in stock + craftable',craftableMeth,neededMollyBatches,'500 Molly');
  for(const item of methRecipe){
    const needed=item.perBatch*reserveBatches;
    add(item.sku,MO_SKU_LABELS[item.sku],have(item.sku),needed,
      batchesForMolly>0?'500 Molly + 100 Meth reserve':'Ingredients to make 100 Meth bags');
  }
  const possibleMollyPills=10*Math.floor(Math.min(
    have('ing:pill_bottle'),cokePlan,craftableMeth));
  return {
    mollyTargetPills:MO_TARGET_MOLLY,mollyBatchesRequired:neededMollyBatches,
    methTargetBags:MO_TARGET_METH_BAGS,methBatchesRequired:batchesFor100,
    methBatchesNeededFor500Molly:batchesForMolly,
    methIngredientReserveBatches:reserveBatches,
    availableMethBags:methReady,craftableMethBags:craftableMeth,
    readyMollyPills:possibleMollyPills,
    estimatedCokeBagsTen:cokePlan,estimatedCokeBagsMin:cokeMin,
    estimatedCokeBagsMax:cokeMax,estimatedBricks:bricks,
    brickEquivalentsUsed:consumedBrickEquivalents,
    bagsIntoCurrentBrick:partialBrickBags,
    uncoveredHistoricalCokeBags:Math.max(0,-(cokeRaw+10*bricks)),
    shortages,bothTargetsReady:shortages.length===0,
    readyFor500Molly:possibleMollyPills>=500,
    readyFor100Meth:methReady>=MO_TARGET_METH_BAGS,
    readyToCraft100Meth:craftBatches>=batchesFor100
  };
}
const moOverviewMoney=amount=>mo2Money(Number(amount)||0);
function moInventoryOverviewEmbed(s,actor){
  const r=s.readiness,b=s.bank,stock=s.stock,c=s.cokeEstimate;
  const list=skus=>skus.map(sku=>'• '+(MO_SKU_LABELS[sku]||sku)+': **'+
    Number(stock[sku]||0).toLocaleString('en-US',{maximumFractionDigits:3})+'**').join('\n');
  const products=['product:meth','product:weed','product:molly','product:coke'];
  const ingredients=['ing:preservative','ing:bulk_gelatin','ing:caffeine_pills',
    'ing:baggie','ing:vacuum_seal','ing:pill_bottle','ing:powdered_milk',
    'ing:brick','ing:water','ing:plant_nutrition'];
  const cdesc='• Chest: **'+c.bricksInChest+' bricks** + '+c.olderUncountedBricks+
    ' older uncounted run bricks\n• Estimated gross: **'+r.estimatedBricks*9+'–'+
    r.estimatedBricks*12+' bags**\n• After recorded usage: **'+
    r.estimatedCokeBagsMin+'–'+r.estimatedCokeBagsMax+' bags**\n'+
    '• **10-bag planning estimate: '+r.estimatedCokeBagsTen+' bags**\n'+
    '• Approximately **'+r.brickEquivalentsUsed+
    ' brick-equivalents used** (10 bags each), plus '+r.bagsIntoCurrentBrick+
    ' bags into the next one.\n• Molly has used '+c.mollyCokeBagsUsed+
    ' Coke bags (already deducted once).';
  const finance='• Joint bank recorded: **'+moOverviewMoney(b.balanceCents)+
    '**\n• Total money in: '+moOverviewMoney(b.inCents)+
    '\n• Total money out: '+moOverviewMoney(b.outCents)+
    '\n• Group owes members: **'+moOverviewMoney(b.owedCents)+
    '**\n• Members owe group: **'+moOverviewMoney(b.receivableCents)+'**';
  const readiness='• 500 Molly: **'+r.readyMollyPills+
    ' potentially craftable pills** from the recorded ingredient ledger.\n'+
    '• Meth in chest: **'+r.availableMethBags+'/100 bags** (physical stock target).\n'+
    '• Meth already in stock + craftable: **'+r.craftableMethBags+
    ' bags possible**; keep ingredients for 9 Meth batches (108 bags) in reserve.\n'+
    '• '+(r.shortages.length?('LOW STOCK: '+r.shortages.length+
      ' ingredient / supply targets below minimum.'):'All tracked ingredient targets met.')+
    (r.shortages.length?'\n'+r.shortages.map(x=>'  ⚠ '+x.label+': '+
      x.have+' / '+x.need+' (need '+x.missing+')').join('\n'):'');
  return baseEmbed('📦 MIDNIGHT ORDER • COMPLETE STOCK & BANK OVERVIEW',0x9260c8,[
    F('Shared stock • finished products',list(products)),
    F('Ingredients and chest',list(ingredients)),
    F('Coke bags • 9–12 actual / 10 planned',cdesc),
    F('Bank and money owed',finance),
    F('Production readiness • stock alerts',readiness),
    F('Requested by',md(actor))
  ],'Live self-reported RP snapshot. No payments, bank balances or stock counts were changed. '+new Date().toISOString());
}
async function moSendDiscordOverview(env,body,origin){
  const actor=name(body.actor),id=mo2NewId(body.id);
  const old=await mo2Existing(env,id);
  if(old)return mo2Duplicate(old,id,origin);
  const snapshot=await mo2State(env,origin),s=await snapshot.json();
  const d={id,kind:'stock',actor,action:'discord_overview',quantity:0,
    amountCents:0,bankDelta:0,status:'na',notes:''};
  const embed=moInventoryOverviewEmbed(s,actor);
  const result=await mo2Commit(env,d,[],embed,origin);
  return result;
}
// Low alerts are change-based, not sent again for every consumed item.
// Use only the inventory tables during alerts: the full state API also scans
// payment history, all earnings, receipts, bank records and event history.
async function moLoadAlertReadiness(env){
  const [newRows,legacyRows,oldBricks]=await Promise.all([
    env.DB.prepare("SELECT sku,COALESCE(SUM(delta),0) AS qty FROM mo_stock_moves GROUP BY sku").all(),
    env.DB.prepare("SELECT product,COALESCE(SUM(movement),0) AS qty FROM reports WHERE type IN ('production','withdrawal') GROUP BY product").all(),
    env.DB.prepare(`SELECT COALESCE(SUM(CAST(json_extract(details_json,'$.bricksHandedIn') AS INTEGER)),0) AS bricks
      FROM mo_events WHERE kind='production' AND product='coke'
        AND json_extract(details_json,'$.bricksHandedIn') IS NOT NULL
        AND json_extract(details_json,'$.confirmedBags') IS NULL
        AND COALESCE(json_extract(details_json,'$.brickStockAdded'),0)=0`).first()
  ]);
  const stock={};
  for(const row of newRows.results||[])stock[row.sku]=Number(row.qty)||0;
  for(const row of legacyRows.results||[]){
    const sku='product:'+row.product;
    stock[sku]=(stock[sku]||0)+(Number(row.qty)||0);
  }
  return moInventoryReadiness(stock,Number(oldBricks?.bricks)||0);
}
// A persistent checkpoint is created automatically on the existing D1 database.
async function moCheckInventoryAlerts(env){
  if(!env.DB||!env.DISCORD_WEBHOOK_URL)return;
  // The checkpoint already exists after setup. Avoid a CREATE and an INSERT
  // on every scheduled invocation; initialize it only for older databases.
  let previous;
  try{previous=await env.DB.prepare('SELECT signature FROM mo_inventory_alert_state WHERE id=1').first();}
  catch(error){
    if(!/no such table/i.test(String(error)))throw error;
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS mo_inventory_alert_state (id INTEGER PRIMARY KEY CHECK(id=1),signature TEXT NOT NULL DEFAULT '[]',checked_at TEXT,posted_at TEXT)").run();
  }
  if(!previous){
    await env.DB.prepare("INSERT OR IGNORE INTO mo_inventory_alert_state(id,signature) VALUES(1,'[]')").run();
    previous=await env.DB.prepare('SELECT signature FROM mo_inventory_alert_state WHERE id=1').first();
  }
  const r=await moLoadAlertReadiness(env);
  const keys=r.shortages.map(x=>x.key).sort(),next=JSON.stringify(keys);
  const oldSignature=previous?.signature||'[]';
  if(next===oldSignature)return;
  const prior=JSON.parse(oldSignature);
  const entering=keys.filter(x=>!prior.includes(x));
  const recovering=prior.filter(x=>!keys.includes(x));
  // Atomic claim stops two simultaneous form submissions creating twin alerts.
  const result=await env.DB.prepare('UPDATE mo_inventory_alert_state SET signature=?,checked_at=? WHERE id=1 AND signature=?')
    .bind(next,new Date().toISOString(),oldSignature).run();
  if(result.meta?.changes!==1)return;
  const lines=[
    ...(entering.length?['**NEW LOW STOCK / REORDER:**',...r.shortages.filter(x=>entering.includes(x.key))
      .map(x=>'• '+x.label+': **'+x.have+' / '+x.need+'** (short '+x.missing+
        ') — '+x.scope)]:[]),
    ...(recovering.length?['**BACK ABOVE TARGET:**',...recovering.map(x=>'• '+(MO_SKU_LABELS[x]||x))]:[])
  ];
  const embed=baseEmbed(entering.length?'⚠️ MIDNIGHT ORDER • INGREDIENTS RUNNING LOW':
    '✅ MIDNIGHT ORDER • STOCK LEVEL RECOVERED',entering.length?0xe0a95d:0x4ba877,[
      F('Ready for 500 Molly',r.readyFor500Molly?'YES':'NO',true),
      F('At least 100 Meth bags in chest',r.readyFor100Meth?'YES':'NO',true),
      F('Ingredients for 100 Meth bags',r.readyToCraft100Meth?'YES':'NO',true),
      F('Coke planning bags • 10/brick',String(r.estimatedCokeBagsTen),true)
    ],(lines.join('\n')||'Ingredient thresholds changed').slice(0,3700)+
      '\n\nTargets: at least 100 Meth bags physically stocked, reserve ingredients for 9 Meth batches (108 bags), and capacity for 500 Molly. 10 Coke bags per brick is an estimate.');
  let sent=false;
  try{sent=await postDiscord(env,embed);}
  finally{
    if(sent)await env.DB.prepare('UPDATE mo_inventory_alert_state SET posted_at=? WHERE id=1 AND signature=?')
      .bind(new Date().toISOString(),next).run();
    else await env.DB.prepare('UPDATE mo_inventory_alert_state SET signature=? WHERE id=1 AND signature=?')
      .bind(oldSignature,next).run();
  }
}

// Keep incoming family cash separate from any runner fee due on the same report.
function familyCashEntry(env,source,actor,action,delta,reason,guard='1',args=[]){
 const d={id:action+':'+source,kind:'bank',action,actor,relatedId:source,reason,amountCents:Math.abs(delta),bankDelta:delta,status:'paid'};
 const sql=MO2_EVENT_INSERT.replace('VALUES(?,?,?,?,?,?,?,?,?,?,?)','SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE '+guard);
 return env.DB.prepare(sql).bind(d.id,d.kind,'',actor,action,0,d.amountCents,delta,d.status,source,JSON.stringify(d),...args);
}
async function mo2Commit(env,d,moves,embed,origin,check=null){
  const old=await mo2Existing(env,d.id);if(old)return mo2Duplicate(old,d.id,origin);
  const insert=env.DB.prepare(check?MO2_EVENT_INSERT.replace('VALUES(?,?,?,?,?,?,?,?,?,?,?)','SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE '+check.guard):MO2_EVENT_INSERT).bind(d.id,d.kind,d.product||'',d.actor,d.action||'',d.quantity||0,d.amountCents||0,d.bankDelta||0,d.status||'na',d.relatedId||null,JSON.stringify(d),...(check?.args||[]));
  const stmts=[insert,...moves.filter(x=>x.delta!==0).map(x=>check?env.DB.prepare('INSERT INTO mo_stock_moves(event_id,sku,delta) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM mo_events WHERE id=?)').bind(d.id,x.sku,x.delta,d.id):env.DB.prepare(MO2_STOCK_INSERT).bind(d.id,x.sku,x.delta))];
  if(d.runCashCents)stmts.push(familyCashEntry(env,d.id,d.actor,'run_cash',d.runCashCents,
    (d.action==='container'?'Container':'Hand-off')+' · '+d.payee+' · 20% of '+money(d.collectedCents)));
  if(d.deliriumRequested){
    await moIronEnsure(env);
    stmts.push(env.DB.prepare(`INSERT INTO mo_iron_claims
      (run_id,person,amount,status,claimed_by,claimed_at)
      VALUES(?,?,800,'pending',?,?)`)
      .bind(d.id,d.payee,d.actor,new Date().toISOString()));
  }
  try{const result=await env.DB.batch(stmts);if(check)assert(result[0].meta.changes===1,check.message||'Orders changed. Try the sale again.',409);}catch(err){const existing=await mo2Existing(env,d.id);if(existing)return mo2Duplicate(existing,d.id,origin);throw err;}
  if(moves.some(x=>Number(x.delta)!==0))try{await moCheckInventoryAlerts(env);}catch(e){console.error('Stock alert check failed',String(e));}
  const sent=await postDiscord(env,embed);
  await env.DB.prepare('UPDATE mo_events SET discord_status=? WHERE id IN (?,?)').bind(sent?'posted':'failed',d.id,'run_cash:'+d.id).run();
  return json({ok:true,recorded:true,reportId:d.id,discordPosted:sent,bankDeltaCents:d.runCashCents||d.bankDelta||0,stockUpdated:moves.length>0},200,origin);
}

const MO_DEFAULT_MEMBER_ALIASES=[
  {alias:'Frost',canonical:'Roman Frost'},
  {alias:'Tink',canonical:'Tinkerbell Dexter'}
];
// Self-reported GTA RP family personnel files, separate from bank and stock.
// Load portraits only when the dossier archive is opened, not in /state.
const MO_DOSSIER_ROSTER=[
  {id:'tiff',name:'Tiff',role:'Alchemist',rank:'THE DONNA • BOSS',rankLevel:1},
  {id:'rick',name:'Rick',role:'Ironkeeper',rank:'UNDERBOSS',rankLevel:2},
  {id:'megan',name:'Megan',role:'Quartermaster',rank:'CONSIGLIERE',rankLevel:3},
  {id:'ana',name:'Ana',role:'Outrider',rank:'FAMILY',rankLevel:0},
  {id:'tink',name:'Tink',role:'Apothecary',rank:'FAMILY',rankLevel:0},
  {id:'frost',name:'Frost',role:'Botanist',rank:'FAMILY',rankLevel:0},
  {id:'ice',name:'Ice',role:'Botanist',rank:'FAMILY',rankLevel:0},
  {id:'david',name:'David',role:'Scout',rank:'FAMILY',rankLevel:0}
];
const MO_DOSSIER_IDS=new Set(MO_DOSSIER_ROSTER.map(m=>m.id));
// Glitch's Logistics is an in-universe, shared RP job board. Job records
// do not change the bank, stock or physical backpack counts. D1 tables are
// created lazily so existing databases do not need to be reset.
const MO_LOGISTICS_SCHEMA = "CREATE TABLE IF NOT EXISTS mo_logistics_jobs(id TEXT PRIMARY KEY,title TEXT NOT NULL,objective TEXT NOT NULL DEFAULT '',places_json TEXT NOT NULL DEFAULT '[]',tools_json TEXT NOT NULL DEFAULT '[]',backpacks_json TEXT NOT NULL DEFAULT '[]',crew TEXT NOT NULL DEFAULT '',notes TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'planning',created_by TEXT NOT NULL,updated_by TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)";
async function moLogisticsEnsureTable(env){
  await env.DB.prepare(MO_LOGISTICS_SCHEMA).run();
}
function moLogisticsListStrings(raw,label,maxEntries,maxLength){
  assert(Array.isArray(raw)&&raw.length<=maxEntries,label+' list is too long');
  const clean=raw.map((s,i)=>mo2Text(s,maxLength,label+' '+(i+1),true));
  assert(new Set(clean.map(s=>s.toLowerCase())).size===clean.length,label+' list contains duplicate names');
  return clean;
}
function moLogisticsBackpacks(raw){
  assert(Array.isArray(raw)&&raw.length<=20,'Add no more than 20 backpack types');
  const result=raw.map((row,i)=>{
    assert(row&&typeof row==='object'&&!Array.isArray(row),'Invalid backpack '+(i+1));
    const packName=mo2Text(row.name,90,'Backpack name',true);
    const storage=mo2Text(row.storage??'',100,'Backpack storage');
    const quantity=row.quantity;
    assert(Number.isInteger(quantity)&&quantity>=1&&quantity<=1000,'Backpack quantity must be between 1 and 1000');
    return {name:packName,quantity,storage};
  });
  const keys=result.map(item=>(item.name+'|'+item.storage).toLowerCase());
  assert(new Set(keys).size===keys.length,'Duplicate backpack entries must be combined');
  return result;
}
function moLogisticsParseRow(row){
  return {id:row.id,title:row.title,objective:row.objective,
    places:JSON.parse(row.places_json),tools:JSON.parse(row.tools_json),
    backpacks:JSON.parse(row.backpacks_json),crew:row.crew,notes:row.notes,
    status:row.status,createdBy:row.created_by,updatedBy:row.updated_by,
    revision:Number(row.revision),createdAt:row.created_at,updatedAt:row.updated_at};
}
async function moLogisticsList(env,origin){
  await moLogisticsEnsureTable(env);
  const rows=await env.DB.prepare(
    'SELECT * FROM mo_logistics_jobs ORDER BY updated_at DESC,id DESC LIMIT 150'
  ).all();
  await moHeistEnsure(env);
  const heists=(await env.DB.prepare("SELECT id,title,status,job_id AS jobId FROM mo_megan_heists WHERE status IN ('planning','completed') ORDER BY updated_at DESC,id DESC LIMIT 250").all()).results;
  return json({ok:true,feature:'glitches-logistics',heists,jobs:(rows.results||[]).map(moLogisticsParseRow),noBankChange:true,noStockChange:true},200,origin);
}
async function moLogisticsSave(env,body,origin){
  const id=mo2NewId(body.id),actor=name(body.actor);
  const revision=body.revision;
  assert(Number.isInteger(revision)&&revision>=0&&revision<=1000000,'Invalid job revision');
  const title=mo2Text(body.title,100,'Job name',true);
  const objective=mo2Text(body.objective??'',900,'Job objective');
  const places=moLogisticsListStrings(body.places,'Location',25,140);
  const tools=moLogisticsListStrings(body.tools,'Tool',35,110);
  const backpacks=moLogisticsBackpacks(body.backpacks);
  const crew=mo2Text(body.crew??'',300,'Crew or assignment');
  const notes=mo2Text(body.notes??'',2200,'Job notes');
  const status=body.status;
  assert(['planning','ready','active','complete','archived'].includes(status),'Choose a valid job status');
  await moLogisticsEnsureTable(env);
  const now=new Date().toISOString();
  if(revision===0){
    try{
      await env.DB.prepare("INSERT INTO mo_logistics_jobs (id,title,objective,places_json,tools_json,backpacks_json,crew,notes,status,created_by,updated_by,revision,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,1,?,?)")
        .bind(id,title,objective,JSON.stringify(places),JSON.stringify(tools),
          JSON.stringify(backpacks),crew,notes,status,actor,actor,now,now).run();
    }catch(error){
      if(/UNIQUE constraint|PRIMARY KEY constraint/i.test(String(error)))fail('A job with this reference already exists. Reload the Logistics board.',409);
      throw error;
    }
  }else{
    const updated=await env.DB.prepare("UPDATE mo_logistics_jobs SET title=?,objective=?,places_json=?,tools_json=?,backpacks_json=?,crew=?,notes=?,status=?,updated_by=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?")
      .bind(title,objective,JSON.stringify(places),JSON.stringify(tools),JSON.stringify(backpacks),
        crew,notes,status,actor,now,id,revision).run();
    assert(updated.meta?.changes===1,'This job has been changed or removed by someone else. Reload before editing.',409);
  }
  const row=await env.DB.prepare('SELECT * FROM mo_logistics_jobs WHERE id=?').bind(id).first();
  return json({ok:true,saved:true,job:moLogisticsParseRow(row),noBankChange:true,noStockChange:true},200,origin);
}
async function moLogisticsDelete(env,body,origin){
  const id=mo2NewId(body.id),actor=name(body.actor);
  assert(Number.isInteger(body.revision)&&body.revision>0,'Select a current job before deleting');
  await moLogisticsEnsureTable(env);
  const result=await env.DB.prepare('DELETE FROM mo_logistics_jobs WHERE id=? AND revision=?')
    .bind(id,body.revision).run();
  assert(result.meta?.changes===1,'Job was already deleted or edited. Reload the Logistics board.',409);
  return json({ok:true,deleted:true,jobId:id,deletedBy:actor,noBankChange:true,noStockChange:true},200,origin);
}

/* DAVID / CITY INTELLIGENCE — shared GTA V RP map pins and people files.
 * Completely separate from finance, stock, and the real-world maps.
 * Lazy D1 tables work on existing deployments without a schema reset.
 * RP names record authorship; there is no authentication / permission boundary.
 */
const MO_DAVID_PINS_TABLE=`CREATE TABLE IF NOT EXISTS mo_david_pins (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL,
  pos_x REAL NOT NULL, pos_y REAL NOT NULL, district TEXT NOT NULL DEFAULT '',
  faction TEXT NOT NULL DEFAULT '', details TEXT NOT NULL DEFAULT '',
  source_info TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]', confidence TEXT NOT NULL DEFAULT 'reported',
  marker_icon TEXT NOT NULL DEFAULT 'pin', marker_color TEXT NOT NULL DEFAULT '#4c9cad',
  created_by TEXT NOT NULL,updated_by TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,updated_at TEXT NOT NULL
)`;
const MO_DAVID_PEOPLE_TABLE=`CREATE TABLE IF NOT EXISTS mo_david_people (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, alias TEXT NOT NULL DEFAULT '',
  faction TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '', last_seen TEXT NOT NULL DEFAULT '',
  linked_pins_json TEXT NOT NULL DEFAULT '[]', confidence TEXT NOT NULL DEFAULT 'reported',
  entity_type TEXT NOT NULL DEFAULT 'person',categories_json TEXT NOT NULL DEFAULT '[]',
  linked_records_json TEXT NOT NULL DEFAULT '[]',photos_json TEXT NOT NULL DEFAULT '[]',
  references_json TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL,updated_by TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,updated_at TEXT NOT NULL
)`;
const MO_DAVID_DEFAULTS={
  "handoff": {
    "name": "Gang hand-off",
    "defaultIcon": "package"
  },
  "turf": {
    "name": "Gang turf",
    "defaultIcon": "shield"
  },
  "selling": {
    "name": "Selling area",
    "defaultIcon": "cash"
  },
  "meeting": {
    "name": "Meet-up",
    "defaultIcon": "handshake"
  },
  "safehouse": {
    "name": "Safehouse",
    "defaultIcon": "house"
  },
  "business": {
    "name": "Business",
    "defaultIcon": "shop"
  },
  "other": {
    "name": "Other intel",
    "defaultIcon": "pin"
  }
};
const MO_DAVID_PIN_CATEGORIES=new Set(Object.keys(MO_DAVID_DEFAULTS));
const MO_DAVID_ENTITY_TYPES=new Set(['person','gang','group']);
const MO_DAVID_CATEGORIES_TABLE=`CREATE TABLE IF NOT EXISTS mo_david_categories (
  id TEXT PRIMARY KEY,kind TEXT NOT NULL,name TEXT NOT NULL,
  default_icon TEXT NOT NULL DEFAULT 'pin',
  created_by TEXT NOT NULL,created_at TEXT NOT NULL
)`;
const MO_DAVID_MARKER_ICONS=new Set([
  'pin','house','car','shop','cash','package','handshake','shield',
  'flag','warehouse','star','skull','radio','eye',
  'medical','farming','guns','people','money','washing','bank','repair','fuel','docks','food','club','air','tools'
]);
const MO_DAVID_CONFIDENCE=new Set(['reported','confirmed','outdated']);
async function moDavidEnsure(env){
  await env.DB.prepare(MO_DAVID_PINS_TABLE).run();
  await env.DB.prepare(MO_DAVID_PEOPLE_TABLE).run();
  await env.DB.prepare(MO_DAVID_CATEGORIES_TABLE).run();
  const categoryCols=(await env.DB.prepare('PRAGMA table_info(mo_david_categories)').all()).results||[];
  if(!categoryCols.some(c=>c.name==='default_icon')){
    try{await env.DB.prepare("ALTER TABLE mo_david_categories ADD COLUMN default_icon TEXT NOT NULL DEFAULT 'pin'").run();}
    catch(e){if(!/duplicate column name/i.test(String(e)))throw e;}
  }
  // Existing production databases already have the original table.
  // Add only the new optional style columns; never drop/rebuild RP records.
  const columns=(await env.DB.prepare('PRAGMA table_info(mo_david_pins)').all()).results||[];
  const names=new Set(columns.map(row=>row.name));
  for(const [name,ddl] of [
    ['marker_icon',"ALTER TABLE mo_david_pins ADD COLUMN marker_icon TEXT NOT NULL DEFAULT 'pin'"],
    ['marker_color',"ALTER TABLE mo_david_pins ADD COLUMN marker_color TEXT NOT NULL DEFAULT '#4c9cad'"],
    ['source_info',"ALTER TABLE mo_david_pins ADD COLUMN source_info TEXT NOT NULL DEFAULT ''"]
  ]){
    if(!names.has(name)){
      try{await env.DB.prepare(ddl).run();}
      catch(error){
        if(!/duplicate column name/i.test(String(error)))throw error;
      }
    }
  }
  const personCols=(await env.DB.prepare('PRAGMA table_info(mo_david_people)').all()).results||[];
  const personNames=new Set(personCols.map(row=>row.name));
  for(const [column,ddl] of [
    ['entity_type',"ALTER TABLE mo_david_people ADD COLUMN entity_type TEXT NOT NULL DEFAULT 'person'"],
    ['categories_json',"ALTER TABLE mo_david_people ADD COLUMN categories_json TEXT NOT NULL DEFAULT '[]'"],
    ['linked_records_json',"ALTER TABLE mo_david_people ADD COLUMN linked_records_json TEXT NOT NULL DEFAULT '[]'"],
    ['photos_json',"ALTER TABLE mo_david_people ADD COLUMN photos_json TEXT NOT NULL DEFAULT '[]'"],
    ['references_json',"ALTER TABLE mo_david_people ADD COLUMN references_json TEXT NOT NULL DEFAULT '[]'"]
  ]){
    if(!personNames.has(column)){
      try{await env.DB.prepare(ddl).run();}
      catch(error){if(!/duplicate column name/i.test(String(error)))throw error;}
    }
  }
}
function moDavidParsePin(row){
  return {id:row.id,kind:'pin',title:row.title,category:row.category,
    x:Number(row.pos_x),y:Number(row.pos_y),district:row.district,faction:row.faction,
    details:row.details,sourceInfo:row.source_info||'',tags:JSON.parse(row.tags_json),confidence:row.confidence,
    icon:row.marker_icon||'pin',color:row.marker_color||'#4c9cad',
    createdBy:row.created_by,updatedBy:row.updated_by,revision:Number(row.revision),
    createdAt:row.created_at,updatedAt:row.updated_at};
}
function moDavidParsePerson(row){
  return {id:row.id,kind:'person',title:row.title,alias:row.alias,faction:row.faction,
    description:row.description,details:row.details,lastSeen:row.last_seen,
    linkedPins:JSON.parse(row.linked_pins_json),confidence:row.confidence,
    entityType:row.entity_type||'person',categories:JSON.parse(row.categories_json||'[]'),
    linkedRecords:JSON.parse(row.linked_records_json||'[]'),
    photos:JSON.parse(row.photos_json||'[]'),references:JSON.parse(row.references_json||'[]'),
    createdBy:row.created_by,updatedBy:row.updated_by,revision:Number(row.revision),
    createdAt:row.created_at,updatedAt:row.updated_at};
}
async function moDavidList(env,origin){
  await moDavidEnsure(env);
  const [pinRows,peopleRows,categoryRows]=await Promise.all([
    env.DB.prepare('SELECT * FROM mo_david_pins ORDER BY updated_at DESC,id DESC LIMIT 500').all(),
    env.DB.prepare('SELECT * FROM mo_david_people ORDER BY updated_at DESC,id DESC LIMIT 300').all(),
    env.DB.prepare('SELECT id,kind,name,default_icon AS defaultIcon FROM mo_david_categories ORDER BY name').all()
  ]);
  return json({ok:true,feature:'david-city-intelligence',categoryIcons:true,categoryEditing:true,markerIcons:[...MO_DAVID_MARKER_ICONS],
    pins:(pinRows.results||[]).map(moDavidParsePin),
    people:(peopleRows.results||[]).map(moDavidParsePerson),
    categories:categoryRows.results||[],
    noStockChange:true,noBankChange:true},200,origin);
}
function moDavidArray(raw,label,max,limit){
  assert(Array.isArray(raw)&&raw.length<=max,'Too many '+label);
  const result=raw.map((item,i)=>mo2Text(item,limit,label+' '+(i+1),true));
  assert(new Set(result.map(x=>x.toLowerCase())).size===result.length,'Duplicate '+label);
  return result;
}
function moDavidCoordinates(n,label){
  assert(typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=8192,
    label+' must be on the GTA V map (0–8192)');
  return Math.round(n*100)/100;
}
async function moDavidCategorySave(env,body,origin){
  const editing=body.kind==='pin-edit';
  const actor=name(body.actor),kind=editing?'pin':body.kind;
  assert(kind==='pin'||kind==='file','Choose a map or dossier category');
  const defaultIcon=kind==='pin'?(body.defaultIcon??'pin'):'pin';
  assert(MO_DAVID_MARKER_ICONS.has(defaultIcon),'Choose a registered map icon');
  const label=mo2Text(body.name,45,'Category name',true);
  const slug=label.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
    .replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  assert(slug.length>=2&&slug.length<=42,'Use a category name with at least two letters or numbers');
  let id=kind+'-'+slug;
  await moDavidEnsure(env);
  if(kind==='pin'){
    const saved=(await env.DB.prepare("SELECT id,kind,name,default_icon AS defaultIcon FROM mo_david_categories WHERE kind='pin'").all()).results||[];
    const layers=new Map(Object.entries(MO_DAVID_DEFAULTS).map(([key,value])=>[key,{...value,id:key,kind:'pin'}]));
    for(const row of saved)layers.set(row.id,row);
    const match=[...layers.values()].find(c=>c.name.toLowerCase()===label.toLowerCase());
    if(editing){
      assert(layers.has(body.id),'Unknown map category');
      assert(body.defaultIcon!==undefined,'Choose a default icon');
      assert(!match||match.id===body.id,'This map category already exists',409);
      id=body.id;
      await env.DB.prepare(`INSERT INTO mo_david_categories(id,kind,name,created_by,created_at,default_icon)
        VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,default_icon=excluded.default_icon
        WHERE mo_david_categories.kind='pin'`).bind(id,kind,label,actor,new Date().toISOString(),defaultIcon).run();
      return json({ok:true,updated:true,category:{id,kind,name:label,defaultIcon},noBankChange:true,noStockChange:true},200,origin);
    }
    if(match)return json({ok:true,category:match,alreadyProcessed:true,noBankChange:true,noStockChange:true},200,origin);
    // A renamed layer keeps its original ID. Reusing its old name creates a separate layer.
    for(let n=2;layers.has(id);n++)id='pin-'+slug+'-'+n;
  }
  const inserted=await env.DB.prepare('INSERT OR IGNORE INTO mo_david_categories(id,kind,name,created_by,created_at,default_icon) VALUES(?,?,?,?,?,?)')
    .bind(id,kind,label,actor,new Date().toISOString(),defaultIcon).run();
  const record=await env.DB.prepare('SELECT id,kind,name,default_icon AS defaultIcon FROM mo_david_categories WHERE id=?').bind(id).first();
  return json({ok:true,category:record,alreadyProcessed:!inserted.meta.changes,noBankChange:true,noStockChange:true},200,origin);
}
function moDavidImage(raw){
  assert(typeof raw==='string','Use a valid dossier picture');
  const value=raw.trim();
  if(value.startsWith('data:')){
    assert(value.length<=85000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value),
      'Dossier image is too large; resize it before saving');
    return value;
  }
  assert(value.length<=1800,'Image link is too long');
  let uri;try{uri=new URL(value);}catch{fail('Use a valid https:// picture link');}
  assert(uri.protocol==='https:'&&!uri.username&&!uri.password,'Picture links must use HTTPS');
  return uri.href;
}
function moDavidLink(raw){
  assert(typeof raw==='string'&&raw.length<=1800,'Link is too long');
  let uri;try{uri=new URL(raw);}catch{fail('Use a valid https:// reference link');}
  assert(uri.protocol==='https:'&&!uri.username&&!uri.password,'References must use HTTPS');
  return uri.href;
}
async function moDavidSave(env,body,origin){
  const id=mo2NewId(body.id),author=name(body.actor);
  const revision=body.revision;
  assert(Number.isInteger(revision)&&revision>=0&&revision<=1000000,'Invalid file revision');
  const kind=body.kind;
  assert(kind==='pin'||kind==='person','Choose a map pin or person file');
  const title=mo2Text(body.title,100,kind==='pin'?'Place name':'Person name',true);
  const confidence=body.confidence||'reported';
  assert(MO_DAVID_CONFIDENCE.has(confidence),'Invalid verification status');
  await moDavidEnsure(env);
  const now=new Date().toISOString();
  const old=revision>0?await env.DB.prepare(kind==='pin'?
    'SELECT * FROM mo_david_pins WHERE id=?':'SELECT * FROM mo_david_people WHERE id=?').bind(id).first():null;
  let params,columns,values,updates,table;
  if(kind==='pin'){
    const category=body.category;
    let allowed=MO_DAVID_PIN_CATEGORIES.has(category),defaultIcon='pin';
    if(allowed||(typeof category==='string'&&category.startsWith('pin-'))){
      const found=await env.DB.prepare("SELECT id,default_icon FROM mo_david_categories WHERE id=? AND kind='pin'").bind(category).first();
      allowed=allowed||!!found;defaultIcon=found?.default_icon||MO_DAVID_DEFAULTS[category]?.defaultIcon||'pin';
    }
    assert(allowed,'Unknown city intelligence pin category');
    const x=moDavidCoordinates(body.x,'Map X'),y=moDavidCoordinates(body.y,'Map Y');
    const district=mo2Text(body.district??'',110,'Area name');
    const faction=mo2Text(body.faction??'',110,'Gang or faction');
    const details=mo2Text(body.details??'',3500,'Pin intelligence');
    const sourceInfo=mo2Text(body.sourceInfo??old?.source_info??'',1200,'How you found the information');
    const tags=moDavidArray(body.tags,'search tags',12,45);
    const icon=body.icon??(old?.category===category?old.marker_icon:defaultIcon),color=body.color??old?.marker_color??'#4c9cad';
    assert(typeof icon==='string'&&MO_DAVID_MARKER_ICONS.has(icon),
      'Choose a registered map pin symbol');
    assert(typeof color==='string'&&/^#[0-9a-fA-F]{6}$/.test(color),
      'Choose a valid six-digit hex pin colour');
    table='mo_david_pins';
    columns='title,category,pos_x,pos_y,district,faction,details,source_info,tags_json,confidence,marker_icon,marker_color';
    params=[title,category,x,y,district,faction,details,sourceInfo,JSON.stringify(tags),confidence,icon,color.toLowerCase()];
  }else{
    const alias=mo2Text(body.alias??'',110,'Alias');
    const faction=mo2Text(body.faction??'',110,'Association');
    const description=mo2Text(body.description??'',3200,'Person description');
    const details=mo2Text(body.details??'',4000,'Person notes');
    const lastSeen=mo2Text(body.lastSeen??'',150,'Last known RP area');
    const linkedPins=moDavidArray(body.linkedPins,'linked map pins',25,32);
    for(const pinId of linkedPins)mo2NewId(pinId);
    const entityType=body.entityType??old?.entity_type??'person';
    assert(MO_DAVID_ENTITY_TYPES.has(entityType),'Select a person, gang or group');
    const categories=moDavidArray(body.categories??JSON.parse(old?.categories_json||'[]'),
      'dossier categories',8,54);
    for(const category of categories){
      const found=await env.DB.prepare("SELECT id FROM mo_david_categories WHERE id=? AND kind='file'").bind(category).first();
      assert(!!found,'Unknown dossier category: '+category);
    }
    const linkedRecords=moDavidArray(body.linkedRecords??JSON.parse(old?.linked_records_json||'[]'),
      'related people and groups',30,32);
    for(const ref of linkedRecords){mo2NewId(ref);assert(ref!==id,'Cannot link a dossier to itself');}
    const photos=moDavidArray(body.photos??JSON.parse(old?.photos_json||'[]'),'dossier images',4,85000).map(moDavidImage);
    assert(photos.join('').length<=250000,'Too many pictures; use image links or smaller uploads');
    const references=moDavidArray(body.references??JSON.parse(old?.references_json||'[]'),
      'reference links',10,1800).map(moDavidLink);
    table='mo_david_people';
    columns='title,alias,faction,description,details,last_seen,linked_pins_json,confidence,entity_type,categories_json,linked_records_json,photos_json,references_json';
    params=[title,alias,faction,description,details,lastSeen,JSON.stringify(linkedPins),confidence,
      entityType,JSON.stringify(categories),JSON.stringify(linkedRecords),JSON.stringify(photos),JSON.stringify(references)];
  }
  if(revision===0){
    try{
      const names=columns.split(',');
      await env.DB.prepare("INSERT INTO "+table+" (id,"+columns+
        ",created_by,updated_by,revision,created_at,updated_at) VALUES ("+
        ['?',...names.map(()=>'?'),'?','?',1,'?','?'].join(',')+")")
        .bind(id,...params,author,author,now,now).run();
    }catch(error){
      if(/UNIQUE constraint|PRIMARY KEY constraint/i.test(String(error)))
        fail('A record with that reference already exists. Reload David’s files.',409);
      throw error;
    }
  }else{
    const names=columns.split(',');
    const sql="UPDATE "+table+" SET "+names.map(col=>col+'=?').join(',')+
      ",updated_by=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?";
    const result=await env.DB.prepare(sql).bind(...params,author,now,id,revision).run();
    assert(result.meta?.changes===1,'This record was edited or removed by someone else. Refresh David’s files.',409);
  }
  const row=await env.DB.prepare("SELECT * FROM "+table+" WHERE id=?").bind(id).first();
  return json({ok:true,saved:true,record:kind==='pin'?moDavidParsePin(row):moDavidParsePerson(row),
    noBankChange:true,noStockChange:true},200,origin);
}
async function moDavidDelete(env,body,origin){
  const id=mo2NewId(body.id),author=name(body.actor);
  const kind=body.kind;
  assert(kind==='pin'||kind==='person','Choose a map pin or person file');
  assert(Number.isInteger(body.revision)&&body.revision>=1,'Invalid file revision');
  await moDavidEnsure(env);
  const table=kind==='pin'?'mo_david_pins':'mo_david_people';
  const outcome=await env.DB.prepare("DELETE FROM "+table+" WHERE id=? AND revision=?")
    .bind(id,body.revision).run();
  assert(outcome.meta?.changes===1,'This record was edited or removed by someone else. Refresh David’s files.',409);
  return json({ok:true,deleted:true,id,kind,deletedBy:author,noBankChange:true,noStockChange:true},200,origin);
}



/* IRONCLOUD / DELIRIUM — separate fictional RP currency, not USD.
 * Shared treasury is SUM(events.delta). Member wallet numbers are directory
 * entries, never bank API credentials. Coke requests become liabilities until
 * Rick / a family character explicitly marks the payout as sent.
 */
// Each holding is a signed share of the family D ledger. Older, unlabelled D
// stays unassigned until someone records its actual holder.
const holderSQL="SELECT COALESCE(SUM(delta),0) FROM mo_d_lines WHERE member_key=?";
const freeSQL="(SELECT COALESCE(SUM(delta),0) FROM mo_iron_events)-(SELECT COALESCE(SUM(delta),0) FROM mo_d_lines)";
function dLine(env,id,holder,delta,condition='1',args=[]){
 return env.DB.prepare('INSERT INTO mo_d_lines(ref,member_key,member,delta) SELECT ?,?,?,? WHERE '+condition)
  .bind(id,moNameKey(holder),holder,delta,...args);
}
async function dName(env,raw){return moAliasDisplay(name(raw),await moMemberAliasMap(env));}
async function dHolders(env){
 const rows=await env.DB.prepare('SELECT member,SUM(delta) AS amount FROM mo_d_lines GROUP BY member_key HAVING SUM(delta)<>0 ORDER BY amount DESC').all();
 const unassigned=(await env.DB.prepare('SELECT '+freeSQL+' AS remainder').first()).remainder;
 return {holders:rows.results||[],unassigned};
}
async function holderMove(env,b,origin){
 await moIronEnsure(env);
 const id=mo2NewId(b.id),actor=name(b.actor),run=b.action==='reimburse';
 const from=b.from?await dName(env,b.from):'';
 const amount=run?6000:moIronUnits(b.amount);
 let to,source='handover:'+id;
 if(run){
  assert(from,'Select the holder who paid the runner.');
  const claim=await env.DB.prepare("SELECT details_json FROM mo_events WHERE id=? AND action='container'").bind(mo2NewId(b.runId)).first();
  assert(claim,'Container report not found.',404);
  to=await dName(env,JSON.parse(claim.details_json).payee);
  source='container:'+mo2NewId(b.runId);
 }else to=await dName(env,b.to);
 assert(moNameKey(from)!==moNameKey(to),'Select two different people.');
 const eligible=from?'('+holderSQL+')>=?':'('+freeSQL+')>=?';
 const now=new Date().toISOString(),title=run?'Container reimbursement':'D handover';
 const steps=[env.DB.prepare(`INSERT INTO mo_iron_events(id,source_id,kind,delta,person,title,actor,notes,created_at)
  SELECT ?,?,?,?,?,?,?,?,? WHERE ${eligible}`).bind(id,source,b.action,run?-amount:0,to,title,actor,
  (from||'Unassigned')+' → '+to+' · '+amount+' D',now,...(from?[moNameKey(from)]:[]),amount)];
 const guard='EXISTS(SELECT 1 FROM mo_iron_events WHERE id=? AND source_id=?)';
 if(from)steps.push(dLine(env,id,from,-amount,guard,[id,source]));
 if(!run)steps.push(dLine(env,id,to,amount,guard,[id,source]));
 const duplicate=async()=>env.DB.prepare('SELECT id FROM mo_iron_events WHERE source_id=?').bind(source).first();
 if(await duplicate())return json({ok:true,alreadyProcessed:true},200,origin);
 let result;
 try{result=await env.DB.batch(steps);}catch(error){
  if(await duplicate())return json({ok:true,alreadyProcessed:true},200,origin);
  throw error;
 }
 if(!result[0].meta.changes){
  const old=await env.DB.prepare('SELECT id FROM mo_iron_events WHERE source_id=?').bind(source).first();
  if(old)return json({ok:true,alreadyProcessed:true},200,origin);
  fail('That holder does not have enough D. Refresh the balances.',409);
 }
 const sent=await postDiscord(env,baseEmbed(title,0xbb98ed,[F('From',md(from||'Unassigned')),F('Received by',md(to)),F('Amount',amount+' D'),F('Signed by',md(actor)),F('Reference',run?b.runId:id)]));
 return json({ok:true,discordPosted:sent},200,origin);
}
const WEEK_MS=604800000;
function weekStart(t=Date.now()){
 const d=new Date(t);d.setUTCHours(0,0,0,0);return +d-((d.getUTCDay()+6)%7)*86400000;
}
const duesZones=['America/New_York','America/Chicago','America/Denver','America/Los_Angeles','America/Phoenix','America/Anchorage','Pacific/Honolulu','America/Puerto_Rico','Europe/London','UTC'];
const duesClocks=new Map();
function duesLocal(ms,zone){
 if(!duesClocks.has(zone))duesClocks.set(zone,new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
 const p=Object.fromEntries(duesClocks.get(zone).formatToParts(ms).map(x=>[x.type,x.value]));
 return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);
}
// Compare the offsets on either side of a clock change. Use the earlier occurrence
// in autumn and advance by the missing hour in spring.
function duesInstant(wall,zone){
 if(!zone||zone==='UTC')return wall;
 const choices=[wall-86400000,wall+86400000].map(t=>wall+t-duesLocal(t,zone)).sort((a,b)=>a-b);
 return choices.find(t=>duesLocal(t,zone)===wall)??choices[1];
}
const dueStamp=t=>'<t:'+Math.floor(t/1000)+':F>';
const duesDay=t=>new Date(t).toISOString().slice(0,10);
async function weeklyBook(env,office=false,all=false){
 const rows=(await env.DB.prepare("SELECT details_json FROM mo_events WHERE action IN ('weekly_plan','weekly_paid','weekly_skip','weekly_restore') ORDER BY rowid").all()).results||[];
 const plans=[],settled=new Map(),due=[],upcoming=[],now=Date.now(),week=weekStart(now);
 for(const r of rows){
  const d=JSON.parse(r.details_json);
  if(d.action==='weekly_plan')plans.push(d);else settled.set(d.relatedId,d);
 }
 const latest=plans.at(-1);
 let end=Infinity,nextAt=null,lastAt=null;
 for(let i=plans.length-1;i>=0;i--){
  const plan=plans[i];
  if(plan.members.length)for(let w=plan.start;;w+=WEEK_MS){
   const at=duesInstant(w,plan.zone);
   if(at>=end)break;
   const future=at>now;
   if(future)nextAt=at;
   else lastAt=Math.max(lastAt??0,at);
   for(const [index,member] of plan.members.entries()){
    const key=plan.id+'/'+w+'/'+index,entry=settled.get(key);
    const paidBy=entry?.action==='weekly_paid'?entry.actor:'';
    const skippedBy=entry?.action==='weekly_skip'?entry.actor:'';
    (future?upcoming:due).push({key,member,week:duesDay(w),at,amount:plan.amountCents,paidBy,skippedBy,
     skipReason:skippedBy?entry.notes:'',last:entry?.id||''});
   }
   if(future)break;
  }
  end=Math.min(end,plan.replaceFrom??plan.start);
 }
 due.sort((a,b)=>a.at-b.at);
 const current=all?due:due.filter(x=>x.at===lastAt||(!x.paidBy&&(!x.skippedBy||office)));
 return {week,plan:latest||null,due:current,upcoming,nextAt,lastAt,zones:duesZones};
}
function duesRoster(embed,heading,names){
 // Wrap at whole names, respecting both the field and total message limits.
 let space=5600-embed.title.length-embed.description.length-embed.fields.reduce((n,f)=>n+f.name.length+f.value.length,0);
 let group;
 for(let i=0;i<names.length;i++){
  const label=md(names[i]);
  if(space<label.length+120){embed.fields.push(F('More members',(names.length-i)+' more · full list in Tiff’s office'));break;}
  if(!group||group.value.length+label.length+3>1024){
   group=F(heading,label);embed.fields.push(group);space-=heading.length;
  }else group.value+=' • '+label;
  space-=label.length+3;
 }
 return embed;
}
function duesTotals(rows){
 const total=list=>mo2Money(list.reduce((s,x)=>s+x.amount,0));
 return [['Paid',rows.filter(x=>x.paidBy)],['Skipped',rows.filter(x=>x.skippedBy)],['Outstanding',rows.filter(x=>!x.paidBy&&!x.skippedBy)]]
  .map(([label,list])=>label+' · '+list.length+' · '+total(list)).join('\n');
}
async function weeklyWrite(env,b,origin){
 const book=await weeklyBook(env,true,true);
 const d={id:mo2NewId(b.id),actor:name(b.actor||'Tiff'),kind:'stock',action:b.action,status:'na',amountCents:0};
 const duplicate=await mo2Existing(env,d.id);if(duplicate)return mo2Duplicate(duplicate,d.id,origin);
 let summary,check,embed;
 const signed=[F('Signed by',md(d.actor),true),F('Reference',d.id,true)];
 const latestGuard="COALESCE((SELECT id FROM mo_events WHERE action='weekly_plan' ORDER BY rowid DESC LIMIT 1),'')=?";
 if(b.action==='weekly_plan'){
  const map=await moMemberAliasMap(env);
  assert(Array.isArray(b.members)&&b.members.length<=100,'Enter up to 100 members');
  d.members=b.members.map(x=>moAliasDisplay(name(x),map));
  assert(new Set(d.members.map(moNameKey)).size===d.members.length,'Remove duplicate members or aliases.');
  d.amountCents=mo2Cents(b.amount);
  assert((d.members.length&&d.amountCents>0)||(!d.members.length&&!d.amountCents),'Set an amount and names, or use zero and no names to pause.');
  if(b.zone!==undefined){
   assert(duesZones.includes(b.zone),'Select a supported time zone.');
   d.zone=b.zone;d.replaceFrom=Date.now()+1;
   d.start=d.replaceFrom;
   if(d.members.length){
    const local=b.date+'T'+b.time;
    assert(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local),'Select a date and time.');
    d.start=Date.parse(local+':00Z');
    assert(Number.isFinite(d.start)&&new Date(d.start).toISOString().slice(0,16)===local,'Invalid date or time.');
    const first=duesInstant(d.start,d.zone);
    assert(duesLocal(first,d.zone)===d.start,'This time does not exist on the selected day. Choose another time.');
    assert(first>=d.replaceFrom,'Choose a first deadline in the future.');
   }
  }else{
   assert(!book.plan?.zone,'Refresh the office to set a time zone.',409);
   d.start=book.week+(book.plan?WEEK_MS:0);
  }
  assert(b.previous===(book.plan?.id||''),'Refresh the office before changing dues.',409);
  check={guard:latestGuard,args:[b.previous]};
  const first=duesInstant(d.start,d.zone);
  summary=d.members.length?mo2Money(d.amountCents)+' per member from '+duesDay(d.start)+' · '+d.members.length+' members':'Weekly cash dues paused';
  embed=baseEmbed(d.members.length?'WEEKLY CASH DUES • SCHEDULE SET':'WEEKLY CASH DUES • PAUSED',0x9460b3,[
   ...signed,F('Joint cash','No change · only confirmed payments credit the bank'),
   ...(d.members.length?[F('First deadline',dueStamp(first)),F('Repeats every week',new Date(d.start).toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'})+' · '+new Date(d.start).toISOString().slice(11,16)+' · '+(d.zone||'UTC')),
    F('Expected per cycle',d.members.length+' × '+money(d.amountCents)+' = '+money(d.members.length*d.amountCents))]:[])
  ],'Previous unpaid dues remain outstanding.');
  duesRoster(embed,'Members',d.members);
 }else{
  const paid=b.action==='weekly_paid',restore=b.action==='weekly_restore';
  const rows=paid?book.due:[...book.due,...book.upcoming];
  const invoice=rows.find(x=>x.key===b.key&&!x.paidBy&&Boolean(x.skippedBy)===restore);
  assert(invoice&&b.confirmed===true,'This due has changed. Refresh the office.',409);
  Object.assign(d,{relatedId:b.key,person:invoice.member,week:invoice.week,dueAt:invoice.at,duesCents:invoice.amount});
  if(paid)Object.assign(d,{kind:'bank',amountCents:invoice.amount,bankDelta:invoice.amount,status:'paid'});
  if(!paid&&!restore)d.notes=mo2Text(b.reason,180,'Skip reason',true);
  const verb=paid?'PAID':restore?'SKIP UNDONE':'SKIPPED';
  summary=invoice.member+' · '+invoice.week+' · '+verb+' · '+money(invoice.amount);
  check={guard:latestGuard+" AND COALESCE((SELECT id FROM mo_events WHERE action IN ('weekly_paid','weekly_skip','weekly_restore') AND related_id=? ORDER BY rowid DESC LIMIT 1),'')=?",args:[book.plan.id,b.key,invoice.last]};
  const cycle=rows.filter(x=>x.at===invoice.at).map(x=>x===invoice?{...x,paidBy:paid?d.actor:'',skippedBy:!paid&&!restore?d.actor:''}:x);
  embed=baseEmbed('WEEKLY CASH DUES • '+verb,paid?0xd4af37:0x9460b3,[
   F('Member',md(d.person),true),F('Cash due',money(invoice.amount),true),F('Deadline',dueStamp(invoice.at)),
   F('Joint cash',paid?mo2Signed(d.bankDelta):'No change'),...(d.notes?[F('Reason',md(d.notes))]:[]),
   F('This cycle',duesTotals(cycle)),...(book.nextAt?[F('Next scheduled deadline',dueStamp(book.nextAt===invoice.at?duesInstant(Number(invoice.key.split('/')[1])+WEEK_MS,book.plan.zone):book.nextAt))]:[]),...signed
  ],paid?'Cash received and credited.':restore?'This member owes the amount again.':'One date only. Future weeks are unchanged.');
  duesRoster(embed,'Still to pay',cycle.filter(x=>!x.paidBy&&!x.skippedBy).map(x=>x.member));
 }
 d.reason=summary;check.message='Dues changed. Reopen the office to review the ledger.';
 return mo2Mutation(env,()=>mo2Commit(env,d,[],embed,origin,check));
}
async function weeklyDispatch(env){
 if(!env.DB||!env.DISCORD_WEBHOOK_URL)return;
 const row=await env.DB.prepare("SELECT details_json FROM mo_events WHERE action='weekly_plan' ORDER BY rowid DESC LIMIT 1").first();
 if(!row)return;
 const plan=JSON.parse(row.details_json);
 if(!plan.zone||!plan.members.length)return;
 const now=Date.now();
 let wall=plan.start+Math.floor((duesLocal(now,plan.zone)-plan.start)/WEEK_MS)*WEEK_MS;
 if(duesInstant(wall,plan.zone)>now)wall-=WEEK_MS;
 if(wall<plan.start)return;
 const at=duesInstant(wall,plan.zone);
 await env.DB.prepare('CREATE TABLE IF NOT EXISTS mo_dues_notices(deadline INTEGER PRIMARY KEY,claimed INTEGER)').run();
 const claimed=await env.DB.prepare('INSERT OR IGNORE INTO mo_dues_notices(deadline,claimed) VALUES(?,?)').bind(at,now).run();
 if(!claimed.meta.changes)return;
 let sent=false;
 try{
  const book=await weeklyBook(env);
  if(book.plan?.id!==plan.id)return;
  const cycle=book.due.filter(x=>x.at===at),late=book.due.filter(x=>x.at<at&&!x.paidBy&&!x.skippedBy);
  const unpaid=cycle.filter(x=>!x.paidBy&&!x.skippedBy);
  const embed=baseEmbed('WEEKLY CASH DUES • '+(unpaid.length?'DUE NOW':'SETTLED'),unpaid.length?0xe24a4a:0xd4af37,[
   F('Deadline',dueStamp(at)),F('Per member',money(plan.amountCents),true),F('Schedule set by',md(plan.actor),true),
   F('This cycle',duesTotals(cycle)),F('Older unpaid dues',late.length+' · '+money(late.reduce((n,x)=>n+x.amount,0))),
   F('Next deadline',dueStamp(book.nextAt)),F('Schedule reference',plan.id)
  ],'Confirm cash in Tiff’s Operation Room. No automatic bank credit.');
  duesRoster(embed,'Outstanding',unpaid.map(x=>x.member));
  duesRoster(embed,'Paid',cycle.filter(x=>x.paidBy).map(x=>x.member));
  duesRoster(embed,'Skipped',cycle.filter(x=>x.skippedBy).map(x=>x.member+' — '+x.skipReason));
  sent=await postDiscord(env,embed);
 }finally{
  if(!sent)await env.DB.prepare('DELETE FROM mo_dues_notices WHERE deadline=? AND claimed=?').bind(at,now).run();
 }
}
// Wall-clock milliseconds represent London calendar fields, independent of GMT/BST.
const housingClock=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function housingNow(){
 const p=Object.fromEntries(housingClock.formatToParts(Date.now()).map(x=>[x.type,x.value]));
 return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);
}
async function ensureHousing(env){
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS mo_weekly_housing(
 id TEXT PRIMARY KEY, label_key TEXT UNIQUE, settings TEXT NOT NULL, state TEXT NOT NULL,
 revision INTEGER NOT NULL, next_wall INTEGER NOT NULL, last_week INTEGER, updated_by TEXT NOT NULL)`).run();
}
function housingRow(row){
 return {...JSON.parse(row.settings),id:row.id,state:row.state,revision:row.revision,
  next:row.next_wall,lastWeek:row.last_week,by:row.updated_by};
}
async function housingPlans(env,office=false){
 await ensureHousing(env);
 const result=await env.DB.prepare("SELECT * FROM mo_weekly_housing WHERE state "+(office?"IN ('active','paused')":"='active'")+" ORDER BY next_wall,id").all();
 return (result.results||[]).map(housingRow);
}
function housingNext(config,now,last){
 const first=Math.max(now+60000,config.start?Date.parse(config.start+'T00:00:00Z'):0);
 const [hour,min]=config.time.split(':').map(Number);
 const monday=weekStart(first);
 let at=monday+config.day*86400000+(hour*60+min)*60000;
 if(at<first)at+=WEEK_MS;
 if(last!=null&&weekStart(at)<=last)at=last+WEEK_MS+config.day*86400000+(hour*60+min)*60000;
 return at;
}
async function housingAdmin(env,b,origin){
 await ensureHousing(env);
 const id=mo2NewId(b.id),actor=name(b.actor||'Tiff'),now=housingNow();
 const row=await env.DB.prepare('SELECT * FROM mo_weekly_housing WHERE id=?').bind(id).first();
 assert((row?.revision||0)===b.revision,'That schedule changed. Reopen the office.',409);
 const mode=b.mode;
 assert(['save','pause','resume','cancel'].includes(mode)&&(!row?mode==='save':row.state!=='cancelled'),'Invalid schedule change.');
 if(mode==='pause')assert(row.state==='active','Already paused.');
 if(mode==='resume')assert(row.state==='paused','Already active.');
 if(mode==='save'&&row?.state==='active')assert(row.next_wall>now,'A deduction is due. Wait for the scheduled check or pause it first.',409);
 const config=mode==='save'?{
  property:mo2Text(b.property,70,'Property',true),reason:mo2Text(b.reason,100,'Expense',true),
  amountCents:mo2Cents(b.amount,'Weekly cost'),day:b.day,time:b.time,start:b.start||''
 }:JSON.parse(row.settings);
 assert(config.amountCents>0&&Number.isInteger(config.day)&&config.day>=0&&config.day<7,'Enter a weekly cost and day.');
 assert(typeof config.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(config.time),'Choose a valid UK time.');
 if(config.start){
  const timestamp=Date.parse(config.start+'T00:00:00Z');
  assert(/^\d{4}-\d{2}-\d{2}$/.test(config.start)&&Number.isFinite(timestamp)&&new Date(timestamp).toISOString().slice(0,10)===config.start,'Choose a valid start date.');
 }
 const state=mode==='cancel'?'cancelled':mode==='pause'||(mode==='save'&&row?.state==='paused')?'paused':'active';
 const key=state==='cancelled'?null:JSON.stringify([moNameKey(config.property),moNameKey(config.reason)]);
 const next=housingNext(config,now,row?.last_week);
 const args=[key,JSON.stringify(config),state,next,actor,id];
 const query=row?env.DB.prepare('UPDATE mo_weekly_housing SET label_key=?,settings=?,state=?,next_wall=?,updated_by=?,revision=revision+1 WHERE id=? AND revision=?').bind(...args,row.revision):
  env.DB.prepare('INSERT INTO mo_weekly_housing(label_key,settings,state,next_wall,updated_by,id,revision) VALUES(?,?,?,?,?,?,1)').bind(...args);
 let result;
 try{result=await query.run();}catch(e){
  if(/unique constraint/i.test(String(e)))fail('That property and expense already have a schedule. Edit it instead.',409);
  throw e;
 }
 assert(result.meta.changes===1,'The schedule changed. Refresh before editing.',409);
 return json({ok:true,scheduleSaved:true,state,next},200,origin);
}
async function billHousing(env){
 if(!env.DB)return;
 await ensureHousing(env);
 const now=housingNow();
 const due=await env.DB.prepare("SELECT * FROM mo_weekly_housing WHERE state='active' AND next_wall<=? ORDER BY next_wall LIMIT 10").bind(now).all();
 // Process one missed instalment per schedule per tick. Each transaction advances
 // the cursor and posts its ledger entry together, even when Discord is down.
 for(const row of due.results||[]){
  const plan=housingRow(row),when=new Date(plan.next).toISOString(),week=weekStart(plan.next);
  const ref='MO-'+when.slice(0,10).replaceAll('-','')+'-'+Array.from(crypto.getRandomValues(new Uint8Array(6)),v=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[v%32]).join('');
  const d={id:ref,kind:'bank',action:'housing',actor:'Housing scheduler',person:plan.by,property:plan.property,
   reason:plan.reason,amountCents:plan.amountCents,bankDelta:-plan.amountCents,status:'paid',scheduleId:plan.id,
   scheduledFor:when.slice(0,16).replace('T',' ')+' UK',notes:'Weekly deduction · scheduled by '+plan.by};
  const guard="id=? AND state='active' AND revision=? AND next_wall=? AND (last_week IS NULL OR last_week<?)";
  const match=[plan.id,plan.revision,plan.next,week];
  const insert=env.DB.prepare(MO2_EVENT_INSERT.replace('VALUES(?,?,?,?,?,?,?,?,?,?,?)','SELECT ?,?,?,?,?,?,?,?,?,?,? FROM mo_weekly_housing WHERE '+guard))
    .bind(ref,'bank','',d.actor,'housing',0,d.amountCents,d.bankDelta,'paid',null,JSON.stringify(d),...match);
  const advance=env.DB.prepare('UPDATE mo_weekly_housing SET last_week=?, next_wall=?,revision=revision+1 WHERE '+guard)
    .bind(week,plan.next+WEEK_MS,...match);
  const result=await env.DB.batch([insert,advance]);
  if(!result[0].meta.changes)continue;
  await mo2InvalidateStateCache(env,{ok:true});
  const sent=await postDiscord(env,mo2Receipt('WEEKLY HOUSING • '+md(d.property),d,mo2Signed(d.bankDelta),'',md(d.reason)+' · '+d.scheduledFor));
  await env.DB.prepare('UPDATE mo_events SET discord_status=? WHERE id=?').bind(sent?'posted':'failed',ref).run();
 }
}

async function fieldAlertsRead(env,origin){
 const weekly=await weeklyBook(env);
 await moIronEnsure(env);
 const pending=await env.DB.prepare(`SELECT json_extract(e.details_json,'$.payee') AS payee
 FROM mo_events e WHERE e.action='container' AND NOT EXISTS
 (SELECT 1 FROM mo_iron_events i WHERE i.source_id='container:'||e.id)`).all();
 return json({ok:true,housing:await housingPlans(env),weekly,records:pending.results||[]},200,origin);
}
async function fieldRead(env,origin){
 await moIronEnsure(env);
 const records=(await env.DB.prepare(`SELECT e.details_json,e.payment_status,e.created_at,i.actor AS signed,i.notes AS reimbursement
 FROM mo_events e LEFT JOIN mo_iron_events i ON i.source_id='container:'||e.id
 WHERE e.action IN ('handoff','container','housing') ORDER BY e.rowid DESC`).all()).results||[];
 const weekly=await weeklyBook(env);
 return json({ok:true,runCash:true,housing:await housingPlans(env),weekly,...await dHolders(env),records:records.map(r=>({...JSON.parse(r.details_json),status:r.payment_status,created:r.created_at,reimbursement:r.reimbursement,signed:r.signed}))},200,origin);
}
async function fieldWrite(env,b,origin){
 if(['handover','reimburse'].includes(b.action))return holderMove(env,b,origin);
 const d={id:mo2NewId(b.id),actor:name(b.actor),action:b.action,notes:mo2Text(b.notes,300,'Notes'),amountCents:mo2Cents(b.amount)};
 let title,summary;
 if(b.action==='housing'){
  assert(d.amountCents>0,'Enter the housing expense.');
  Object.assign(d,{kind:'bank',status:'paid',bankDelta:-d.amountCents,person:name(b.person),property:mo2Text(b.property,70,'Property',true),reason:mo2Text(b.reason,150,'Expense',true)});
  title='Housing expense';summary=d.property+' · '+d.person+' · '+d.reason;
 }else{
  assert(['handoff','container'].includes(b.action),'Unknown report.');
  Object.assign(d,{kind:'production',product:b.action,payee:name(b.person),status:d.amountCents?'unpaid':'na',bankDelta:0,spentD:b.action==='container'?6000:0});
  assert(Array.isArray(b.items)&&b.items.length<=20,'Up to 20 item lines.');
  d.loot=b.items.map(x=>({item:mo2Text(x.item,60,'Item',true),holder:name(x.holder),quantity:integer(x.quantity,'Quantity'),gun:x.gun===true}));
  d.quantity=d.loot.reduce((sum,x)=>sum+x.quantity,0);
  d.guns=d.loot.reduce((sum,x)=>sum+(x.gun?x.quantity:0),0);
  d.collectedCents=mo2Cents(b.collected??0,'Total cash collected');
  d.runCashCents=Math.round(d.collectedCents/5);
  title=d.spentD?'Container run':'Gang hand-off';
  summary=d.payee+' · '+d.guns+' guns'+(d.spentD?' · 6,000 D reimbursement pending':'')+'\n'+d.loot.map(x=>x.quantity+' × '+x.item+' → '+x.holder).join('\n');
 }
 const embed=mo2Receipt(title,d,d.bankDelta?mo2Signed(d.bankDelta):mo2Signed(d.runCashCents)+' · 20% of '+money(d.collectedCents),'',md(summary));
 if(d.payee){
  embed.fields=embed.fields.filter(f=>f.name!=='PAYMENT STATUS');
  embed.fields.push(F('Runner fee',d.amountCents?money(d.amountCents)+' owed to '+md(d.payee)+' · unpaid':'None'),
    F('Outside joint cash',money(d.collectedCents-d.runCashCents)));
 }
 return mo2Commit(env,d,[],embed,origin);
}

const MO_IRON_EVENTS=`CREATE TABLE IF NOT EXISTS mo_iron_events (
 id TEXT PRIMARY KEY,source_id TEXT NOT NULL UNIQUE,kind TEXT NOT NULL,
 delta INTEGER NOT NULL,person TEXT NOT NULL DEFAULT '',
 title TEXT NOT NULL,actor TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL)`;
const MO_IRON_WALLETS=`CREATE TABLE IF NOT EXISTS mo_iron_wallets (
 name_key TEXT PRIMARY KEY,member TEXT NOT NULL,wallet_number TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1,updated_by TEXT NOT NULL,
 updated_at TEXT NOT NULL)`;
const MO_IRON_CLAIMS=`CREATE TABLE IF NOT EXISTS mo_iron_claims (
 run_id TEXT PRIMARY KEY,person TEXT NOT NULL,amount INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending',claimed_by TEXT NOT NULL,
 claimed_at TEXT NOT NULL,paid_by TEXT NOT NULL DEFAULT '',
 paid_at TEXT NOT NULL DEFAULT '')`;
async function moIronEnsure(env){
 await env.DB.prepare('CREATE TABLE IF NOT EXISTS mo_d_lines(ref TEXT,member_key TEXT,member TEXT,delta INTEGER NOT NULL,PRIMARY KEY(ref,member_key))').run();
 await env.DB.prepare(MO_IRON_EVENTS).run();
 await env.DB.prepare(MO_IRON_WALLETS).run();
 await env.DB.prepare(MO_IRON_CLAIMS).run();
}
function moIronUnits(raw,label='Delirium amount',allowZero=false){
 assert(typeof raw==='number'&&Number.isSafeInteger(raw)&&raw>=(allowZero?0:1)&&raw<=100000000,
   label+' must be whole Delirium between '+(allowZero?0:1)+' and 100,000,000');
 return raw;
}
async function moIronBalance(env){
 const row=await env.DB.prepare('SELECT COALESCE(SUM(delta),0) AS balance FROM mo_iron_events').first();
 return Number(row?.balance)||0;
}
async function moIronList(env,origin){
 await moIronEnsure(env);
 const [events,wallets,claims,collection]=await Promise.all([
  env.DB.prepare('SELECT e.*,(SELECT member FROM mo_d_lines WHERE ref=e.id AND delta<>0 LIMIT 1) AS holder FROM mo_iron_events e ORDER BY created_at DESC,id DESC LIMIT 200').all(),
  env.DB.prepare('SELECT * FROM mo_iron_wallets ORDER BY member COLLATE NOCASE LIMIT 200').all(),
  env.DB.prepare('SELECT * FROM mo_iron_claims ORDER BY claimed_at DESC,run_id DESC LIMIT 250').all(),
  env.DB.prepare('SELECT * FROM mo_d_collections ORDER BY collected_at DESC,id DESC LIMIT 1').all()
 ]);
 const history=(events.results||[]).map(e=>({
  id:e.id,sourceId:e.source_id,holder:e.holder||'',kind:e.kind,delta:Number(e.delta),
  title:e.title,person:e.person,actor:e.actor,notes:e.notes,createdAt:e.created_at
 }));
 const members=(wallets.results||[]).map(w=>({
  member:w.member,walletNumber:w.wallet_number,revision:Number(w.revision),
  updatedBy:w.updated_by,updatedAt:w.updated_at
 }));
 const payouts=(claims.results||[]).map(c=>({
  runId:c.run_id,person:c.person,amount:Number(c.amount),status:c.status,
  claimedBy:c.claimed_by,claimedAt:c.claimed_at,paidBy:c.paid_by,paidAt:c.paid_at
 }));
 return json({ok:true,...await dHolders(env),exactDelirium:true,balance:history.length?await moIronBalance(env):0,
  wallets:members,events:history,claims:payouts,lastCollection:collection.results?.[0]||null,
  noUsdChange:true,noStockChange:true},200,origin);
}
async function moIronWalletSave(env,body,origin){
 const member=mo2Text(body.member,70,'RP member name',true),
  walletNumber=mo2Text(body.walletNumber,110,'In-game wallet number',true),
  who=name(body.actor),key=member.trim().toLowerCase(),revision=body.revision??0;
 assert(Number.isInteger(revision)&&revision>=0,'Invalid wallet revision');
 assert(/^[A-Za-z0-9._:/-]{3,110}$/.test(walletNumber),
  'Wallet number must use 3–110 letters, numbers, dots, dashes, slashes or colons. Never share private keys.');
 await moIronEnsure(env);
 const now=new Date().toISOString();
 if(revision===0){
  try{await env.DB.prepare('INSERT INTO mo_iron_wallets(name_key,member,wallet_number,revision,updated_by,updated_at) VALUES(?,?,?,1,?,?)')
   .bind(key,member,walletNumber,who,now).run();}
  catch(e){
   if(/UNIQUE constraint|PRIMARY KEY/i.test(String(e)))fail('Wallet entry exists. Refresh and edit the existing record.',409);
   throw e;
  }
 }else{
  const r=await env.DB.prepare('UPDATE mo_iron_wallets SET member=?,wallet_number=?,revision=revision+1,updated_by=?,updated_at=? WHERE name_key=? AND revision=?')
    .bind(member,walletNumber,who,now,key,revision).run();
  assert(r.meta?.changes===1,'Wallet entry changed. Refresh before saving.',409);
 }
 const record=await env.DB.prepare('SELECT * FROM mo_iron_wallets WHERE name_key=?').bind(key).first();
 return json({ok:true,wallet:{member:record.member,walletNumber:record.wallet_number,
  revision:record.revision,updatedBy:record.updated_by,updatedAt:record.updated_at},
  noUsdChange:true},200,origin);
}
async function moIronMovement(env,body,origin){
 const id=mo2NewId(body.id),who=name(body.actor),kind=body.kind,
  title=mo2Text(body.title,100,'Checkout item / adjustment reason',true),
  notes=mo2Text(body.notes??'',400,'Transaction notes'),
  person=mo2Text(body.person??'',70,'Recipient or merchant');
 if(kind==='correct'){
  const target=moIronUnits(body.target,'Corrected balance',true);
  const expected=body.expected;
  assert(Number.isSafeInteger(expected),'Refresh the current balance.');
  await moIronEnsure(env);
  const delta=target-expected;
  assert(Number.isSafeInteger(delta)&&delta!==0,'The balance already matches.');
  const success=async duplicate=>json({ok:true,recorded:true,alreadyProcessed:duplicate,balance:await moIronBalance(env),delta,noUsdChange:true,noStockChange:true},200,origin);
  const result=await env.DB.prepare(`INSERT OR IGNORE INTO mo_iron_events
    (id,source_id,kind,delta,person,title,actor,notes,created_at)
    SELECT ?,?,'correction',?,'',?,?,?,?
    WHERE ?>=(SELECT COALESCE(SUM(delta),0) FROM mo_d_lines) AND (SELECT COALESCE(SUM(delta),0) FROM mo_iron_events)=?`)
    .bind(id,'manual:'+id,delta,title,who,expected+' D → '+target+' D',new Date().toISOString(),target,expected).run();
  if(result.meta.changes===1)return success(false);
  const prior=await env.DB.prepare('SELECT kind,delta,actor,notes FROM mo_iron_events WHERE id=?').bind(id).first();
  if(prior?.kind==='correction'&&prior.delta===delta&&prior.actor===who&&prior.notes===expected+' D → '+target+' D')return success(true);
  fail('Delirium changed. Refresh the balance and review the correction again.',409);
 }
 assert(['checkout','deposit','adjustment'].includes(kind),'Choose checkout, deposit or adjustment');
 const amount=moIronUnits(body.amount,'Delirium transaction amount');
 const delta=kind==='deposit'?amount:-amount;
 await moIronEnsure(env);
 const existing=await env.DB.prepare('SELECT * FROM mo_iron_events WHERE id=?').bind(id).first();
 if(existing)return json({ok:true,alreadyProcessed:true,recorded:true,balance:await moIronBalance(env)},200,origin);
 const now=new Date().toISOString();
 const holder=body.holder?await dName(env,body.holder):'';
 const statement=env.DB.prepare(`INSERT INTO mo_iron_events
  (id,source_id,kind,delta,person,title,actor,notes,created_at)
  SELECT ?,?,?,?,?,?,?,?,? WHERE ? >= 0 OR
   (${holder?holderSQL:freeSQL}) >= ?`)
  .bind(id,'manual:'+id,kind,delta,person,title,who,notes,now,delta,...(holder?[moNameKey(holder)]:[]),amount);
 let result;
 try{result=holder?(await env.DB.batch([statement,dLine(env,id,holder,delta,'EXISTS(SELECT 1 FROM mo_iron_events WHERE id=?)',[id])]))[0]:await statement.run();}
 catch(e){
  if(/UNIQUE constraint/i.test(String(e)))return json({ok:true,alreadyProcessed:true,recorded:true,
   balance:await moIronBalance(env)},200,origin);
  throw e;
 }
 assert(result.meta?.changes===1,'Not enough Delirium in the shared treasury. Refresh the balance.',409);
 return json({ok:true,recorded:true,balance:await moIronBalance(env),delta,
  noUsdChange:true,noStockChange:true},200,origin);
}
async function moIronPayClaim(env,body,origin){
 const runId=mo2NewId(body.runId),who=name(body.actor);
 await moIronEnsure(env);
 const claim=await env.DB.prepare('SELECT * FROM mo_iron_claims WHERE run_id=?').bind(runId).first();
 assert(claim,'Coke Run payout request not found.',404);
 if(claim.status==='paid')return json({ok:true,alreadyProcessed:true,paid:true,
  balance:await moIronBalance(env)},200,origin);
 const now=new Date().toISOString();
 const holder=body.holder?await dName(env,body.holder):'';
 const r=await env.DB.batch([
  env.DB.prepare(`UPDATE mo_iron_claims SET status='paid',paid_by=?,paid_at=?
   WHERE run_id=? AND status='pending' AND
   (${holder?holderSQL:freeSQL})>=?`)
   .bind(who,now,runId,...(holder?[moNameKey(holder)]:[]),claim.amount),
  env.DB.prepare(`INSERT INTO mo_iron_events
   (id,source_id,kind,delta,person,title,actor,notes,created_at)
   SELECT ?,?,'coke_payment',?,?,?,?,'Coke run payment confirmed',?
   WHERE EXISTS (SELECT 1 FROM mo_iron_claims WHERE run_id=? AND status='paid' AND paid_by=? AND paid_at=?)`)
   .bind(runId,'coke:'+runId,-Number(claim.amount),claim.person,
     '800 Delirium • Coke Run',who,now,runId,who,now),
  ...(holder?[dLine(env,runId,holder,-claim.amount,'EXISTS(SELECT 1 FROM mo_iron_events WHERE id=?)',[runId])]:[])
 ]);
 assert(r[0]?.meta?.changes===1&&r[1]?.meta?.changes===1,
  'Payout already processed or not enough Delirium in IronCloud. Refresh first.',409);
 return json({ok:true,paid:true,balance:await moIronBalance(env),
  noUsdChange:true,noStockChange:true},200,origin);
}

/* Megan's heist ledger: planned or completed GTA RP jobs, with exact cent
 * allocations. Informational payout statements ONLY: never mutates mo_events,
 * bank balances, payment receipts or stock without a separate bank action. */
const MO_HEIST_TYPES=new Set([
 'fleeca','prison_break','humane_labs','series_a','pacific_standard',
 'doomsday','diamond_casino','cayo_perico','union_depository','auto_shop',
 'salvage_yard','custom'
]);
const MO_HEIST_TABLE=`CREATE TABLE IF NOT EXISTS mo_megan_heists (
  id TEXT PRIMARY KEY,heist_type TEXT NOT NULL,title TEXT NOT NULL,
  participants_json TEXT NOT NULL,status TEXT NOT NULL,
  income_cents INTEGER NOT NULL DEFAULT 0,notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,updated_by TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,updated_at TEXT NOT NULL,completed_at TEXT NOT NULL DEFAULT '',
 delirium_amount INTEGER NOT NULL DEFAULT 0,
 family_cash_percent INTEGER NOT NULL DEFAULT -1,
 family_delirium_percent INTEGER NOT NULL DEFAULT -1,
 save_token TEXT NOT NULL DEFAULT ''
)`;
async function moHeistEnsure(env){
 await env.DB.prepare(MO_HEIST_TABLE).run();
 const cols=(await env.DB.prepare('PRAGMA table_info(mo_megan_heists)').all()).results||[];
 for(const [key,definition] of [
  ['delirium_amount','delirium_amount INTEGER NOT NULL DEFAULT 0'],
  ['family_cash_percent','family_cash_percent INTEGER NOT NULL DEFAULT -1'],
  ['family_delirium_percent','family_delirium_percent INTEGER NOT NULL DEFAULT -1'],
  ['job_id',"job_id TEXT NOT NULL DEFAULT ''"],
  ['save_token',"save_token TEXT NOT NULL DEFAULT ''"]
 ]){
  if(cols.some(c=>c.name===key))continue;
  try{await env.DB.prepare('ALTER TABLE mo_megan_heists ADD COLUMN '+definition).run();}
  catch(e){if(!/duplicate column/i.test(String(e)))throw e;}
 }
}
function moHeistPayouts(totalCents,participants){
  const shares=participants.map((p,i)=>{
    const raw=totalCents*p.percent;
    return {...p,amountCents:Math.floor(raw/100),remainder:raw%100,index:i};
  });
  let remaining=totalCents-shares.reduce((sum,p)=>sum+p.amountCents,0);
  const priority=[...shares].sort((a,b)=>b.remainder-a.remainder||a.index-b.index);
  for(let i=0;i<remaining;i++)priority[i].amountCents++;
  return shares.map(({name,percent,amountCents})=>({name,percent,amountCents}));
}
function moHeistParse(row){
 const participants=JSON.parse(row.participants_json),incomeCents=Number(row.income_cents),
   deliriumAmount=Number(row.delirium_amount||0);
 // Legacy completed records retain their actual original whole-Delirium credit.
 const legacyAllocation=Number(row.family_cash_percent??-1)<0||
   Number(row.family_delirium_percent??-1)<0;
 const familyCashPercent=legacyAllocation?0:Number(row.family_cash_percent);
 const familyDeliriumPercent=legacyAllocation?0:Number(row.family_delirium_percent);
 const cash=moHeistPayouts(incomeCents,[{name:'The Family',percent:familyCashPercent},
    ...participants.map(p=>({name:p.name,percent:p.percent}))]);
 const delirium=moHeistPayouts(deliriumAmount,[{name:'The Family',percent:familyDeliriumPercent},
    ...participants.map(p=>({name:p.name,percent:p.deliriumPercent??p.percent}))]);
 const complete=row.status==='completed';
 return {
   creditedCashCents:Number(row.credited_cash||0),id:row.id,jobId:row.job_id||'',heistType:row.heist_type,title:row.title,status:row.status,
   participants,notes:row.notes,incomeCents,deliriumAmount,
   familyCashPercent,familyDeliriumPercent,legacyAllocation,
   familyCashCents:complete?cash[0].amountCents:0,
   familyDeliriumAmount:complete?delirium[0].amountCents:0,
   creditedToIronCloud:complete?(legacyAllocation?deliriumAmount:delirium[0].amountCents):0,
   payouts:complete?cash.slice(1):[],
   deliriumPayouts:complete?delirium.slice(1).map(p=>({
     name:p.name,percent:p.percent,amount:p.amountCents
   })):[],
   createdBy:row.created_by,updatedBy:row.updated_by,
   createdAt:row.created_at,updatedAt:row.updated_at,
   completedAt:row.completed_at,revision:Number(row.revision)
 };
}
const heistSelect="SELECT h.*,COALESCE((SELECT bank_delta_cents FROM mo_events WHERE id='heist_cash:'||h.id),0) AS credited_cash FROM mo_megan_heists h";
async function moHeistList(env,origin){
  await moHeistEnsure(env);
  const rows=await env.DB.prepare(heistSelect+" WHERE status IN ('planning','completed') ORDER BY updated_at DESC,id DESC LIMIT 250").all();
  await moLogisticsEnsureTable(env);
  const jobs=(await env.DB.prepare('SELECT id,title,status,crew,objective FROM mo_logistics_jobs ORDER BY updated_at DESC,id DESC LIMIT 150').all()).results;
  return json({ok:true,jobs,heists:(rows.results||[]).map(moHeistParse),
    familyBank:true,canVoidHeist:true,familyCutRulesVersion:'family-20-v1',noBankChange:true,noStockChange:true},200,origin);
}
async function moHeistSave(env,body,origin){
  const id=mo2NewId(body.id),author=name(body.actor),revision=body.revision;
  assert(Number.isInteger(revision)&&revision>=0&&revision<=1000000,'Invalid heist file revision');
  await moHeistEnsure(env);
  const jobId=body.jobId===undefined?null:body.jobId===''?'':mo2NewId(body.jobId);
  let job;
  if(jobId){
    await moLogisticsEnsureTable(env);
    job=await env.DB.prepare('SELECT title FROM mo_logistics_jobs WHERE id=?').bind(jobId).first();
    assert(job,'This job is no longer available. Refresh the job list.',409);
  }
  // A sealed report can change its dossier reference without rerunning the split.
  if(body.action==='link-job'){
    assert(jobId!==null&&revision>0,'Choose a job or explicitly clear the link.');
    const changed=await env.DB.prepare("UPDATE mo_megan_heists SET job_id=?,revision=revision+1 WHERE id=? AND revision=? AND status='completed'")
     .bind(jobId,id,revision).run();
    assert(changed.meta.changes===1,'The heist changed. Refresh and reopen the report.',409);
    const row=await env.DB.prepare(heistSelect+' WHERE id=?').bind(id).first();
    return json({ok:true,record:moHeistParse(row),linkChanged:true,jobTitle:job?.title||'',noBankChange:true,noStockChange:true},200,origin);
  }
  const type=body.heistType;
  assert(MO_HEIST_TYPES.has(type),'Select a recognised GTA heist or Custom');
  const title=mo2Text(body.title,100,'Heist name',true);
  const notes=mo2Text(body.notes??'',1500,'Heist planning notes');
  const status=body.status;
  assert(status==='planning'||status==='completed','Choose planning or completed');
  const parts=body.participants;
  assert(Array.isArray(parts)&&parts.length>=1&&parts.length<=80,
    'Add between 1 and 80 named crew members');
  const familyCashPercent=body.familyCashPercent??20;
  const familyDeliriumPercent=body.familyDeliriumPercent??20;
  assert(Number.isInteger(familyCashPercent)&&familyCashPercent>=0&&familyCashPercent<=100,
    'Family cash cut must be a whole percentage between 0% and 100%');
  assert(Number.isInteger(familyDeliriumPercent)&&familyDeliriumPercent>=0&&familyDeliriumPercent<=100,
    'Family Delirium cut must be a whole percentage between 0% and 100%');
  const seen=new Set(),participants=parts.map((p,i)=>{
    assert(p&&typeof p==='object','Invalid crew member '+(i+1));
    const person=mo2Text(p.name,70,'Crew member name',true),key=person.toLowerCase();
    assert(!seen.has(key),'A crew member appears twice: '+person);seen.add(key);
    assert(Number.isInteger(p.percent)&&p.percent>=0&&p.percent<=100,
      'Each cash cut must be a whole percentage between 0% and 100%');
    const deliriumPercent=p.deliriumPercent??p.percent;
    assert(Number.isInteger(deliriumPercent)&&deliriumPercent>=0&&deliriumPercent<=100,
      'Each Delirium percentage must be a whole number from 0% to 100%');
    return {name:person,percent:p.percent,deliriumPercent};
  });
  assert(participants.reduce((sum,p)=>sum+p.percent,0)+familyCashPercent===100,
    'Crew cash cuts plus the family cash cut must total 100%');
  assert(participants.reduce((sum,p)=>sum+p.deliriumPercent,0)+familyDeliriumPercent===100,
    'Crew Delirium cuts plus the family Delirium cut must total 100%');
  const incomeCents=status==='completed'?mo2Cents(body.income,'Heist income'):0;
  const deliriumAmount=status==='completed'?
    moIronUnits(body.deliriumAmount??0,'Heist Delirium income',true):0;
  // Zero cash and zero D is a valid sealed RP run.
  const familyDeliriumCredit=moHeistPayouts(deliriumAmount,[
    {name:'The Family',percent:familyDeliriumPercent},
    ...participants.map(p=>({name:p.name,percent:p.deliriumPercent}))
  ])[0].amountCents;
  const now=new Date().toISOString();
  // Unique per-save token prevents a stale completion from crediting a heist
  // already sealed by another RP character at the same revision.
  const saveToken=globalThis.crypto?.randomUUID?.()||now+':'+Math.random().toString(36).slice(2);
  if(familyDeliriumCredit>0)await moIronEnsure(env);
  let statements=[];
  if(revision===0){
    statements.push(env.DB.prepare(`INSERT INTO mo_megan_heists
      (id,heist_type,title,participants_json,status,income_cents,notes,
      created_by,updated_by,revision,created_at,updated_at,completed_at,
      delirium_amount,family_cash_percent,family_delirium_percent,save_token,job_id)
      VALUES(?,?,?,?,?,?,?,?,?,1,?,?,?,?,?,?,?,?)`)
      .bind(id,type,title,JSON.stringify(participants),status,incomeCents,notes,
        author,author,now,now,status==='completed'?now:'',
        deliriumAmount,familyCashPercent,familyDeliriumPercent,saveToken,jobId||''));
  }else{
    statements.push(env.DB.prepare(`UPDATE mo_megan_heists SET
      heist_type=?,title=?,participants_json=?,status=?,income_cents=?,notes=?,
      updated_by=?,revision=revision+1,updated_at=?,completed_at=?,delirium_amount=?,
      family_cash_percent=?,family_delirium_percent=?,save_token=?,job_id=COALESCE(?,job_id)
      WHERE id=? AND revision=? AND status='planning'`)
      .bind(type,title,JSON.stringify(participants),status,incomeCents,notes,author,
        now,status==='completed'?now:'',deliriumAmount,
        familyCashPercent,familyDeliriumPercent,saveToken,jobId,id,revision));
  }
  const familyHolder=familyDeliriumCredit>0&&body.holder?await dName(env,body.holder):null;
  if(familyDeliriumCredit>0){
    statements.push(env.DB.prepare(`INSERT INTO mo_iron_events
      (id,source_id,kind,delta,person,title,actor,notes,created_at)
      SELECT ? ,?,'heist',?,'','Heist Delirium • ' || ?,?,? ,?
      WHERE EXISTS (SELECT 1 FROM mo_megan_heists
      WHERE id=? AND status='completed' AND revision=? AND save_token=?)`)
      .bind(id,'heist:'+id,familyDeliriumCredit,title,author,
        'Family share only • crew shares not held in IronCloud',now,id,revision+1,saveToken));
    if(familyHolder)statements.push(dLine(env,id,familyHolder,familyDeliriumCredit,'EXISTS(SELECT 1 FROM mo_megan_heists WHERE id=? AND save_token=?)',[id,saveToken]));
  }
  const cashCut=moHeistPayouts(incomeCents,[{name:'The Family',percent:familyCashPercent},...participants])[0].amountCents;
  if(cashCut)statements.push(familyCashEntry(env,id,author,'heist_cash',cashCut,title+' · '+familyCashPercent+'% of '+money(incomeCents),
    "EXISTS(SELECT 1 FROM mo_megan_heists WHERE id=? AND status='completed' AND save_token=?)",[id,saveToken]));
  let results;
  try{results=await env.DB.batch(statements);}
  catch(error){
    if(/UNIQUE constraint|PRIMARY KEY constraint/i.test(String(error)))
      fail('This heist has already been recorded or completed. Reload the heist board.',409);
    throw error;
  }
  assert(results[0]?.meta?.changes===1&&(!familyDeliriumCredit||results[1]?.meta?.changes===1),
    'Heist revision changed, or this heist is already completed. Refresh.',409);
  const row=await env.DB.prepare(heistSelect+' WHERE id=?').bind(id).first();
  return json({ok:true,record:moHeistParse(row),familyHolder,bankDeltaCents:cashCut,noBankChange:!cashCut,noStockChange:true},200,origin);
}
async function voidHeist(env,body,origin,id,author){
 const relist=body.mode==='relist',next=relist?mo2NewId(body.newId):null;
 assert(next!==id,'Choose a new heist reference.');
 await moIronEnsure(env);
 const row=await env.DB.prepare(heistSelect+" WHERE id=? AND revision=? AND status='completed'").bind(id,body.revision).first();
 assert(row,'This heist changed or was already removed. Refresh the board.',409);
 const h=moHeistParse(row);
 const credit=await env.DB.prepare("SELECT id,delta FROM mo_iron_events WHERE source_id=? AND kind='heist'").bind('heist:'+id).first();
 const amount=credit?.delta??0;
 assert(amount===h.creditedToIronCloud,'The original D entry does not match this report. Review IronCloud before removing it.',409);
 const line=credit?await env.DB.prepare('SELECT member_key,member,delta FROM mo_d_lines WHERE ref=?').bind(credit.id).first():null;
 assert(!line||line.delta===amount,'Review the original holder entry before removing this report.',409);
 const now=new Date().toISOString(),token=crypto.randomUUID(),ref='void:'+id;
 // Only the request that changes this exact completed revision can issue a reversal or replacement.
 const guard="EXISTS(SELECT 1 FROM mo_megan_heists WHERE id=? AND status='void' AND save_token=?)";
 const available=line?'('+holderSQL+')':freeSQL;
 const steps=[env.DB.prepare(`UPDATE mo_megan_heists SET status='void',revision=revision+1,updated_by=?,updated_at=?,save_token=?
   WHERE id=? AND revision=? AND status='completed' AND ${available}>=?`)
   .bind(author,now,token,id,body.revision,...(line?[line.member_key]:[]),amount)];
 if(amount){
  steps.push(env.DB.prepare(`INSERT INTO mo_iron_events(id,source_id,kind,delta,person,title,actor,notes,created_at)
    SELECT ?,?,'heist_void',?,'',?,?,?,? WHERE ${guard}`)
    .bind(ref,'void:heist:'+id,-amount,'Heist removed • '+h.title,author,'Reverses '+id,now,id,token));
  if(line)steps.push(env.DB.prepare('INSERT INTO mo_d_lines(ref,member_key,member,delta) SELECT ?,?,?,? WHERE '+guard)
   .bind(ref,line.member_key,line.member,-amount,id,token));
 }
 if(h.creditedCashCents)steps.push(familyCashEntry(env,id,author,'heist_reverse',-h.creditedCashCents,'Removed · '+h.title,guard,[id,token]));
 if(relist)steps.push(env.DB.prepare(`INSERT INTO mo_megan_heists
   (id,heist_type,title,participants_json,status,notes,created_by,updated_by,created_at,updated_at,family_cash_percent,family_delirium_percent,job_id)
   SELECT ?,?,?,?,'planning',?,?,?,?,?,?,?,? WHERE ${guard}`)
   .bind(next,h.heistType,h.title,row.participants_json,h.notes,author,author,now,now,h.familyCashPercent,h.familyDeliriumPercent,h.jobId,id,token));
 const results=await env.DB.batch(steps);
 assert(results[0].meta.changes===1,'Refresh the board. If still listed, '+(line?.member||'the unassigned balance')+' must have at least '+amount+' D to reverse this heist.',409);
 const record=relist?moHeistParse({...row,credited_cash:0,id:next,status:'planning',revision:1,income_cents:0,delirium_amount:0,
   family_cash_percent:h.familyCashPercent,family_delirium_percent:h.familyDeliriumPercent,
   created_by:author,updated_by:author,created_at:now,updated_at:now,completed_at:''}):null;
 return json({ok:true,voided:true,original:id,title:h.title,record,reversed:amount,holder:line?.member||'',deletedBy:author,bankDeltaCents:-h.creditedCashCents,noBankChange:!h.creditedCashCents,noStockChange:true},200,origin);
}
async function moHeistDelete(env,body,origin){
  const id=mo2NewId(body.id),author=name(body.actor);
  assert(Number.isInteger(body.revision)&&body.revision>=1,'Invalid file revision');
  await moHeistEnsure(env);
  if(body.mode==='void'||body.mode==='relist')return voidHeist(env,body,origin,id,author);
  const result=await env.DB.prepare(
    "DELETE FROM mo_megan_heists WHERE id=? AND revision=? AND status='planning'")
    .bind(id,body.revision).run();
  assert(result.meta?.changes===1,'Only unchanged planning heists may be deleted.',409);
  return json({ok:true,deleted:true,deletedBy:author,noBankChange:true,noStockChange:true},200,origin);
}


/* IRON ARMOURY — GTA V roleplay-only equipment custody, separate from money.
 * Checkout and repair reservation use single SQL INSERT ... SELECT stock
 * guards, so concurrent requests cannot issue more than available.
 */
const MO_ARM_TYPES=new Set(['weapon','armour','ammo','attachment','repair','other']);
const MO_ARM_DEFAULT=[
 {id:'sidearms',name:'Sidearms'},{id:'long-guns',name:'Long Guns'},
 {id:'protective',name:'Body Armour'},{id:'rounds',name:'Ammunition'},
 {id:'mods',name:'Attachments & Mods'},{id:'maintenance',name:'Repairs & Tools'},
 {id:'vault',name:'Vault Miscellaneous'}
];
const MO_ARM_DDL=[
 "CREATE TABLE IF NOT EXISTS mo_armoury_categories(id TEXT PRIMARY KEY,name TEXT NOT NULL,created_by TEXT NOT NULL,created_at TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS mo_armoury_items(id TEXT PRIMARY KEY,title TEXT NOT NULL,item_type TEXT NOT NULL,category TEXT NOT NULL,serial TEXT NOT NULL DEFAULT '',attachments_json TEXT NOT NULL DEFAULT '[]',item_condition TEXT NOT NULL DEFAULT 'ready',location TEXT NOT NULL DEFAULT '',notes TEXT NOT NULL DEFAULT '',stock_qty INTEGER NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1,revision INTEGER NOT NULL DEFAULT 1,last_action_id TEXT NOT NULL DEFAULT '',created_by TEXT NOT NULL,updated_by TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS mo_armoury_loans(id TEXT PRIMARY KEY,item_id TEXT NOT NULL,person TEXT NOT NULL,quantity INTEGER NOT NULL,returned INTEGER NOT NULL DEFAULT 0,purpose TEXT NOT NULL DEFAULT '',out_by TEXT NOT NULL,out_at TEXT NOT NULL,returned_by TEXT NOT NULL DEFAULT '',returned_at TEXT NOT NULL DEFAULT '',revision INTEGER NOT NULL DEFAULT 1,last_action_id TEXT NOT NULL DEFAULT '')",
 "CREATE TABLE IF NOT EXISTS mo_armoury_repairs(id TEXT PRIMARY KEY,item_id TEXT NOT NULL,quantity INTEGER NOT NULL,problem TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'open',started_by TEXT NOT NULL,started_at TEXT NOT NULL,finished_by TEXT NOT NULL DEFAULT '',finished_at TEXT NOT NULL DEFAULT '',resolution TEXT NOT NULL DEFAULT '',revision INTEGER NOT NULL DEFAULT 1,last_action_id TEXT NOT NULL DEFAULT '')",
 "CREATE TABLE IF NOT EXISTS mo_armoury_events(id TEXT PRIMARY KEY,item_id TEXT NOT NULL,kind TEXT NOT NULL,quantity INTEGER NOT NULL,person TEXT NOT NULL DEFAULT '',actor TEXT NOT NULL,details TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL)"
];
const preparedVaults=new WeakMap();
async function moArmEnsure(env){
 if(!preparedVaults.has(env.DB)){
  const ready=Promise.all(MO_ARM_DDL.map(sql=>env.DB.prepare(sql).run())).catch(error=>{preparedVaults.delete(env.DB);throw error;});
  preparedVaults.set(env.DB,ready);
 }
 await preparedVaults.get(env.DB);
}
function moArmCount(n,label,zero=false){
 assert(Number.isInteger(n)&&n>=(zero?0:1)&&n<=1000000,
  label+' must be whole between '+(zero?'0':'1')+' and 1,000,000');
 return n;
}
function moArmItem(r){return {id:r.id,title:r.title,type:r.item_type,category:r.category,
 serial:r.serial,attachments:JSON.parse(r.attachments_json||'[]'),
 condition:r.item_condition,location:r.location,notes:r.notes,
 total:Number(r.stock_qty),active:!!r.active,revision:Number(r.revision),
 createdBy:r.created_by,updatedBy:r.updated_by,createdAt:r.created_at,updatedAt:r.updated_at};}
function moArmLoan(r){return {id:r.id,itemId:r.item_id,person:r.person,
 quantity:Number(r.quantity),returned:Number(r.returned),
 remaining:Number(r.quantity)-Number(r.returned),purpose:r.purpose,
 outBy:r.out_by,outAt:r.out_at,returnedBy:r.returned_by,
 returnedAt:r.returned_at,revision:Number(r.revision)};}
function moArmRepair(r){return {id:r.id,itemId:r.item_id,quantity:Number(r.quantity),
 problem:r.problem,notes:r.notes,status:r.status,
 startedBy:r.started_by,startedAt:r.started_at,
 finishedBy:r.finished_by,finishedAt:r.finished_at,
 resolution:r.resolution,revision:Number(r.revision)};}
async function moArmList(env,origin,compact=false,prepared=false){
 if(!prepared)await moArmEnsure(env);
 const limit=compact?100:2000;
 const [items,cats,loans,repairs,events]=await Promise.all([
  env.DB.prepare("SELECT * FROM mo_armoury_items ORDER BY updated_at DESC,id DESC LIMIT 500").all(),
  env.DB.prepare("SELECT id,name FROM mo_armoury_categories ORDER BY name LIMIT 120").all(),
  env.DB.prepare("SELECT * FROM mo_armoury_loans WHERE returned<quantity OR id IN (SELECT id FROM mo_armoury_loans ORDER BY out_at DESC,id DESC LIMIT "+limit+") ORDER BY out_at DESC,id DESC").all(),
  env.DB.prepare("SELECT * FROM mo_armoury_repairs WHERE status='open' OR id IN (SELECT id FROM mo_armoury_repairs ORDER BY started_at DESC,id DESC LIMIT "+limit+") ORDER BY started_at DESC,id DESC").all(),
  env.DB.prepare("SELECT * FROM mo_armoury_events ORDER BY created_at DESC,id DESC LIMIT 250").all()
 ]);
 const out={},repairing={};
 for(const r of loans.results||[])out[r.item_id]=(out[r.item_id]||0)+Number(r.quantity)-Number(r.returned);
 for(const r of repairs.results||[])if(r.status==='open')repairing[r.item_id]=(repairing[r.item_id]||0)+Number(r.quantity);
 return json({ok:true,armouryVersion:'vault-v1',quickCounts:true,compact,
  categories:[...MO_ARM_DEFAULT,...(cats.results||[])],
  items:(items.results||[]).map(r=>({...moArmItem(r),out:out[r.id]||0,
   repairing:repairing[r.id]||0,
   available:Math.max(0,Number(r.stock_qty)-(out[r.id]||0)-(repairing[r.id]||0))})),
  loans:(loans.results||[]).map(moArmLoan),
  repairs:(repairs.results||[]).map(moArmRepair),
  events:(events.results||[]).map(r=>({id:r.id,itemId:r.item_id,
   kind:r.kind,quantity:Number(r.quantity),person:r.person,actor:r.actor,
   details:r.details,createdAt:r.created_at})),
  noBankChange:true,noDeliriumChange:true,noStockChange:true},200,origin);
}
async function moArmCategory(env,body,origin){
 const who=name(body.actor),label=mo2Text(body.name,45,'Custom category',true);
 const slug=label.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
  .replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
 assert(slug.length>=2&&slug.length<=40,'Use a name with at least two letters or digits');
 const id='custom-'+slug;await moArmEnsure(env);
 await env.DB.prepare("INSERT OR IGNORE INTO mo_armoury_categories(id,name,created_by,created_at) VALUES(?,?,?,?)")
  .bind(id,label,who,new Date().toISOString()).run();
 const row=await env.DB.prepare("SELECT id,name FROM mo_armoury_categories WHERE id=?").bind(id).first();
 return json({ok:true,category:row,noBankChange:true},200,origin);
}
async function moArmItemSave(env,body,origin){
 const id=mo2NewId(body.id),who=name(body.actor),revision=body.revision;
 assert(Number.isInteger(revision)&&revision>=0&&revision<=1000000,'Invalid equipment file revision');
 const title=mo2Text(body.title,95,'Equipment name',true),type=body.type;
 assert(MO_ARM_TYPES.has(type),'Choose a valid Armoury equipment type');
 const category=body.category;
 await moArmEnsure(env);
 const valid=MO_ARM_DEFAULT.some(c=>c.id===category)||
  (typeof category==='string'&&category.startsWith('custom-')&&
   !!await env.DB.prepare("SELECT id FROM mo_armoury_categories WHERE id=?").bind(category).first());
 assert(valid,'Choose a valid Armoury category');
 const serial=mo2Text(body.serial??'',90,'In-game asset reference'),
  attachments=moDavidArray(body.attachments??[],'attachment names',16,70),
  condition=body.condition||'ready',location=mo2Text(body.location??'',100,'Vault location'),
  notes=mo2Text(body.notes??'',1200,'Equipment notes'),active=body.active!==false;
 assert(['ready','used','damaged'].includes(condition),'Select equipment condition');
 const initial=revision===0?moArmCount(body.initialStock??0,'Initial stock',true):0;
 const broken=moArmCount(body.initialRepair??(condition==='damaged'?initial:0),'Broken on arrival',true);
 assert(broken<=initial,'Broken quantity exceeds opening stock.');
 if(broken)await deskJob(env,'armoury-repair-start',body);
 const countsSummary=revision===0?title+' · Ready '+(initial-broken)+' · Repair '+broken+' · Total '+initial:'';
 const now=new Date().toISOString();
 if(revision===0){
  try{await env.DB.batch([
   env.DB.prepare("INSERT INTO mo_armoury_items(id,title,item_type,category,serial,attachments_json,item_condition,location,notes,stock_qty,active,revision,last_action_id,created_by,updated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?,?)")
    .bind(id,title,type,category,serial,JSON.stringify(attachments),broken?'ready':condition,location,notes,initial,active?1:0,id,who,who,now,now),
   env.DB.prepare("INSERT INTO mo_armoury_events(id,item_id,kind,quantity,person,actor,details,created_at) VALUES(?,?,'created',?,'',?,?,?)")
    .bind(id,id,initial,who,countsSummary,now),
   ...(broken?[env.DB.prepare("INSERT INTO mo_armoury_repairs(id,item_id,quantity,problem,started_by,started_at,last_action_id) VALUES(?,?,?,'Broken on arrival',?,?,?)")
    .bind(id,id,broken,who,now,id)]:[])
  ]);}catch(e){if(/UNIQUE constraint|PRIMARY KEY constraint/i.test(String(e)))
    fail('This equipment reference already exists. Refresh.',409);throw e;}
 }else{
  const r=await env.DB.prepare("UPDATE mo_armoury_items SET title=?,item_type=?,category=?,serial=?,attachments_json=?,item_condition=?,location=?,notes=?,active=?,updated_by=?,updated_at=?,revision=revision+1 WHERE id=? AND revision=?")
   .bind(title,type,category,serial,JSON.stringify(attachments),condition,location,notes,active?1:0,who,now,id,revision).run();
  assert(r.meta?.changes===1,'This equipment file changed elsewhere. Refresh.',409);
 }
 const row=await env.DB.prepare("SELECT * FROM mo_armoury_items WHERE id=?").bind(id).first();
 return json({ok:true,item:moArmItem(row),countsSummary,noBankChange:true},200,origin);
}
// One vault transaction covers owned stock, the repair queue and the audit entry.
// A new broken delivery increases stock and repairs together. Transfers keep stock fixed.
async function moArmCounts(env,b,origin){
 const id=mo2NewId(b.id),item=mo2NewId(b.itemId),actor=name(b.actor);
 const ready=moArmCount(b.ready,'Ready',true),repair=moArmCount(b.repairing,'In repair',true);
 const out=moArmCount(b.expectedOut,'Checked out',true),prior=moArmCount(b.expectedRepair,'Previous repairs',true);
 const total=moArmCount(ready+repair+out,'Total owned',true);
 assert(Number.isInteger(b.revision)&&b.revision>0,'Invalid revision');
 await moArmEnsure(env);
 const [row,duplicate,jobs]=await Promise.all([
  env.DB.prepare('SELECT * FROM mo_armoury_items WHERE id=?').bind(item).first(),
  env.DB.prepare('SELECT item_id FROM mo_armoury_events WHERE id=?').bind(id).first(),
  env.DB.prepare("SELECT id,quantity,revision FROM mo_armoury_repairs WHERE item_id=? AND status='open' ORDER BY started_at,id").bind(item).all()
 ]);
 if(duplicate){
  assert(duplicate.item_id===item,'Reference already used.',409);
  return json({ok:true,alreadyProcessed:true},200,origin);
 }
 const stale='Counts changed. Reload the vault before editing this row.';
 assert(row?.active&&row.revision===b.revision&&jobs.results.reduce((s,r)=>s+r.quantity,0)===prior,stale,409);
 const change=repair-prior,delta=total-row.stock_qty;
 assert(change||delta,'Counts are already up to date.');
 if(change>0)await deskJob(env,'armoury-repair-start',b);
 const now=new Date().toISOString(),token=crypto.randomUUID();
 const guard='EXISTS(SELECT 1 FROM mo_armoury_items WHERE id=? AND last_action_id=?)';
 const q=[env.DB.prepare(`UPDATE mo_armoury_items SET stock_qty=?,revision=revision+1,last_action_id=?,updated_by=?,updated_at=?,
   item_condition=CASE WHEN item_condition='damaged' AND ?>0 THEN 'ready' ELSE item_condition END
   WHERE id=? AND active=1 AND revision=? AND stock_qty=?
   AND (SELECT COALESCE(SUM(quantity-returned),0) FROM mo_armoury_loans WHERE item_id=?)=?
   AND (SELECT COALESCE(SUM(quantity),0) FROM mo_armoury_repairs WHERE item_id=? AND status='open')=?
   AND (SELECT GROUP_CONCAT(id||':'||revision,',') FROM (SELECT id,revision FROM mo_armoury_repairs WHERE item_id=? AND status='open' ORDER BY started_at,id)) IS ?`)
   .bind(total,token,actor,now,ready,item,b.revision,row.stock_qty,item,out,item,prior,item,jobs.results.map(j=>j.id+':'+j.revision).join(',')||null)];
 if(change>0)q.push(env.DB.prepare(`INSERT INTO mo_armoury_repairs(id,item_id,quantity,problem,started_by,started_at,last_action_id)
  SELECT ?,?,?,?,?,?,? WHERE ${guard}`).bind(id,item,change,delta>0?'Broken on arrival':'Sent from vault',actor,now,id,item,token));
 if(change<0){
  // Close the oldest jobs first. Only the last affected job can be partial.
  let left=-change;
  for(const job of jobs.results){
   if(!left)break;
   const moved=Math.min(left,job.quantity);
   if(moved===job.quantity)q.push(env.DB.prepare(`UPDATE mo_armoury_repairs SET status='finished',finished_by=?,finished_at=?,resolution=?,revision=revision+1,last_action_id=? WHERE id=? AND ${guard}`)
    .bind(actor,now,delta<0?'Repair count corrected':'Returned to vault',id,job.id,item,token));
   else q.push(env.DB.prepare(`UPDATE mo_armoury_repairs SET quantity=quantity-?,revision=revision+1,last_action_id=? WHERE id=? AND ${guard}`).bind(moved,id,job.id,item,token));
   left-=moved;
  }
 }
 const summary=row.title+' · Ready '+(row.stock_qty-out-prior)+' → '+ready+' · Repair '+prior+' → '+repair+' · Out '+out+' · Total '+row.stock_qty+' → '+total;
 const kind=delta?'stock':change>0?'repair_start':'repair_done';
 q.push(env.DB.prepare(`INSERT INTO mo_armoury_events(id,item_id,kind,quantity,actor,details,created_at) SELECT ?,?,?,?,?,?,? WHERE ${guard}`)
  .bind(id,item,kind,delta||Math.abs(change),actor,summary,now,item,token));
 const results=await env.DB.batch(q);
 assert(results[0].meta.changes===1,stale,409);
 return json({ok:true,countsSummary:summary,noBankChange:true},200,origin);
}
async function moArmStock(env,body,origin){
 if(body.mode==='counts')return moArmCounts(env,body,origin);
 const id=mo2NewId(body.id),itemId=mo2NewId(body.itemId),who=name(body.actor);
 assert(Number.isInteger(body.revision)&&body.revision>=1,'Invalid equipment revision');
 const delta=body.delta;
 assert(Number.isInteger(delta)&&delta!==0&&Math.abs(delta)<=1000000,'Enter a whole non-zero stock change');
 const reason=mo2Text(body.reason,350,'Stock reason',true);
 await moArmEnsure(env);
 if(await env.DB.prepare("SELECT id FROM mo_armoury_events WHERE id=?").bind(id).first())
  return json({ok:true,alreadyProcessed:true},200,origin);
 const now=new Date().toISOString();
 const q=[
  env.DB.prepare("UPDATE mo_armoury_items SET stock_qty=stock_qty+?,revision=revision+1,last_action_id=?,updated_by=?,updated_at=? WHERE id=? AND revision=? AND stock_qty+? BETWEEN 0 AND 1000000 AND stock_qty+?>=(SELECT COALESCE(SUM(quantity-returned),0) FROM mo_armoury_loans WHERE item_id=?)+(SELECT COALESCE(SUM(quantity),0) FROM mo_armoury_repairs WHERE item_id=? AND status='open')")
   .bind(delta,id,who,now,itemId,body.revision,delta,delta,itemId,itemId),
  env.DB.prepare("INSERT INTO mo_armoury_events(id,item_id,kind,quantity,person,actor,details,created_at) SELECT ?,?,'stock',?,'',?,?,? FROM mo_armoury_items WHERE id=? AND last_action_id=?")
   .bind(id,itemId,delta,who,reason,now,itemId,id)
 ];
 const r=await env.DB.batch(q);
 assert(r[0]?.meta?.changes===1&&r[1]?.meta?.changes===1,
  'Stock changed or these items are checked out / under repair. Refresh.',409);
 return json({ok:true,adjusted:true,noBankChange:true},200,origin);
}
async function moArmCheckout(env,body,origin){
 const id=mo2NewId(body.id),itemId=mo2NewId(body.itemId),who=name(body.actor),
  person=mo2Text(body.person,70,'Person receiving equipment',true),
  quantity=moArmCount(body.quantity,'Issue quantity'),
  purpose=mo2Text(body.purpose??'',400,'Checkout notes');
 await moArmEnsure(env);
 const existing=await env.DB.prepare("SELECT * FROM mo_armoury_loans WHERE id=?").bind(id).first();
 if(existing)return json({ok:true,alreadyProcessed:true,loan:moArmLoan(existing)},200,origin);
 const now=new Date().toISOString();
 const q=[
  env.DB.prepare("INSERT INTO mo_armoury_loans(id,item_id,person,quantity,returned,purpose,out_by,out_at,revision,last_action_id) SELECT ?,?,?,?,0,?,?,?,1,? FROM mo_armoury_items WHERE id=? AND active=1 AND stock_qty-(SELECT COALESCE(SUM(quantity-returned),0) FROM mo_armoury_loans WHERE item_id=?)-(SELECT COALESCE(SUM(quantity),0) FROM mo_armoury_repairs WHERE item_id=? AND status='open')>=?")
   .bind(id,itemId,person,quantity,purpose,who,now,id,itemId,itemId,itemId,quantity),
  env.DB.prepare("INSERT INTO mo_armoury_events(id,item_id,kind,quantity,person,actor,details,created_at) SELECT ?,?,'checkout',?,?,?,?,? WHERE EXISTS(SELECT 1 FROM mo_armoury_loans WHERE id=?)")
   .bind(id,itemId,quantity,person,who,purpose,now,id)
 ];
 const r=await env.DB.batch(q);
 assert(r[0]?.meta?.changes===1&&r[1]?.meta?.changes===1,
  'Insufficient available equipment or item archived. Refresh the vault.',409);
 const row=await env.DB.prepare("SELECT * FROM mo_armoury_loans WHERE id=?").bind(id).first();
 return json({ok:true,loan:moArmLoan(row),noBankChange:true},200,origin);
}
async function moArmCheckin(env,body,origin){
 const id=mo2NewId(body.id),loanId=mo2NewId(body.loanId),who=name(body.actor),
  quantity=moArmCount(body.quantity,'Returned quantity'),
  notes=mo2Text(body.notes??'',300,'Return notes');
 assert(Number.isInteger(body.revision)&&body.revision>=1,'Invalid issue revision');
 await moArmEnsure(env);
 if(await env.DB.prepare("SELECT id FROM mo_armoury_events WHERE id=?").bind(id).first())
  return json({ok:true,alreadyProcessed:true},200,origin);
 const now=new Date().toISOString();
 const r=await env.DB.batch([
  env.DB.prepare("UPDATE mo_armoury_loans SET returned=returned+?,revision=revision+1,returned_by=?,returned_at=?,last_action_id=? WHERE id=? AND revision=? AND quantity-returned>=?")
   .bind(quantity,who,now,id,loanId,body.revision,quantity),
  env.DB.prepare("INSERT INTO mo_armoury_events(id,item_id,kind,quantity,person,actor,details,created_at) SELECT ?,item_id,'checkin',?,person,?,?,? FROM mo_armoury_loans WHERE id=? AND last_action_id=?")
   .bind(id,quantity,who,notes,now,loanId,id)
 ]);
 assert(r[0]?.meta?.changes===1&&r[1]?.meta?.changes===1,
  'Issue changed or the return exceeds outstanding equipment. Refresh.',409);
 const row=await env.DB.prepare("SELECT * FROM mo_armoury_loans WHERE id=?").bind(loanId).first();
 return json({ok:true,loan:moArmLoan(row),noBankChange:true},200,origin);
}
async function moArmRepairStart(env,body,origin){
 const id=mo2NewId(body.id),itemId=mo2NewId(body.itemId),who=name(body.actor),
  quantity=moArmCount(body.quantity,'Repair quantity'),
  problem=mo2Text(body.problem,500,'Repair issue',true),
  notes=mo2Text(body.notes??'',600,'Workshop notes');
 await moArmEnsure(env);
 const prior=await env.DB.prepare("SELECT * FROM mo_armoury_repairs WHERE id=?").bind(id).first();
 if(prior)return json({ok:true,alreadyProcessed:true,repair:moArmRepair(prior)},200,origin);
 const now=new Date().toISOString();
 const r=await env.DB.batch([
  env.DB.prepare("INSERT INTO mo_armoury_repairs(id,item_id,quantity,problem,notes,status,started_by,started_at,revision,last_action_id) SELECT ?,?,?,?,?,'open',?,?,1,? FROM mo_armoury_items WHERE id=? AND active=1 AND stock_qty-(SELECT COALESCE(SUM(quantity-returned),0) FROM mo_armoury_loans WHERE item_id=?)-(SELECT COALESCE(SUM(quantity),0) FROM mo_armoury_repairs WHERE item_id=? AND status='open')>=?")
   .bind(id,itemId,quantity,problem,notes,who,now,id,itemId,itemId,itemId,quantity),
  env.DB.prepare("INSERT INTO mo_armoury_events(id,item_id,kind,quantity,person,actor,details,created_at) SELECT ?,?,'repair_start',?,'',?,?,? WHERE EXISTS(SELECT 1 FROM mo_armoury_repairs WHERE id=?)")
   .bind(id,itemId,quantity,who,problem,now,id)
 ]);
 assert(r[0]?.meta?.changes===1&&r[1]?.meta?.changes===1,
  'Insufficient available equipment for repair. Refresh.',409);
 const row=await env.DB.prepare("SELECT * FROM mo_armoury_repairs WHERE id=?").bind(id).first();
 return json({ok:true,repair:moArmRepair(row),noBankChange:true},200,origin);
}
async function moArmRepairFinish(env,body,origin){
 const id=mo2NewId(body.id),repairId=mo2NewId(body.repairId),who=name(body.actor),
  resolution=mo2Text(body.resolution??'',550,'Repair resolution');
 assert(Number.isInteger(body.revision)&&body.revision>=1,'Invalid repair revision');
 await moArmEnsure(env);
 if(await env.DB.prepare("SELECT id FROM mo_armoury_events WHERE id=?").bind(id).first())
  return json({ok:true,alreadyProcessed:true},200,origin);
 const now=new Date().toISOString();
 const r=await env.DB.batch([
  env.DB.prepare("UPDATE mo_armoury_repairs SET status='finished',finished_by=?,finished_at=?,resolution=?,revision=revision+1,last_action_id=? WHERE id=? AND revision=? AND status='open'")
   .bind(who,now,resolution,id,repairId,body.revision),
  env.DB.prepare("INSERT INTO mo_armoury_events(id,item_id,kind,quantity,person,actor,details,created_at) SELECT ?,item_id,'repair_done',quantity,'',?,?,? FROM mo_armoury_repairs WHERE id=? AND last_action_id=?")
   .bind(id,who,resolution,now,repairId,id)
 ]);
 assert(r[0]?.meta?.changes===1&&r[1]?.meta?.changes===1,
  'Repair was already completed or changed. Refresh.',409);
 const row=await env.DB.prepare("SELECT * FROM mo_armoury_repairs WHERE id=?").bind(repairId).first();
 return json({ok:true,repair:moArmRepair(row),noBankChange:true},200,origin);
}

/* Ana's Garage: purple GTA V drop-spot, jump and lookout atlas.
 * Shares the same map coordinate system as David, but isolated D1 tables. */
const MO_ANA_PIN_CATEGORIES=new Set([
 'drop','pickup','jump','rats','garage','storage','route','other'
]);
const MO_ANA_GARAGE_TABLE=`CREATE TABLE IF NOT EXISTS mo_ana_garage (
  id TEXT PRIMARY KEY,title TEXT NOT NULL,category TEXT NOT NULL,
  pos_x REAL NOT NULL,pos_y REAL NOT NULL,expected TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',approach TEXT NOT NULL DEFAULT '',
  caution TEXT NOT NULL DEFAULT '',contact TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]',status TEXT NOT NULL DEFAULT 'active',
  created_by TEXT NOT NULL,updated_by TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,updated_at TEXT NOT NULL
)`;
const MO_ANA_CATEGORY_TABLE=`CREATE TABLE IF NOT EXISTS mo_ana_garage_categories (
  id TEXT PRIMARY KEY,name TEXT NOT NULL,created_by TEXT NOT NULL,created_at TEXT NOT NULL
)`;
async function moAnaEnsure(env){
  await env.DB.prepare(MO_ANA_GARAGE_TABLE).run();
  await env.DB.prepare(MO_ANA_CATEGORY_TABLE).run();
}
function moAnaParse(row){
  return {id:row.id,title:row.title,category:row.category,
    x:Number(row.pos_x),y:Number(row.pos_y),expected:row.expected,
    instructions:row.instructions,approach:row.approach,caution:row.caution,
    contact:row.contact,tags:JSON.parse(row.tags_json||'[]'),status:row.status,
    createdBy:row.created_by,updatedBy:row.updated_by,revision:Number(row.revision),
    createdAt:row.created_at,updatedAt:row.updated_at};
}
async function moAnaList(env,origin){
  await moAnaEnsure(env);
  const [pins,categories]=await Promise.all([
    env.DB.prepare('SELECT * FROM mo_ana_garage ORDER BY updated_at DESC,id DESC LIMIT 500').all(),
    env.DB.prepare('SELECT id,name FROM mo_ana_garage_categories ORDER BY name LIMIT 150').all()
  ]);
  return json({ok:true,pins:(pins.results||[]).map(moAnaParse),
    categories:categories.results||[],noBankChange:true,noStockChange:true},200,origin);
}
async function moAnaCategorySave(env,body,origin){
  const author=name(body.actor),label=mo2Text(body.name,45,'Garage category',true);
  const slug=label.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
    .replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  assert(slug.length>=2&&slug.length<=40,'Choose a category name with at least two letters');
  const id='custom-'+slug;await moAnaEnsure(env);
  await env.DB.prepare('INSERT OR IGNORE INTO mo_ana_garage_categories(id,name,created_by,created_at) VALUES(?,?,?,?)')
    .bind(id,label,author,new Date().toISOString()).run();
  const record=await env.DB.prepare('SELECT id,name FROM mo_ana_garage_categories WHERE id=?').bind(id).first();
  return json({ok:true,category:record,noBankChange:true,noStockChange:true},200,origin);
}
async function moAnaSave(env,body,origin){
  const id=mo2NewId(body.id),author=name(body.actor),revision=body.revision;
  assert(Number.isInteger(revision)&&revision>=0&&revision<=1000000,'Invalid garage record revision');
  const category=body.category;let valid=MO_ANA_PIN_CATEGORIES.has(category);
  await moAnaEnsure(env);
  if(!valid&&typeof category==='string'&&category.startsWith('custom-')){
    valid=!!await env.DB.prepare('SELECT id FROM mo_ana_garage_categories WHERE id=?').bind(category).first();
  }
  assert(valid,'Choose an existing garage map category');
  const title=mo2Text(body.title,100,'Map spot name',true);
  const x=moDavidCoordinates(body.x,'Map X'),y=moDavidCoordinates(body.y,'Map Y');
  const expected=mo2Text(body.expected??'',900,'Vehicle or items expected');
  const instructions=mo2Text(body.instructions??'',2200,'Drop instructions');
  const approach=mo2Text(body.approach??'',1000,'Approach and jump notes');
  const caution=mo2Text(body.caution??'',1000,'Risks and lookout notes');
  const contact=mo2Text(body.contact??'',100,'RP contact');
  const tags=moDavidArray(body.tags,'garage search tags',12,45);
  const status=body.status||'active';
  assert(['active','watch','retired'].includes(status),'Choose active, watch or retired');
  const now=new Date().toISOString();
  if(revision===0){
    try{
      await env.DB.prepare(`INSERT INTO mo_ana_garage
        (id,title,category,pos_x,pos_y,expected,instructions,approach,caution,contact,
        tags_json,status,created_by,updated_by,revision,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)`)
        .bind(id,title,category,x,y,expected,instructions,approach,caution,contact,
          JSON.stringify(tags),status,author,author,now,now).run();
    }catch(error){
      if(/UNIQUE constraint|PRIMARY KEY constraint/i.test(String(error)))
        fail('This garage reference already exists. Reload the map.',409);
      throw error;
    }
  }else{
    const result=await env.DB.prepare(`UPDATE mo_ana_garage SET
      title=?,category=?,pos_x=?,pos_y=?,expected=?,instructions=?,approach=?,caution=?,
      contact=?,tags_json=?,status=?,updated_by=?,revision=revision+1,updated_at=?
      WHERE id=? AND revision=?`)
      .bind(title,category,x,y,expected,instructions,approach,caution,contact,
        JSON.stringify(tags),status,author,now,id,revision).run();
    assert(result.meta?.changes===1,'This spot was edited elsewhere. Refresh the map.',409);
  }
  const row=await env.DB.prepare('SELECT * FROM mo_ana_garage WHERE id=?').bind(id).first();
  return json({ok:true,record:moAnaParse(row),noBankChange:true,noStockChange:true},200,origin);
}
async function moAnaDelete(env,body,origin){
  const id=mo2NewId(body.id),author=name(body.actor);
  assert(Number.isInteger(body.revision)&&body.revision>=1,'Invalid spot revision');
  await moAnaEnsure(env);
  const result=await env.DB.prepare('DELETE FROM mo_ana_garage WHERE id=? AND revision=?')
    .bind(id,body.revision).run();
  assert(result.meta?.changes===1,'This spot changed since it was opened. Refresh first.',409);
  return json({ok:true,deleted:true,deletedBy:author,noBankChange:true,noStockChange:true},200,origin);
}

const MO_DOSSIER_TABLE="CREATE TABLE IF NOT EXISTS mo_family_dossiers(id TEXT PRIMARY KEY,description TEXT NOT NULL DEFAULT '',history TEXT NOT NULL DEFAULT '',photo TEXT NOT NULL DEFAULT '',updated_by TEXT NOT NULL DEFAULT '',updated_at TEXT NOT NULL DEFAULT '')";
function moDossierPhoto(raw){
  assert(typeof raw==='string','Photo must be an image URL or an uploaded picture');
  const value=raw.trim();
  if(!value)return '';
  if(value.startsWith('data:')){
    assert(value.length<=100000,'Uploaded picture is too large. Use a smaller photo.');
    assert(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value),
      'Upload a JPEG, PNG or WebP photo only');
    return value;
  }
  assert(value.length<=1600,'Photo link is too long');
  let url;
  try{url=new URL(value);}catch{fail('Use a complete https:// link or upload a photo');}
  assert(url.protocol==='https:'&&url.hostname&&url.username===''&&url.password==='',
    'Photo links must start with https:// and contain no password');
  return url.href;
}
async function moDossierLoadRows(env){
  try{return await env.DB.prepare('SELECT id,description,history,photo,updated_by,updated_at FROM mo_family_dossiers').all();}
  catch(error){
    if(!/no such table/i.test(String(error)))throw error;
    await env.DB.prepare(MO_DOSSIER_TABLE).run();
    return env.DB.prepare('SELECT id,description,history,photo,updated_by,updated_at FROM mo_family_dossiers').all();
  }
}
async function moDossierList(env,origin){
  const rows=await moDossierLoadRows(env),saved=new Map((rows.results||[]).map(row=>[row.id,row]));
  const costRows=await env.DB.prepare("SELECT CASE WHEN kind='supplies' THEN COALESCE(NULLIF(TRIM(json_extract(details_json,'$.payee')),''),actor) ELSE actor END AS person,COALESCE(SUM(CASE WHEN kind='supplies' THEN amount_cents ELSE 0 END),0) AS supply_cents,COALESCE(SUM(CASE WHEN kind='supplies' AND payment_status='paid' THEN amount_cents ELSE 0 END),0) AS supply_paid_cents,COALESCE(SUM(CASE WHEN kind='production' THEN CAST(COALESCE(json_extract(details_json,'$.totalCents'),0) AS INTEGER) ELSE 0 END),0) AS ingredient_value_cents,COALESCE(SUM(CASE WHEN kind='supplies' THEN 1 ELSE 0 END),0) AS purchases,COALESCE(SUM(CASE WHEN kind='production' THEN 1 ELSE 0 END),0) AS batches_logged FROM mo_events WHERE kind IN ('supplies','production') GROUP BY LOWER(TRIM(CASE WHEN kind='supplies' THEN COALESCE(NULLIF(json_extract(details_json,'$.payee'),''),actor) ELSE actor END))").all();
  const spending=(costRows.results||[]).map(row=>({
    person:row.person,supplyCents:Number(row.supply_cents)||0,
    supplyPaidCents:Number(row.supply_paid_cents)||0,
    ingredientValueCents:Number(row.ingredient_value_cents)||0,
    purchases:Number(row.purchases)||0,batchesLogged:Number(row.batches_logged)||0
  }));
  const profiles=MO_DOSSIER_ROSTER.map(member=>{
    const savedRow=saved.get(member.id);
    return {...member,description:savedRow?.description||'',history:savedRow?.history||'',
      photo:savedRow?.photo||'',updatedBy:savedRow?.updated_by||'',
      updatedAt:savedRow?.updated_at||''};
  });
  return json({ok:true,profiles,spending},200,origin);
}
async function moDossierSave(env,body,origin){
  assert(typeof body.id==='string'&&MO_DOSSIER_IDS.has(body.id),'Choose an existing family dossier');
  const id=body.id,actor=name(body.actor);
  const description=mo2Text(body.description??'',1600,'Description'),
    history=mo2Text(body.history??'',4000,'History'),
    photo=moDossierPhoto(body.photo??'');
  const updatedAt=new Date().toISOString();
  const upsert=()=>env.DB.prepare("INSERT INTO mo_family_dossiers(id,description,history,photo,updated_by,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET description=excluded.description,history=excluded.history,photo=excluded.photo,updated_by=excluded.updated_by,updated_at=excluded.updated_at")
    .bind(id,description,history,photo,actor,updatedAt).run();
  try{await upsert();}
  catch(error){
    if(!/no such table/i.test(String(error)))throw error;
    await env.DB.prepare(MO_DOSSIER_TABLE).run();
    await upsert();
  }
  const base=MO_DOSSIER_ROSTER.find(member=>member.id===id);
  // No Discord spam, bank movement, or expensive /state cache invalidation.
  return json({ok:true,profile:{...base,description,history,photo,
    updatedBy:actor,updatedAt},noBankChange:true,noStockChange:true},200,origin);
}

// Aliases are audited in the existing D1 ledger; no schema change required.
const moNameKey=raw=>String(raw||'').trim().replace(/\s+/g,' ').toLowerCase();
async function moMemberAliasMap(env){
  const map=new Map(MO_DEFAULT_MEMBER_ALIASES.map(x=>[moNameKey(x.alias),x.canonical]));
  const rows=await env.DB.prepare("SELECT action,details_json FROM mo_events WHERE kind='stock' AND action IN ('member_alias_set','member_alias_remove') ORDER BY rowid ASC").all();
  for(const r of rows.results||[]){
    const d=JSON.parse(r.details_json||'{}'),key=moNameKey(d.alias);
    if(!key)continue;
    if(r.action==='member_alias_remove')map.delete(key);
    else if(r.action==='member_alias_set'&&String(d.canonical||'').trim())map.set(key,String(d.canonical).trim().replace(/\s+/g,' '));
  }
  return map;
}
function moAliasDisplay(raw,map){
  let current=String(raw||'').trim().replace(/\s+/g,' ');
  const visited=new Set();
  for(let i=0;i<8;i++){
    const key=moNameKey(current);
    if(visited.has(key))break;
    visited.add(key);
    const next=map.get(key);
    if(!next)break;
    current=next;
  }
  return current||'Member not recorded';
}
async function moMemberAliasChange(env,body,origin){
  const actor=name(body.actor),action=body.action;
  assert(action==='set'||action==='remove','Choose Link name or Remove alias');
  const alias=name(body.alias).replace(/\s+/g,' ');
  const canonical=action==='set'?name(body.canonical).replace(/\s+/g,' '):'';
  assert(alias.length<=50&&canonical.length<=50,'Member names must not exceed 50 characters');
  assert(action!=='set'||moNameKey(alias)!==moNameKey(canonical),'Use two different names to link a nickname');
  const existing=await moMemberAliasMap(env),aliasKey=moNameKey(alias);
  assert(action!=='set'||moNameKey(moAliasDisplay(canonical,existing))!==aliasKey,'This link would create an alias loop');
  assert(action!=='remove'||existing.has(aliasKey),'This alias is not linked',409);
  const d={id:mo2NewId(body.id),kind:'stock',actor,action:'member_alias_'+action,alias,canonical,
    quantity:0,amountCents:0,bankDelta:0,status:'na',
    notes:mo2Text(body.notes,200,'Alias note')};
  const details=action==='set'
    ?'**Nickname:** '+md(alias)+'\n**Preferred member name:** '+md(canonical)+'\nOld receipts keep their original names. Only the display and earnings grouping change.'
    :'**Nickname unlinked:** '+md(alias)+'\nHistorical receipts remain unchanged.';
  const embed=mo2Receipt(action==='set'?'MEMBER NICKNAME LINKED':'MEMBER NICKNAME UNLINKED',d,'No bank or stock change','',details);
  return mo2Commit(env,d,[],embed,origin);
}

async function mo2Production(env,body,origin){
  const p=mo2Product(body.product),batches=integer(body.batches,'Batches completed');
  const cokeRun=p==='coke';
  const bricksHandedIn=cokeRun?integer(body.bricksHandedIn,'Coke bricks handed in'):0;
  if(cokeRun)assert(bricksHandedIn<=83333,'Enter no more than 83,333 bricks per run');
  const made=cokeRun?(body.made===0?0:integer(body.made,'Confirmed Coke bags')):integer(body.made,'Items made');
  if(MO2_FIXED_YIELD[p])assert(made===batches*MO2_FIXED_YIELD[p],`Each ${MO2_PRODUCTS[p]} batch produces ${MO2_FIXED_YIELD[p]} items`);
  // Coke bricks give between 9 and 12 bags; never treat estimated output as confirmed stock.
  if(cokeRun)assert(batches===1,'One Coke run per report. Enter the bricks handed in.');
  if(cokeRun)assert(Array.isArray(body.ingredients)&&body.ingredients.length===0,'Coke runs do not use ingredient rows. Refresh the site.');
  const {items,total}=cokeRun?{items:[],total:0}:mo2Rows(body.ingredients,MO2_RECIPES[p]);
  if(!cokeRun)assert(items.length===MO2_RECIPES[p].length,'The complete recipe is required');
  if(p==='molly')assert(items.find(x=>x.sku==='product:coke')?.quantity===batches,'Each batch of 10 Molly must use exactly 1 Coke bag');
  const wage=p==='coke'?MO2_WAGES.coke:MO2_WAGES[p]*batches;
  const deliriumRequested=cokeRun?body.deliriumRequested===true:false;
  const d={id:mo2NewId(body.id),kind:'production',actor:name(body.actor),payee:mo2Text(body.payee||body.actor,80,'Person owed crew pay',true),
    product:p,batches,made,quantity:made,items,totalCents:total,deliriumRequested,amountCents:wage,bankDelta:0,status:wage?'pending':'na',
    notes:mo2Text(body.notes,400,'Notes'),batchLabel:mo2Text(body.batchLabel,65,'Batch label'),
    ...(cokeRun?{bricksHandedIn,brickStockAdded:made===0,estimatedBagsMin:bricksHandedIn*9,estimatedBagsMax:bricksHandedIn*12,confirmedBags:made||null}:{})};
  // Coke Run deposits the brick in the shared chest. That brick's 9–12 possible bags
  // are estimated directly from ing:brick stock, not added as invented confirmed bags.
  const moves=[...items.map(x=>({sku:x.sku,delta:-x.quantity})),
    ...(cokeRun&&made===0?[{sku:'ing:brick',delta:bricksHandedIn}]:[]),
    ...(made?[{sku:'product:'+p,delta:made}]:[])];
  const desc=cokeRun
    ? `**Bricks handed in:** ${bricksHandedIn}\n**Estimated output:** ${d.estimatedBagsMin}–${d.estimatedBagsMax} Coke bags (9–12 per brick)\n**Actual bags counted:** ${made||'NOT YET COUNTED'}\n${made?'The confirmed bag count has been added to finished Coke stock.':'The brick is stored in chest inventory and immediately adds 9–12 estimated bags per brick, not a confirmed bag count.'}\n**Crew payment owed:** ${mo2Money(wage)} (flat $500 per run)\n**Delirium claim:** ${deliriumRequested?'800 D REQUESTED • awaiting IronCloud payment confirmation':'Not requested'}\nPowdered Milk remains separate; uncounted Coke Run bricks are added to shared chest stock automatically.`
    : `${mo2ItemLines(items)}\n\n**Batches:** ${batches} • **Made:** ${made}\n**Ingredient value:** ${mo2Money(total)} • **Cost/item:** ${mo2Money(Math.round(total/made))}\n**Work payment owed:** ${mo2Money(wage)} (not yet deducted from bank)`;
  const embed=mo2Receipt(cokeRun?'COKE BRICKS HANDED IN':`${MO2_PRODUCTS[p].toUpperCase()} BATCH MADE`,d,
    `No bank deduction • wage ${wage?'pending':'N/A'}`,mo2StockDescription(moves),desc);
  embed.description=(embed.description||'')+`\n\n**Crew pay owed to:** ${md(d.payee)} • **${mo2Money(wage)}**`;
  return mo2Commit(env,d,moves,embed,origin);
}
// One-time reconciliation of picked-up Brick inventory that was ALREADY handed in.
// No new Coke Run wages are created: the original in-game hand-in happened earlier.
async function mo8ReconcileHandedInBricks(env,body,origin){
  const actor=name(body.actor),bricksHandedIn=integer(body.bricksHandedIn,'Previously handed-in bricks');
  assert(bricksHandedIn<=83333,'Enter no more than 83,333 previously handed-in bricks');
  const d={
    id:mo2NewId(body.id),kind:'production',product:'coke',actor,action:'reconciled',
    quantity:0,batches:1,made:0,bricksHandedIn,
    estimatedBagsMin:bricksHandedIn*9,estimatedBagsMax:bricksHandedIn*12,
    confirmedBags:null,amountCents:0,bankDelta:0,status:'na',
    notes:mo2Text(body.notes,400,'Notes'),
    reconciliation:'Previously handed in; transferred from picked-up Brick ingredient inventory. No new crew wage.'
  };
  const previous=await mo2Existing(env,d.id);
  if(previous)return mo2Duplicate(previous,d.id,origin);
  // Ensure an incomplete or outdated browser cannot create unearned Coke estimates.
  // Conditional INSERT is evaluated inside the same transaction as the stock move.
  const insertSql=MO2_EVENT_INSERT.replace('VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    `SELECT ?,?,?,?,?,?,?,?,?,?,?
     WHERE (SELECT COALESCE(SUM(delta),0) FROM mo_stock_moves WHERE sku='ing:brick') >= ?`);
  const insert=env.DB.prepare(insertSql).bind(
    d.id,d.kind,d.product,d.actor,d.action,d.quantity,d.amountCents,d.bankDelta,d.status,null,
    JSON.stringify(d),bricksHandedIn
  );
  const move=env.DB.prepare(`INSERT INTO mo_stock_moves(event_id,sku,delta)
    SELECT ?,'ing:brick',? WHERE EXISTS
      (SELECT 1 FROM mo_events WHERE id=? AND kind='production' AND product='coke' AND action='reconciled')`)
    .bind(d.id,-bricksHandedIn,d.id);
  let results;
  try{results=await env.DB.batch([insert,move]);}
  catch(error){
    const duplicate=await mo2Existing(env,d.id);
    if(duplicate)return mo2Duplicate(duplicate,d.id,origin);
    throw error;
  }
  assert(results[0]?.meta?.changes===1&&results[1]?.meta?.changes===1,
    'Not enough Brick ingredient stock left. Refresh the page; these bricks may already have been reconciled.',409);
  try{await moCheckInventoryAlerts(env);}catch(e){console.error('Coke reconcile stock alert check failed',String(e));}
  const embed=mo2Receipt('HISTORICAL COKE BRICKS • RECONCILED',d,
    'NO BANK CHANGE • NO NEW CREW WAGE',mo2StockDescription([{sku:'ing:brick',delta:-bricksHandedIn}]),
    `**Previously handed in:** ${bricksHandedIn} Coke bricks
**Possible bags:** ${d.estimatedBagsMin}–${d.estimatedBagsMax} (9–12 per brick)
**Transferred from:** picked-up Brick ingredient stock
**Counted Coke added:** 0; actual bag count not yet confirmed.
This is a one-time historical reconciliation, NOT a new paid run. Earlier Molly consumption remains deducted and is NOT charged again.`);
  const sent=await postDiscord(env,embed);
  await env.DB.prepare('UPDATE mo_events SET discord_status=? WHERE id=?').bind(sent?'posted':'failed',d.id).run();
  return json({ok:true,recorded:true,reportId:d.id,reconciledBricks:bricksHandedIn,
    estimatedBagsMin:d.estimatedBagsMin,estimatedBagsMax:d.estimatedBagsMax,
    bankDeltaCents:0,discordPosted:sent},200,origin);
}
async function mo7ConfirmCokeBags(env,body,origin){
  const runId=ref(body.runId),actor=name(body.actor),actualBags=integer(body.actualBags,'Actual Coke bags');
  const record=await env.DB.prepare("SELECT id,actor,details_json,quantity FROM mo_events WHERE id=? AND kind='production' AND product='coke'").bind(runId).first();
  assert(record,'Coke run not found. Refresh the page.',404);
  const d=JSON.parse(record.details_json||'{}');
  assert(Number.isInteger(d.bricksHandedIn)&&d.bricksHandedIn>0,'Only the new brick estimate reports can be confirmed.',422);
  if(d.confirmedBags!==null&&d.confirmedBags!==undefined){
    if(Number(d.confirmedBags)===actualBags)return json({ok:true,recorded:false,unchanged:true,alreadyProcessed:true,reportId:runId,bankDeltaCents:0,discordPosted:false},200,origin);
    assert(false,'Bags already confirmed for this run. Use a stock correction if an actual count changes.',409);
  }
  const next={...d,made:actualBags,quantity:actualBags,confirmedBags:actualBags,confirmedBy:actor,confirmedAt:new Date().toISOString()};
  const move=env.DB.prepare(`INSERT INTO mo_stock_moves(event_id,sku,delta) SELECT ?,'product:coke',?
     WHERE EXISTS (SELECT 1 FROM mo_events WHERE id=? AND details_json=?)`).bind(runId,actualBags,runId,JSON.stringify(next));
  const update=env.DB.prepare('UPDATE mo_events SET quantity=?,details_json=? WHERE id=? AND details_json=?')
    .bind(actualBags,JSON.stringify(next),runId,record.details_json);
  // Once actual bags replace the estimate, this run's brick must leave chest stock.
  // Update its original stock move rather than adding a second move with the same key.
  const chestMove=d.brickStockAdded===true?env.DB.prepare(`UPDATE mo_stock_moves SET delta=0
    WHERE event_id=? AND sku='ing:brick' AND delta=?`).bind(runId,d.bricksHandedIn):null;
  let results;
  try{results=await env.DB.batch([update,move,...(chestMove?[chestMove]:[])]);}
  catch(error){
    const latest=await env.DB.prepare('SELECT details_json FROM mo_events WHERE id=?').bind(runId).first();
    if(latest?.details_json){const updated=JSON.parse(latest.details_json);if(updated.confirmedBags===actualBags)return json({ok:true,recorded:false,unchanged:true,alreadyProcessed:true,reportId:runId,bankDeltaCents:0,discordPosted:false},200,origin);}
    throw error;
  }
  assert(results[0]?.meta?.changes===1&&results[1]?.meta?.changes===1&&(!chestMove||results[2]?.meta?.changes===1),
    'This Coke run was already confirmed or the brick stock changed. Refresh and try again.',409);
  const embed=mo2Receipt('COKE BAGS COUNTED • ESTIMATE CLOSED',
    {id:runId,actor,relatedId:runId,notes:''},'No bank change',mo2StockDescription([{sku:'product:coke',delta:actualBags}]),
    `**Bricks handed in:** ${d.bricksHandedIn}\n**Earlier estimate:** ${d.estimatedBagsMin}–${d.estimatedBagsMax} bags\n**Confirmed actual Coke bags:** ${actualBags}\n**Count confirmed by:** ${md(actor)}\nThe estimate is replaced with counted Coke stock. No second crew wage was created.`);
  try{await moCheckInventoryAlerts(env);}catch(e){console.error('Coke count alert check failed',String(e));}
  const sent=await postDiscord(env,embed);
  return json({ok:true,recorded:true,reportId:runId,discordPosted:sent,confirmedBags:actualBags,bankDeltaCents:0},200,origin);
}
async function mo2Supplies(env,body,origin){
  const stockRows=body.items,customRows=body.customItems??[];
  assert(Array.isArray(stockRows)&&Array.isArray(customRows),'Supply lines must be lists');
  const medical=body.department==='medical',greenhouse=body.department==='greenhouse';
  assert(body.department===undefined||medical||greenhouse,'Unknown supplies department');
  if(greenhouse){
    assert(stockRows.length>0&&stockRows.every(row=>row&&MO2_GREENHOUSE_SUPPLIES.has(row.sku)),
      'Greenhouse purchases must contain Rolling Paper, Water or Plant Nutrition only');
    assert(customRows.length===0&&body.deliveryFee!==true,
      'Greenhouse purchases cannot include custom receipt items or a delivery fee');
  }
  if(medical){
    assert(stockRows.length>0&&stockRows.every(row=>row&&MO2_MEDICAL_SKUS.has(row.sku)),
      'Medical Bay purchases must contain registered medical supplies only');
    assert(customRows.length===0&&body.deliveryFee!==true,
      'Medical Bay purchases cannot include custom receipt items or a delivery fee');
  }
  assert(stockRows.length+customRows.length>=1&&stockRows.length+customRows.length<=20,
    'Choose between 1 and 20 total receipt items');
  assert(body.deliveryFee===undefined||typeof body.deliveryFee==='boolean','Invalid delivery fee selection');
  const stockInfo=stockRows.length?mo2Rows(stockRows):{items:[],total:0};
  const items=stockInfo.items;
  let customSubtotalCents=0;
  const customItems=customRows.map((row,index)=>{
    assert(row&&typeof row==='object'&&!Array.isArray(row),'Invalid custom item '+(index+1));
    const name=mo2Text(row.name,55,'Custom item name',true);
    const quantity=mo2Count(row.quantity,'Custom item quantity');
    const unitCents=mo2Cents(row.unitCost,'Custom item unit cost');
    const lineCents=Math.round(quantity*unitCents);
    assert(Number.isSafeInteger(lineCents),'Custom item total is too large');
    customSubtotalCents+=lineCents;
    return {name,quantity,unitCents,lineCents,receiptOnly:true};
  });
  const deliveryFeeCents=body.deliveryFee===true?500:0;
  const subtotalCents=stockInfo.total+customSubtotalCents;
  const total=subtotalCents+deliveryFeeCents;
  assert(total<=MO2_MAX_COST,'Total spending too large');
  const status=mo2Status(body.paymentStatus);
  const d={id:mo2NewId(body.id),kind:'supplies',actor:name(body.actor),
    department:medical?'medical':greenhouse?'greenhouse':'',payee:mo2Text(body.payee||body.actor,80,'Person to reimburse',true),
    product:'',items,customItems,deliveryFeeCents,subtotalCents,
    totalCents:total,amountCents:total,
    bankDelta:status==='paid'?-total:0,status,
    notes:mo2Text(body.notes,400,'Notes'),vendor:mo2Text(body.vendor,80,'Seller')};
  // Custom shop items and delivery are money-only receipt lines: never inventory moves.
  const moves=items.map(x=>({sku:x.sku,delta:x.quantity}));
  const description=[
    items.length?'**Registered stock items**\n'+mo2ItemLines(items):'',
    customItems.length?'**Custom receipt-only items (NOT added to stock)**\n'+mo2ItemLines(customItems):'',
    '**Subtotal:** '+mo2Money(subtotalCents),
    '**Delivery:** '+(deliveryFeeCents?mo2Money(deliveryFeeCents):'FREE ($0.00)'),
    '**TOTAL:** '+mo2Money(total),
    d.vendor?'**Bought from:** '+md(d.vendor):'',
    '**Reimburse:** '+md(d.payee),
    medical&&items.some(item=>item.unitCents===0)?'*Medical supply prices are placeholders ($0.00) until confirmed; the recorded receipt amount is not automatically repriced later.*':''
  ].filter(Boolean).join('\n\n');
  const embed=mo2Receipt(medical?"TINK'S MEDICAL BAY • SUPPLY INTAKE":greenhouse?"ICE & FROST'S GREENHOUSE • SUPPLY PURCHASE":'SUPPLIES PURCHASE RECEIPT',d,
    `${status.toUpperCase()} ${d.bankDelta?mo2Signed(d.bankDelta):'• pending bank payout'}`,
    mo2StockDescription(moves),description);
  return mo2Commit(env,d,moves,embed,origin);
}

/* Shared RP storefront: Molly, all six Medical Bay items and five joints.
 * Family Shop prices: Armour Plates and Armour Repair Kits $900 each, Molly $100, bandages free, joints $10, other medical $50.
 * These are outgoing stock sales, NOT Medical Bay supplier purchases.
 */
async function moShopBuy(env,body,origin){
 const rows=body.items;
 assert(Array.isArray(rows)&&rows.length>=1&&rows.length<=20,
  'Select between one and twenty shop items.');
 const seen=new Set();
 const items=rows.map(row=>{
  assert(row&&typeof row==='object','Invalid shop item');
  const sku=row.sku;
  assert(Object.prototype.hasOwnProperty.call(MO_SHOP_PRICES,sku),'Item not sold in this shop');
  assert(!seen.has(sku),'Only one line per shop item is allowed');
  seen.add(sku);
  const quantity=integer(row.quantity,'Shop item quantity');
  return {sku,quantity,unitCents:MO_SHOP_PRICES[sku],
   name:MO2_MEDICAL_CATALOG[sku]||MO2_GREENHOUSE_JOINTS[sku]||MO2_SHOP_EQUIPMENT[sku]||'Molly Pills',
   lineCents:quantity*MO_SHOP_PRICES[sku]};
 });
 const mission=body.mission===true?mo2Text(body.missionName,90,'Mission name',true):'';
 if(mission)for(const item of items){item.listCents=item.unitCents;item.unitCents=0;item.lineCents=0;}
 const total=items.reduce((sum,p)=>sum+p.lineCents,0);
 assert(total<=MO2_MAX_COST&&Number.isSafeInteger(total),'Shop receipt too large');
 // A free-only order is a stock issue, never an unpaid debt or bank receipt.
 // Mixed carts still follow the selected paid/pending/unpaid status.
 const status=total===0?'na':mo2Status(body.paymentStatus);
 const d={id:mo2NewId(body.id),kind:'molly_buy',action:'sale',product:'shop',mission,
  actor:name(body.actor),seller:mo2Text(body.seller||body.actor,80,'Seller',true),
  source:mo2Text(body.buyer,80,'Buyer name',true),items,
  quantity:items.reduce((sum,item)=>sum+item.quantity,0),
  amountCents:total,bankDelta:status==='paid'?total:0,status,
  notes:mo2Text(body.notes??'',400,'Shop notes')};
 const old=await mo2Existing(env,d.id);
 if(old)return mo2Duplicate(old,d.id,origin);
 // The transaction only inserts a shop receipt if EVERY SKU has enough
 // inventory. Stock moves and original payment receipt are one D1 batch.
 const check=await deskAllowance(env,d.source,items);
 const conditions=check.guard+' AND '+items.map(()=>'(SELECT COALESCE(SUM(delta),0) FROM mo_stock_moves WHERE sku=?)>=?').join(' AND ');
 const guardArgs=items.flatMap(item=>[item.sku,item.quantity]);
 const insert=env.DB.prepare(MO2_EVENT_INSERT.replace('VALUES(?,?,?,?,?,?,?,?,?,?,?)',
  'SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE '+conditions))
   .bind(d.id,d.kind,d.product,d.actor,d.action,d.quantity,d.amountCents,
     d.bankDelta,d.status,null,JSON.stringify(d),...check.args,...guardArgs);
 const moves=items.map(item=>env.DB.prepare(`INSERT INTO mo_stock_moves(event_id,sku,delta)
  SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM mo_events WHERE id=? AND kind='molly_buy' AND product='shop')`)
   .bind(d.id,item.sku,-item.quantity,d.id));
 let result;
 try{result=await env.DB.batch([insert,...moves]);}
 catch(e){const already=await mo2Existing(env,d.id);if(already)return mo2Duplicate(already,d.id,origin);throw e;}
 assert(result[0]?.meta?.changes===1&&moves.every((_,i)=>result[i+1]?.meta?.changes===1),
  'Not enough stock for one of the selected items. Refresh shop stock before selling.',409);
 const embed=mo2Receipt(mission?'MISSION ISSUE • '+md(mission):'MIDNIGHT ORDER • FAMILY SHOP',d,
   total===0?'FREE • No payment required':status==='paid'?'Paid to joint bank':'Not paid yet • receivable',
   mo2StockDescription(items.map(i=>({sku:i.sku,delta:-i.quantity}))),
   items.map(i=>`• ${md(i.name)} × ${i.quantity} • ${mo2Money(i.lineCents)}`).join('\n')+
   '\nBuyer: '+md(d.source)+' • Seller: '+md(d.seller));
 const sent=await postDiscord(env,embed);
 await env.DB.prepare('UPDATE mo_events SET discord_status=? WHERE id=?').bind(sent?'posted':'failed',d.id).run();
 return json({ok:true,recorded:true,reportId:d.id,totalCents:total,
  bankDeltaCents:d.bankDelta,stockUpdated:true,discordPosted:sent},200,origin);
}

async function mo2MollyBuy(env,body,origin){
  // This is a SALE of existing group stock to a member, not buying stock from the member.
  assert(!Object.prototype.hasOwnProperty.call(body,'addStock'),'This is now a Molly sale. Refresh the website to use the updated form.');
  const quantity=integer(body.quantity,'Molly pill quantity'),status=mo2Status(body.paymentStatus);
  const total=quantity*MO2_MOLLY_BUY_CENTS;
  assert(total<=MO2_MAX_COST,'Molly sale value too large');
  const d={id:mo2NewId(body.id),kind:'molly_buy',actor:name(body.actor),product:'molly',action:'sale',quantity,unitCents:MO2_MOLLY_BUY_CENTS,amountCents:total,bankDelta:status==='paid'?total:0,status,source:mo2Text(body.source,80,'Member buying Molly',true),seller:mo2Text(body.seller||body.actor,80,'Member who made the sale',true),notes:mo2Text(body.notes,400,'Notes')};
  const check=await deskAllowance(env,d.source,[{sku:'product:molly',quantity}]);
  const moves=[{sku:'product:molly',delta:-quantity}];
  const desc=`**${quantity} Molly pills × $100 = ${mo2Money(total)}**\nSold FROM shared group stock to a member.\n**Sale recorded for:** ${md(d.seller)}\n${d.source?'**Member buying:** '+md(d.source):''}\n${status==='paid'?'**Payment received and added to the joint bank.**':'**Payment still owed to the group.**'}`;
  return mo2Commit(env,d,moves,mo2Receipt('MOLLY SOLD TO MEMBER • $100 EACH',d,status.toUpperCase()+' '+(d.bankDelta?mo2Signed(d.bankDelta):'• money owed TO group'),mo2StockDescription(moves),desc),origin,check);
}
async function mo2Withdrawal(env,body,origin){
  const p=mo2Product(body.product),action=body.action;
  assert(action==='sell'||action==='use','Choose sell or use');
  const quantity=integer(body.quantity,'Stock taken out');
  const unitCents=action==='sell'?mo2Cents(body.unitPrice,'Sale price'):0;
  const total=quantity*unitCents;
  assert(total<=MO2_MAX_COST,'Sale total too large');
  const status=action==='sell'?mo2Status(body.paymentStatus):'na';
  const d={id:mo2NewId(body.id),kind:'withdrawal',actor:name(body.actor),product:p,action,quantity,unitCents,amountCents:total,bankDelta:status==='paid'?total:0,status,recipient:mo2Text(body.recipient,80,'Recipient'),notes:mo2Text(body.notes,400,'Notes')};
  const moves=[{sku:'product:'+p,delta:-quantity}];
  return mo2Commit(env,d,moves,mo2Receipt(`${MO2_PRODUCTS[p].toUpperCase()} TAKEN TO ${action==='sell'?'SELL':'USE'}`,d,action==='use'?'No bank movement':`${status.toUpperCase()} ${d.bankDelta?mo2Signed(d.bankDelta):'• awaiting sale money'}`,mo2StockDescription(moves),`${quantity} ${MO2_PRODUCTS[p]} • ${action==='sell'?'Expected sale '+mo2Money(total):'Family use / no payment'}${d.recipient?'\n**Recipient:** '+md(d.recipient):''}`),origin);
}
async function mo2Bank(env,body,origin){
  const action=body.action;
  if(action==='set'){
    // Set a recorded amount via an auditable delta, not by deleting old ledger history.
    const total=mo2Cents(body.amount,'New bank balance');
    const expected=body.expectedBalanceCents;
    assert(Number.isSafeInteger(expected),'Refresh the bank page before setting its balance',409);
    const d={id:mo2NewId(body.id),kind:'bank',actor:name(body.actor),product:'',action:'set',amountCents:total,bankDelta:0,status:'paid',reason:mo2Text(body.reason,180,'Reason',true),notes:mo2Text(body.notes,400,'Notes')};
    const old=await mo2Existing(env,d.id);if(old)return mo2Duplicate(old,d.id,origin);
    const current=await env.DB.prepare('SELECT COALESCE(SUM(bank_delta_cents),0) AS balance FROM mo_events').first();
    const previous=Number(current?.balance)||0;
    assert(previous===expected,'The bank balance changed. Refresh and try again.',409);
    d.previousBalanceCents=previous;d.targetBalanceCents=total;d.bankDelta=total-previous;
    // Atomic conditional INSERT protects against adjustments based on stale browser values.
    const sql=MO2_EVENT_INSERT.replace('VALUES(?,?,?,?,?,?,?,?,?,?,?)','SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE ?=(SELECT COALESCE(SUM(bank_delta_cents),0) FROM mo_events)');
    try{
      const result=await env.DB.prepare(sql).bind(d.id,d.kind,d.product,d.actor,d.action,0,d.amountCents,d.bankDelta,d.status,null,JSON.stringify(d),expected).run();
      assert(result.meta?.changes===1,'The bank balance changed. Refresh and try again.',409);
    }catch(error){
      const duplicate=await mo2Existing(env,d.id);if(duplicate)return mo2Duplicate(duplicate,d.id,origin);
      throw error;
    }
    const embed=mo2Receipt('JOINT BANK • EXACT BALANCE SET',d,mo2Signed(d.bankDelta),'',`**Old balance:** ${mo2Money(previous)}\n**New balance:** ${mo2Money(total)}\n**Adjustment:** ${mo2Signed(d.bankDelta)}\n**Reason:** ${md(d.reason)}\nAll previous transactions are preserved.`);
    const sent=await postDiscord(env,embed);
    await env.DB.prepare('UPDATE mo_events SET discord_status=? WHERE id=?').bind(sent?'posted':'failed',d.id).run();
    return json({ok:true,recorded:true,reportId:d.id,discordPosted:sent,bankDeltaCents:d.bankDelta},200,origin);
  }
  assert(action==='deposit'||action==='withdraw','Choose a bank deposit or withdrawal');
  const total=mo2Cents(body.amount,'Bank amount');assert(total>0,'Enter a positive amount');
  const d={id:mo2NewId(body.id),kind:'bank',actor:name(body.actor),product:'',action,amountCents:total,bankDelta:action==='deposit'?total:-total,status:'paid',reason:mo2Text(body.reason,180,'Reason',true),notes:mo2Text(body.notes,400,'Notes')};
  const embed=mo2Receipt('JOINT BANK • '+action.toUpperCase(),d,mo2Signed(d.bankDelta),'',`**Reason:** ${md(d.reason)}\n**Bank change:** ${mo2Signed(d.bankDelta)}`);
  return mo2Commit(env,d,[],embed,origin);
}
/* A completed grow is one atomic ledger transaction: each actual material used
   is deducted and all finished joint varieties are added together. No invented
   fixed recipe/yield or bank movement. Old greenhouse-roll reports still work. */
async function mo2GreenhouseGrow(env,body,origin){
  const id=mo2NewId(body.id),actor=name(body.actor);
  const water=mo2Count(body.waterUsed,'Water used');
  const nutrients=mo2Count(body.plantNutritionUsed,'Plant Nutrition used');
  const paper=mo2Count(body.rollingPaperUsed,'Rolling Paper used');
  assert(Number.isInteger(paper),'Rolling Paper used must be a whole number');
  assert(Array.isArray(body.joints)&&body.joints.length>=1&&body.joints.length<=5,
    'Select at least one joint variety grown, up to five varieties');
  const seen=new Set();
  const joints=body.joints.map((row)=>{
    assert(row&&typeof row==='object'&&!Array.isArray(row),'Invalid joint row');
    const sku=mo2Sku(row.sku);
    assert(MO2_GREENHOUSE_JOINT_SKUS.has(sku),'Select a registered joint variety');
    assert(!seen.has(sku),'A joint variety can appear only once per grow');
    seen.add(sku);
    const quantity=mo2Count(row.quantity,'Joints made');
    assert(Number.isInteger(quantity),'Joint yield must use whole joints');
    return {sku,name:MO2_GREENHOUSE_JOINTS[sku],quantity};
  });
  const totalJoints=joints.reduce((n,row)=>n+row.quantity,0);
  assert(totalJoints<=1000000,'Total joints made must be 1,000,000 or fewer');
  assert(paper>=totalJoints,'At least one Rolling Paper is required per finished joint. Enter extra sheets if some were wasted.');
  const label=mo2Text(body.growLabel,65,'Grow label');
  const notes=mo2Text(body.notes,400,'Grow notes');
  const moves=[
    {sku:'ing:water',delta:-water},
    {sku:'ing:plant_nutrition',delta:-nutrients},
    {sku:'ing:rolling_paper',delta:-paper},
    ...joints.map(row=>({sku:row.sku,delta:row.quantity}))
  ].filter(row=>row.delta!==0);
  const d={id,kind:'stock',actor,action:'greenhouse_grow',product:'',
    quantity:totalJoints,joints,waterUsed:water,plantNutritionUsed:nutrients,
    rollingPaperUsed:paper,amountCents:0,bankDelta:0,status:'na',
    growLabel:label,reason:'Completed multi-variety grow',notes};
  const existing=await mo2Existing(env,id);
  if(existing)return mo2Duplicate(existing,id,origin);
  // Conditional event creation and all stock moves happen in one D1 batch.
  // This protects against overlapping growers or stale browser inventory.
  const conditions=[
    {sku:'ing:water',used:water},
    {sku:'ing:plant_nutrition',used:nutrients},
    {sku:'ing:rolling_paper',used:paper}
  ];
  const checks=conditions.map(row=>
    '(?=0 OR COALESCE((SELECT SUM(delta) FROM mo_stock_moves WHERE sku=\''+row.sku+'\'),0)>=?)').join(' AND ');
  const conditional=MO2_EVENT_INSERT.replace('VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    'SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE '+checks);
  const bind=[id,d.kind,d.product,d.actor,d.action,d.quantity,0,0,d.status,null,JSON.stringify(d)];
  for(const row of conditions)bind.push(row.used,row.used);
  const insert=env.DB.prepare(conditional).bind(...bind);
  const updates=moves.map(move=>env.DB.prepare(
    'INSERT INTO mo_stock_moves(event_id,sku,delta) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM mo_events WHERE id=? AND action=?)'
  ).bind(id,move.sku,move.delta,id,'greenhouse_grow'));
  let results;
  try{results=await env.DB.batch([insert,...updates]);}
  catch(error){
    const duplicate=await mo2Existing(env,id);
    if(duplicate)return mo2Duplicate(duplicate,id,origin);
    throw error;
  }
  assert(results[0]?.meta?.changes===1&&results.slice(1).every(result=>result.meta?.changes===1),
    'Not enough Water, Plant Nutrition or Rolling Paper. Refresh the Greenhouse and check ingredient stock.',409);
  try{await moCheckInventoryAlerts(env);}catch(error){console.error('Greenhouse stock alert failed',String(error));}
  const lines=[
    '**Joint varieties made:**',
    ...joints.map(row=>'• '+md(row.name)+': **+'+row.quantity+'**'),
    '**Water used:** '+water,
    '**Plant Nutrition used:** '+nutrients,
    '**Rolling Paper used:** '+paper,
    label?'**Grow label:** '+md(label):'',
    '*All ingredients are actual grower-entered quantities. At least one Rolling Paper per joint; additional sheets may be recorded. No fixed Water/Fertiliser recipe or bank movement.*'
  ].filter(Boolean).join('\n').slice(0,3800);
  const embed=mo2Receipt("ICE & FROST'S GREENHOUSE • COMPLETED GROW",d,
    'No bank movement (materials were already purchased)',mo2StockDescription(moves),lines);
  const sent=await postDiscord(env,embed);
  await env.DB.prepare('UPDATE mo_events SET discord_status=? WHERE id=?').bind(sent?'posted':'failed',id).run();
  return json({ok:true,recorded:true,reportId:id,discordPosted:sent,
    bankDeltaCents:0,stockUpdated:true,jointsMade:totalJoints},200,origin);
}

async function mo2GreenhouseRoll(env,body,origin){
  const id=mo2NewId(body.id),sku=mo2Sku(body.sku);
  assert(MO2_GREENHOUSE_JOINT_SKUS.has(sku),'Choose a registered Greenhouse joint variety');
  const quantity=mo2Count(body.quantity,'Joints rolled');
  assert(Number.isInteger(quantity),'Joint quantities must be whole numbers');
  const previous=await mo2Existing(env,id);
  if(previous)return mo2Duplicate(previous,id,origin);
  const d={id,kind:'stock',actor:name(body.actor),action:'greenhouse_roll',product:'',
    sku,quantity,delta:quantity,paperUsed:quantity,amountCents:0,bankDelta:0,status:'na',
    reason:'Rolled joint inventory',notes:mo2Text(body.notes,400,'Notes')};
  const conditional=MO2_EVENT_INSERT.replace('VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    "SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COALESCE(SUM(delta),0) FROM mo_stock_moves WHERE sku='ing:rolling_paper')>=?");
  const insert=env.DB.prepare(conditional).bind(
    d.id,d.kind,d.product,d.actor,d.action,d.quantity,0,0,d.status,null,JSON.stringify(d),quantity);
  const movePaper=env.DB.prepare(`INSERT INTO mo_stock_moves(event_id,sku,delta)
    SELECT ?,'ing:rolling_paper',? WHERE EXISTS(SELECT 1 FROM mo_events WHERE id=? AND action='greenhouse_roll')`)
    .bind(id,-quantity,id);
  const moveJoint=env.DB.prepare(`INSERT INTO mo_stock_moves(event_id,sku,delta)
    SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM mo_events WHERE id=? AND action='greenhouse_roll')`)
    .bind(id,sku,quantity,id);
  let result;
  try{result=await env.DB.batch([insert,movePaper,moveJoint]);}
  catch(err){
    const duplicate=await mo2Existing(env,id);
    if(duplicate)return mo2Duplicate(duplicate,id,origin);
    throw err;
  }
  assert(result[0]?.meta?.changes===1&&result[1]?.meta?.changes===1&&result[2]?.meta?.changes===1,
    'Not enough Rolling Paper in stock. Refresh the Greenhouse and buy or count the missing sheets.',409);
  try{await moCheckInventoryAlerts(env);}catch(e){console.error('Greenhouse inventory alert failed',String(e));}
  const detail='**Joint variety:** '+md(MO2_GREENHOUSE_JOINTS[sku])+
    '\n**Joints recorded:** '+quantity+
    '\n**Rolling Paper consumed:** '+quantity+' (1 per joint)'+
    '\n**Water / Plant Nutrition:** no additional consumption from rolling alone.';
  const embed=mo2Receipt("ICE & FROST'S GREENHOUSE • JOINTS ROLLED",d,'No bank movement',
    mo2StockDescription([{sku:'ing:rolling_paper',delta:-quantity},{sku,delta:quantity}]),detail);
  const sent=await postDiscord(env,embed);
  await env.DB.prepare('UPDATE mo_events SET discord_status=? WHERE id=?').bind(sent?'posted':'failed',id).run();
  return json({ok:true,recorded:true,reportId:id,discordPosted:sent,bankDeltaCents:0,stockUpdated:true},200,origin);
}

async function mo2Stock(env,body,origin){
  const sku=mo2Sku(body.sku),delta=body.delta,medicalUse=body.action==='medical_use',
    greenhouseIn=body.action==='greenhouse_in',greenhouseOut=body.action==='greenhouse_out';
  assert(body.action===undefined||medicalUse||greenhouseIn||greenhouseOut,'Unknown stock action');
  assert(typeof delta==='number'&&Number.isFinite(delta)&&Math.abs(delta)>=.001&&Math.abs(delta)<=1000000&&Math.abs(delta*1000-Math.round(delta*1000))<0.00001,'Enter a non-zero stock adjustment');
  if(MO2_MEDICAL_SKUS.has(sku)||MO2_GREENHOUSE_JOINT_SKUS.has(sku)||MO2_SHOP_EQUIPMENT_SKUS.has(sku)||sku==='ing:rolling_paper')
    assert(Number.isInteger(delta),'Medical and greenhouse stock items require whole item counts');
  if(medicalUse)assert(MO2_MEDICAL_SKUS.has(sku)&&delta<0,'Medical use must remove a registered medical supply');
  if(greenhouseIn||greenhouseOut){
    assert(MO2_GREENHOUSE_JOINT_SKUS.has(sku),'Greenhouse joint intake and removal require a registered joint variety');
    assert(greenhouseIn?delta>0:delta<0,'Choose a positive joint intake or negative joint removal');
  }
  const d={id:mo2NewId(body.id),kind:'stock',actor:name(body.actor),product:sku.startsWith('product:')?sku.slice(8):'',action:medicalUse?'medical_use':greenhouseIn?'greenhouse_in':greenhouseOut?'greenhouse_out':'',sku,quantity:delta,delta,amountCents:0,bankDelta:0,status:'na',reason:mo2Text(body.reason,180,'Reason',true),notes:mo2Text(body.notes,400,'Notes')};
  const title=medicalUse?"TINK'S MEDICAL BAY • STOCK USED":
    greenhouseIn?"ICE & FROST'S GREENHOUSE • JOINTS ADDED":
    greenhouseOut?"ICE & FROST'S GREENHOUSE • JOINTS REMOVED":'STOCK CORRECTION';
  const embed=mo2Receipt(title,d,'No bank movement',mo2StockDescription([{sku,delta}]),`**Reason:** ${md(d.reason)}`);
  if(!(medicalUse||greenhouseOut))return mo2Commit(env,d,[{sku,delta}],embed,origin);

  // Atomically ensure medical stock cannot be used twice from stale browser tabs.
  // The conditional insert and stock move run together inside D1's batch transaction.
  const prior=await mo2Existing(env,d.id);
  if(prior)return mo2Duplicate(prior,d.id,origin);
  const required=-delta;
  const conditional=MO2_EVENT_INSERT.replace('VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    'SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COALESCE(SUM(delta),0) FROM mo_stock_moves WHERE sku=?)>=?');
  const insert=env.DB.prepare(conditional).bind(d.id,d.kind,d.product,d.actor,d.action,d.quantity,0,0,d.status,null,JSON.stringify(d),sku,required);
  const move=env.DB.prepare(`INSERT INTO mo_stock_moves(event_id,sku,delta)
    SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM mo_events WHERE id=? AND kind='stock' AND action=?)`)
    .bind(d.id,sku,delta,d.id,d.action);
  let results;
  try{results=await env.DB.batch([insert,move]);}
  catch(error){
    const duplicate=await mo2Existing(env,d.id);
    if(duplicate)return mo2Duplicate(duplicate,d.id,origin);
    throw error;
  }
  assert(results[0]?.meta?.changes===1&&results[1]?.meta?.changes===1,
    'Not enough stock recorded. Refresh the Greenhouse or Medical Bay and check the quantity.',409);
  try{await moCheckInventoryAlerts(env);}catch(e){console.error('Medical stock alert check failed',String(e));}
  const sent=await postDiscord(env,embed);
  await env.DB.prepare('UPDATE mo_events SET discord_status=? WHERE id=?').bind(sent?'posted':'failed',d.id).run();
  return json({ok:true,recorded:true,reportId:d.id,discordPosted:sent,bankDeltaCents:0,stockUpdated:true},200,origin);
}

/* Set a physically counted exact stock quantity using a conditional ledger delta.
   This keeps every prior receipt and prevents a stale browser from overwriting
   stock changed by another person since the last refresh. */
async function mo2SetExactStock(env,body,origin){
  const sku=mo2Sku(body.sku),actor=name(body.actor),id=mo2NewId(body.id);
  const duplicate=await mo2Existing(env,id);
  if(duplicate)return mo2Duplicate(duplicate,id,origin);
  const exact=mo2Count(body.exactQuantity,'Exact stock quantity',true);
  const expected=body.expectedQuantity;
  assert(typeof expected==='number'&&Number.isFinite(expected)&&Math.abs(expected)<=1000000&&
    Math.abs(expected*1000-Math.round(expected*1000))<.00001,
    'Refresh stock before setting an exact quantity',409);
  if(sku.startsWith('product:')||sku==='ing:brick'||MO2_MEDICAL_SKUS.has(sku)||MO2_GREENHOUSE_JOINT_SKUS.has(sku)||MO2_SHOP_EQUIPMENT_SKUS.has(sku)||sku==='ing:rolling_paper')
    assert(Number.isInteger(exact),'Finished products, medical supplies and chest bricks must be whole numbers');
  const reason=mo2Text(body.reason,180,'Reason for stock count',true);
  const notes=mo2Text(body.notes,400,'Notes');
  const product=sku.startsWith('product:')?sku.slice(8):null;
  const currentSql=`COALESCE((SELECT SUM(delta) FROM mo_stock_moves WHERE sku=?),0)
    +COALESCE((SELECT SUM(movement) FROM reports
      WHERE product=? AND type IN ('production','withdrawal')),0)`;
  const currentRow=await env.DB.prepare('SELECT '+currentSql+' AS quantity').bind(sku,product).first();
  const current=Number((Number(currentRow?.quantity)||0).toFixed(3));
  assert(current===expected,'Stock changed since this page was loaded. Refresh to see the new amount before trying again.',409);
  const delta=Number((exact-current).toFixed(3));
  assert(Math.abs(delta)<=1000000,'Stock correction is too large');
  if(delta===0)return json({ok:true,recorded:false,unchanged:true,sku,exactQuantity:exact,
    previousQuantity:current,stockDelta:0,discordPosted:false},200,origin);
  const d={id,kind:'stock',product:product||'',actor,action:'set_exact',
    sku,quantity:delta,delta,previousQuantity:current,exactQuantity:exact,
    amountCents:0,bankDelta:0,status:'na',reason,notes};
  const insertSql=MO2_EVENT_INSERT.replace('VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    'SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE ROUND(('+currentSql+')*1000)=?');
  const insert=env.DB.prepare(insertSql).bind(
    d.id,d.kind,d.product,d.actor,d.action,d.quantity,0,0,d.status,null,
    JSON.stringify(d),sku,product,Math.round(expected*1000));
  const move=env.DB.prepare(`INSERT INTO mo_stock_moves(event_id,sku,delta)
    SELECT ?,?,? WHERE EXISTS
      (SELECT 1 FROM mo_events WHERE id=? AND kind='stock' AND action='set_exact')`)
    .bind(d.id,sku,delta,d.id);
  let results;
  try{results=await env.DB.batch([insert,move]);}
  catch(error){const duplicate=await mo2Existing(env,d.id);
    if(duplicate)return mo2Duplicate(duplicate,d.id,origin);
    throw error;
  }
  assert(results[0]?.meta?.changes===1&&results[1]?.meta?.changes===1,
    'Stock changed while saving. Refresh and review the amount before trying again.',409);
  const details='**SKU:** '+md(sku)+
    '\n**Previous recorded quantity:** '+current+
    '\n**Exact physical quantity:** '+exact+
    '\n**Adjustment:** '+(delta>0?'+':'')+delta+
    '\n**Reason:** '+md(reason)+
    '\nExisting receipts and production history remain intact.'+
    (sku==='ing:brick'?'\nChest brick count affects the 9–12 bag estimate; no new Coke Run wage is added.':'')+
    (sku==='product:coke'?'\nThis is COUNTED Coke bags only; bricks in the chest remain estimated separately.':'');
  try{await moCheckInventoryAlerts(env);}catch(e){console.error('Exact stock alert check failed',String(e));}
  const embed=mo2Receipt('STOCK • EXACT PHYSICAL COUNT',d,'No bank movement',
    mo2StockDescription([{sku,delta}]),details);
  const sent=await postDiscord(env,embed);
  await env.DB.prepare('UPDATE mo_events SET discord_status=? WHERE id=?')
    .bind(sent?'posted':'failed',d.id).run();
  return json({ok:true,recorded:true,reportId:d.id,sku,previousQuantity:current,
    exactQuantity:exact,stockDelta:delta,bankDeltaCents:0,discordPosted:sent},200,origin);
}

function mo2BankSign(k){return k==='withdrawal'?1:-1;}
async function mo2Payment(env,body,origin){
  const d={id:ref(body.id,'PC'),kind:'payment',actor:name(body.actor),relatedId:ref(body.reportId),status:body.paymentStatus,notes:mo2Text(body.notes,400,'Notes')};
  assert(d.status==='paid'||d.status==='unpaid','Choose Paid or Not Paid');
  const old=await mo2Existing(env,d.id);if(old)return mo2Duplicate(old,d.id,origin);
  const target=await env.DB.prepare('SELECT id,kind,product,actor,action,amount_cents,payment_status,details_json FROM mo_events WHERE id=?').bind(d.relatedId).first();
  assert(target&&['production','supplies','molly_buy','withdrawal'].includes(target.kind),'Use a valid production, supplies, Molly member sale or stock sale reference.',404);
  assert(target.kind!=='withdrawal'||target.action==='sell','Only sales can have payment confirmations');
  assert(Number(target.amount_cents)>0,'The referenced report has no payment due');
  assert(target.payment_status!=='na','This report does not require payment');
  const direction=(target.kind==='withdrawal'||(target.kind==='molly_buy'&&target.action==='sale'))?'in':'out';
  const sign=direction==='in'?1:-1;
  const details=JSON.parse(target.details_json||'{}');
  d.person=direction==='in'?(details.source||details.recipient||'Buyer not recorded'):(details.payee||target.actor);
  d.direction=direction;
  const previous=target.payment_status==='paid'?sign*Number(target.amount_cents):0;
  const next=d.status==='paid'?sign*Number(target.amount_cents):0;
  d.bankDelta=next-previous;d.amountCents=Number(target.amount_cents);d.action='confirm';d.product=target.product||'';
  // Selecting the status already recorded must never deduct or credit the bank again.
  if(d.status===target.payment_status)return json({ok:true,recorded:false,unchanged:true,alreadySettled:true,reportId:d.relatedId,bankDeltaCents:0,paymentStatus:d.status,discordPosted:false},200,origin);
  const safeInsert=MO2_EVENT_INSERT.replace('VALUES(?,?,?,?,?,?,?,?,?,?,?)',"SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM mo_events WHERE id=? AND payment_status=?)");
  const insert=env.DB.prepare(safeInsert).bind(d.id,d.kind,d.product,d.actor,d.action,0,d.amountCents,d.bankDelta,d.status,d.relatedId,JSON.stringify(d),d.relatedId,target.payment_status);
  const update=env.DB.prepare('UPDATE mo_events SET payment_status=? WHERE id=? AND payment_status=?').bind(d.status,d.relatedId,target.payment_status);
  try{const results=await env.DB.batch([insert,update]);assert(results[0]?.meta?.changes===1&&results[1]?.meta?.changes===1,'Payment status changed. Refresh and try again.',409);}
  catch(e){const existing=await mo2Existing(env,d.id);if(existing)return mo2Duplicate(existing,d.id,origin);throw e;}
  const change=d.status==='paid'?(direction==='in'?'RECEIVED INTO THE JOINT BANK':'SENT OUT OF THE JOINT BANK'):(direction==='in'?'RECEIVED PAYMENT REVERSED':'SENT PAYMENT REVERSED');
  const detailLines=[
    `**Person:** ${md(d.person)}`,`**Direction:** ${direction==='in'?'Member pays the group':'Group pays the member'}`,
    `**Original receipt:** ${d.relatedId}`,`**Amount:** ${mo2Money(d.amountCents)}`,
    `**Before:** ${target.payment_status.toUpperCase()}`,`**Now:** ${d.status.toUpperCase()}`,
    `**Bank adjustment:** ${mo2Signed(d.bankDelta)}`,`**Confirmed / corrected by:** ${md(d.actor)}`,
    'RP bookkeeping only. This does not actually send in-game money.'
  ].join('\n');
  const embed=mo2Receipt(`PAYMENT ${change}`,d,mo2Signed(d.bankDelta),'',detailLines);
  const sent=await postDiscord(env,embed);await env.DB.prepare('UPDATE mo_events SET discord_status=? WHERE id=?').bind(sent?'posted':'failed',d.id).run();
  return json({ok:true,recorded:true,reportId:d.id,relatedId:d.relatedId,person:d.person,direction,discordPosted:sent,bankDeltaCents:d.bankDelta,paymentStatus:d.status},200,origin);
}
// Delete an RP test report and its linked confirmations atomically.
// Stock and bank figures are sums, so removing the underlying event and its stock moves
// recomputes totals without a second reversal transaction. A zero-value audit event
// remains to identify who deleted it, and Discord receives a removal receipt.
async function mo4DeleteReport(env,body,origin){
  const deletionId=mo2NewId(body.id),actor=name(body.actor);
  const requested=ref(body.reportId,String(body.reportId||'').startsWith('PC-')?'PC':'MO');
  const reason=mo2Text(body.reason,180,'Deletion reason',true);
  assert(body.confirm==='DELETE','Type DELETE to confirm report removal');
  const already=await mo2Existing(env,deletionId);if(already)return mo2Duplicate(already,deletionId,origin);
  let row=await env.DB.prepare('SELECT * FROM mo_events WHERE id=?').bind(requested).first();
  let scope='event';
  if(row){
    assert(row.action!=='deleted','Deletion audit records cannot be removed',409);
    if(row.kind==='payment'&&row.related_id){
      const parent=await env.DB.prepare('SELECT * FROM mo_events WHERE id=?').bind(row.related_id).first();
      if(parent&&parent.action!=='deleted')row=parent;
    }
    assert(!['heist_cash','heist_reverse','run_cash'].includes(row.action),'Correct this cash entry through its original report.',409);
    assert(!['weekly_paid','weekly_plan','weekly_skip','weekly_restore','container'].includes(row.action),'Linked dues and container records cannot be deleted.',409);
  }else{
    row=await env.DB.prepare('SELECT * FROM reports WHERE id=?').bind(requested).first();
    scope='legacy';
    if(row?.type==='payment'&&row.related_id){
      const parent=await env.DB.prepare('SELECT * FROM reports WHERE id=?').bind(row.related_id).first();
      if(parent)row=parent;
    }
    if(!row){
      row=await env.DB.prepare('SELECT * FROM mo_d_collections WHERE id=?').bind(requested).first();
      scope='d_collection';
    }
  }
  assert(row,'Report was not found. Refresh report history.',404);
  // Currency balance is an independent audit ledger. Do not delete a
  // Delirium-crediting collection or a Coke Run after its 800-D claim was paid,
  // as that would leave an unexplained balance change in IronCloud.
  await moIronEnsure(env);
  if(scope==='d_collection'){
    const deposit=await env.DB.prepare('SELECT id FROM mo_iron_events WHERE source_id=?')
      .bind('collect:'+row.id).first();
    assert(!deposit,'This D collection credited IronCloud. Keep its original receipt; use a documented Delirium adjustment rather than deleting it.',409);
  }
  if(scope==='event'&&row.kind==='production'&&row.product==='coke'){
    const claim=await env.DB.prepare('SELECT status FROM mo_iron_claims WHERE run_id=?')
      .bind(row.id).first();
    assert(claim?.status!=='paid',
      'This Coke Run has a PAID 800-D IronCloud claim and cannot be deleted without separate reconciliation.',409);
  }
  const relatedId=row.id;
  const related=scope==='event'
    ?(await env.DB.prepare("SELECT * FROM mo_events WHERE (kind='payment' OR action='run_cash') AND related_id=?").bind(relatedId).all()).results||[]
    :scope==='legacy'?(await env.DB.prepare("SELECT * FROM reports WHERE type='payment' AND related_id=?").bind(relatedId).all()).results||[]:[];
  const moves=scope==='event'?(await env.DB.prepare('SELECT sku,delta FROM mo_stock_moves WHERE event_id=?').bind(relatedId).all()).results||[]:[];
  const oldBank=scope==='event'?(Number(row.bank_delta_cents)||0)+related.reduce((n,x)=>n+(Number(x.bank_delta_cents)||0),0):0;
  const reverseMoves=scope==='event'?moves.map(x=>({sku:x.sku,delta:-Number(x.delta)})):scope==='legacy'&&Number(row.movement)?[{sku:'product:'+row.product,delta:-Number(row.movement)}]:[];
  const oldType=scope==='event'?row.kind:scope==='legacy'?row.type:'D collection';
  const details={id:deletionId,kind:'stock',actor,action:'deleted',relatedId,deletedKind:oldType,deletedScope:scope,deletedActor:row.actor,deletedAt:new Date().toISOString(),reason,deletedReport:row,linkedPayments:related,stockReversal:reverseMoves,bankReversalCents:-oldBank};
  // An audit row is written first if and only if the target still exists. D1.batch is transactional.
  const sourceTable=scope==='event'?'mo_events':scope==='legacy'?'reports':'mo_d_collections';
  const insertAudit=MO2_EVENT_INSERT.replace('VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    `SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM ${sourceTable} WHERE id=?)`);
  const statements=[env.DB.prepare(insertAudit).bind(deletionId,'stock','',actor,'deleted',0,0,0,'na',relatedId,JSON.stringify(details),relatedId)];
  if(scope==='event'){
    if(row.kind==='production'&&row.product==='coke')
      statements.push(env.DB.prepare("DELETE FROM mo_iron_claims WHERE run_id=? AND status='pending'").bind(relatedId));
    statements.push(env.DB.prepare('DELETE FROM mo_stock_moves WHERE event_id=? OR event_id IN (SELECT id FROM mo_events WHERE kind=\'payment\' AND related_id=?)').bind(relatedId,relatedId));
    statements.push(env.DB.prepare("DELETE FROM mo_events WHERE (kind='payment' OR action='run_cash') AND related_id=?").bind(relatedId));
    statements.push(env.DB.prepare('DELETE FROM mo_events WHERE id=?').bind(relatedId));
  }else if(scope==='legacy'){
    statements.push(env.DB.prepare("DELETE FROM reports WHERE type='payment' AND related_id=?").bind(relatedId));
    statements.push(env.DB.prepare('DELETE FROM reports WHERE id=?').bind(relatedId));
  }else{
    statements.push(env.DB.prepare('DELETE FROM mo_d_collections WHERE id=?').bind(relatedId));
    // Do not resurrect an already-overdue reminder from an earlier deleted/old D timer.
    statements.push(env.DB.prepare('UPDATE mo_d_collections SET reminded_at=? WHERE due_at<=? AND reminded_at IS NULL').bind(details.deletedAt,details.deletedAt));
  }
  let results;
  try{results=await env.DB.batch(statements);}
  catch(error){const old=await mo2Existing(env,deletionId);if(old)return mo2Duplicate(old,deletionId,origin);throw error;}
  assert(results[0]?.meta?.changes===1,'This report was already removed. Refresh history.',409);
  const msg=[`**Deleted reference:** ${relatedId}`,`**Type:** ${md(oldType)}`,`**Originally reported by:** ${md(row.actor)}`,
    `**Deleted by:** ${md(actor)}`,`**Reason:** ${md(reason)}`,
    `**Linked payment confirmations removed:** ${related.length}`,`**Bank effect removed:** ${mo2Signed(-oldBank)}`,
    reverseMoves.length?'**Stock effects removed:** '+mo2StockDescription(reverseMoves):'**Stock effects removed:** none',
    'The original record was removed from the active ledger; this deletion audit remains. Earlier Discord receipts are not deleted.'].join('\n');
  const audit={id:deletionId,actor,relatedId,notes:reason};
  if(reverseMoves.length)try{await moCheckInventoryAlerts(env);}catch(e){console.error('Deletion stock alert check failed',String(e));}
  const embed=mo2Receipt('REPORT DELETED',audit,'Stock and bank recalculated','',msg);
  const sent=await postDiscord(env,embed);
  await env.DB.prepare('UPDATE mo_events SET discord_status=? WHERE id=?').bind(sent?'posted':'failed',deletionId).run();
  return json({ok:true,deleted:true,recorded:true,reportId:deletionId,deletedReportId:relatedId,linkedPaymentsDeleted:related.length,bankDeltaCents:-oldBank,discordPosted:sent},200,origin);
}

/* Read-only finance audit. Calculate receipt settlement independently from bank event sums,
   so a payment marked PAID but missing its bank movement is detectable. */
async function moMoneyAudit(env,origin,pageRaw=0){
  const page=Math.max(0,Math.min(10000,Math.floor(Number(pageRaw)||0))),pageSize=150;
  const receiptCte=`WITH receipts AS (
    SELECT o.id,o.kind,o.product,o.action,o.actor,o.details_json,o.created_at,
      o.amount_cents,o.payment_status,
      CASE WHEN (o.kind='molly_buy' AND o.action='sale')
                OR (o.kind='withdrawal' AND o.action='sell') THEN 1 ELSE -1 END AS sign,
      o.bank_delta_cents+COALESCE((
        SELECT SUM(p.bank_delta_cents) FROM mo_events p
        WHERE p.kind='payment' AND p.related_id=o.id
      ),0) AS moved
    FROM mo_events o
    WHERE o.amount_cents>0 AND (
      o.kind IN ('production','supplies','molly_buy')
      OR (o.kind='withdrawal' AND o.action='sell')
    )
  )`;
  const summary=await env.DB.prepare(receiptCte+`
    SELECT
      COUNT(*) AS receipt_count,
      COALESCE(SUM(CASE WHEN payment_status='paid' AND sign=1 THEN amount_cents ELSE 0 END),0) AS settled_income,
      COALESCE(SUM(CASE WHEN payment_status='paid' AND sign=-1 THEN amount_cents ELSE 0 END),0) AS settled_expenses,
      COALESCE(SUM(CASE WHEN payment_status<>'paid' AND sign=1 THEN amount_cents ELSE 0 END),0) AS unpaid_income,
      COALESCE(SUM(CASE WHEN payment_status<>'paid' AND sign=-1 THEN amount_cents ELSE 0 END),0) AS unpaid_expenses,
      SUM(CASE WHEN payment_status<>'paid' AND sign=1 THEN 1 ELSE 0 END) AS unpaid_income_count,
      SUM(CASE WHEN payment_status<>'paid' AND sign=-1 THEN 1 ELSE 0 END) AS unpaid_expenses_count,
      COALESCE(SUM(CASE WHEN payment_status='paid' AND
         (kind='molly_buy' AND action='sale' OR kind='withdrawal' AND action='sell' AND product='molly')
         THEN amount_cents ELSE 0 END),0) AS molly_received,
      COALESCE(SUM(CASE WHEN payment_status='paid' AND kind='withdrawal' AND action='sell'
         AND product<>'molly' THEN amount_cents ELSE 0 END),0) AS other_sales_received,
      COALESCE(SUM(CASE WHEN payment_status='paid' AND kind='production'
         THEN amount_cents ELSE 0 END),0) AS wages_paid,
      COALESCE(SUM(CASE WHEN payment_status='paid' AND kind='supplies'
         THEN amount_cents ELSE 0 END),0) AS supplies_paid,
      COALESCE(SUM(CASE WHEN payment_status='paid' AND kind='molly_buy' AND action<>'sale'
         THEN amount_cents ELSE 0 END),0) AS older_molly_buy_paid,
      COALESCE(SUM(CASE WHEN moved <> CASE WHEN payment_status='paid' THEN sign*amount_cents ELSE 0 END
         THEN 1 ELSE 0 END),0) AS discrepancy_count,
      COALESCE(SUM(moved-(CASE WHEN payment_status='paid' THEN sign*amount_cents ELSE 0 END)),0) AS discrepancy_cents
    FROM receipts`).first();
  const amounts=await env.DB.prepare(`SELECT
    COALESCE(SUM(bank_delta_cents),0) AS bank_total,
    COALESCE(SUM(CASE WHEN bank_delta_cents>0 THEN bank_delta_cents ELSE 0 END),0) AS all_in,
    COALESCE(SUM(CASE WHEN bank_delta_cents<0 THEN -bank_delta_cents ELSE 0 END),0) AS all_out,
    COALESCE(SUM(CASE WHEN kind='bank' THEN bank_delta_cents ELSE 0 END),0) AS manual_net,
    COUNT(CASE WHEN kind='bank' AND action='set' THEN 1 END) AS bank_resets,
    COUNT(CASE WHEN bank_delta_cents<>0 THEN 1 END) AS money_movements
    FROM mo_events`).first();
  const expected=(Number(summary?.settled_income)||0)-(Number(summary?.settled_expenses)||0)+(Number(amounts?.manual_net)||0);
  const outstanding=await env.DB.prepare(receiptCte+`
    SELECT id,kind,product,actor,created_at AS createdAt,
      CASE WHEN sign=1 THEN 'in' ELSE 'out' END AS direction,
      COALESCE(NULLIF(TRIM(json_extract(details_json,
        CASE WHEN sign=1 THEN '$.source' ELSE '$.payee' END)),''),actor) AS person,
      amount_cents AS amountCents,payment_status AS paymentStatus
    FROM receipts WHERE payment_status<>'paid'
    ORDER BY created_at DESC,id DESC LIMIT 250`).all();
  const mismatches=await env.DB.prepare(receiptCte+`
    SELECT id,kind,product,actor,created_at AS createdAt,amount_cents AS amountCents,
      payment_status AS paymentStatus,moved AS actualMovedCents,
      CASE WHEN payment_status='paid' THEN sign*amount_cents ELSE 0 END AS expectedMovedCents
    FROM receipts WHERE moved <> CASE WHEN payment_status='paid' THEN sign*amount_cents ELSE 0 END
    ORDER BY created_at DESC,id DESC LIMIT 100`).all();
  // Window balance is calculated across EVERY event, not just the displayed 150.
  const movements=await env.DB.prepare(`WITH running AS (
    SELECT rowid AS sequence,id,kind,product,action,actor,related_id,created_at,
      amount_cents,bank_delta_cents,details_json,
      SUM(bank_delta_cents) OVER (ORDER BY rowid ROWS UNBOUNDED PRECEDING) AS balance_after
    FROM mo_events
  )
  SELECT r.sequence,r.id,r.kind,r.product,r.action,r.actor,r.related_id AS relatedId,
    r.created_at AS createdAt,r.amount_cents AS amountCents,
    r.bank_delta_cents AS deltaCents,r.balance_after AS balanceAfterCents,
    COALESCE(NULLIF(TRIM(json_extract(r.details_json,'$.reason')),''),'') AS reason,
    COALESCE(NULLIF(TRIM(json_extract(r.details_json,'$.person')),''),
      NULLIF(TRIM(json_extract(r.details_json,'$.source')),''),
      NULLIF(TRIM(json_extract(r.details_json,'$.payee')),''),
      NULLIF(TRIM(json_extract(r.details_json,'$.recipient')),''),r.actor) AS person
  FROM running r
  WHERE r.bank_delta_cents<>0 OR (r.kind='bank' AND r.action='set')
  ORDER BY r.sequence DESC LIMIT ? OFFSET ?`).bind(pageSize,page*pageSize).all();
  const legacy=await env.DB.prepare(`SELECT COUNT(*) AS paid_count,
    COALESCE(SUM(total_cents),0) AS paid_value
    FROM reports WHERE type='withdrawal' AND action='sell' AND payment_status='paid'`).first();
  return json({ok:true,version:1,readOnly:true,page,pageSize,
    summary:{
      bankBalanceCents:Number(amounts?.bank_total)||0,
      totalMoneyInCents:Number(amounts?.all_in)||0,
      totalMoneyOutCents:Number(amounts?.all_out)||0,
      expectedBalanceCents:expected,
      differenceCents:(Number(amounts?.bank_total)||0)-expected,
      manualBankNetCents:Number(amounts?.manual_net)||0,
      manualBankResetCount:Number(amounts?.bank_resets)||0,
      movementCount:Number(amounts?.money_movements)||0,
      receiptCount:Number(summary?.receipt_count)||0,
      settledIncomeCents:Number(summary?.settled_income)||0,
      settledExpenseCents:Number(summary?.settled_expenses)||0,
      unpaidIncomeCents:Number(summary?.unpaid_income)||0,
      unpaidExpenseCents:Number(summary?.unpaid_expenses)||0,
      unpaidIncomeCount:Number(summary?.unpaid_income_count)||0,
      unpaidExpenseCount:Number(summary?.unpaid_expenses_count)||0,
      mollyReceivedCents:Number(summary?.molly_received)||0,
      otherSalesReceivedCents:Number(summary?.other_sales_received)||0,
      wagesPaidCents:Number(summary?.wages_paid)||0,
      suppliesPaidCents:Number(summary?.supplies_paid)||0,
      olderMollyBuyPaidCents:Number(summary?.older_molly_buy_paid)||0,
      receiptMismatchCount:Number(summary?.discrepancy_count)||0,
      receiptMismatchCents:Number(summary?.discrepancy_cents)||0,
      legacyPaidSalesCount:Number(legacy?.paid_count)||0,
      legacyPaidSalesValueCents:Number(legacy?.paid_value)||0
    },
    outstanding:outstanding.results||[],mismatches:mismatches.results||[],
    movements:movements.results||[]
  },200,origin);
}

// Full ledger aggregation is expensive in D1. Persist one JSON state snapshot
// so every browser reads a single row until a successful write invalidates it.
// The five-minute TTL is a safety net for out-of-band database edits.
const MO_STATE_CACHE_TTL_MS=5*60*1000;
// Invalidate an old /state snapshot when a new Worker adds capabilities or fields.
// Older cached JSON must not hide Medical Bay support after deployment.
const MO_RELEASE='2027.01.02.1';
const MO_STATE_CACHE_SCHEMA_VERSION=MO_RELEASE;
async function mo2State(env,origin){
  let cached=null;
  try{
    cached=await env.DB.prepare('SELECT payload,updated_at FROM mo_state_snapshot WHERE id=1').first();
  }catch(error){
    if(!/no such table/i.test(String(error)))throw error;
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS mo_state_snapshot(
      id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT,updated_at TEXT
    )`).run();
  }
  if(cached?.payload&&Date.now()-Date.parse(cached.updated_at)<MO_STATE_CACHE_TTL_MS){
    try{
      const payload=JSON.parse(cached.payload);
      if(payload.stateCacheVersion===MO_STATE_CACHE_SCHEMA_VERSION)return json(payload,200,origin);
    }catch(error){console.error('Midnight Order state snapshot was invalid; rebuilding',String(error));}
  }
  const response=await mo2BuildState(env,origin);
  if(response.ok){
    try{
      const payload=await response.clone().text();
      await env.DB.prepare(`INSERT INTO mo_state_snapshot(id,payload,updated_at) VALUES(1,?,?)
        ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at`)
        .bind(payload,new Date().toISOString()).run();
    }catch(error){console.error('Midnight Order state snapshot could not be saved',String(error));}
  }
  return response;
}
async function mo2InvalidateStateCache(env,response){
  if(response?.ok){
    try{await env.DB.prepare('UPDATE mo_state_snapshot SET payload=NULL,updated_at=NULL WHERE id=1').run();}
    catch(error){
      // Older databases create the snapshot table automatically on first read.
      if(!/no such table/i.test(String(error)))console.error('Midnight Order state cache invalidation failed',String(error));
    }
  }
  return response;
}
async function mo2Mutation(env,operation){
  const response=await operation();
  return mo2InvalidateStateCache(env,response);
}

async function mo2BuildState(env,origin){
  const [sum,oldS,stats,history]=await Promise.all([
    env.DB.prepare('SELECT sku,COALESCE(SUM(delta),0) AS qty FROM mo_stock_moves GROUP BY sku').all(),
    env.DB.prepare("SELECT product,COALESCE(SUM(movement),0) AS qty FROM reports WHERE type IN ('production','withdrawal') GROUP BY product").all(),
    env.DB.prepare(`SELECT COALESCE(SUM(bank_delta_cents),0) AS balance,
      COALESCE(SUM(CASE WHEN bank_delta_cents>0 THEN bank_delta_cents ELSE 0 END),0) AS income,
      COALESCE(SUM(CASE WHEN bank_delta_cents<0 THEN -bank_delta_cents ELSE 0 END),0) AS spent,
      COALESCE(SUM(CASE WHEN (kind IN ('supplies','production') OR (kind='molly_buy' AND action<>'sale')) AND payment_status IN ('pending','unpaid') THEN amount_cents ELSE 0 END),0) AS owed,
      COALESCE(SUM(CASE WHEN ((kind='withdrawal' AND action='sell') OR (kind='molly_buy' AND action='sale')) AND payment_status IN ('pending','unpaid') THEN amount_cents ELSE 0 END),0) AS receivable
      FROM mo_events`).first(),
    env.DB.prepare('SELECT id,kind,product,actor,action,quantity,amount_cents,bank_delta_cents,payment_status,related_id,details_json,discord_status,created_at FROM mo_events ORDER BY created_at DESC,id DESC LIMIT 200').all()
  ]);
  const stock={};for(const row of sum.results||[])stock[row.sku]=Number(row.qty)||0;
  for(const row of oldS.results||[]){const sku='product:'+row.product;stock[sku]=(stock[sku]||0)+(Number(row.qty)||0);}
  const entries=(history.results||[]).map(r=>({id:r.id,kind:r.kind,product:r.product,actor:r.actor,action:r.action,quantity:r.quantity,amountCents:r.amount_cents,bankDeltaCents:r.bank_delta_cents,paymentStatus:r.payment_status,relatedId:r.related_id,details:JSON.parse(r.details_json||'{}'),discordPosted:r.discord_status==='posted',createdAt:r.created_at}));
  // Load the original receipts with their current status and latest linked payment confirmation.
  // This is separate from the 200-entry event history, so outstanding people remain visible.
  const paymentRows=await env.DB.prepare(`SELECT o.id,o.kind,o.product,o.action,o.actor,o.amount_cents,o.payment_status,o.details_json,o.created_at,
      (SELECT p.actor FROM mo_events p WHERE p.kind='payment' AND p.related_id=o.id ORDER BY p.rowid DESC LIMIT 1) AS last_by,
      (SELECT p.created_at FROM mo_events p WHERE p.kind='payment' AND p.related_id=o.id ORDER BY p.rowid DESC LIMIT 1) AS last_at,
      (SELECT p.payment_status FROM mo_events p WHERE p.kind='payment' AND p.related_id=o.id ORDER BY p.rowid DESC LIMIT 1) AS last_status
      FROM mo_events o
      WHERE o.amount_cents>0 AND (
        o.kind IN ('production','supplies','molly_buy')
        OR (o.kind='withdrawal' AND o.action='sell')
      )
      ORDER BY CASE WHEN o.payment_status IN ('pending','unpaid') THEN 0 ELSE 1 END,o.created_at DESC,o.id DESC
      LIMIT 1000`).all();
  const paymentLedger=(paymentRows.results||[]).map(r=>{
    const d=JSON.parse(r.details_json||'{}');
    const direction=(r.kind==='withdrawal'||(r.kind==='molly_buy'&&r.action==='sale'))?'in':'out';
    const person=direction==='in'?(d.source||d.recipient||'Buyer not recorded'):(d.payee||r.actor);
    return {id:r.id,kind:r.kind,product:r.product,action:r.action,actor:r.actor,person,direction,amountCents:Number(r.amount_cents)||0,
      paymentStatus:r.payment_status,createdAt:r.created_at,
      lastConfirmedBy:r.last_by||'',lastConfirmedAt:r.last_at||'',
      settledBy:r.payment_status==='paid'?(r.last_status==='paid'?r.last_by:r.actor):'',
      settledAt:r.payment_status==='paid'?(r.last_status==='paid'?r.last_at:r.created_at):''};
  });
  // Uncounted handed-in bricks remain an estimate, never a single invented stock number.
  // Aggregate from the database rather than the 200 most recent events to avoid losing older runs.
  const brickTotals=await env.DB.prepare(`SELECT
      COALESCE(SUM(CAST(json_extract(details_json,'$.bricksHandedIn') AS INTEGER)),0) AS totalBricks,
      COALESCE(SUM(CASE WHEN json_extract(details_json,'$.confirmedBags') IS NULL
        THEN CAST(json_extract(details_json,'$.bricksHandedIn') AS INTEGER) ELSE 0 END),0) AS unconfirmedBricks,
      COALESCE(SUM(CASE WHEN json_extract(details_json,'$.confirmedBags') IS NOT NULL
        THEN CAST(json_extract(details_json,'$.bricksHandedIn') AS INTEGER) ELSE 0 END),0) AS countedBricks,
      COALESCE(SUM(CASE WHEN json_extract(details_json,'$.confirmedBags') IS NULL THEN 1 ELSE 0 END),0) AS runs
      FROM mo_events WHERE kind='production' AND product='coke'
        AND json_extract(details_json,'$.bricksHandedIn') IS NOT NULL`).first();
  const pendingBrickRows=await env.DB.prepare(`SELECT id,actor,details_json,created_at FROM mo_events
      WHERE kind='production' AND product='coke'
        AND json_extract(details_json,'$.bricksHandedIn') IS NOT NULL
        AND json_extract(details_json,'$.confirmedBags') IS NULL
      ORDER BY created_at DESC,id DESC LIMIT 100`).all();
  const unconfirmedBricks=Number(brickTotals?.unconfirmedBricks)||0;
  const totalBricksHandedIn=Number(brickTotals?.totalBricks)||0;
  const countedBricks=Number(brickTotals?.countedBricks)||0;
  // Canonical Coke chest stock, including the already-recorded 8 historical bricks.
  const bricksInChest=Math.max(0,Math.floor(Number(stock['ing:brick'])||0));
  // Old Coke Run reports (and historical reconciliation entries) did not add bricks
  // to the chest ledger; include them once, separately, for backward compatibility.
  const legacyPendingRows=await env.DB.prepare(`SELECT
      COALESCE(SUM(CAST(json_extract(details_json,'$.bricksHandedIn') AS INTEGER)),0) AS bricks
      FROM mo_events WHERE kind='production' AND product='coke'
        AND json_extract(details_json,'$.bricksHandedIn') IS NOT NULL
        AND json_extract(details_json,'$.confirmedBags') IS NULL
        AND COALESCE(json_extract(details_json,'$.brickStockAdded'),0)=0`).first();
  const olderUncountedBricks=Number(legacyPendingRows?.bricks)||0;
  const estimatedBrickCount=bricksInChest+olderUncountedBricks;
  const netCountedCoke=Number(stock['product:coke'])||0;
  const confirmedBagsInStock=Math.max(0,netCountedCoke);
  const usedFromUncountedEstimate=Math.max(0,-netCountedCoke);
  const mollyCokeRows=await env.DB.prepare(`SELECT COALESCE(SUM(-m.delta),0) AS used
    FROM mo_stock_moves m JOIN mo_events e ON e.id=m.event_id
    WHERE m.sku='product:coke' AND m.delta<0 AND e.kind='production' AND e.product='molly'`).first();
  const mollyCokeBagsUsed=Number(mollyCokeRows?.used)||0;
  const grossEstimatedMin=estimatedBrickCount*9;
  const grossEstimatedMax=estimatedBrickCount*12;
  const readiness=moInventoryReadiness(stock,olderUncountedBricks);
  const cokeEstimate={
    unconfirmedBricks,unconfirmedRuns:Number(brickTotals?.runs)||0,
    totalBricksHandedIn,countedBricks,bricksInChest,olderUncountedBricks,
    estimatedBrickCount,estimatedBagsInStockMin:grossEstimatedMin,
    estimatedBagsInStockMax:grossEstimatedMax,
    minBags:grossEstimatedMin,maxBags:grossEstimatedMax,
    confirmedBagsInStock,usedFromUncountedEstimate,mollyCokeBagsUsed,
    estimatedBagsAtTen:readiness.estimatedCokeBagsTen,
    brickEquivalentsUsed:readiness.brickEquivalentsUsed,
    bagsIntoCurrentBrick:readiness.bagsIntoCurrentBrick,
    estimatedAvailableMin:Math.max(0,netCountedCoke+grossEstimatedMin),
    estimatedAvailableMax:Math.max(0,netCountedCoke+grossEstimatedMax),
    estimatedShortfall:Math.max(0,-(netCountedCoke+grossEstimatedMax)),
    pendingRuns:(pendingBrickRows.results||[]).map(row=>{
      const d=JSON.parse(row.details_json||'{}');
      return {id:row.id,actor:row.actor,bricksHandedIn:d.bricksHandedIn,minBags:d.estimatedBagsMin,maxBags:d.estimatedBagsMax,createdAt:row.created_at};
    })
  };
  // Earnings spotlight: wages plus Molly sales generated for the group.
  // Wages are assigned to their payee, sales to the seller (old reports use actor).
  // Buyers are NEVER counted as earning the money they spent.
  // Keep incoming sale receipts separate from outgoing crew wage payments.
  // Aggregate across the full active ledger, not just recent report history.
  const earningsRows=await env.DB.prepare(`WITH earned_events AS (
    SELECT COALESCE(NULLIF(TRIM(json_extract(details_json,'$.payee')),''),actor) AS person,
      amount_cents AS wages, 0 AS sales, 1 AS jobs, 0 AS sales_count,
      CASE WHEN payment_status='paid' THEN amount_cents ELSE 0 END AS wage_paid,
      CASE WHEN payment_status IN ('pending','unpaid') THEN amount_cents ELSE 0 END AS wage_owed,
      0 AS sales_received, 0 AS sales_owed
    FROM mo_events WHERE kind='production' AND amount_cents>0
    UNION ALL
    SELECT COALESCE(NULLIF(TRIM(json_extract(details_json,'$.seller')),''),actor) AS person,
      0 AS wages, amount_cents AS sales, 0 AS jobs, 1 AS sales_count,
      0 AS wage_paid, 0 AS wage_owed,
      CASE WHEN payment_status='paid' THEN amount_cents ELSE 0 END AS sales_received,
      CASE WHEN payment_status IN ('pending','unpaid') THEN amount_cents ELSE 0 END AS sales_owed
    FROM mo_events WHERE amount_cents>0 AND
       ((kind='molly_buy' AND action='sale')
        OR (kind='withdrawal' AND product='molly' AND action='sell'))
  )
  SELECT person, SUM(jobs) AS jobs, SUM(sales_count) AS salesCount,
    COALESCE(SUM(wages+sales),0) AS earned,
    COALESCE(SUM(wages),0) AS wages,
    COALESCE(SUM(sales),0) AS sales,
    COALESCE(SUM(wage_paid),0) AS paid,
    COALESCE(SUM(wage_owed),0) AS owed,
    COALESCE(SUM(sales_received),0) AS salesReceived,
    COALESCE(SUM(sales_owed),0) AS salesOwed
  FROM earned_events
  GROUP BY LOWER(person)
  ORDER BY earned DESC, person COLLATE NOCASE`).all();

  const aliasMap=await moMemberAliasMap(env);
  const memberAliases=[...aliasMap.entries()].map(([key,canonical])=>({alias:key,canonical}))
    .sort((a,b)=>a.alias.localeCompare(b.alias));
  const canonicalEarnings=new Map();
  for(const row of earningsRows.results||[]){
    let person=moAliasDisplay(row.person,aliasMap);
    // Prefer the chosen full spelling even if an older receipt used lowercase.
    const officialNames=new Map([...aliasMap.values()].map(v=>[moNameKey(v),v]));
    person=officialNames.get(moNameKey(person))||person;
    const key=moNameKey(person);
    const prior=canonicalEarnings.get(key)||{person,jobs:0,salesCount:0,earnedCents:0,
      wagesCents:0,salesCents:0,paidCents:0,owedCents:0,salesReceivedCents:0,salesOwedCents:0};
    prior.jobs+=Number(row.jobs)||0;
    prior.salesCount+=Number(row.salesCount)||0;
    prior.earnedCents+=Number(row.earned)||0;
    prior.wagesCents+=Number(row.wages)||0;
    prior.salesCents+=Number(row.sales)||0;
    prior.paidCents+=Number(row.paid)||0;
    prior.owedCents+=Number(row.owed)||0;
    prior.salesReceivedCents+=Number(row.salesReceived)||0;
    prior.salesOwedCents+=Number(row.salesOwed)||0;
    canonicalEarnings.set(key,prior);
  }
  const memberEarnings=[...canonicalEarnings.values()].sort((a,b)=>
    b.earnedCents-a.earnedCents||a.person.localeCompare(b.person));
  const legacy=await env.DB.prepare('SELECT id,type,product,actor,action,quantity,movement,total_cents,payment_status,related_id,created_at FROM reports ORDER BY created_at DESC LIMIT 50').all();
  const dRows=await env.DB.prepare('SELECT id,actor,collected_at,due_at,reminded_at,discord_status FROM mo_d_collections ORDER BY collected_at DESC,id DESC LIMIT 50').all();
  const collections=(dRows.results||[]).map(x=>({id:x.id,actor:x.actor,collectedAt:x.collected_at,dueAt:x.due_at,remindedAt:x.reminded_at,discordPosted:x.discord_status==='posted'}));
  for(const x of collections)entries.push({id:x.id,kind:'d_collection',product:'',actor:x.actor,action:'collected',quantity:0,amountCents:0,bankDeltaCents:0,paymentStatus:'na',relatedId:null,details:{dueAt:x.dueAt,remindedAt:x.remindedAt},discordPosted:x.discordPosted,createdAt:x.collectedAt});
  entries.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))||String(b.id).localeCompare(String(a.id)));
  return json({ok:true,version:7,workerBuild:MO_RELEASE,stateCacheVersion:MO_STATE_CACHE_SCHEMA_VERSION,capabilities:{armourRepairKits:true,fieldReports:true,stockExact:true,discordOverview:true,inventoryAlerts:true,familyDossiers:true,medicalBay:true,greenhouse:true,greenhouseGrow:true,logistics:true,davidIntel:true},readiness,memberEarnings,memberAliases,dCollection:collections[0]||null,dCollections:collections,stock,cokeEstimate,bank:{balanceCents:Number(stats?.balance)||0,inCents:Number(stats?.income)||0,outCents:Number(stats?.spent)||0,owedCents:Number(stats?.owed)||0,receivableCents:Number(stats?.receivable)||0},events:entries,paymentLedger,legacy:legacy.results||[],settings:{methWagePerBatchCents:MO2_WAGES.meth,mollyWagePerBatchCents:MO2_WAGES.molly,cokeWagePerRunCents:MO2_WAGES.coke,mollySalePerPillCents:10000}},200,origin);
}


/* Midnight Order D-collection reminders — public self-reported collection, Cloudflare Cron delivery.
   A collection immediately alerts Discord and sets the next due time to 5 hours later.
   A scheduled trigger checks each minute and posts ONE due reminder for the latest collection.
   Collection history is kept in the independent mo_d_collections table. */
const MO3_D_PERIOD_MS=5*60*60*1000;
async function mo3CollectD(env,body,origin){
  const id=mo2NewId(body.id),collector=name(body.actor),notes=mo2Text(body.notes,300,'Collection notes');
  const deliriumAmount=moIronUnits(body.deliriumAmount??0,'Delirium collected',true);
  const old=await env.DB.prepare('SELECT id,discord_status,due_at FROM mo_d_collections WHERE id=?').bind(id).first();
  if(old)return json({ok:true,alreadyProcessed:true,recorded:true,reportId:id,discordPosted:old.discord_status==='posted',nextDueAt:old.due_at},200,origin);
  const collectedAt=new Date().toISOString(),dueAt=new Date(Date.now()+MO3_D_PERIOD_MS).toISOString();
  if(deliriumAmount>0)await moIronEnsure(env);
  try{
    const steps=[env.DB.prepare('INSERT INTO mo_d_collections(id,actor,collected_at,due_at,notes) VALUES(?,?,?,?,?)')
      .bind(id,collector,collectedAt,dueAt,notes)];
    if(deliriumAmount>0)steps.push(env.DB.prepare(`INSERT INTO mo_iron_events
      (id,source_id,kind,delta,person,title,actor,notes,created_at)
      VALUES(?,?,'collection',?,?,'Delirium collected',?,?,?)`)
      .bind(id,'collect:'+id,deliriumAmount,collector,collector,notes,collectedAt));
    if(deliriumAmount&&body.holder)steps.push(dLine(env,id,await dName(env,body.holder),deliriumAmount));
    await env.DB.batch(steps);
  }catch(e){
    const match=await env.DB.prepare('SELECT id,discord_status,due_at FROM mo_d_collections WHERE id=?').bind(id).first();
    if(match)return json({ok:true,alreadyProcessed:true,recorded:true,reportId:id,discordPosted:match.discord_status==='posted',nextDueAt:match.due_at},200,origin);
    throw e;
  }
  const embed=baseEmbed('📦 MIDNIGHT ORDER • D COLLECTED',0x9460B3,[
    F('Collected by',md(collector),true),F('Collected at (UTC)',collectedAt,true),
    F('Next collection DUE (UTC)',dueAt,true),F('Reference',id,true),
    F('Delirium added to IronCloud',deliriumAmount+' D',true),
    ...(deliriumAmount?[F('Held by',md(body.holder||'Unassigned'),true)]:[]),
    ...(notes?[F('Notes',md(notes))]:[])
  ],'✅ D has been collected from the RP server. It fills again in **5 hours**. A further reminder will be posted in this Discord channel when the timer is due.');
  const sent=await postDiscord(env,embed);
  await env.DB.prepare('UPDATE mo_d_collections SET discord_status=? WHERE id=?').bind(sent?'posted':'failed',id).run();
  return json({ok:true,recorded:true,reportId:id,discordPosted:sent,nextDueAt:dueAt,
    deliriumAdded:deliriumAmount,noUsdChange:true},200,origin);
}
async function mo3SendDueReminders(env){
  if(!env.DB||!env.DISCORD_WEBHOOK_URL)return;
  const r=await env.DB.prepare('SELECT id,actor,collected_at,due_at,reminded_at FROM mo_d_collections ORDER BY collected_at DESC,id DESC LIMIT 1').first();
  if(!r||r.reminded_at||Date.parse(r.due_at)>Date.now())return;
  const now=new Date().toISOString(),stale=new Date(Date.now()-10*60*1000).toISOString();
  const result=await env.DB.prepare(`UPDATE mo_d_collections SET reminder_claimed_at=?
    WHERE id=? AND reminded_at IS NULL AND due_at<=?
      AND (reminder_claimed_at IS NULL OR reminder_claimed_at<?)
      AND id=(SELECT id FROM mo_d_collections ORDER BY collected_at DESC,id DESC LIMIT 1)`)
    .bind(now,r.id,now,stale).run();
  if(!result.meta?.changes)return;
  try{
    const latest=await env.DB.prepare('SELECT id FROM mo_d_collections ORDER BY collected_at DESC,id DESC LIMIT 1').first();
    if(latest?.id!==r.id)return; // Someone already collected again; the old reminder is obsolete.
    const embed=baseEmbed('⏰ MIDNIGHT ORDER • D COLLECTION DUE',0xE0A95D,[
      F('Last collected by',md(r.actor),true),F('Last collection (UTC)',r.collected_at,true),
      F('Collection deadline (UTC)',r.due_at,true),F('Original collection',r.id,true)
    ],'⚠️ **5 HOURS HAVE PASSED — COLLECT D NOW.** The RP server is due for collection. Once collected, press **D Collected** on the Midnight Order website to restart the 5-hour timer.');
    const sent=await postDiscord(env,embed);
    if(sent)await env.DB.prepare('UPDATE mo_d_collections SET reminded_at=?,reminder_claimed_at=NULL WHERE id=?').bind(new Date().toISOString(),r.id).run();
    else await env.DB.prepare('UPDATE mo_d_collections SET reminder_claimed_at=NULL WHERE id=?').bind(r.id).run();
  }catch(e){
    await env.DB.prepare('UPDATE mo_d_collections SET reminder_claimed_at=NULL WHERE id=?').bind(r.id).run();
    throw e;
  }
}

// The Donna's desk. No credentials are sent to Pages, D1 or Discord.
const deskJobs={
 coke:'Coke runs',meth:'Meth batches',molly:'Molly batches',weed:'Weed batches',
 'greenhouse-grow':'Greenhouse grows','greenhouse-roll':'Rolling joints',
 supplies:'Supply runs','d-collect':'D collections',withdrawal:'Stock withdrawals',
 'megan-heist-save':'Heist entries','logistics-save':'Logistics jobs',
 'armoury-checkout':'Armoury loans','armoury-repair-start':'Workshop repairs',
 'ironcloud-checkout':'IronCloud movements','david-save':'Scout reports','ana-garage-save':'Garage reports'
};
const deskRooms={
 'phone':['Family phone',0x7955e9],
 'dossier':['Family archive',0xd3ab69],
 'logistics':['Glitch • Logistics',0x02e1e6],
 'david':['David • City Intelligence',0x4285ff],
 'ana':['Ana • Garage Atlas',0xb467fa],
 'megan':['Megan • Heist Ledger',0xf15491],
 'ironcloud':['Rick • IronCloud',0x14bc98],
 'armoury':['Rick • Iron Armoury',0xee7724],
 'operations':['Tiff • Orders',0xaf244c]
};
const deskTables=[
 "CREATE TABLE IF NOT EXISTS mo_orders(id INTEGER PRIMARY KEY,revision INTEGER NOT NULL,policy TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS mo_room_log(id INTEGER PRIMARY KEY,actor TEXT,summary TEXT,delivery INTEGER,stamp TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))",
 "CREATE INDEX IF NOT EXISTS mo_room_time ON mo_room_log(stamp)"
];
async function deskLoad(env){
 let row;
 try{row=await env.DB.prepare('SELECT * FROM mo_orders WHERE id=1').first();}
 catch(e){if(!/no such table/i.test(String(e)))throw e;}
 if(!row){
  await env.DB.batch([...deskTables.map(sql=>env.DB.prepare(sql)),
   env.DB.prepare('INSERT OR IGNORE INTO mo_orders VALUES(1,0,?)').bind(JSON.stringify({minutes:1440,reset:0,rules:[]}))]);
  row=await env.DB.prepare('SELECT * FROM mo_orders WHERE id=1').first();
 }
 return {...JSON.parse(row.policy),revision:row.revision};
}
function deskWindow(p,now=Date.now()){
 const span=p.minutes*60000,anchor=p.reset*60000;
 const start=Math.floor((now-anchor)/span)*span+anchor;
 return {start:new Date(start).toISOString(),end:new Date(start+span).toISOString()};
}
const deskKey=(s,map)=>moNameKey(moAliasDisplay(s,map));
function deskValue(p,map,who,key){
 const rule=person=>p.rules.findLast(r=>r.key===key&&(person?r.member&&deskKey(r.member,map)===deskKey(person,map):!r.member));
 return (who&&rule(who)||rule(''))?.value;
}
async function deskJob(env,route,body){
 const key=route==='production'?body.product:route;
 if(!Object.hasOwn(deskJobs,key))return;
 const policy=await deskLoad(env);
 if(!policy.rules.some(r=>r.key===key))return;
 const map=await moMemberAliasMap(env);
 const participants=route==='megan-heist-save'&&Array.isArray(body.participants)?body.participants.map(p=>p?.name):[];
 for(const who of [body.actor,body.payee,body.person,body.member,...participants].filter(Boolean)){
  assert(deskValue(policy,map,who,key)!==false,'Tiff has paused '+deskJobs[key]+' for '+String(who).slice(0,80)+'.',403);
 }
}
// Compare the sales snapshot again inside the stock transaction. Even two
// simultaneous checkouts for different carts cannot spend the same allowance.
async function deskAllowance(env,buyer,items=[]){
 const p=await deskLoad(env),map=await moMemberAliasMap(env);
 const window=deskWindow(deskValue(p,map,buyer,'clock')||p);
 const where="kind='molly_buy' AND created_at>=? AND created_at<?";
 const limits={},used={};
 const args=[p.revision];
 let guard='(SELECT revision FROM mo_orders WHERE id=1)=?';
 if(p.rules.some(r=>r.key===JOINT_POOL||Object.hasOwn(MO_SHOP_PRICES,r.key))){
  for(const sku of [JOINT_POOL,...Object.keys(MO_SHOP_PRICES)]){
   const n=deskValue(p,map,buyer,sku);
   if(Number.isInteger(n))limits[sku]=n;
  }
  if(Object.keys(limits).length){
   const rows=(await env.DB.prepare('SELECT rowid AS seq,details_json FROM mo_events WHERE '+where+' ORDER BY rowid DESC').bind(window.start,window.end).all()).results;
   for(const r of rows){
    const d=JSON.parse(r.details_json);
    if(deskKey(d.source,map)!==deskKey(buyer,map))continue;
    for(const i of d.items||[{sku:'product:molly',quantity:d.quantity}])used[i.sku]=(used[i.sku]||0)+i.quantity;
   }
   guard+=' AND (SELECT count(*) FROM mo_events WHERE '+where+')=? AND (SELECT coalesce(max(rowid),0) FROM mo_events WHERE '+where+')=?';
   args.push(window.start,window.end,rows.length,window.start,window.end,rows[0]?.seq||0);
  }
 }
 if(Number.isInteger(limits[JOINT_POOL])){
  used[JOINT_POOL]=[...MO2_GREENHOUSE_JOINT_SKUS].reduce((sum,k)=>sum+(used[k]||0),0);
  const requested=items.reduce((sum,i)=>sum+(MO2_GREENHOUSE_JOINT_SKUS.has(i.sku)?i.quantity:0),0);
  const left=Math.max(0,limits[JOINT_POOL]-used[JOINT_POOL]);
  assert(requested<=left,JOINT_LABEL+' • '+left+' left for '+buyer+' until '+window.end+'. Basket contains '+requested+'.',409);
 }
 for(const i of items){
  const left=limits[i.sku]-(used[i.sku]||0);
  assert(!(left<i.quantity),'Tiff’s limit • '+MO_SKU_LABELS[i.sku]+': '+Math.max(0,left)+' left for '+buyer+' until '+window.end,409);
 }
 return {limits,used,window,guard,args};
}
async function sendHeistReport(env,h,holder,color){
 const done=h.status==='completed';
 const type=h.heistType.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
 const heading='Megan • '+(done?'HEIST COMPLETED':h.revision>1?'PLAN UPDATED':'HEIST PLAN');
 const split=(cashPct,dPct,cash,d)=>done?
  money(cash)+' ('+cashPct+'%) · '+d.toLocaleString('en-US')+' D ('+dPct+'%)':
  cashPct+'% cash · '+dPct+'% D';
 const summary=[];
 if(done)summary.push(F('Total take',money(h.incomeCents)+' · '+h.deliriumAmount.toLocaleString('en-US')+' D'));
 summary.push(F(done?'Family share':'Proposed family share',split(h.familyCashPercent,h.familyDeliriumPercent,h.familyCashCents,h.familyDeliriumAmount)));
 if(done){
  summary.push(F('Joint cash credited',mo2Signed(h.creditedCashCents)));
  if(h.familyDeliriumAmount)summary.push(F('Family D holder',holder?md(holder):'Unassigned'));
  summary.push(F('Crew total',money(h.incomeCents-h.familyCashCents)+' · '+(h.deliriumAmount-h.familyDeliriumAmount).toLocaleString('en-US')+' D'));
 }
 const intro='**'+md(h.title)+'** · '+type+' · '+h.participants.length+' crew';
 const description=intro+(h.notes?'\n\n**Notes**\n'+md(h.notes):'');
 // Keep each member together and leave room for the header, signer and footer.
 const pages=[{description,fields:summary}];
 let page=pages[0],group;
 let remaining=5100-description.length-summary.reduce((n,f)=>n+f.name.length+f.value.length,0);
 for(const [i,p] of h.participants.entries()){
  const line='**'+md(p.name)+'** · '+split(p.percent,p.deliriumPercent??p.percent,h.payouts[i]?.amountCents,h.deliriumPayouts[i]?.amount);
  if(remaining<line.length+50){
   page={description:intro,fields:[]};pages.push(page);remaining=5100-intro.length;group=null;
  }
  if(!group||group.value.length+1+line.length>1024){
   group=F((done?'Crew shares':'Proposed crew shares')+(i?' (continued)':''),line);
   page.fields.push(group);remaining-=group.name.length;
  }else group.value+='\n'+line;
  remaining-=line.length+1;
 }
 for(const [i,part] of pages.entries()){
  part.fields.push(F('Signed by',md(h.updatedBy),true),F('Report',h.id,true));
  const embed=baseEmbed(heading+(pages.length>1?' · '+(i+1)+'/'+pages.length:''),color,part.fields,part.description);
  if(!await postDiscord(env,embed))return false;
 }
 return true;
}
async function deskNotice(env,route,b,result,origin){
 if(!result.ok)return result;
 const data=await result.clone().json();
 if(!data.ok||data.alreadyProcessed)return result;
 const [room,color]=deskRooms[route.split('-')[0]];
 const verb=route.endsWith('delete')?'Removed':route.endsWith('save')||route==='armoury-item'?
  (b.revision||data.updated===true?'Updated':'Filed'):route.replace(/^[^-]+-?/,'').replaceAll('-',' ')||'Updated';
 const subject=route==='david-save'?(b.kind==='pin'?'Map pin':'Dossier'):route.includes('category')?'Category':route==='ana-garage-save'?'Map pin':'';
 const itemId=b.itemId||data.loan?.itemId||data.repair?.itemId;
 let gear;
 if(itemId&&route.startsWith('armoury-')){
  try{gear=(await env.DB.prepare('SELECT title FROM mo_armoury_items WHERE id=?').bind(itemId).first())?.title;}catch{}
 }
 const detail=data.countsSummary|| (data.linkChanged?data.record.title+' · '+(data.jobTitle?'Linked job · '+data.jobTitle:'Job unlinked')+' · '+data.record.id:data.voided?data.title+" · "+data.original+" · reversed "+data.reversed+" D"+(data.record?" · relisted "+data.record.id:""):[b.title||b.name||b.summary||gear||itemId||b.id||b.runId,b.status,b.person||b.member||data.loan?.person,
  b.quantity?'× '+b.quantity:'',b.delta?'Δ '+b.delta:'',route==='ironcloud-checkout'?(b.kind==='correct'?'Balance correction • '+b.expected+' D → '+b.target+' D':b.kind+' '+b.amount+' D'):'',
  route==='megan-heist-save'&&b.status==='completed'?'Family: '+mo2Money(data.record.familyCashCents)+' / '+data.record.familyDeliriumAmount+' D':''
 ].filter(Boolean).join(' • ').slice(0,300));
 const summary=[room,verb,subject,detail].filter(Boolean).join(' · ');
 const sent=data.linkChanged?await postDiscord(env,baseEmbed('Megan • Job link updated',color,[F('Signed by',md(b.actor))],md(detail))):data.voided?await postDiscord(env,baseEmbed('Megan • HEIST VOIDED',0xcc3947,[
  F('Original report',data.original),F('D reversed',data.reversed?data.reversed+' D · '+md(data.holder||'Unassigned'):'0 D'),
  F('Replacement',data.record?'Planning · '+data.record.id:'None'),F('Signed by',md(data.deletedBy))
 ],'**'+md(data.title)+'**\nDisregard the original split. Joint cash · '+(data.bankDeltaCents?mo2Signed(data.bankDeltaCents):'unchanged'))):
 route==='megan-heist-save'?await sendHeistReport(env,data.record,data.familyHolder,color):await postDiscord(env,baseEmbed(room+' • '+verb+' '+subject,color,[F('Signed by',md(b.actor),true)],md(detail||'Entry revised')));
 try{
  if(data.bankDeltaCents&&route.startsWith('megan-heist-'))await env.DB.prepare('UPDATE mo_events SET discord_status=? WHERE id=?').bind(sent?'posted':'failed',(data.voided?'heist_reverse:':'heist_cash:')+b.id.toUpperCase().trim()).run();
  await deskLoad(env);
  await env.DB.prepare('INSERT INTO mo_room_log(actor,summary,delivery) VALUES(?,?,?)').bind(b.actor,summary,+sent).run();
 }catch(e){console.error('Room activity log unavailable',String(e));}
 return json({...data,discordPosted:sent},200,origin);
}
async function deskActivity(env,days,map){
 const since=new Date(Date.now()-86400000*days).toISOString();
 await moHeistEnsure(env);
 const [ledger,rooms,heists,collections]=await Promise.all([
  env.DB.prepare('SELECT actor,kind,action,product,amount_cents,bank_delta_cents,quantity,created_at,details_json,discord_status FROM mo_events WHERE created_at>=? ORDER BY created_at DESC LIMIT 5001').bind(since).all(),
  env.DB.prepare('SELECT * FROM mo_room_log WHERE stamp>=? ORDER BY stamp DESC LIMIT 5001').bind(since).all(),
  env.DB.prepare("SELECT * FROM mo_megan_heists WHERE status='completed' AND completed_at>=? ORDER BY completed_at DESC LIMIT 5001").bind(since).all(),
  env.DB.prepare("SELECT actor,collected_at,discord_status FROM mo_d_collections WHERE collected_at>=? ORDER BY collected_at DESC LIMIT 5001").bind(since).all()
 ]);
 const members=new Map();
 function member(who){
  const key=deskKey(who,map);
  if(!members.has(key))members.set(key,{name:moAliasDisplay(who,map),signed:0,heists:0,cuts:0,delirium:0,runs:0,batches:0,spent:0,bonus:0,bank:0,items:{},counts:{},recent:[],dates:new Set()});
  return members.get(key);
 }
 function record(who,time,category,line,signed=true){
  const m=member(who);
  if(signed)m.signed++;
  m.dates.add(time.slice(0,10));
  m.counts[category]=(m.counts[category]||0)+1;
  if(m.recent.length<30||time>m.recent.at(-1).time){
   m.recent.push({time,line});
   m.recent.sort((a,b)=>b.time.localeCompare(a.time));m.recent.length=Math.min(30,m.recent.length);
  }
  return m;
 }
 let failed=0;
 for(const r of ledger.results){
  const d=JSON.parse(r.details_json),t=r.created_at;
  const cat=d.bonusFor?'Bonus':r.kind==='molly_buy'?'Shop':r.action||r.kind;
  const line=[cat,r.product,r.quantity?'× '+r.quantity:'',d.reason,d.source,d.payee,r.amount_cents?mo2Money(r.amount_cents):''].filter(Boolean).join(' · ');
  const actor=record(r.actor,t,cat,line);
  actor.bank+=r.bank_delta_cents;
  if(r.discord_status==='failed')failed++;
  function credit(who){return !who||deskKey(who,map)===deskKey(r.actor,map)?actor:record(who,t,cat,line,false);}
  if(r.kind==='production'&&r.action!=='reconciled'){
   const m=credit(d.payee);
   if(r.product==='coke')m.runs++;else m.batches+=d.batches||0;
  }
  if(r.kind==='molly_buy'){
   const m=credit(d.source);m.spent+=r.amount_cents;
   for(const i of d.items||[{sku:'product:molly',quantity:r.quantity}])m.items[i.sku]=(m.items[i.sku]||0)+i.quantity;
  }
  if(d.bonusFor)credit(d.bonusFor).bonus+=r.amount_cents;
 }
 for(const r of heists.results){
  const h=moHeistParse(r);
  h.payouts.forEach((p,i)=>{
   const d=h.deliriumPayouts[i].amount;
   const m=record(p.name,r.completed_at,'Crew cuts',h.title+' · '+mo2Money(p.amountCents)+' / '+d+' D',false);
   m.heists++;m.cuts+=p.amountCents;m.delirium+=d;
  });
 }
 for(const r of collections.results){
  record(r.actor,r.collected_at,'D collections','Collected Delirium');
  if(r.discord_status==='failed')failed++;
 }
 for(const r of rooms.results){
  record(r.actor,r.stamp,r.summary.split(' · ')[0],r.summary);
  if(!r.delivery)failed++;
 }
 return {failed,truncated:[ledger,rooms,heists,collections].some(x=>x.results.length>5000),
  members:[...members.values()].map(({dates,...m})=>({...m,days:dates.size})).sort((a,b)=>b.signed-a.signed)};
}
// Living Estate. Shared state is separate from the cash, stock and payroll tables.
const homeDDL=[
 "CREATE TABLE IF NOT EXISTS mo_presence(session TEXT PRIMARY KEY, member TEXT NOT NULL, room TEXT NOT NULL, seen INTEGER NOT NULL)",
 "CREATE TABLE IF NOT EXISTS mo_messages(id TEXT PRIMARY KEY, actor TEXT NOT NULL, body TEXT NOT NULL, official INTEGER NOT NULL, stamp INTEGER NOT NULL)",
 "CREATE TABLE IF NOT EXISTS mo_decorations(member TEXT NOT NULL, badge TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(member,badge))",
 "CREATE TABLE IF NOT EXISTS mo_birthdays(member TEXT PRIMARY KEY, day TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS mo_seal(id INTEGER PRIMARY KEY, note TEXT NOT NULL, revision INTEGER NOT NULL)"
];
const preparedHomes=new WeakMap();
async function homeReady(env){
 if(!preparedHomes.has(env.DB)){
  const promise=env.DB.batch(homeDDL.map(sql=>env.DB.prepare(sql))).catch(e=>{preparedHomes.delete(env.DB);throw e;});
  preparedHomes.set(env.DB,promise);
 }
 await preparedHomes.get(env.DB);
}
const homeRooms=new Set('hall dashboard operations blades heists dossiers names armoury ironcloud garage david logistics molly medical greenhouse meth coke shop stock supplies bank payment audit activity'.split(' '));
async function homePulse(env,b,origin){
 await homeReady(env);
 const db=env.DB,now=Date.now();
 if(b.action==='leave'){
  await db.prepare('DELETE FROM mo_presence WHERE session=?').bind(ref(b.session)).run();
  return json({ok:true},200,origin);
 }
 assert(['visit','read'].includes(b.action),'Invalid estate request');
 if(b.action==='visit'){
  assert(homeRooms.has(b.room),'Unknown room');
  await db.batch([
   db.prepare('DELETE FROM mo_presence WHERE seen<?').bind(now-86400000),
   db.prepare('INSERT INTO mo_presence(session,member,room,seen) VALUES(?,?,?,?) ON CONFLICT(session) DO UPDATE SET member=excluded.member,room=excluded.room,seen=excluded.seen')
    .bind(ref(b.session),name(b.actor),b.room==='operations'?'private':b.room,now)
  ]);
 }
 const [people,letters,days]=await Promise.all([
  db.prepare('SELECT member,room,seen FROM mo_presence WHERE seen>=? ORDER BY seen DESC LIMIT 120').bind(now-86400000).all(),
  db.prepare('SELECT id,actor,body,stamp,official FROM mo_messages ORDER BY rowid DESC LIMIT 60').all(),
  db.prepare('SELECT member,day FROM mo_birthdays').all()
 ]);
 return json({ok:true,now,people:people.results,messages:letters.results,birthdays:days.results},200,origin);
}
async function familyLetter(env,b,origin,official=false){
 await homeReady(env);
 const id=ref(b.id),actor=official?'Tiff':name(b.actor),body=text(b.message,450,'Message'),now=Date.now();
 const saved=await env.DB.prepare("INSERT OR IGNORE INTO mo_messages(id,actor,body,official,stamp) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM mo_messages WHERE lower(actor)=lower(?) AND stamp>? AND official=?)")
 .bind(id,actor,body,+official,now,actor,now-3000,+official).run();
 if(!saved.meta.changes){
  assert(await env.DB.prepare('SELECT id FROM mo_messages WHERE id=?').bind(id).first(),'Give the previous message three seconds to arrive.',429);
  return json({ok:true,alreadyProcessed:true},200,origin);
 }
 await env.DB.prepare('DELETE FROM mo_messages WHERE rowid < (SELECT rowid FROM mo_messages ORDER BY rowid DESC LIMIT 1 OFFSET 199)').run();
 return deskNotice(env,official?'operations-bulletin':'phone-message',{actor,summary:body},json({ok:true},200,origin),origin);
}
async function homeAdmin(env,b,origin,member){
 await homeReady(env);
 if(b.action==='bulletin')return familyLetter(env,b,origin,true);
 const db=env.DB;
 if(b.action==='unseal'){
  const row=await db.prepare('SELECT note,revision FROM mo_seal WHERE id=1').first();
  return json({ok:true,note:row?.note||'',revision:row?.revision||0},200,origin);
 }
 let summary;
 if(b.action==='seal'){
  const note=text(b.note,1800,'Sealed entry');
  assert(Number.isInteger(b.version)&&b.version>=0,'Invalid sealed file version');
  const result=b.version===0?await db.prepare('INSERT OR IGNORE INTO mo_seal VALUES(1,?,1)').bind(note).run():
    await db.prepare('UPDATE mo_seal SET note=?,revision=revision+1 WHERE id=1 AND revision=?').bind(note,b.version).run();
  assert(result.meta.changes===1,'The file changed. Reopen it first.',409);
  summary='The sealed dossier was updated.';
 }else{
  assert(member,'Choose a character.');
  if(b.action==='trust'){
   const result=await db.prepare("INSERT OR IGNORE INTO mo_decorations VALUES(?,'trusted',?)").bind(member,Date.now()).run();
   if(!result.meta.changes)return json({ok:true,alreadyProcessed:true},200,origin);
   summary='Trusted by the Donna • '+member;
  }else{
   const day=b.day;
   if(day==='')await db.prepare('DELETE FROM mo_birthdays WHERE member=?').bind(member).run();
   else{
    assert(typeof day==='string'&&/^\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse('2000-'+day))&&new Date('2000-'+day).toISOString().slice(5,10)===day,'Enter a valid month and day.');
    await db.prepare('INSERT OR REPLACE INTO mo_birthdays VALUES(?,?)').bind(member,day).run();
   }
   summary='Character birthday calendar updated • '+member;
  }
 }
 return deskNotice(env,'operations-'+b.action,{actor:'Tiff',summary},json({ok:true},200,origin),origin);
}
async function honours(env,b,origin){
 await homeReady(env);
 const map=await moMemberAliasMap(env),member=moAliasDisplay(text(b.member,80,'Member'),map);
 const same=x=>deskKey(x,map)===deskKey(member,map);
 const [work,collections,previous]=await Promise.all([
  env.DB.prepare(`WITH entries AS (SELECT kind,action,payment_status,bank_delta_cents,created_at,
   CASE WHEN kind='production' THEN coalesce(json_extract(details_json,'$.payee'),actor)
    WHEN kind='molly_buy' THEN json_extract(details_json,'$.source')
    WHEN kind='withdrawal' THEN coalesce(nullif(json_extract(details_json,'$.recipient'),''),actor)
    ELSE actor END who FROM mo_events)
   SELECT who,sum(kind='production' AND action!='reconciled') jobs,
   max(kind='production' AND action!='reconciled' AND substr(created_at,12,2)<'05') night,
   sum(CASE WHEN kind='bank' AND action='deposit' THEN bank_delta_cents ELSE 0 END) deposits,
   sum(kind IN ('molly_buy','withdrawal') AND payment_status IN ('unpaid','pending')) debts,
   sum(kind IN ('molly_buy','withdrawal') AND payment_status='paid') settled
   FROM entries GROUP BY who`).all(),
  env.DB.prepare('SELECT actor,count(*) n FROM mo_d_collections GROUP BY actor').all(),
  env.DB.prepare('SELECT member,badge,stamp FROM mo_decorations').all()
 ]);
 const total=k=>work.results.filter(r=>r.who&&same(r.who)).reduce((s,r)=>s+Number(r[k]),0);
 const progress={jobs:total('jobs'),deposits:total('deposits'),collections:collections.results.filter(r=>same(r.actor)).reduce((s,r)=>s+r.n,0)};
 const earned=previous.results.filter(r=>same(r.member)).map(r=>r.badge);
 const wins=[['night',total('night')>0],['reliable',progress.jobs>=25],['deep',progress.deposits>=1000000],['collector',progress.collections>=5]].filter(([id,yes])=>yes&&!earned.includes(id)).map(([id])=>id);
 if(wins.length)await env.DB.batch(wins.map(id=>env.DB.prepare('INSERT OR IGNORE INTO mo_decorations VALUES(?,?,?)').bind(member,id,Date.now())));
 if(total('settled')>0&&!total('debts'))earned.push('standing');
 return json({ok:true,member,progress,badges:[...new Set([...earned,...wins])]},200,origin);
}

async function bladeRegister(env,origin,b){
 const db=env.DB;
 await db.prepare(`CREATE TABLE IF NOT EXISTS mo_blades(
 id INTEGER PRIMARY KEY,title TEXT NOT NULL,lore TEXT NOT NULL,recipient TEXT NOT NULL,
 holder TEXT UNIQUE,revision INTEGER NOT NULL)`).run();
 if(b){
  assert(Number.isInteger(b.id)&&b.id>=1&&b.id<=10,'Choose a knife.');
  assert(Number.isInteger(b.revision)&&b.revision>=0,'Invalid register revision.');
  const title=text(b.title,64,'knife name'),lore=text(b.lore,1800,'forging story');
  const recipient=text(b.recipient,50,'recipient',{required:false});
  const map=await moMemberAliasMap(env);
  const holder=recipient?deskKey(recipient,map):null;
  assert(!recipient||holder,'Choose a family member.');
  const conflict='That member already has a knife. Clear their previous gift first.';
  if(holder){
   const others=await db.prepare('SELECT recipient FROM mo_blades WHERE id<>? AND holder IS NOT NULL').bind(b.id).all();
   assert(!others.results.some(row=>deskKey(row.recipient,map)===holder),conflict,409);
  }
  const result=b.revision===0?
   await db.prepare('INSERT OR IGNORE INTO mo_blades VALUES(?,?,?,?,?,1)').bind(b.id,title,lore,recipient,holder).run():
   await db.prepare('UPDATE OR IGNORE mo_blades SET title=?,lore=?,recipient=?,holder=?,revision=revision+1 WHERE id=? AND revision=?')
    .bind(title,lore,recipient,holder,b.id,b.revision).run();
  if(!result.meta.changes){
   if(holder)assert(!await db.prepare('SELECT id FROM mo_blades WHERE holder=? AND id<>?').bind(holder,b.id).first(),conflict,409);
   assert(false,'This entry changed. Reopen the office before saving.',409);
  }
 }
 const rows=await db.prepare('SELECT id,title,lore,recipient,revision FROM mo_blades ORDER BY id').all();
 return json({ok:true,blades:rows.results},200,origin);
}

async function deskAdmin(env,b,origin){
 assert(env.TIFF_PASSWORD,'The Donna’s key has not been set in Cloudflare.',503);
 assert(typeof b.password==='string'&&b.password===env.TIFF_PASSWORD,'The door stays shut. Check your password.',403);
 if(b.action==='blade')return bladeRegister(env,origin,b);
 if(b.action==='housing_schedule')return housingAdmin(env,b,origin);
 if(['weekly_plan','weekly_paid','weekly_skip','weekly_restore'].includes(b.action))return weeklyWrite(env,b,origin);
 const p=await deskLoad(env),map=await moMemberAliasMap(env);
 const member=b.member?moAliasDisplay(mo2Text(b.member,80,'Member',true),map):'';
 if(['bulletin','unseal','seal','birthday','trust'].includes(b.action))return homeAdmin(env,b,origin,member);
 if(b.action==='bonus'){
  assert(member&&b.confirmed===true,'Confirm the member has received the cash.');
  const amount=mo2Cents(b.amount,'Bonus');assert(amount>0,'Enter a positive bonus');
  const reason=mo2Text(b.reason,100,'Bonus reason',true);
  const d={id:mo2NewId(b.id),actor:'Tiff',kind:'bank',product:'',action:'withdraw',status:'paid',bonusFor:member,
   reason:'Bonus • '+member+' • '+reason,amountCents:amount,bankDelta:-amount};
  const embed=baseEmbed('Tiff • Family bonus paid',0xffcc55,[F('Recipient',md(member)),F('Joint bank',mo2Signed(-amount))],md(reason));
  return mo2Mutation(env,()=>mo2Commit(env,d,[],embed,origin));
 }
 if(b.action==='read'){
  assert([1,7,30,90].includes(b.days),'Choose an activity period');
  return json({ok:true,housing:await housingPlans(env,true),weekly:await weeklyBook(env,true),policy:p,window:deskWindow(p),jobs:deskJobs,groups:{[JOINT_POOL]:JOINT_LABEL},
   goods:Object.fromEntries(Object.keys(MO_SHOP_PRICES).map(k=>[k,MO_SKU_LABELS[k]])),
   activity:await deskActivity(env,b.days,map)},200,origin);
 }
 assert(b.revision===p.revision,'Orders changed. Refresh before filing.',409);
 let summary;
 if(b.action==='clock'){
  assert([30,60,120,180,240,360,480,720,1440].includes(b.minutes)&&Number.isInteger(b.reset)&&b.reset>=0&&b.reset<1440,'Check the interval and reset time');
  if(member){
   p.rules=p.rules.filter(r=>r.key!=='clock'||deskKey(r.member,map)!==deskKey(member,map));
   p.rules.push({key:'clock',member,value:{minutes:b.minutes,reset:b.reset}});
  }else{p.minutes=b.minutes;p.reset=b.reset;}
  summary=(member||'Family')+' • Allowances reset every '+p.minutes+' minutes from '+String(Math.floor(p.reset/60)).padStart(2,'0')+':'+String(p.reset%60).padStart(2,'0')+' UTC';
 }else{
  const key=b.key,job=Object.hasOwn(deskJobs,key);
  assert(b.action==='rule'&&(job||key===JOINT_POOL||Object.hasOwn(MO_SHOP_PRICES,key)||(key==='clock'&&b.value===null)),'Unknown item or job');
  const value=b.value;
  assert(value===null||(job?typeof value==='boolean':value==='unlimited'||Number.isSafeInteger(value)&&value>=0&&value<=1000000),'Check the order value');
  p.rules=p.rules.filter(r=>r.key!==key||(member?!r.member||deskKey(r.member,map)!==deskKey(member,map):!!r.member));
  if(value!==null)p.rules.push({key,member,value});
  summary=(member||'Whole family')+' • '+(key===JOINT_POOL?JOINT_LABEL:deskJobs[key]||MO_SKU_LABELS[key]||'Reset clock')+' • '+(value===null?'rule lifted':job?value?'open':'paused':String(value));
 }
 const {revision,...policy}=p;
 const write=await env.DB.prepare('UPDATE mo_orders SET policy=?,revision=revision+1 WHERE id=1 AND revision=?').bind(JSON.stringify(policy),revision).run();
 assert(write.meta.changes===1,'Orders changed. Refresh before filing.',409);
 return deskNotice(env,'operations',{actor:'Tiff',summary},json({ok:true},200,origin),origin);
}

export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url);const path=url.pathname.replace(/\/+$/g,"")||"/";
    const origin=request.headers.get("Origin")||"";
    const allowed=String(env.ALLOWED_ORIGIN||"").replace(/\/+$/g,"");
    if(path==="/api/health" && request.method==="GET" && !origin){return json({ok:true,workerBuild:MO_RELEASE,weeklyHousing:true,fieldReports:true,medicalKits:true,armouryLoans:true,armouryExactTotals:true,apiVersion:7,livingEstate:true,jointPool:true,operations:!!env.TIFF_PASSWORD,roomNotices:true,medicalBay:true,greenhouse:true,greenhouseGrow:true,logistics:true,davidIntel:true,davidIntelDossiers:true,meganHeists:true,anaGarage:true,ironCloud:true,ironArmoury:true,familyShop:true,inventoryAlerts:true,scheduledInventoryCheck:true,cronIntervalMinutes:10,methTargetBags:100,database:!!env.DB,discord:!!env.DISCORD_WEBHOOK_URL,originConfigured:!!allowed});}
    if(!allowed||origin!==allowed)return json({ok:false,error:"Origin is not allowed. Configure ALLOWED_ORIGIN to the GitHub Pages website's origin."},403);
    if(request.method==="OPTIONS")return new Response(null,{status:204,headers:corsHeaders(origin)});
    const routes={'/api/v2/blades':'GET','/api/v2/field-alerts':'GET','/api/v2/field':'GET','/api/v2/field-save':'POST',"/api/v2/estate":"POST","/api/v2/letter":"POST","/api/v2/honours":"POST","/api/v2/operations":"POST","/api/v2/allowance":"POST","/api/health":"GET","/api/state":"GET","/api/production":"POST","/api/withdrawal":"POST","/api/payment":"POST",
      "/api/v2/state":"GET","/api/v2/production":"POST","/api/v2/supplies":"POST","/api/v2/molly-buy":"POST","/api/v2/withdrawal":"POST","/api/v2/payment":"POST","/api/v2/bank":"POST","/api/v2/greenhouse-roll":"POST","/api/v2/greenhouse-grow":"POST","/api/v2/stock":"POST","/api/v2/stock-set":"POST","/api/v2/d-collect":"POST","/api/v2/delete":"POST","/api/v2/coke-confirm":"POST","/api/v2/reconcile-coke-bricks":"POST","/api/v2/member-alias":"POST","/api/v2/money-audit":"GET","/api/v2/discord-overview":"POST","/api/v2/dossiers":"GET","/api/v2/dossier":"POST","/api/v2/logistics":"GET","/api/v2/logistics-save":"POST","/api/v2/logistics-delete":"POST","/api/v2/david-intel":"GET","/api/v2/david-save":"POST","/api/v2/david-delete":"POST","/api/v2/david-category-save":"POST","/api/v2/shop-buy":"POST","/api/v2/shop-catalog":"GET","/api/v2/ironcloud":"GET",
      "/api/v2/ironcloud-wallet":"POST","/api/v2/ironcloud-checkout":"POST",
      "/api/v2/ironcloud-pay":"POST","/api/v2/armoury":"GET",
      "/api/v2/armoury-item":"POST","/api/v2/armoury-category":"POST",
      "/api/v2/armoury-stock":"POST","/api/v2/armoury-checkout":"POST",
      "/api/v2/armoury-checkin":"POST","/api/v2/armoury-repair-start":"POST",
      "/api/v2/armoury-repair-finish":"POST",
      "/api/v2/megan-heists":"GET","/api/v2/megan-heist-save":"POST","/api/v2/megan-heist-delete":"POST","/api/v2/ana-garage":"GET","/api/v2/ana-garage-save":"POST","/api/v2/ana-garage-delete":"POST","/api/v2/ana-garage-category":"POST"};
    if(!routes[path])return json({ok:false,error:"Route not found"},404,origin);
    if(request.method!==routes[path])return json({ok:false,error:"Method not allowed"},405,origin);
    if(path==="/api/health")return json({ok:true,workerBuild:MO_RELEASE,weeklyHousing:true,fieldReports:true,medicalKits:true,armouryLoans:true,armouryExactTotals:true,apiVersion:7,livingEstate:true,jointPool:true,operations:!!env.TIFF_PASSWORD,roomNotices:true,medicalBay:true,greenhouse:true,greenhouseGrow:true,logistics:true,davidIntel:true,davidIntelDossiers:true,meganHeists:true,anaGarage:true,ironCloud:true,ironArmoury:true,familyShop:true,inventoryAlerts:true,scheduledInventoryCheck:true,cronIntervalMinutes:10,methTargetBags:100,database:!!env.DB,discord:!!env.DISCORD_WEBHOOK_URL,originConfigured:!!allowed},200,origin);
    if(!env.DB)return json({ok:false,error:"D1 database not connected. Add binding DB and run schema.sql."},503,origin);
    try{
      if(path==='/api/v2/blades')return await bladeRegister(env,origin);
      if(path==='/api/v2/field-alerts')return await fieldAlertsRead(env,origin);
      if(path==='/api/v2/field')return await fieldRead(env,origin);
      if(path==='/api/v2/field-save')return await mo2Mutation(env,async()=>fieldWrite(env,await parseBody(request,12000),origin));
      if(path==="/api/state")return await state(env,origin);
      if(path==="/api/v2/state")return await mo2State(env,origin);
      if(path==="/api/v2/dossiers")return await moDossierList(env,origin);
      if(path==="/api/v2/logistics")return await moLogisticsList(env,origin);
      if(path==="/api/v2/david-intel")return await moDavidList(env,origin);
      if(path==="/api/v2/megan-heists")return await moHeistList(env,origin);
      if(path==="/api/v2/ironcloud")return await moIronList(env,origin);
      if(path==="/api/v2/armoury")return await moArmList(env,origin,url.searchParams.has('quick'));
      // Explicit checkout-price handshake: older Workers still charge $50 for
      // bandages and must not be trusted by the updated free-bandages frontend.
      if(path==="/api/v2/shop-catalog")return json({
        ok:true,priceRulesVersion:'armour-plates-900-v1',allowances:true,missions:true,prices:MO_SHOP_PRICES
      },200,origin);
      if(path==="/api/v2/ana-garage")return await moAnaList(env,origin);
      if(path==="/api/v2/money-audit")return await moMoneyAudit(env,origin,url.searchParams.get('page'));

      if(path==='/api/v2/estate')return await homePulse(env,await parseBody(request,1000),origin);
      if(path==='/api/v2/letter')return await familyLetter(env,await parseBody(request,2200),origin);
      if(path==='/api/v2/honours')return await honours(env,await parseBody(request,600),origin);
      if(path==='/api/v2/operations')return await deskAdmin(env,await parseBody(request,12000),origin);
      if(path==='/api/v2/allowance'){
        const {buyer}=await parseBody(request,1000);
        const {limits,used,window}=await deskAllowance(env,mo2Text(buyer,80,'Buyer',true));
        return json({ok:true,limits,used,window},200,origin);
      }
      const route=path.split('/').at(-1);
      const max=route==='dossier'?130000:route.startsWith('logistics-')?18000:
        route==='david-category-save'?2400:route.startsWith('david-')?320000:
        route.startsWith('megan-')?18000:route.startsWith('ana-')?15000:
        route.startsWith('ironcloud-')?12000:route.startsWith('armoury-')?17000:MAX_BODY;
      const body=await parseBody(request,max);
      await deskJob(env,route,body);
      const dispatch=async()=>{

      if(path==="/api/v2/dossier"){
        
        return await moDossierSave(env,body,origin);
      }
      if(path==="/api/v2/logistics-save"||path==="/api/v2/logistics-delete"){
        
        return path==="/api/v2/logistics-save"
          ?await moLogisticsSave(env,body,origin):await moLogisticsDelete(env,body,origin);
      }
      if(path==="/api/v2/david-category-save"){
        
        return await moDavidCategorySave(env,body,origin);
      }
      if(path==="/api/v2/david-save"||path==="/api/v2/david-delete"){
        
        return path==="/api/v2/david-save"
          ?await moDavidSave(env,body,origin):await moDavidDelete(env,body,origin);
      }
      if(path==="/api/v2/megan-heist-save"||path==="/api/v2/megan-heist-delete"){
        
        return mo2Mutation(env,()=>path.endsWith('-save')?moHeistSave(env,body,origin):moHeistDelete(env,body,origin));
      }
      if(path==="/api/v2/ana-garage-save"||path==="/api/v2/ana-garage-delete"||
         path==="/api/v2/ana-garage-category"){
        
        return path.endsWith('-save')?await moAnaSave(env,body,origin):
          path.endsWith('-delete')?await moAnaDelete(env,body,origin):
          await moAnaCategorySave(env,body,origin);
      }
      if(path==="/api/v2/ironcloud-wallet"||path==="/api/v2/ironcloud-checkout"||
         path==="/api/v2/ironcloud-pay"){
        
        return path.endsWith('wallet')?await moIronWalletSave(env,body,origin):
          path.endsWith('checkout')?await moIronMovement(env,body,origin):
          await moIronPayClaim(env,body,origin);
      }
      if(path.startsWith('/api/v2/armoury-')){
        
        if(path.endsWith('-category'))return await moArmCategory(env,body,origin);
        if(path.endsWith('-item'))return await moArmItemSave(env,body,origin);
        if(path.endsWith('-stock'))return await moArmStock(env,body,origin);
        if(path.endsWith('-checkout'))return await moArmCheckout(env,body,origin);
        if(path.endsWith('-checkin'))return await moArmCheckin(env,body,origin);
        if(path.endsWith('-repair-start'))return await moArmRepairStart(env,body,origin);
        if(path.endsWith('-repair-finish'))return await moArmRepairFinish(env,body,origin);
      }
      if(!env.DISCORD_WEBHOOK_URL)return json({ok:false,error:"Set DISCORD_WEBHOOK_URL in the Worker secrets first."},503,origin);
      
      if(path==="/api/v2/production")return await mo2Mutation(env,()=>mo2Production(env,body,origin));
      if(path==="/api/v2/supplies")return await mo2Mutation(env,()=>mo2Supplies(env,body,origin));
      if(path==="/api/v2/molly-buy")return await mo2Mutation(env,()=>mo2MollyBuy(env,body,origin));
      if(path==="/api/v2/shop-buy")return await mo2Mutation(env,()=>moShopBuy(env,body,origin));
      if(path==="/api/v2/withdrawal")return await mo2Mutation(env,()=>mo2Withdrawal(env,body,origin));
      if(path==="/api/v2/payment")return await mo2Mutation(env,()=>mo2Payment(env,body,origin));
      if(path==="/api/v2/bank")return await mo2Mutation(env,()=>mo2Bank(env,body,origin));
      if(path==="/api/v2/greenhouse-roll")return await mo2Mutation(env,()=>mo2GreenhouseRoll(env,body,origin));
      if(path==="/api/v2/greenhouse-grow")return await mo2Mutation(env,()=>mo2GreenhouseGrow(env,body,origin));
      if(path==="/api/v2/stock")return await mo2Mutation(env,()=>mo2Stock(env,body,origin));
      if(path==="/api/v2/stock-set")return await mo2Mutation(env,()=>mo2SetExactStock(env,body,origin));
      if(path==="/api/v2/d-collect")return await mo2Mutation(env,()=>mo3CollectD(env,body,origin));
      if(path==="/api/v2/delete")return await mo2Mutation(env,()=>mo4DeleteReport(env,body,origin));
      if(path==="/api/v2/coke-confirm")return await mo2Mutation(env,()=>mo7ConfirmCokeBags(env,body,origin));
      if(path==="/api/v2/reconcile-coke-bricks")return await mo2Mutation(env,()=>mo8ReconcileHandedInBricks(env,body,origin));
      if(path==="/api/v2/member-alias")return await mo2Mutation(env,()=>moMemberAliasChange(env,body,origin));
      if(path==="/api/v2/discord-overview")return await mo2Mutation(env,()=>moSendDiscordOverview(env,body,origin));
      if(path==="/api/production")return await mo2Mutation(env,()=>handleProduction(env,body,origin));
      if(path==="/api/withdrawal")return await mo2Mutation(env,()=>handleWithdrawal(env,body,origin));
      if(path==="/api/payment")return await mo2Mutation(env,()=>handlePayment(env,body,origin));
      return json({ok:false,error:"Unknown route"},404,origin);
      };
      const result=await dispatch();
      if(route.startsWith('armoury-')&&body.quickVault===true&&result.ok){
        const saved=await result.clone().json();
        const notice=deskNotice(env,route,body,result,origin);
        if(ctx?.waitUntil)ctx.waitUntil(notice);
        else await notice;
        try{
          const vault=await moArmList(env,origin,true,true);
          return json({...saved,vault:await vault.json()},200,origin);
        }catch(error){
          console.error('Vault refresh after save failed',String(error));
          return json(saved,200,origin);
        }
      }
      if(Object.hasOwn(deskRooms,route.split('-')[0]))return await deskNotice(env,route,body,result,origin);
      return result;
    }catch(error){
      const message=String(error.message||error);
      if(/no such table|D1_ERROR|SQLITE_ERROR/i.test(message))return json({ok:false,error:"Database setup incomplete. Run worker/schema.sql in Cloudflare D1."},503,origin);
      return json({ok:false,error:message.slice(0,210)},error.status||422,origin);
    }
  },
  async scheduled(controller,env,ctx){
    // If the previous every-minute Cron is still configured, only query D1
    // on ten-minute UTC marks. Change Cloudflare Cron to */10 * * * *
    // to also avoid the other nine scheduled Worker invocations.
    if(controller?.cron==='* * * * *' && new Date().getUTCMinutes()%10!==0)return;
    const task=Promise.allSettled([mo3SendDueReminders(env),moCheckInventoryAlerts(env),billHousing(env),weeklyDispatch(env)]);
    if(ctx?.waitUntil)ctx.waitUntil(task);
    const settled=await task;
    for(const result of settled)if(result.status==='rejected')console.error('Midnight Order scheduled check failed',String(result.reason));
    if(settled[0]?.status==='fulfilled')await mo2InvalidateStateCache(env,{ok:true});
  }
};
