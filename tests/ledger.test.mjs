import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker/midnight-order-worker.mjs';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../worker/schema.sql',import.meta.url),'utf8'));
class Statement{constructor(sql,args=[]){this.sql=sql;this.args=args;}bind(...args){return new Statement(this.sql,args);}async run(){const result=db.prepare(this.sql).run(...this.args);return {...result,meta:{changes:result.changes}};}async first(){return db.prepare(this.sql).get(...this.args)||null;}async all(){return {results:db.prepare(this.sql).all(...this.args)}}}
const DB={prepare(sql){return new Statement(sql)},async batch(stmts){db.exec('BEGIN');try{const x=[];for(const s of stmts)x.push(await s.run());db.exec('COMMIT');return x;}catch(e){db.exec('ROLLBACK');throw e;}}};
const env={DB,DISCORD_WEBHOOK_URL:'https://discord.local/webhook',ALLOWED_ORIGIN:'https://gnachonbot.github.io'};
const posted=[];const oldFetch=globalThis.fetch;
globalThis.fetch=async(url,options)=>{if(String(url).includes('discord.local')){posted.push(JSON.parse(options.body));return new Response(null,{status:204})}return oldFetch(url,options)};
const url='https://worker.example',origin='https://gnachonbot.github.io';let counter=0;
const rid=(prefix='MO')=>prefix+'-20261211-'+String(++counter).padStart(6,'A').replace(/0/g,'B').replace(/1/g,'C').replace(/2/g,'D').replace(/3/g,'E').replace(/4/g,'F').replace(/5/g,'G').replace(/6/g,'H').replace(/7/g,'J').replace(/8/g,'K').replace(/9/g,'L').slice(-6);
// Generate stable unique strings allowed by ref pattern.
const id=(k,prefix='MO')=>`${prefix}-20261211-${'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'.slice(k,k+6)}`;
async function call(path,body,head=origin){const response=await worker.fetch(new Request(url+path,{method:body?'POST':'GET',headers:{Origin:head,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),env);return {status:response.status,body:await response.json()};}
const who='Crew RP';
const ingred=(sku,name,quantity,unitCost)=>({sku,name,quantity,unitCost});
const meth=[ingred('ing:preservative','Preservative',3,40),ingred('ing:bulk_gelatin','Bulk Gelatin',3,36),ingred('ing:caffeine_pills','Caffeine Pills',5,20),ingred('ing:baggie','Baggie',1,30),ingred('ing:vacuum_seal','Vacuum Seal',1,30)];
const s=async()=>{const r=await call('/api/v2/state');assert.equal(r.status,200,JSON.stringify(r.body));return r.body};
test('v2 health and shared empty ledger',async()=>{let r=await s();assert.equal(r.version,7);assert.equal(r.bank.balanceCents,0);assert.equal(r.stock['product:meth']||0,0);});
test('out-of-origin requests rejected',async()=>{assert.equal((await call('/api/v2/state',null,'https://wrong.example')).status,403);});
test('ingredient purchase receipt adds stock but pending cost does not debit bank',async()=>{let r=await call('/api/v2/supplies',{id:id(0),actor:who,items:meth,paymentStatus:'pending',vendor:'Test Vendor',notes:''});assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.discordPosted,true);let x=await s();assert.equal(x.bank.owedCents,38800);assert.equal(x.bank.balanceCents,0);assert.equal(x.stock['ing:preservative'],3);assert.equal(x.events[0].amountCents,38800);assert.match(posted.at(-1).embeds[0].title,/SUPPLIES PURCHASE/);});
test('pay receipt once: bank falls by $388, duplicate ID changes nothing',async()=>{const payload={id:id(7,'PC'),actor:'Treasury RP',reportId:id(0),paymentStatus:'paid',notes:'Reimbursed'};let r=await call('/api/v2/payment',payload);assert.equal(r.status,200,JSON.stringify(r.body));let x=await s();assert.equal(x.bank.balanceCents,-38800);assert.equal(x.bank.owedCents,0);const n=posted.length;r=await call('/api/v2/payment',payload);assert.equal(r.body.alreadyProcessed,true);assert.equal((await s()).bank.balanceCents,-38800);assert.equal(posted.length,n);});
test('Meth batch consumes supplies, makes 12 bags, owes one $300 work payment',async()=>{const r=await call('/api/v2/production',{id:id(1),actor:who,product:'meth',batches:1,made:12,ingredients:meth,batchLabel:'Batch one',notes:''});assert.equal(r.status,200,JSON.stringify(r.body));const x=await s();assert.equal(x.stock['product:meth'],12);assert.equal(x.stock['ing:preservative'],0);assert.equal(x.bank.balanceCents,-38800);assert.equal(x.bank.owedCents,30000);assert.match(posted.at(-1).embeds[0].description,/Work payment owed/);assert.equal(x.events.find(e=>e.id===id(1)).amountCents,30000);});
test('Meth wages payment decreases bank only on confirmation',async()=>{const r=await call('/api/v2/payment',{id:id(8,'PC'),actor:who,reportId:id(1),paymentStatus:'paid',notes:''});assert.equal(r.status,200);const x=await s();assert.equal(x.bank.balanceCents,-68800);assert.equal(x.bank.owedCents,0);});
test('Coke Run creates finished Coke without consuming powdered milk; Molly uses Coke and Meth',async()=>{let r=await call('/api/v2/production',{id:id(2),actor:who,product:'coke',batches:1,bricksHandedIn:1,made:2,ingredients:[],notes:'',batchLabel:''});assert.equal(r.status,200,JSON.stringify(r.body));r=await call('/api/v2/production',{id:id(3),actor:who,product:'molly',batches:1,made:10,ingredients:[ingred('product:meth','Meth Bag',1,32.33),ingred('ing:pill_bottle','Pill Bottle',1,8),ingred('product:coke','Coke',1,0)],notes:'',batchLabel:''});assert.equal(r.status,200,JSON.stringify(r.body));const x=await s();assert.equal(x.stock['product:meth'],11);assert.equal(x.stock['product:coke'],1);assert.equal(x.stock['product:molly'],10);assert.equal(x.bank.owedCents,60000);});
test('Molly sale 4 x $100 paid credits bank and deducts four pills',async()=>{const r=await call('/api/v2/molly-buy',{id:id(4),actor:who,quantity:4,source:'Buying Member',paymentStatus:'paid',notes:''});assert.equal(r.status,200,JSON.stringify(r.body));const x=await s();assert.equal(x.bank.balanceCents,-28800);assert.equal(x.stock['product:molly'],6);assert.equal(x.bank.owedCents,60000);assert.match(posted.at(-1).embeds[0].title,/MOLLY SOLD TO MEMBER/);});
test('Molly withdrawn to sell unpaid and paid later: bank only grows on payment',async()=>{let r=await call('/api/v2/withdrawal',{id:id(5),actor:who,product:'molly',quantity:3,action:'sell',unitPrice:150,paymentStatus:'pending',recipient:'Tester',notes:''});assert.equal(r.status,200,JSON.stringify(r.body));let x=await s();assert.equal(x.stock['product:molly'],3);assert.equal(x.bank.receivableCents,45000);assert.equal(x.bank.balanceCents,-28800);r=await call('/api/v2/payment',{id:id(9,'PC'),actor:who,reportId:id(5),paymentStatus:'paid',notes:''});assert.equal(r.status,200,JSON.stringify(r.body));x=await s();assert.equal(x.bank.receivableCents,0);assert.equal(x.bank.balanceCents,16200);});
test('reverse a paid sale confirmation does reverse exactly once',async()=>{const r=await call('/api/v2/payment',{id:id(10,'PC'),actor:who,reportId:id(5),paymentStatus:'unpaid',notes:'Correction'});assert.equal(r.status,200);const x=await s();assert.equal(x.bank.balanceCents,-28800);assert.equal(x.bank.receivableCents,45000);});
test('manual bank opening deposit and stock corrections generate exact ledger entries',async()=>{let r=await call('/api/v2/bank',{id:id(6),actor:who,action:'deposit',amount:25000,reason:'Opening RP bank balance',notes:''});assert.equal(r.status,200,JSON.stringify(r.body));r=await call('/api/v2/stock',{id:id(11),actor:who,sku:'ing:water',delta:50,reason:'Existing water',notes:''});assert.equal(r.status,200,JSON.stringify(r.body));const x=await s();assert.equal(x.bank.balanceCents,2500000-28800);assert.equal(x.stock['ing:water'],50);});
test('invalid Molly rate cannot be sent, stock corrections reject forbidden sku',async()=>{const r=await call('/api/v2/stock',{id:id(12),actor:who,sku:'ing:forbidden',delta:100,reason:'x',notes:''});assert.equal(r.status,422);});
test('reject a Molly batch with output not equal to 10 per batch',async()=>{const r=await call('/api/v2/production',{id:id(13),actor:who,product:'molly',batches:2,made:5,ingredients:[ingred('product:meth','Meth',2,32.33),ingred('ing:pill_bottle','Bottle',2,8),ingred('product:coke','Coke',2,0)],notes:'',batchLabel:''});assert.equal(r.status,422);});

test('Powdered Milk is $15 and Coke run owes exactly $500',async()=>{
  const x=await s();
  const coke=x.events.find(e=>e.id===id(2));
  assert.equal(coke.amountCents,50000);assert.equal(coke.details.totalCents,0);
  assert.equal(x.bank.owedCents,60000);
});
test('Old Molly buy-in form rejected to protect the bank',async()=>{
  const r=await call('/api/v2/molly-buy',{id:id(14),actor:who,quantity:1,paymentStatus:'paid',addStock:false,source:'Old form'});
  assert.equal(r.status,422);assert.match(r.body.error,/Refresh/);
});
test('Unpaid Molly sale is receivable, confirming it adds money exactly once',async()=>{
  let r=await call('/api/v2/molly-buy',{id:id(15),actor:who,quantity:1,source:'Member buying',paymentStatus:'pending',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  let x=await s();assert.equal(x.stock['product:molly'],2);assert.equal(x.bank.receivableCents,55000);
  const oldBank=x.bank.balanceCents;
  r=await call('/api/v2/payment',{id:id(16,'PC'),actor:who,reportId:id(15),paymentStatus:'paid',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));x=await s();
  assert.equal(x.bank.balanceCents,oldBank+10000);assert.equal(x.bank.receivableCents,45000);
  r=await call('/api/v2/payment',{id:id(16,'PC'),actor:who,reportId:id(15),paymentStatus:'paid',notes:''});
  assert.equal(r.body.alreadyProcessed,true);assert.equal((await s()).bank.balanceCents,oldBank+10000);
  r=await call('/api/v2/payment',{id:id(17,'PC'),actor:who,reportId:id(15),paymentStatus:'unpaid',notes:'Corrected payment'});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal((await s()).bank.balanceCents,oldBank);
});
test('D collection announces immediately, stored due exactly 5 hours later',async()=>{
  const r=await call('/api/v2/d-collect',{id:id(18),actor:'D Collector RP',notes:'Server emptied'});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.discordPosted,true);
  const x=await s();assert.equal(x.dCollection.actor,'D Collector RP');assert.equal(x.dCollections.length,1);
  assert.ok(Math.abs(Date.parse(x.dCollection.dueAt)-Date.parse(x.dCollection.collectedAt)-18000000)<=1);
  assert.match(posted.at(-1).embeds[0].title,/D COLLECTED/);
  assert.ok(x.events.some(e=>e.kind==='d_collection'));
});
test('Cron sends one due reminder and not an early or repeated one',async()=>{
  const before=posted.length;
  await worker.scheduled({cron:'*/10 * * * *'},env,{waitUntil(){}});
  assert.equal(posted.length,before);
  db.prepare('UPDATE mo_d_collections SET due_at=? WHERE id=?').run(new Date(Date.now()-61000).toISOString(),id(18));
  await worker.scheduled({cron:'*/10 * * * *'},env,{waitUntil(){}});
  assert.equal(posted.length,before+1);assert.match(posted.at(-1).embeds[0].title,/D COLLECTION DUE/);
  assert.ok((await s()).dCollection.remindedAt);
  await worker.scheduled({cron:'*/10 * * * *'},env,{waitUntil(){}});
  assert.equal(posted.length,before+1);
});
test('Collecting D again resets the countdown without stale reminder',async()=>{
  const r=await call('/api/v2/d-collect',{id:id(19),actor:'Second Collector',notes:''});assert.equal(r.status,200);
  const x=await s();assert.equal(x.dCollection.id,id(19));assert.equal(x.dCollections.length,2);assert.equal(x.dCollection.remindedAt,null);
  const n=posted.length;await worker.scheduled({cron:'*/10 * * * *'},env,{waitUntil(){}});
  assert.equal(posted.length,n);
});


test('Reject stale Coke production forms with ingredient rows',async()=>{
 const r=await call('/api/v2/production',{id:id(20),actor:'Coke Runner',product:'coke',batches:1,bricksHandedIn:2,made:4,ingredients:[ingred('ing:powdered_milk','Powdered Milk',2,15),ingred('ing:brick','Brick',2,0)],batchLabel:'Old form',notes:''});
 assert.equal(r.status,422);assert.match(r.body.error,/Refresh/);
});
test('Reject multiple Coke runs in a single report: flat wage is $500 for one run',async()=>{
 const r=await call('/api/v2/production',{id:id(21),actor:'Coke Runner',product:'coke',batches:2,bricksHandedIn:2,made:4,ingredients:[],batchLabel:'Two runs',notes:''});
 assert.equal(r.status,422);assert.match(r.body.error,/One Coke run/);
});
test('Powdered Milk stays stocked after Coke Run while new Coke stock and $500 wages are recorded',async()=>{
 let r=await call('/api/v2/supplies',{id:id(22),actor:who,items:[ingred('ing:powdered_milk','Powdered Milk',10,15)],paymentStatus:'pending',vendor:'Supplies',notes:''});
 assert.equal(r.status,200,JSON.stringify(r.body));
 let x=await s();const milk=x.stock['ing:powdered_milk'];const coke=x.stock['product:coke'];const beforeOwed=x.bank.owedCents;
 r=await call('/api/v2/production',{id:id(23),actor:who,product:'coke',batches:1,bricksHandedIn:1,made:3,ingredients:[],batchLabel:'One Coke Run',notes:''});
 assert.equal(r.status,200,JSON.stringify(r.body));x=await s();
 assert.equal(x.stock['ing:powdered_milk'],milk);assert.equal(x.stock['product:coke'],coke+3);
 assert.equal(x.bank.owedCents,beforeOwed+50000);
 assert.match(posted.at(-1).embeds[0].title,/COKE BRICKS HANDED IN/);
});
test('Set exact bank balance logs difference, Discord receipt and preserves past events',async()=>{
 const x=await s();const before=x.bank.balanceCents;const target=1234567;
 const eventCount=x.events.length;
 const payload={id:id(24),actor:'Treasurer RP',action:'set',amount:12345.67,expectedBalanceCents:before,reason:'Counted actual in-game cash',notes:'Audit correction'};
 let r=await call('/api/v2/bank',payload);assert.equal(r.status,200,JSON.stringify(r.body));
 let y=await s();assert.equal(y.bank.balanceCents,target);
 assert.equal(r.body.bankDeltaCents,target-before);
 assert.equal(y.events.filter(e=>e.kind==='bank'&&e.action==='set').length,1);
 assert.equal(y.events.length,eventCount+1);
 assert.equal(y.events.find(e=>e.id===id(24)).details.previousBalanceCents,before);
 assert.match(posted.at(-1).embeds[0].title,/EXACT BALANCE SET/);
 const n=posted.length;
 r=await call('/api/v2/bank',payload);assert.equal(r.status,200);assert.equal(r.body.alreadyProcessed,true);
 assert.equal((await s()).bank.balanceCents,target);assert.equal(posted.length,n);
});
test('Stale bank set is refused; setting same or zero balance is auditable',async()=>{
 let r=await call('/api/v2/bank',{id:id(25),actor:'Treasurer RP',action:'set',amount:42,expectedBalanceCents:0,reason:'Old page',notes:''});
 assert.equal(r.status,409);assert.equal((await s()).bank.balanceCents,1234567);
 r=await call('/api/v2/bank',{id:id(26),actor:'Treasurer RP',action:'set',amount:0,expectedBalanceCents:1234567,reason:'Balance is now zero',notes:''});
 assert.equal(r.status,200,JSON.stringify(r.body));assert.equal((await s()).bank.balanceCents,0);
 r=await call('/api/v2/bank',{id:id(25),actor:'Treasurer RP',action:'set',amount:0,expectedBalanceCents:0,reason:'Verified empty safe',notes:''});
 assert.equal(r.status,200,JSON.stringify(r.body));
 assert.equal((await s()).bank.balanceCents,0);assert.equal((await s()).events.filter(x=>x.kind==='bank'&&x.action==='set').length,3);
});
test('New website labels Buy Molly, hides stock out and displays Coke Run',()=>{
 const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
 assert.match(html,/Family Shop/);assert.match(html,/Coke Run/);
 assert.doesNotMatch(html,/data-view="withdrawal"/);
 assert.match(app,/function cokeRunPage/);assert.match(app,/function submitCokeRun/);
 assert.match(app,/name="mb-status" value="paid"/);
 assert.match(app,/name="mb-status" value="unpaid"/);
 assert.doesNotMatch(app,/name="mb-status" value="pending"/);
});

test('Test purchase and linked PAID confirmation can be deleted together, reversing bank and stock',async()=>{
  const before=await s();const postedBefore=posted.length;
  const pid='MO-20261211-TESTAA',payId='PC-20261211-TESTAB',delId='MO-20261211-DELAAA';
  let r=await call('/api/v2/supplies',{id:pid,actor:'Testing RP',items:[ingred('ing:water','Water',10,10)],paymentStatus:'pending',vendor:'Test purchase',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  r=await call('/api/v2/payment',{id:payId,actor:'Testing RP',reportId:pid,paymentStatus:'paid',notes:'Test paid'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  let x=await s();assert.equal(x.bank.balanceCents,before.bank.balanceCents-10000);
  assert.equal(x.stock['ing:water'],before.stock['ing:water']+10);
  r=await call('/api/v2/delete',{id:delId,actor:'Testing RP',reportId:pid,reason:'Test order complete',confirm:'DELETE'});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.deleted,true);
  assert.equal(r.body.linkedPaymentsDeleted,1);assert.equal(r.body.bankDeltaCents,10000);
  x=await s();assert.equal(x.bank.balanceCents,before.bank.balanceCents);
  assert.equal(x.stock['ing:water'],before.stock['ing:water']);
  assert.equal(x.events.some(e=>e.id===pid),false);assert.equal(x.events.some(e=>e.id===payId),false);
  const audit=x.events.find(e=>e.id===delId);assert.equal(audit.action,'deleted');
  assert.equal(audit.details.reason,'Test order complete');assert.equal(audit.details.deletedReport.id,pid);
  assert.ok(posted.length>=postedBefore+3);
  assert.match(posted.at(-1).embeds[0].title,/REPORT DELETED/);
  assert.equal(posted.at(-1).embeds[0].description.includes('Test order complete'),true);
  const count=posted.length;
  r=await call('/api/v2/delete',{id:delId,actor:'Testing RP',reportId:pid,reason:'Test order complete',confirm:'DELETE'});
  assert.equal(r.status,200);assert.equal(r.body.alreadyProcessed,true);
  assert.equal(posted.length,count);assert.equal((await s()).bank.balanceCents,before.bank.balanceCents);
});
test('Deleting a payment entry also deletes its original sale and linked confirmations',async()=>{
  const before=await s();
  const sale='MO-20261211-SALEAA',payment='PC-20261211-PAYAAA',del='MO-20261211-DELBBB';
  let r=await call('/api/v2/molly-buy',{id:sale,actor:'Test crew',quantity:2,source:'Test member',paymentStatus:'unpaid',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  r=await call('/api/v2/payment',{id:payment,actor:'Test crew',reportId:sale,paymentStatus:'paid',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  r=await call('/api/v2/delete',{id:del,actor:'Test crew',reportId:payment,reason:'Delete test sale',confirm:'DELETE'});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.deletedReportId,sale);
  const x=await s();assert.equal(x.stock['product:molly'],before.stock['product:molly']);
  assert.equal(x.bank.balanceCents,before.bank.balanceCents);
  assert.equal(x.bank.receivableCents,before.bank.receivableCents);
  assert.equal(x.events.some(e=>e.id===sale||e.id===payment),false);
});
test('Deletion requires the typed confirmation and audit records cannot be deleted',async()=>{
  const bad='MO-20261211-DELCCC';
  let r=await call('/api/v2/delete',{id:bad,actor:'Test crew',reportId:'MO-20261211-DELAAA',reason:'Remove audit',confirm:'DELETE'});
  assert.equal(r.status,409);assert.match(r.body.error,/audit/);
  r=await call('/api/v2/delete',{id:bad,actor:'Test crew',reportId:'MO-20261211-DELBBB',reason:'No approval',confirm:'NO'});
  assert.equal(r.status,422);assert.match(r.body.error,/DELETE/);
  assert.ok((await s()).events.some(e=>e.id==='MO-20261211-DELBBB'));
});
test('Delete a bank test deposit and restore recorded cash while keeping an audit entry',async()=>{
  const old=await s(),bid='MO-20261211-BANKAA',del='MO-20261211-DELDDD';
  let r=await call('/api/v2/bank',{id:bid,actor:'Treasurer RP',action:'deposit',amount:123,reason:'Test bank transfer',notes:''});
  assert.equal(r.status,200);
  assert.equal((await s()).bank.balanceCents,old.bank.balanceCents+12300);
  r=await call('/api/v2/delete',{id:del,actor:'Treasurer RP',reportId:bid,reason:'Test transaction',confirm:'DELETE'});
  assert.equal(r.status,200,JSON.stringify(r.body));const x=await s();
  assert.equal(x.bank.balanceCents,old.bank.balanceCents);assert.equal(x.events.some(e=>e.id===bid),false);
  assert.ok(x.events.some(e=>e.id===del&&e.action==='deleted'));
});
test('Delete a D collection test entry without resurrecting a stale five-hour reminder',async()=>{
  const original=await s();const due=original.dCollection;
  assert.ok(due);const del='MO-20261211-DELDDD'.replace('DELDDD','DELEEE');
  const r=await call('/api/v2/delete',{id:del,actor:'Tester RP',reportId:due.id,reason:'Test D collection',confirm:'DELETE'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const x=await s();assert.equal(x.dCollections.some(y=>y.id===due.id),false);
  assert.equal(x.dCollection?.id,id(18));
  assert.equal(x.bank.balanceCents,original.bank.balanceCents);
  const count=posted.length;
  await worker.scheduled({cron:'*/10 * * * *'},env,{waitUntil(){}});
  assert.equal(posted.length,count);
});
test('Delete old Midnight Order production from legacy reports and remove its legacy stock',async()=>{
  const pid='MO-20261211-LEGACY',del='MO-20261211-DELFFF';
  const before=await s();
  db.prepare("INSERT INTO reports(id,type,product,actor,action,quantity,movement,total_cents,payment_status,details_json) VALUES(?,?,?,?,?,?,?,?,?,?)")
    .run(pid,'production','meth','Test RP','',4,4,0,'na','{}');
  await DB.prepare('UPDATE mo_state_snapshot SET payload=NULL,updated_at=NULL WHERE id=1').run();
  let x=await s();assert.equal(x.stock['product:meth'],before.stock['product:meth']+4);
  let r=await call('/api/v2/delete',{id:del,actor:'Test RP',reportId:pid,reason:'Old test order',confirm:'DELETE'});
  assert.equal(r.status,200,JSON.stringify(r.body));x=await s();
  assert.equal(x.stock['product:meth'],before.stock['product:meth']);
  assert.ok(x.events.some(e=>e.id===del&&e.action==='deleted'));
  assert.ok(!x.legacy.some(y=>y.id===pid));
});
test('History offers report Delete buttons without enabling deletion of audit records',()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  assert.match(app,/data-delete-id/);assert.match(app,/function deleteReport/);
  assert.match(app,/action==="deleted"/);assert.match(app,/Delete cancelled/);
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  assert.match(html,/app\.js\?v=armour-plates-900-v1-20261219/);
});

test('Named supply reimbursement is NOT PAID until $ is actually sent, with explicit payee',async()=>{
  const before=await s(),id0='MO-20261212-PAYAAB';
  const r=await call('/api/v2/supplies',{id:id0,actor:'Reporter Ralph',payee:'Sarah Supplier',items:[ingred('ing:water','Water',5,10)],paymentStatus:'unpaid',vendor:'Water Shop',notes:'Reimburse Sarah'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const x=await s(),p=x.paymentLedger.find(e=>e.id===id0);
  assert.ok(p);assert.equal(p.person,'Sarah Supplier');assert.equal(p.actor,'Reporter Ralph');
  assert.equal(p.direction,'out');assert.equal(p.paymentStatus,'unpaid');
  assert.equal(x.bank.balanceCents,before.bank.balanceCents);
  assert.equal(x.bank.owedCents,before.bank.owedCents+5000);
});
test('Confirm money SENT subtracts exactly once, identifies who got paid and who confirmed',async()=>{
  const source='MO-20261212-PAYAAB',first='PC-20261212-PAYAAC';
  const before=await s();
  let r=await call('/api/v2/payment',{id:first,actor:'Bank Officer',reportId:source,paymentStatus:'paid',notes:'Money sent in RP'});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.direction,'out');
  assert.equal(r.body.person,'Sarah Supplier');assert.equal(r.body.bankDeltaCents,-5000);
  let x=await s();assert.equal(x.bank.balanceCents,before.bank.balanceCents-5000);
  const paid=x.paymentLedger.find(e=>e.id===source);assert.equal(paid.paymentStatus,'paid');
  assert.equal(paid.settledBy,'Bank Officer');assert.ok(paid.settledAt);
  assert.equal(paid.person,'Sarah Supplier');assert.equal(x.bank.owedCents,before.bank.owedCents-5000);
  const count=posted.length;
  r=await call('/api/v2/payment',{id:'PC-20261212-PAYAAD',actor:'Another Officer',reportId:source,paymentStatus:'paid',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.unchanged,true);assert.equal(r.body.bankDeltaCents,0);
  assert.equal(posted.length,count);x=await s();assert.equal(x.bank.balanceCents,before.bank.balanceCents-5000);
  assert.equal(x.paymentLedger.find(e=>e.id===source).settledBy,'Bank Officer');
});
test('Correcting paid supply to NOT PAID returns money to bank exactly once',async()=>{
  const source='MO-20261212-PAYAAB',before=await s();
  let r=await call('/api/v2/payment',{id:'PC-20261212-PAYAAE',actor:'Bank Officer',reportId:source,paymentStatus:'unpaid',notes:'Never sent'});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.bankDeltaCents,5000);
  let x=await s();assert.equal(x.bank.balanceCents,before.bank.balanceCents+5000);
  assert.equal(x.paymentLedger.find(e=>e.id===source).paymentStatus,'unpaid');
  assert.equal(x.paymentLedger.find(e=>e.id===source).lastConfirmedBy,'Bank Officer');
  const count=posted.length;
  r=await call('/api/v2/payment',{id:'PC-20261212-PAYAAF',actor:'Bank Officer',reportId:source,paymentStatus:'unpaid',notes:''});
  assert.equal(r.status,200);assert.equal(r.body.unchanged,true);assert.equal(posted.length,count);
  assert.equal((await s()).bank.balanceCents,before.bank.balanceCents+5000);
});
test('Member buying Molly must have a name and not paid does not credit the bank',async()=>{
  let r=await call('/api/v2/molly-buy',{id:'MO-20261212-MOLAAA',actor:'Sales Reporter',quantity:3,source:'',paymentStatus:'unpaid',notes:''});
  assert.equal(r.status,422);
  const before=await s();
  r=await call('/api/v2/molly-buy',{id:'MO-20261212-MOLAAA',actor:'Sales Reporter',quantity:3,source:'Emily Buyer',paymentStatus:'unpaid',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const x=await s(),p=x.paymentLedger.find(e=>e.id==='MO-20261212-MOLAAA');
  assert.equal(p.person,'Emily Buyer');assert.equal(p.direction,'in');assert.equal(p.paymentStatus,'unpaid');
  assert.equal(x.bank.balanceCents,before.bank.balanceCents);
  assert.equal(x.bank.receivableCents,before.bank.receivableCents+30000);
});
test('Confirm money RECEIVED adds to bank and is reversible, with accurate payer name',async()=>{
  const target='MO-20261212-MOLAAA',before=await s();
  let r=await call('/api/v2/payment',{id:'PC-20261212-MOLAAB',actor:'Bank Officer',reportId:target,paymentStatus:'paid',notes:'Emily paid'});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.bankDeltaCents,30000);assert.equal(r.body.direction,'in');
  let x=await s();assert.equal(x.bank.balanceCents,before.bank.balanceCents+30000);
  assert.equal(x.paymentLedger.find(e=>e.id===target).settledBy,'Bank Officer');
  assert.equal(x.paymentLedger.find(e=>e.id===target).person,'Emily Buyer');
  assert.equal(x.bank.receivableCents,before.bank.receivableCents-30000);
  r=await call('/api/v2/payment',{id:'PC-20261212-MOLAAC',actor:'Bank Officer',reportId:target,paymentStatus:'unpaid',notes:'Wrong confirmation'});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.bankDeltaCents,-30000);
  x=await s();assert.equal(x.bank.balanceCents,before.bank.balanceCents);
  assert.equal(x.bank.receivableCents,before.bank.receivableCents);
});
test('Site includes obvious money direction, paid people, unpaid people and bold RP names',()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('../site/styles.css',import.meta.url),'utf8');
  assert.match(app,/WE NEED TO PAY MEMBERS/);
  assert.match(app,/MEMBERS NEED TO PAY US/);
  assert.match(app,/ALREADY PAID \/ COMPLETED/);
  assert.match(app,/CONFIRM MONEY RECEIVED/);
  assert.match(app,/CONFIRM MONEY SENT/);
  assert.match(app,/Who is Paid/);
  assert.match(app,/Already marked/);
  assert.match(css,/\.rp-name/);assert.match(css,/font-weight:900/);
});

test('Handing in two Coke bricks reports 18-24 ESTIMATED bags, not 24 confirmed stock',async()=>{
  const before=await s(),ref='MO-20261212-BRKAAB';
  const r=await call('/api/v2/production',{id:ref,actor:'Brick Runner RP',product:'coke',batches:1,bricksHandedIn:2,made:0,ingredients:[],payee:'Coke Runner RP',batchLabel:'Two bricks',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const x=await s(),e=x.events.find(y=>y.id===ref);
  assert.equal(x.stock['product:coke'],before.stock['product:coke']);
  assert.equal(x.cokeEstimate.unconfirmedBricks,before.cokeEstimate.unconfirmedBricks+2);
  assert.equal(x.stock['ing:brick'],(before.stock['ing:brick']||0)+2);
  assert.equal(e.details.brickStockAdded,true);
  assert.equal(x.cokeEstimate.totalBricksHandedIn,before.cokeEstimate.totalBricksHandedIn+2);
  assert.equal(x.cokeEstimate.minBags,before.cokeEstimate.minBags+18);
  assert.equal(x.cokeEstimate.maxBags,before.cokeEstimate.maxBags+24);
  assert.equal(x.cokeEstimate.estimatedAvailableMin,before.cokeEstimate.estimatedAvailableMin+18);
  assert.equal(x.cokeEstimate.estimatedAvailableMax,before.cokeEstimate.estimatedAvailableMax+24);
  assert.equal(x.bank.owedCents,before.bank.owedCents+50000);
  assert.equal(x.bank.balanceCents,before.bank.balanceCents);
  assert.equal(e.details.bricksHandedIn,2);
  assert.equal(e.details.confirmedBags,null);
  assert.equal(e.details.estimatedBagsMin,18);
  assert.equal(e.details.estimatedBagsMax,24);
  assert.match(posted.at(-1).embeds[0].title,/COKE BRICKS HANDED IN/);
  assert.match(posted.at(-1).embeds[0].description,/18–24/);
});
test('Confirm actual Coke bag count once, remove estimate, keep single $500 wage',async()=>{
  const runId='MO-20261212-BRKAAB',before=await s();
  let r=await call('/api/v2/coke-confirm',{id:'MO-20261212-BRKABC',actor:'Coke Counter RP',runId,actualBags:21});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.bankDeltaCents,0);
  let x=await s();
  assert.equal(x.stock['product:coke'],before.stock['product:coke']+21);
  assert.equal(x.stock['ing:brick'],before.stock['ing:brick']-2);
  assert.equal(x.cokeEstimate.unconfirmedBricks,before.cokeEstimate.unconfirmedBricks-2);
  assert.equal(x.cokeEstimate.countedBricks,before.cokeEstimate.countedBricks+2);
  assert.equal(x.cokeEstimate.totalBricksHandedIn,before.cokeEstimate.totalBricksHandedIn);
  assert.equal(x.cokeEstimate.minBags,before.cokeEstimate.minBags-18);
  assert.equal(x.cokeEstimate.maxBags,before.cokeEstimate.maxBags-24);
  assert.equal(x.cokeEstimate.estimatedAvailableMin,before.cokeEstimate.estimatedAvailableMin-18+21);
  assert.equal(x.bank.owedCents,before.bank.owedCents);
  assert.equal(x.bank.balanceCents,before.bank.balanceCents);
  assert.equal(x.events.find(e=>e.id===runId).details.confirmedBags,21);
  assert.equal(x.events.find(e=>e.id===runId).details.confirmedBy,'Coke Counter RP');
  assert.match(posted.at(-1).embeds[0].title,/COKE BAGS COUNTED/);
  const count=posted.length;
  r=await call('/api/v2/coke-confirm',{id:'MO-20261212-BRKABD',actor:'Second RP',runId,actualBags:21});
  assert.equal(r.status,200);assert.equal(r.body.alreadyProcessed,true);
  assert.equal(posted.length,count);
  assert.equal((await s()).stock['product:coke'],x.stock['product:coke']);
  r=await call('/api/v2/coke-confirm',{id:'MO-20261212-BRKABE',actor:'Second RP',runId,actualBags:22});
  assert.equal(r.status,409);assert.match(r.body.error,/already confirmed/);
});
test('Removing unconfirmed Coke test hand-in clears its estimate and wage together',async()=>{
  const ref='MO-20261212-BRKACD',del='MO-20261212-BRKACE',before=await s();
  let r=await call('/api/v2/production',{id:ref,actor:'Tester RP',product:'coke',batches:1,bricksHandedIn:3,made:0,ingredients:[],batchLabel:'Test',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal((await s()).cokeEstimate.unconfirmedBricks,before.cokeEstimate.unconfirmedBricks+3);
  r=await call('/api/v2/delete',{id:del,actor:'Tester RP',reportId:ref,reason:'Test brick hand in',confirm:'DELETE'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const x=await s();
  assert.equal(x.cokeEstimate.unconfirmedBricks,before.cokeEstimate.unconfirmedBricks);
  assert.equal(x.bank.owedCents,before.bank.owedCents);
  assert.equal(x.stock['product:coke'],before.stock['product:coke']);
  assert.equal(x.stock['ing:brick']||0,before.stock['ing:brick']||0);
});
test('Removing a previously confirmed Coke run removes the Coke bags from stock',async()=>{
  const before=await s(),ref='MO-20261212-BRKAAB',del='MO-20261212-BRKACF';
  let r=await call('/api/v2/delete',{id:del,actor:'Tester RP',reportId:ref,reason:'Incorrect hand-in',confirm:'DELETE'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const x=await s();assert.equal(x.stock['product:coke'],before.stock['product:coke']-21);
  assert.equal(x.cokeEstimate.unconfirmedBricks,before.cokeEstimate.unconfirmedBricks);
  assert.equal(x.stock['ing:brick']||0,before.stock['ing:brick']||0);
  assert.equal(x.bank.owedCents,before.bank.owedCents-50000);
});
test('Coke page contains brick entry, live estimate and a later bag-count control',()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  assert.match(app,/Bricks handed in/);
  assert.match(app,/ESTIMATED BAGS THIS RUN/);
  assert.match(app,/ESTIMATED COKE BAGS LEFT/);
  assert.match(app,/Confirm bags/);
  assert.match(app,/function confirmCokeBags/);
  assert.match(app,/c\.estimatedAvailableMin/);
});


test('Molly always consumes exactly one Coke bag per ten pills',async()=>{
  const before=await s(),ref='MO-20261212-MLYABC';
  const wrong=await call('/api/v2/production',{id:ref,actor:'Molly Tester',product:'molly',batches:2,made:20,ingredients:[ingred('product:meth','Meth Bag',2,0),ingred('ing:pill_bottle','Pill Bottle',2,8),ingred('product:coke','Coke Bag',1,0)],notes:'',batchLabel:''});
  assert.equal(wrong.status,422);
  assert.match(wrong.body.error,/exactly 1 Coke bag/);
  assert.equal((await s()).stock['product:coke'],before.stock['product:coke']);
  const good=await call('/api/v2/production',{id:ref,actor:'Molly Tester',product:'molly',batches:2,made:20,ingredients:[ingred('product:meth','Meth Bag',2,0),ingred('ing:pill_bottle','Pill Bottle',2,8),ingred('product:coke','Coke Bag',2,0)],notes:'',batchLabel:''});
  assert.equal(good.status,200,JSON.stringify(good.body));
  const after=await s();
  assert.equal(after.stock['product:coke'],before.stock['product:coke']-2);
  assert.equal(after.cokeEstimate.mollyCokeBagsUsed,before.cokeEstimate.mollyCokeBagsUsed+2);
  assert.equal(after.cokeEstimate.estimatedAvailableMin,Math.max(0,before.stock['product:coke']-2+after.cokeEstimate.minBags));
  assert.equal(after.cokeEstimate.estimatedAvailableMax,Math.max(0,before.stock['product:coke']-2+after.cokeEstimate.maxBags));
});

test('Coke stock pages show chest bricks as estimated bag stock, not a separate uncounted category',()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  assert.match(app,/COKE BRICKS IN CHEST/);
  assert.match(app,/ESTIMATED COKE BAGS IN STOCK/);
  assert.match(app,/estimatedBrickCount/);
  assert.match(app,/olderUncountedBricks/);
  assert.match(app,/const net=stockQty\('product:coke'\),rawMin/);
  assert.doesNotMatch(app,/historicBrickBox/);
});
test('Reconcile 8 historical Coke bricks once, without a second wage or bank movement',async()=>{
  const before=await s();
  const pickupId='MO-20261212-HSTAAA',reconcileId='MO-20261212-HSTBBB';
  let r=await call('/api/v2/stock',{id:pickupId,actor:'Historical Stock RP',sku:'ing:brick',delta:8,reason:'Existing 8 bricks already handed in',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const afterPickup=await s(),owed=afterPickup.bank.owedCents,balance=afterPickup.bank.balanceCents;
  const pickupBrickQty=afterPickup.stock['ing:brick'];
  const payload={id:reconcileId,actor:'Historical Stock RP',bricksHandedIn:8,notes:'Already handed in; not previously logged as Coke Run'};
  r=await call('/api/v2/reconcile-coke-bricks',payload);
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.reconciledBricks,8);
  assert.equal(r.body.estimatedBagsMin,72);
  assert.equal(r.body.estimatedBagsMax,96);
  const after=await s(),event=after.events.find(e=>e.id===reconcileId);
  assert.equal(after.stock['ing:brick'],pickupBrickQty-8);
  assert.equal(after.stock['product:coke'],afterPickup.stock['product:coke']);
  assert.equal(after.cokeEstimate.unconfirmedBricks,afterPickup.cokeEstimate.unconfirmedBricks+8);
  // The 8 bricks already provided 72–96 estimated bags before reconciliation.
  // A historical transfer changes their category, not the estimated quantity.
  assert.equal(after.cokeEstimate.totalBricksHandedIn,afterPickup.cokeEstimate.totalBricksHandedIn+8);
  assert.equal(after.cokeEstimate.minBags,afterPickup.cokeEstimate.minBags);
  assert.equal(after.cokeEstimate.maxBags,afterPickup.cokeEstimate.maxBags);
  assert.equal(after.bank.owedCents,owed);
  assert.equal(after.bank.balanceCents,balance);
  assert.equal(event.action,'reconciled');
  assert.equal(event.amountCents,0);
  assert.match(posted.at(-1).embeds[0].title,/HISTORICAL COKE BRICKS/);
  r=await call('/api/v2/reconcile-coke-bricks',payload);
  assert.equal(r.status,200);
  assert.equal(r.body.alreadyProcessed,true);
  assert.equal((await s()).stock['ing:brick'],pickupBrickQty-8);
  r=await call('/api/v2/reconcile-coke-bricks',{...payload,id:'MO-20261212-HSTBBC',bricksHandedIn:pickupBrickQty+1});
  assert.equal(r.status,409);
  assert.match(r.body.error,/Not enough Brick ingredient stock/);
  const still=await s();assert.equal(still.cokeEstimate.unconfirmedBricks,after.cokeEstimate.unconfirmedBricks);
  r=await call('/api/v2/coke-confirm',{id:'MO-20261212-HSTBBD',actor:'Historical Stock RP',runId:reconcileId,actualBags:84});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const counted=await s();
  assert.equal(counted.stock['product:coke'],after.stock['product:coke']+84);
  assert.equal(counted.cokeEstimate.unconfirmedBricks,after.cokeEstimate.unconfirmedBricks-8);
  assert.equal(counted.cokeEstimate.countedBricks,after.cokeEstimate.countedBricks+8);
  assert.equal(counted.bank.owedCents,owed);
  assert.equal(counted.bank.balanceCents,balance);
  r=await call('/api/v2/delete',{id:'MO-20261212-HSTBBE',actor:'Historical Stock RP',reportId:reconcileId,reason:'Test rollback of historical reconciliation',confirm:'DELETE'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const restored=await s();
  assert.equal(restored.stock['ing:brick'],pickupBrickQty);
  assert.equal(restored.stock['product:coke'],after.stock['product:coke']);
  assert.equal(restored.cokeEstimate.totalBricksHandedIn,afterPickup.cokeEstimate.totalBricksHandedIn);
  assert.equal(restored.bank.balanceCents,balance);
  assert.equal(restored.bank.owedCents,owed);
  assert.equal(before.cokeEstimate.totalBricksHandedIn,afterPickup.cokeEstimate.totalBricksHandedIn);
});
test('Coke Run directly adds chest bricks; historical reconciliation is no longer required by the UI',()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  assert.match(app,/Record bricks left in chest/);
  assert.match(app,/Bricks are automatically added to chest stock/);
  assert.doesNotMatch(app,/function reconcileExistingCokeBricks/);
});
test('Existing chest bricks immediately count as 9–12 estimated Coke bags with no wage',async()=>{
  const before=await s();
  const ref='MO-20261212-CHSAAA';
  let r=await call('/api/v2/stock',{id:ref,actor:'Chest Reporter',sku:'ing:brick',delta:8,reason:'Previously placed eight bricks in chest',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const after=await s();
  assert.equal(after.stock['ing:brick'],(before.stock['ing:brick']||0)+8);
  assert.equal(after.cokeEstimate.bricksInChest,before.cokeEstimate.bricksInChest+8);
  assert.equal(after.cokeEstimate.minBags,before.cokeEstimate.minBags+72);
  assert.equal(after.cokeEstimate.maxBags,before.cokeEstimate.maxBags+96);
  assert.equal(after.cokeEstimate.estimatedAvailableMin,Math.max(0,(after.stock['product:coke']||0)+after.cokeEstimate.minBags));
  assert.equal(after.cokeEstimate.estimatedAvailableMax,Math.max(0,(after.stock['product:coke']||0)+after.cokeEstimate.maxBags));
  assert.equal(after.bank.owedCents,before.bank.owedCents);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
});

test('Dashboard roster aggregates every earned wage by payee with paid and unpaid kept separate',async()=>{
  const before=await s();
  assert.ok(Array.isArray(before.memberEarnings));
  const coke='MO-20261213-EARNAA',methRef='MO-20261213-EARNAB',mollyRef='MO-20261213-EARNAC';
  const cr=await call('/api/v2/production',{id:coke,actor:'Runner Reporter',payee:'Alex Crew',product:'coke',batches:1,bricksHandedIn:1,made:0,ingredients:[],notes:'',batchLabel:''});
  assert.equal(cr.status,200,JSON.stringify(cr.body));
  const mr=await call('/api/v2/production',{id:methRef,actor:'Other Reporter',payee:'alex crew',product:'meth',batches:1,made:12,ingredients:meth,notes:'',batchLabel:''});
  assert.equal(mr.status,200,JSON.stringify(mr.body));
  const ml=await call('/api/v2/production',{id:mollyRef,actor:'Crew Reporter',payee:'Bea Crew',product:'molly',batches:1,made:10,ingredients:[ingred('product:meth','Meth Bag',1,0),ingred('ing:pill_bottle','Pill Bottle',1,8),ingred('product:coke','Coke Bag',1,0)],notes:'',batchLabel:''});
  assert.equal(ml.status,200,JSON.stringify(ml.body));
  const after=await s();
  const alex=after.memberEarnings.filter(x=>x.person.toLowerCase()==='alex crew');
  const bea=after.memberEarnings.find(x=>x.person==='Bea Crew');
  assert.equal(alex.length,1);
  assert.equal(alex[0].earnedCents,80000);
  assert.equal(alex[0].owedCents,80000);
  assert.equal(alex[0].paidCents,0);
  assert.equal(alex[0].jobs,2);
  assert.equal(bea.earnedCents,10000);
  assert.equal(bea.owedCents,10000);
  assert.equal(bea.paidCents,0);
  assert.ok(after.memberEarnings.length>=2);
  const pay=await call('/api/v2/payment',{id:'PC-20261213-EARNAD',actor:'Treasurer RP',reportId:coke,paymentStatus:'paid',notes:'Paid runner'});
  assert.equal(pay.status,200,JSON.stringify(pay.body));
  const updated=await s();
  const earned=updated.memberEarnings.find(x=>x.person.toLowerCase()==='alex crew');
  assert.equal(earned.earnedCents,80000);
  assert.equal(earned.paidCents,50000);
  assert.equal(earned.owedCents,30000);
  assert.equal(updated.bank.balanceCents,after.bank.balanceCents-50000);
  assert.equal(updated.stock['product:molly'],after.stock['product:molly']);
});
test('Dashboard shows live Molly stock plus rotating member wages with explicit Paid and Owed amounts',()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('../site/styles.css',import.meta.url),'utf8');
  assert.match(app,/MOLLY PILLS IN STOCK/);
  assert.match(app,/stockQty\('product:molly'\)/);
  assert.match(app,/CREW EARNINGS • MEMBER SPOTLIGHT/);
  assert.match(app,/function activateEarningsRotator/);
  assert.match(app,/5500/);
  assert.match(app,/earnings-paid/);
  assert.match(app,/earnings-owed/);
  assert.match(app,/prefers-reduced-motion/);
  assert.match(css,/\.earnings-showcase/);
  assert.match(css,/\.earnings-stage/);
});

test('Molly member purchases count toward selling member generated earnings, never buyer earnings',async()=>{
  const before=await s(),person='Nova Seller',buyer='Blaze Buyer';
  const paid=await call('/api/v2/molly-buy',{id:'MO-20261213-SALEAA',actor:'Cashier Reporter',seller:person,source:buyer,quantity:3,paymentStatus:'paid',notes:''});
  assert.equal(paid.status,200,JSON.stringify(paid.body));
  const unpaid=await call('/api/v2/molly-buy',{id:'MO-20261213-SALEAB',actor:'Cashier Reporter',seller:'nova seller',source:buyer,quantity:2,paymentStatus:'unpaid',notes:''});
  assert.equal(unpaid.status,200,JSON.stringify(unpaid.body));
  let after=await s(),seller=after.memberEarnings.find(x=>x.person.toLowerCase()===person.toLowerCase());
  assert.equal(seller.earnedCents,50000);
  assert.equal(seller.salesCents,50000);
  assert.equal(seller.wagesCents,0);
  assert.equal(seller.salesReceivedCents,30000);
  assert.equal(seller.salesOwedCents,20000);
  assert.equal(seller.paidCents,0);
  assert.equal(seller.owedCents,0);
  assert.equal(seller.salesCount,2);
  assert.equal(after.memberEarnings.some(x=>x.person===buyer),false);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents+30000);
  assert.equal(after.bank.receivableCents,before.bank.receivableCents+20000);
  const pay=await call('/api/v2/payment',{id:'PC-20261213-SALEAC',actor:'Treasurer RP',reportId:'MO-20261213-SALEAB',paymentStatus:'paid',notes:'Received'});
  assert.equal(pay.status,200,JSON.stringify(pay.body));
  after=await s();seller=after.memberEarnings.find(x=>x.person.toLowerCase()===person.toLowerCase());
  assert.equal(seller.earnedCents,50000);
  assert.equal(seller.salesReceivedCents,50000);
  assert.equal(seller.salesOwedCents,0);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents+50000);
  assert.equal(after.bank.receivableCents,before.bank.receivableCents);
  const reverse=await call('/api/v2/payment',{id:'PC-20261213-SALEAD',actor:'Treasurer RP',reportId:'MO-20261213-SALEAB',paymentStatus:'unpaid',notes:'Reversed'});
  assert.equal(reverse.status,200,JSON.stringify(reverse.body));
  const reversed=await s(),sellerAfterReversal=reversed.memberEarnings.find(x=>x.person.toLowerCase()===person.toLowerCase());
  assert.equal(sellerAfterReversal.salesReceivedCents,30000);
  assert.equal(sellerAfterReversal.salesOwedCents,20000);
  assert.equal(reversed.bank.balanceCents,before.bank.balanceCents+30000);
  assert.equal(reversed.bank.receivableCents,before.bank.receivableCents+20000);
});
test('Legacy Molly sales without seller use reporter, including stock sell events',async()=>{
  const old=await s();
  let r=await call('/api/v2/molly-buy',{id:'MO-20261213-SALEAE',actor:'Legacy Seller',source:'Other Buyer',quantity:2,paymentStatus:'paid',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  r=await call('/api/v2/withdrawal',{id:'MO-20261213-SALEAF',actor:'Legacy Seller',product:'molly',action:'sell',quantity:1,unitPrice:40,paymentStatus:'unpaid',recipient:'Other Buyer',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const next=await s(),person=next.memberEarnings.find(x=>x.person==='Legacy Seller');
  assert.equal(person.salesCents,24000);
  assert.equal(person.salesReceivedCents,20000);
  assert.equal(person.salesOwedCents,4000);
  assert.equal(person.earnedCents,24000);
  assert.equal(next.bank.balanceCents,old.bank.balanceCents+20000);
});
test('Molly sale form credits RP seller while showing group income separately from wages',()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  assert.match(app,/mollybuy-seller/);
  assert.match(app,/Member who made this sale/);
  assert.match(app,/MOLLY SALES/);
  assert.match(app,/SALE MONEY RECEIVED/);
  assert.match(app,/SALE MONEY OWED/);
  assert.match(app,/group income, NOT personal pay/i);
});

test('Default RP nicknames merge earned wages for Frost and Roman Frost without changing bank or receipts',async()=>{
  const before=await s();
  assert.equal(before.memberAliases.find(x=>x.alias==='frost')?.canonical,'Roman Frost');
  assert.equal(before.memberAliases.find(x=>x.alias==='tink')?.canonical,'Tinkerbell Dexter');
  const base=before.memberEarnings.find(x=>x.person.toLowerCase()==='roman frost')?.earnedCents||0;
  const coke=await call('/api/v2/production',{id:'MO-20261213-ALSAAB',actor:'Test Reporter',payee:'Frost',product:'coke',batches:1,bricksHandedIn:1,made:0,ingredients:[],notes:'',batchLabel:''});
  assert.equal(coke.status,200,JSON.stringify(coke.body));
  const methRun=await call('/api/v2/production',{id:'MO-20261213-ALSABB',actor:'Other Reporter',payee:'Roman Frost',product:'meth',batches:1,made:12,ingredients:meth,notes:'',batchLabel:''});
  assert.equal(methRun.status,200,JSON.stringify(methRun.body));
  const after=await s();
  const matches=after.memberEarnings.filter(x=>x.person.toLowerCase()==='roman frost');
  assert.equal(matches.length,1);
  assert.equal(matches[0].person,'Roman Frost');
  assert.equal(matches[0].earnedCents,base+80000);
  assert.equal(after.events.find(x=>x.id==='MO-20261213-ALSAAB').details.payee,'Frost');
  assert.equal(after.events.find(x=>x.id==='MO-20261213-ALSABB').details.payee,'Roman Frost');
});
test('Tink and Tinkerbell Dexter Molly sale income merges into preferred name but buyers stay separate',async()=>{
  const before=await s();
  const base=before.memberEarnings.find(x=>x.person.toLowerCase()==='tinkerbell dexter')?.salesCents||0;
  let sale=await call('/api/v2/molly-buy',{id:'MO-20261213-ALSABC',actor:'Reporter RP',seller:'Tink',source:'Sale Buyer',quantity:2,paymentStatus:'paid',notes:''});
  assert.equal(sale.status,200,JSON.stringify(sale.body));
  sale=await call('/api/v2/molly-buy',{id:'MO-20261213-ALSABD',actor:'Other Reporter',seller:'Tinkerbell Dexter',source:'Sale Buyer',quantity:3,paymentStatus:'unpaid',notes:''});
  assert.equal(sale.status,200,JSON.stringify(sale.body));
  const after=await s();
  const matches=after.memberEarnings.filter(x=>x.person.toLowerCase()==='tinkerbell dexter');
  assert.equal(matches.length,1);
  assert.equal(matches[0].salesCents,base+50000);
  assert.equal(after.events.find(x=>x.id==='MO-20261213-ALSABC').details.seller,'Tink');
  assert.equal(after.memberEarnings.some(x=>x.person==='Sale Buyer'),false);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents+20000);
  assert.equal(after.bank.receivableCents,before.bank.receivableCents+30000);
});
test('Shared nickname editor saves, merges and unlinks aliases with no bank or stock changes',async()=>{
  const before=await s();
  const sale=await call('/api/v2/molly-buy',{id:'MO-20261213-ALSABE',actor:'Short Name',seller:'Short Name',source:'Buyer RP',quantity:1,paymentStatus:'paid',notes:''});
  assert.equal(sale.status,200,JSON.stringify(sale.body));
  const state=await s(),oldBalance=state.bank.balanceCents,oldStock=state.stock['product:molly'];
  const link=await call('/api/v2/member-alias',{id:'MO-20261213-ALSABF',actor:'Admin RP',action:'set',alias:'Short Name',canonical:'Roman Frost'});
  assert.equal(link.status,200,JSON.stringify(link.body));
  assert.equal(link.body.bankDeltaCents,0);
  const linked=await s();
  assert.equal(linked.memberAliases.find(x=>x.alias==='short name')?.canonical,'Roman Frost');
  assert.equal(linked.memberEarnings.some(x=>x.person==='Short Name'),false);
  assert.ok(linked.memberEarnings.find(x=>x.person==='Roman Frost')?.salesCents>=10000);
  assert.equal(linked.bank.balanceCents,oldBalance);
  assert.equal(linked.stock['product:molly'],oldStock);
  assert.equal(linked.events.find(x=>x.id==='MO-20261213-ALSABE').details.seller,'Short Name');
  const unlink=await call('/api/v2/member-alias',{id:'MO-20261213-ALSABG',actor:'Admin RP',action:'remove',alias:'Short Name'});
  assert.equal(unlink.status,200,JSON.stringify(unlink.body));
  const separated=await s();
  assert.equal(separated.memberAliases.some(x=>x.alias==='short name'),false);
  assert.equal(separated.memberEarnings.find(x=>x.person==='Short Name')?.salesCents,10000);
  assert.equal(separated.bank.balanceCents,oldBalance);
  assert.equal(separated.stock['product:molly'],oldStock);
  assert.equal(before.bank.owedCents,state.bank.owedCents);
});
test('Member nicknames UI keeps the original typed RP name and offers a shared link editor',()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  assert.match(app,/function memberNamesPage/);
  assert.match(app,/Link these names together/);
  assert.match(app,/memberPreferredName/);
  assert.match(app,/entered as/);
  assert.match(app,/function removeMemberAlias/);
  assert.match(html,/data-view="names"/);
});

test('Money audit reads complete bank totals independently from paid receipts and leaves the ledger untouched',async()=>{
  const before=await s();
  const response=await call('/api/v2/money-audit');
  assert.equal(response.status,200,JSON.stringify(response.body));
  const a=response.body;
  assert.equal(a.ok,true);
  assert.equal(a.readOnly,true);
  assert.equal(a.summary.bankBalanceCents,before.bank.balanceCents);
  assert.equal(a.summary.totalMoneyInCents-before.bank.inCents,0);
  assert.equal(a.summary.totalMoneyOutCents-before.bank.outCents,0);
  assert.equal(a.summary.expectedBalanceCents,before.bank.balanceCents);
  assert.equal(a.summary.differenceCents,0);
  assert.equal(a.summary.receiptMismatchCount,0);
  assert.equal(a.summary.unpaidIncomeCents,before.bank.receivableCents);
  assert.equal(a.summary.unpaidExpenseCents,before.bank.owedCents);
  const after=await s();
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  assert.equal(after.events.length,before.events.length);
});
test('Money audit checks an unpaid $5,000 Molly sale before and after bank payment confirmation',async()=>{
  const before=await call('/api/v2/money-audit'),old=before.body.summary;
  const saleId='MO-20261213-AUDIAA';
  let response=await call('/api/v2/molly-buy',{
    id:saleId,actor:'Carmen Seller',seller:'Carmen Seller',source:'Frost',
    quantity:50,paymentStatus:'unpaid',notes:'Audit example $5,000 sale'
  });
  assert.equal(response.status,200,JSON.stringify(response.body));
  let audit=(await call('/api/v2/money-audit')).body;
  assert.equal(audit.summary.bankBalanceCents,old.bankBalanceCents);
  assert.equal(audit.summary.unpaidIncomeCents,old.unpaidIncomeCents+500000);
  assert.equal(audit.summary.unpaidIncomeCount,old.unpaidIncomeCount+1);
  assert.ok(audit.outstanding.find(x=>x.id===saleId&&x.amountCents===500000));
  assert.equal(audit.summary.receiptMismatchCount,0);
  response=await call('/api/v2/payment',{
    id:'PC-20261213-AUDIAB',actor:'Money Checker',reportId:saleId,
    paymentStatus:'paid',notes:'Actual payment received'
  });
  assert.equal(response.status,200,JSON.stringify(response.body));
  audit=(await call('/api/v2/money-audit')).body;
  assert.equal(audit.summary.bankBalanceCents,old.bankBalanceCents+500000);
  assert.equal(audit.summary.expectedBalanceCents,old.expectedBalanceCents+500000);
  assert.equal(audit.summary.unpaidIncomeCents,old.unpaidIncomeCents);
  assert.equal(audit.summary.mollyReceivedCents,old.mollyReceivedCents+500000);
  assert.equal(audit.summary.receiptMismatchCount,0);
  assert.ok(audit.movements.find(x=>x.relatedId===saleId&&x.deltaCents===500000));
  response=await call('/api/v2/payment',{
    id:'PC-20261213-AUDIAC',actor:'Money Checker',reportId:saleId,
    paymentStatus:'unpaid',notes:'Payment mistakenly marked as received'
  });
  assert.equal(response.status,200,JSON.stringify(response.body));
  audit=(await call('/api/v2/money-audit')).body;
  assert.equal(audit.summary.bankBalanceCents,old.bankBalanceCents);
  assert.equal(audit.summary.unpaidIncomeCents,old.unpaidIncomeCents+500000);
  assert.equal(audit.summary.receiptMismatchCount,0);
  assert.ok(audit.movements.find(x=>x.relatedId===saleId&&x.deltaCents===-500000));
});
test('Money audit detects a marked PAID receipt with a missing bank movement',async()=>{
  const reportId='MO-20261213-AUDIAD';
  const paid=await call('/api/v2/molly-buy',{
    id:reportId,actor:'Auditor',seller:'Auditor',source:'Buyer RP',
    quantity:1,paymentStatus:'paid',notes:'Detection test'
  });
  assert.equal(paid.status,200,JSON.stringify(paid.body));
  const dbRow=db.prepare('SELECT bank_delta_cents FROM mo_events WHERE id=?').get(reportId);
  try {
    db.prepare('UPDATE mo_events SET bank_delta_cents=0 WHERE id=?').run(reportId);
    const audit=(await call('/api/v2/money-audit')).body;
    assert.ok(audit.summary.receiptMismatchCount>=1);
    assert.equal(audit.mismatches.find(x=>x.id===reportId)?.actualMovedCents,0);
    assert.equal(audit.mismatches.find(x=>x.id===reportId)?.expectedMovedCents,10000);
    assert.equal(audit.summary.differenceCents,-10000);
  }finally{
    db.prepare('UPDATE mo_events SET bank_delta_cents=? WHERE id=?').run(dbRow.bank_delta_cents,reportId);
  }
  assert.equal((await call('/api/v2/money-audit')).body.summary.receiptMismatchCount,0);
});
test('Money audit makes manual bank resets and separate legacy paid receipts visible',async()=>{
  const before=(await call('/api/v2/money-audit')).body.summary;
  let r=await call('/api/v2/bank',{id:'MO-20261213-AUDIAE',actor:'Auditor',action:'set',
    amount:12500,expectedBalanceCents:before.bankBalanceCents,
    reason:'In-game bank balance checked',notes:'Audit test'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const after=(await call('/api/v2/money-audit')).body;
  assert.equal(after.summary.bankBalanceCents,1250000);
  assert.equal(after.summary.expectedBalanceCents,1250000);
  assert.equal(after.summary.differenceCents,0);
  assert.equal(after.summary.manualBankResetCount,before.manualBankResetCount+1);
  assert.ok(after.movements.find(x=>x.id==='MO-20261213-AUDIAE'&&x.kind==='bank'));
  assert.ok('legacyPaidSalesCount' in after.summary);
  assert.ok('legacyPaidSalesValueCents' in after.summary);
});
test('Money audit paginates beyond recent-event limits and preserves full running balance',async()=>{
  const before=(await call('/api/v2/money-audit')).body.summary;
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const suffix=n=>{
    let str='';for(let i=0;i<6;i++){str=chars[n%chars.length]+str;n=Math.floor(n/chars.length);}return str;
  };
  for(let i=0;i<155;i++){
    const id='MO-20261213-'+suffix(i+2500);
    const r=await call('/api/v2/bank',{id,actor:'Audit Page Tester',action:'deposit',
      amount:1,reason:'Audit pagination '+i,notes:''});
    assert.equal(r.status,200,JSON.stringify(r.body));
  }
  const first=(await call('/api/v2/money-audit?page=0')).body;
  const second=(await call('/api/v2/money-audit?page=1')).body;
  assert.equal(first.movements.length,150);
  assert.ok(second.movements.length>0);
  assert.ok(first.movements[0].sequence>second.movements[0].sequence);
  assert.equal(first.summary.bankBalanceCents,before.bankBalanceCents+15500);
  assert.equal(second.summary.bankBalanceCents,first.summary.bankBalanceCents);
  const oldestOnFirst=first.movements.at(-1);
  assert.equal(oldestOnFirst.balanceAfterCents-oldestOnFirst.deltaCents,
    second.movements[0].balanceAfterCents);
});
test('Money audit UI exposes actual bank comparison and copy snapshot without editing payment records',()=>{
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  assert.match(html,/data-view="audit"/);
  assert.match(app,/function moneyAuditPage/);
  assert.match(app,/money-audit\?page=/);
  assert.match(app,/Current actual in-game bank balance/);
  assert.match(app,/audit-copy/);
  assert.match(app,/PAYMENTS WITH INCORRECT BANK MOVEMENTS/);
  assert.match(app,/FULL LEDGER MONEY CHECK/);
});

test('Set Exact Stock adjusts Molly to the chosen physical count, without changing bank or past receipts',async()=>{
  const before=await s(),original=before.stock['product:molly']||0;
  const exact=Math.max(0,original)+37;
  const payload={id:'MO-20261213-EXCTAA',actor:'Count RP',sku:'product:molly',
    exactQuantity:exact,expectedQuantity:original,reason:'Physical Molly count',notes:'Chest counted'};
  let r=await call('/api/v2/stock-set',payload);
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.stockDelta,exact-original);
  assert.equal(r.body.previousQuantity,original);
  assert.equal(r.body.exactQuantity,exact);
  const after=await s();
  assert.equal(after.stock['product:molly'],exact);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  assert.equal(after.bank.owedCents,before.bank.owedCents);
  assert.equal(after.bank.receivableCents,before.bank.receivableCents);
  const event=after.events.find(e=>e.id===payload.id);
  assert.equal(event.action,'set_exact');
  assert.equal(event.details.exactQuantity,exact);
  assert.equal(event.details.previousQuantity,original);
  assert.equal(event.details.reason,'Physical Molly count');
  assert.match(posted.at(-1).embeds[0].title,/STOCK.*EXACT PHYSICAL COUNT/);
  r=await call('/api/v2/stock-set',payload);
  assert.equal(r.status,200);
  assert.equal(r.body.alreadyProcessed,true);
  assert.equal((await s()).stock['product:molly'],exact);
});
test('Exact stock correction rejects stale screen quantity without moving any stock or bank money',async()=>{
  const before=await s();
  const current=before.stock['product:molly'];
  const r=await call('/api/v2/stock-set',{id:'MO-20261213-EXCTAB',actor:'Count RP',
    sku:'product:molly',expectedQuantity:current-1,exactQuantity:4,
    reason:'Stale stock count',notes:''});
  assert.equal(r.status,409,JSON.stringify(r.body));
  assert.match(r.body.error,/Stock changed since/);
  const after=await s();
  assert.equal(after.stock['product:molly'],current);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  assert.equal(after.events.some(e=>e.id==='MO-20261213-EXCTAB'),false);
});
test('Exact chest brick count updates the Coke estimate with no duplicate crew wage',async()=>{
  const before=await s();
  const current=before.stock['ing:brick']||0,exact=current+2;
  const r=await call('/api/v2/stock-set',{id:'MO-20261213-EXCTAC',actor:'Chest Checker',
    sku:'ing:brick',expectedQuantity:current,exactQuantity:exact,
    reason:'Bricks physically in the chest',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const after=await s();
  assert.equal(after.stock['ing:brick'],exact);
  assert.equal(after.cokeEstimate.minBags,before.cokeEstimate.minBags+18);
  assert.equal(after.cokeEstimate.maxBags,before.cokeEstimate.maxBags+24);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  assert.equal(after.bank.owedCents,before.bank.owedCents);
});
test('Set Exact supports zero stock and three-decimal ingredients, rejects partial pills',async()=>{
  let before=await s();
  let current=before.stock['ing:water']||0;
  let r=await call('/api/v2/stock-set',{id:'MO-20261213-EXCTAD',actor:'Count RP',
    sku:'ing:water',exactQuantity:Number((current+.125).toFixed(3)),
    expectedQuantity:current,reason:'Measured actual water',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.ok(Math.abs((await s()).stock['ing:water']-(current+.125))<.00001);
  before=await s();current=before.stock['product:molly']||0;
  r=await call('/api/v2/stock-set',{id:'MO-20261213-EXCTAE',actor:'Count RP',
    sku:'product:molly',exactQuantity:0,expectedQuantity:current,
    reason:'No Molly in chest',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal((await s()).stock['product:molly'],0);
  const eventTotal=(await s()).events.length,discordTotal=posted.length;
  r=await call('/api/v2/stock-set',{id:'MO-20261213-EXCTAF',actor:'Count RP',
    sku:'product:molly',exactQuantity:0,expectedQuantity:0,
    reason:'Already exact zero',notes:''});
  assert.equal(r.status,200);
  assert.equal(r.body.unchanged,true);
  assert.equal((await s()).events.length,eventTotal);
  assert.equal(posted.length,discordTotal);
  r=await call('/api/v2/stock-set',{id:'MO-20261213-EXCTAG',actor:'Count RP',
    sku:'product:molly',exactQuantity:2.5,expectedQuantity:0,
    reason:'Fraction of a pill',notes:''});
  assert.equal(r.status,422);
});
test('Set Exact counts earlier legacy product stock as well as new ledger movements',async()=>{
  const legacyId='MO-20261213-EXCTAH';
  const old=await s();
  db.prepare(`INSERT INTO reports(id,type,product,actor,action,quantity,movement,total_cents,payment_status,details_json)
    VALUES(?, 'production','weed','Historical Crew','',4,4,0,'na','{}')`).run(legacyId);
  await DB.prepare('UPDATE mo_state_snapshot SET payload=NULL,updated_at=NULL WHERE id=1').run();
  const before=await s(),count=before.stock['product:weed']||0;
  assert.equal(count,(old.stock['product:weed']||0)+4);
  const r=await call('/api/v2/stock-set',{id:'MO-20261213-EXCTAJ',actor:'Count RP',
    sku:'product:weed',expectedQuantity:count,exactQuantity:count+3,
    reason:'Recount includes old record',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const after=await s();
  assert.equal(after.stock['product:weed'],count+3);
  assert.equal(after.events.find(e=>e.id==='MO-20261213-EXCTAJ')?.details.delta,3);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  assert.equal(db.prepare('SELECT movement FROM reports WHERE id=?').get(legacyId).movement,4);
});
test('Stock correction interface offers Add Remove Set Exact and protects input from automatic refresh',()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  assert.match(app,/Correct stock \/ set exact amount/);
  assert.match(app,/Set exact amount counted/);
  assert.match(app,/data-stock-set=/);
  assert.match(app,/function stockInputValues/);
  assert.match(app,/function syncStockLive/);
  assert.match(app,/if\(S.view==='stock'\)\{syncStockLive\(\);return;\}/);
  assert.match(app,/stock-set/);
  assert.match(app,/expectedQuantity:v.current/);
  assert.match(app,/stockExact/);
  assert.match(app,/bank-quick-exact/);
  assert.match(app,/function updateBankPreview/);
});

test('500 Molly and 100 Meth thresholds use the real recipes and 10-bag Coke planning',async()=>{
  const state=await s(),r=state.readiness;
  assert.ok(r,'Readiness is returned from state for the website and Discord');
  assert.equal(r.mollyTargetPills,500);
  assert.equal(r.mollyBatchesRequired,50);
  assert.equal(r.methTargetBags,100);
  assert.equal(r.methBatchesRequired,9); // 9 batches make 108 Meth bags
  assert.equal(r.methIngredientReserveBatches,9+Math.ceil(Math.max(0,50-r.availableMethBags)/12));
  assert.equal(r.readyFor100Meth,r.availableMethBags>=100);
  assert.equal(r.estimatedCokeBagsTen,
    Math.max(0,(state.cokeEstimate.estimatedBrickCount*10)+(state.stock['product:coke']||0)));
  assert.equal(r.estimatedCokeBagsMin,state.cokeEstimate.estimatedAvailableMin);
  assert.equal(r.estimatedCokeBagsMax,state.cokeEstimate.estimatedAvailableMax);
  assert.ok(Array.isArray(r.shortages));
  assert.equal(state.cokeEstimate.estimatedBagsAtTen,r.estimatedCokeBagsTen);
  assert.equal(state.capabilities.discordOverview,true);
  assert.equal(state.capabilities.inventoryAlerts,true);
});
test('Low ingredient warnings post to Discord once per shortage category and resume when recovered',async()=>{
  // Make every threshold healthy first using *stock* corrections only, not wages.
  const target={
    'product:meth':100,'ing:pill_bottle':50,'product:coke':50,
    'ing:preservative':27,'ing:bulk_gelatin':27,'ing:caffeine_pills':45,
    'ing:baggie':9,'ing:vacuum_seal':9
  };
  const ids='RSTAAA RSTAAB RSTAAC RSTAAD RSTAAE RSTAAF RSTAAG RSTAAH'.split(' ');
  let n=0;
  for(const [sku,quantity] of Object.entries(target)){
    const before=await s();
    const previous=before.stock[sku]||0;
    const result=await call('/api/v2/stock-set',{
      id:'MO-20261213-'+ids[n++],actor:'Store Checker',
      sku,exactQuantity:quantity,expectedQuantity:previous,
      reason:'Set stock for ingredient alert regression test',notes:''
    });
    assert.equal(result.status,200,JSON.stringify(result.body));
  }
  let state=await s();
  assert.equal(state.readiness.readyFor500Molly,true);
  assert.equal(state.readiness.readyFor100Meth,true);
  assert.equal(state.readiness.readyToCraft100Meth,true);
  assert.equal(state.readiness.availableMethBags,100);
  assert.equal(state.readiness.shortages.length,0);
  const alertCount=()=>posted.filter(x=>/INGREDIENTS RUNNING LOW/.test(x.embeds[0]?.title||'')).length;
  const earlierAlerts=alertCount();
  // Pill bottles at exactly 50: one Molly batch makes them 49. Meth on hand
  // simultaneously drops to 99, so both low-stock categories should warn.
  let result=await call('/api/v2/production',{
    id:'MO-20261213-RSTAJA',actor:'Molly Monitor',product:'molly',batches:1,made:10,
    ingredients:[ingred('product:meth','Meth Bag',1,0),
      ingred('ing:pill_bottle','Pill Bottle',1,8),ingred('product:coke','Coke Bag',1,0)],
    notes:'',batchLabel:'Low alert test'
  });
  assert.equal(result.status,200,JSON.stringify(result.body));
  state=await s();
  assert.ok(state.readiness.shortages.some(x=>x.key==='ing:pill_bottle'));
  assert.ok(state.readiness.shortages.some(x=>x.key==='product:meth'));
  assert.equal(state.readiness.availableMethBags,99);
  assert.equal(alertCount(),earlierAlerts+1);
  let latestAlert=posted.filter(x=>/INGREDIENTS RUNNING LOW/.test(x.embeds[0]?.title||'')).at(-1);
  assert.match(latestAlert.embeds[0].description,/Pill Bottles/);
  assert.match(latestAlert.embeds[0].description,/Meth Bags physically in stock/);
  assert.equal(posted.at(-1).embeds[0].title.includes('MOLLY BATCH'),true);
  result=await call('/api/v2/production',{
    id:'MO-20261213-RSTAJB',actor:'Molly Monitor',product:'molly',batches:1,made:10,
    ingredients:[ingred('product:meth','Meth Bag',1,0),
      ingred('ing:pill_bottle','Pill Bottle',1,8),ingred('product:coke','Coke Bag',1,0)],
    notes:'',batchLabel:'Repeat no-spam test'
  });
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.equal(alertCount(),earlierAlerts+1,'No repeated low alert while same category remains low');
  // Restoring the pill count sends a recovery notification, not another low.
  state=await s();
  result=await call('/api/v2/stock-set',{
    id:'MO-20261213-RSTAJC',actor:'Store Checker',sku:'ing:pill_bottle',
    exactQuantity:50,expectedQuantity:state.stock['ing:pill_bottle'],
    reason:'Replenished pill bottles',notes:''
  });
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.equal(alertCount(),earlierAlerts+1);
  assert.ok(posted.some(x=>/STOCK LEVEL RECOVERED/.test(x.embeds[0]?.title||'')));
});
test('10 Coke bags from bricks consume roughly one brick-equivalent without deducting stock twice',async()=>{
  let state=await s();
  const setup=[
    ['product:coke',0,'APPAAA'],
    ['ing:brick',2,'APP AAB'.replaceAll(' ','')],
    ['product:meth',50,'APPAAC'],
    ['ing:pill_bottle',50,'APPAAD']
  ];
  for(const [sku,exactQuantity,suffix] of setup){
    state=await s();
    const result=await call('/api/v2/stock-set',{
      id:'MO-20261213-'+suffix,actor:'Estimator',sku,
      exactQuantity,expectedQuantity:state.stock[sku]||0,
      reason:'Estimation regression test stock recount',notes:''
    });
    assert.equal(result.status,200,JSON.stringify(result.body));
  }
  const before=await s(),starting=before.readiness.estimatedCokeBagsTen;
  assert.ok(starting>=20,'Two chest bricks represent at least 20 planning bags');
  assert.equal(before.stock['product:coke'],0);
  for(let i=0;i<10;i++){
    const suffix='APB'+'ABCDEFGHJK'[i]+'AA';
    const r=await call('/api/v2/production',{
      id:'MO-20261213-'+suffix,actor:'Molly Producer',product:'molly',batches:1,made:10,
      ingredients:[ingred('product:meth','Meth Bag',1,0),
        ingred('ing:pill_bottle','Pill Bottle',1,8),ingred('product:coke','Coke Bag',1,0)],
      notes:'',batchLabel:'Estimated Coke ten bags test'
    });
    assert.equal(r.status,200,JSON.stringify(r.body));
  }
  const after=await s();
  assert.equal(after.stock['ing:brick'],2,'Physical chest brick ledger is never silently modified');
  assert.equal(after.stock['product:coke'],-10,'Ten Molly batches use ten Coke bags once');
  assert.equal(after.readiness.estimatedCokeBagsTen,starting-10);
  assert.equal(after.readiness.brickEquivalentsUsed,1);
  assert.equal(after.readiness.bagsIntoCurrentBrick,0);
  assert.equal(after.cokeEstimate.estimatedBagsAtTen,starting-10);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  assert.equal(after.bank.owedCents,before.bank.owedCents+100000);
});
test('Send full Discord stock and money overview without modifying any inventory or money',async()=>{
  const before=await s(),count=posted.length,body={
    id:'MO-20261213-OVERVA',actor:'Treasurer Crew'
  };
  let r=await call('/api/v2/discord-overview',body);
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.discordPosted,true);
  assert.equal(posted.length,count+1);
  const embed=posted.at(-1).embeds[0];
  assert.match(embed.title,/COMPLETE STOCK & BANK OVERVIEW/);
  const fields=embed.fields.map(x=>x.name).join(' ');
  assert.match(fields,/Shared stock/);
  assert.match(fields,/Ingredients and chest/);
  assert.match(fields,/Coke bags/);
  assert.match(fields,/Bank and money owed/);
  assert.match(fields,/Production readiness/);
  assert.match(embed.fields.find(x=>x.name.includes('Coke bags')).value,/10-bag planning estimate/);
  const after=await s();
  assert.deepEqual(after.stock,before.stock);
  assert.deepEqual(after.bank,before.bank);
  assert.equal(after.readiness.estimatedCokeBagsTen,before.readiness.estimatedCokeBagsTen);
  r=await call('/api/v2/discord-overview',body);
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.alreadyProcessed,true);
  assert.equal(posted.length,count+1);
});
test('Discord alert and overview controls are visible on Overview and Stock Inventory',()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  assert.match(app,/INGREDIENT SAFETY STOCK.*500 MOLLY.*100 METH/);
  assert.match(app,/data-discord-overview/);
  assert.match(app,/function sendDiscordOverview/);
  assert.match(app,/inventoryReadinessMarkup/);
  assert.match(app,/brickEquivalentsUsed/);
  assert.match(app,/estimatedCokeBagsTen/);
  assert.match(app,/product==='molly'.*Estimated Coke is included/);
});

test('Meth reserve alerts distinguish physically stocked 100 bags from craftable bags',async()=>{
  const state=await s(),r=state.readiness;
  assert.equal(r.methTargetBags,100);
  assert.equal(r.methBatchesRequired,9);
  assert.equal(r.readyFor100Meth,r.availableMethBags>=100);
  const methShortage=r.shortages.find(x=>x.key==='product:meth');
  assert.equal(Boolean(methShortage),r.availableMethBags<100);
  if(methShortage){
    assert.equal(methShortage.need,100);
    assert.equal(methShortage.missing,100-r.availableMethBags);
  }
  const ingredientPerBatch={'ing:preservative':3,'ing:bulk_gelatin':3,
    'ing:caffeine_pills':5,'ing:baggie':1,'ing:vacuum_seal':1};
  for(const [sku,count] of Object.entries(ingredientPerBatch)){
    const needed=(r.methBatchesRequired+r.methBatchesNeededFor500Molly)*count;
    const shortage=r.shortages.find(x=>x.key===sku);
    assert.equal(Boolean(shortage),Math.max(0,state.stock[sku]||0)<needed);
    if(shortage)assert.equal(shortage.need,needed);
  }
});

test('Cloudflare saver: alerts read only inventory, not full receipt/bank/earnings history',async()=>{
  const queries=[];
  const tracking={
    ...env,
    DB:{
      ...DB,
      prepare(sql){queries.push(sql);return DB.prepare(sql);},
      batch(stmts){return DB.batch(stmts);}
    }
  };
  await worker.scheduled({cron:'*/10 * * * *'},tracking,{waitUntil(){}});
  assert.ok(queries.some(q=>q.includes('FROM mo_stock_moves GROUP BY sku')),
    'Stock reads still run for the low-stock alerts');
  assert.ok(queries.some(q=>q.includes('FROM mo_inventory_alert_state')),
    'Checks the alert signature');
  assert.equal(queries.some(q=>q.includes('FROM mo_events ORDER BY created_at DESC')),false,
    'Should not load the 200 newest reports');
  assert.equal(queries.some(q=>q.includes('WITH earned_events')),false,
    'Should not recalculate crew earnings on Cron');
  assert.equal(queries.some(q=>q.includes('GROUP BY LOWER(person)')),false,
    'Should not group every member earning on Cron');
  assert.equal(queries.some(q=>q.includes('FROM mo_events o') && q.includes('last_status')),false,
    'Should not load payment receipts on Cron');
  assert.equal(queries.some(q=>q.includes('FROM mo_events') && q.includes('SUM(bank_delta_cents)')),false,
    'Should not scan bank movements for a stock alert');
});
test('Cloudflare saver: browser auto-refresh is five minutes and stays quiet on tab focus',()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  assert.match(app,/const LIVE_REFRESH_MS=5\*60\*1000/);
  assert.match(app,/Date\.now\(\)-lastStateRefresh>=LIVE_REFRESH_MS/);
  assert.match(app,/stateRequest/);
  assert.match(app,/async function loadState/);
  assert.doesNotMatch(app,/\,30000\);window\.addEventListener\('focus'/);
  assert.match(html,/id="refresh-now"/);
});
test('Cloudflare saver: ten-minute Cron documented and old minute Cron skips D1 most of the time',async()=>{
  const code=readFileSync(new URL('../worker/midnight-order-worker.mjs',import.meta.url),'utf8');
  assert.ok(code.includes("controller?.cron==='* * * * *'"));
  assert.match(code,/getUTCMinutes\(\)%10!==0/);
  assert.match(code,/moLoadAlertReadiness/);
});


test('Worker ignores stale pre-Medical Bay state snapshots after a deployment',async()=>{
  // A previous Worker may have saved a valid JSON snapshot that lacks the new
  // Medical Bay capability. It must be rebuilt immediately, not served for 5 mins.
  const stale=JSON.stringify({ok:true,version:7,capabilities:{stockExact:true},stock:{}});
  await DB.prepare(`INSERT INTO mo_state_snapshot(id,payload,updated_at) VALUES(1,?,?)
    ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at`)
    .bind(stale,new Date().toISOString()).run();
  const live=await s();
  assert.equal(live.capabilities.medicalBay,true);
  assert.equal(live.stateCacheVersion,'2027.01.02.2');
  const persisted=await DB.prepare('SELECT payload FROM mo_state_snapshot WHERE id=1').first();
  assert.equal(JSON.parse(persisted.payload).stateCacheVersion,'2027.01.02.2');
});

test('Medical Bay backend announces its build through health diagnostics',async()=>{
  const r=await call('/api/health');
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.medicalBay,true);
  assert.equal(r.body.workerBuild,'2027.01.02.2');
});

test('D1 saver: repeated dashboard reads use one snapshot row, and successful writes invalidate it',async()=>{
  // The first dashboard read builds the expensive ledger summary once.
  await DB.prepare('UPDATE mo_state_snapshot SET payload=NULL,updated_at=NULL WHERE id=1').run();
  const original=DB.prepare.bind(DB);
  let statements=0;
  DB.prepare=(sql)=>{statements++;return original(sql);};
  try{
    const before=await s();
    const coldReadStatements=statements;
    assert.ok(coldReadStatements>10,'A cache miss should build the full dashboard once');
    statements=0;
    const cached=await s();
    assert.equal(statements,1,'A cache hit should read only the one snapshot row');
    assert.equal(cached.stock['ing:water'],before.stock['ing:water']);
    const oldWater=Number(before.stock['ing:water'])||0;
    const saved=await call('/api/v2/stock',{id:'MO-20261214-SNAPAB',actor:who,sku:'ing:water',delta:1,reason:'Snapshot invalidation test',notes:''});
    assert.equal(saved.status,200,JSON.stringify(saved.body));
    statements=0;
    const updated=await s();
    assert.ok(statements>10,'A successful write must invalidate and rebuild the dashboard snapshot');
    assert.equal(updated.stock['ing:water'],oldWater+1);
    statements=0;
    await s();
    assert.equal(statements,1,'After rebuilding, the next dashboard read should again use one row');
  }finally{
    DB.prepare=original;
  }
});

test('Supplies receipt: $5 delivery and unregistered items count toward owed total but never stock',async()=>{
  const before=await s();
  const ref='MO-20261214-DLVRAB';
  const payload={id:ref,actor:'Purchasing RP',payee:'Runner RP',vendor:'New unregistered shop',
    items:[ingred('ing:water','Water',2,3)],
    customItems:[{name:'Custom store object',quantity:3,unitCost:7}],
    deliveryFee:true,paymentStatus:'pending',notes:'Delivered from another shop'};
  let r=await call('/api/v2/supplies',payload);
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.bankDeltaCents,0);
  const after=await s(),event=after.events.find(e=>e.id===ref);
  assert.equal(after.stock['ing:water'],(before.stock['ing:water']||0)+2);
  assert.equal(after.bank.owedCents,before.bank.owedCents+3200);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  assert.equal(event.amountCents,3200); // $6 registered + $21 custom + $5 delivery
  assert.equal(event.details.deliveryFeeCents,500);
  assert.equal(event.details.subtotalCents,2700);
  assert.equal(event.details.customItems.length,1);
  assert.equal(event.details.customItems[0].receiptOnly,true);
  assert.equal(event.details.customItems[0].name,'Custom store object');
  assert.equal(event.details.vendor,'New unregistered shop');
  assert.equal(db.prepare('SELECT count(*) AS n FROM mo_stock_moves WHERE event_id=?').get(ref).n,1);
  assert.match(posted.at(-1).embeds[0].description,/Custom receipt-only items/);
  assert.match(posted.at(-1).embeds[0].description,/Delivery.*\$5\.00/);
  assert.match(posted.at(-1).embeds[0].description,/New unregistered shop/);
  assert.equal(after.paymentLedger.find(x=>x.id===ref)?.person,'Runner RP');
  r=await call('/api/v2/payment',{id:'PC-20261214-DLVRAC',actor:'Treasurer RP',
    reportId:ref,paymentStatus:'paid',notes:'Paid exact invoice including delivery'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.bankDeltaCents,-3200);
  const settled=await s();
  assert.equal(settled.bank.owedCents,before.bank.owedCents);
  assert.equal(settled.bank.balanceCents,before.bank.balanceCents-3200);
  assert.equal(settled.stock['ing:water'],after.stock['ing:water']);
  r=await call('/api/v2/payment',{id:'PC-20261214-DLVRAD',actor:'Treasurer RP',
    reportId:ref,paymentStatus:'paid',notes:'Duplicate confirmation'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.unchanged,true);
  assert.equal((await s()).bank.balanceCents,before.bank.balanceCents-3200);
});
test('Custom shop items only, free delivery: paid receipt affects bank but not a single stock quantity',async()=>{
  const before=await s(),ref='MO-20261214-DLVRAE';
  const r=await call('/api/v2/supplies',{id:ref,actor:'Buyer RP',payee:'Buyer RP',
    vendor:'Shop not listed',items:[],customItems:[{name:'Unregistered item',quantity:4,unitCost:2.50}],
    deliveryFee:false,paymentStatus:'paid',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const after=await s(),event=after.events.find(x=>x.id===ref);
  assert.deepEqual(after.stock,before.stock);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents-1000);
  assert.equal(event.amountCents,1000);
  assert.equal(event.details.deliveryFeeCents,0);
  assert.equal(event.details.customItems[0].name,'Unregistered item');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM mo_stock_moves WHERE event_id=?').get(ref).n,0);
  assert.match(posted.at(-1).embeds[0].description,/FREE.*\$0\.00/);
  assert.match(posted.at(-1).embeds[0].description,/NOT added to stock/);
});
test('Delivery fee may be charged once even when a custom item was free',async()=>{
  const before=await s(),ref='MO-20261214-DLVRAF';
  const r=await call('/api/v2/supplies',{id:ref,actor:'Buyer RP',
    items:[],customItems:[{name:'Gift from shop',quantity:1,unitCost:0}],
    deliveryFee:true,paymentStatus:'unpaid',vendor:'Free gifts',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const after=await s(),event=after.events.find(x=>x.id===ref);
  assert.deepEqual(after.stock,before.stock);
  assert.equal(event.amountCents,500);
  assert.equal(after.bank.owedCents,before.bank.owedCents+500);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
});
test('Supply form remains backward compatible and rejects invalid delivery and custom-only values',async()=>{
  const original=await s();
  const invalid=[
    {items:[],customItems:[]},
    {items:[],customItems:[{name:'',quantity:1,unitCost:5}]},
    {items:[],customItems:[{name:'Extra item',quantity:0,unitCost:5}]},
    {items:[],customItems:[{name:'Extra item',quantity:1,unitCost:-1}]},
    {items:[],customItems:[{name:'Extra item',quantity:1,unitCost:1.001}]},
    {items:[],customItems:[{name:'Extra item',quantity:1,unitCost:1}],deliveryFee:5},
    {items:[],customItems:[{name:'Extra item',quantity:1,unitCost:1}],deliveryFee:'yes'}
  ];
  for(let i=0;i<invalid.length;i++){
    const r=await call('/api/v2/supplies',{id:'MO-20261214-DLVRB'+String.fromCharCode(65+i),
      actor:'Buyer RP',paymentStatus:'pending',vendor:'Shop',notes:'',...invalid[i]});
    assert.equal(r.status,422,JSON.stringify({input:invalid[i],result:r.body}));
  }
  const before=await s();
  assert.deepEqual(before.stock,original.stock);
  assert.equal(before.bank.balanceCents,original.bank.balanceCents);
  const r=await call('/api/v2/supplies',{id:'MO-20261214-DLVRBH',actor:'Buyer RP',
    items:[ingred('ing:water','Water',1,1)],paymentStatus:'unpaid',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const after=await s();
  assert.equal(after.bank.owedCents,before.bank.owedCents+100);
  assert.equal(after.events.find(x=>x.id==='MO-20261214-DLVRBH').details.deliveryFeeCents,0);
});
test('Purchase form supports optional $5/free delivery and custom receipt-only lines',()=>{
  const source=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  assert.match(source,/id="purchase-delivery"/);
  assert.match(source,/Add \$5 delivery fee/);
  assert.match(source,/purchase-add-custom/);
  assert.match(source,/purchase-custom-rows/);
  assert.match(source,/customItems:/);
  assert.match(source,/deliveryFee:/);
  assert.match(source,/receipt-only/);
  assert.match(source,/purchase-delivery-total/);
});

test('Discord distinguishes unpaid red, pending red and paid gold on supply receipts and payment corrections',async()=>{
  const red=0xE24A4A,gold=0xD4AF37;
  const base={actor:'Color Check RP',items:[],customItems:[{name:'Receipt-only item',quantity:2,unitCost:10}],deliveryFee:false,vendor:'Colour Test Shop',notes:''};
  let r=await call('/api/v2/supplies',{...base,id:'MO-20261214-CLRAAA',paymentStatus:'unpaid'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  let receipt=posted.at(-1).embeds[0];
  assert.equal(receipt.color,red);
  assert.equal(receipt.fields.find(x=>x.name==='PAYMENT STATUS')?.value,'✕ NOT PAID • No money received / sent');
  r=await call('/api/v2/supplies',{...base,id:'MO-20261214-CLRAAB',paymentStatus:'pending'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  receipt=posted.at(-1).embeds[0];
  assert.equal(receipt.color,red);
  assert.match(receipt.fields.find(x=>x.name==='PAYMENT STATUS')?.value,/NOT PAID.*pending/);
  const before=await s();
  r=await call('/api/v2/supplies',{...base,id:'MO-20261214-CLRAAC',paymentStatus:'paid'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  receipt=posted.at(-1).embeds[0];
  assert.equal(receipt.color,gold);
  assert.match(receipt.fields.find(x=>x.name==='PAYMENT STATUS')?.value,/PAID/);
  assert.equal((await s()).bank.balanceCents,before.bank.balanceCents-2000);
  r=await call('/api/v2/payment',{id:'PC-20261214-CLRAAD',actor:'Treasurer RP',
    reportId:'MO-20261214-CLRAAA',paymentStatus:'paid',notes:'Money actually sent'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  receipt=posted.at(-1).embeds[0];
  assert.equal(receipt.color,gold,'Confirm PAID must be gold');
  assert.match(receipt.title,/SENT OUT OF THE JOINT BANK/);
  assert.match(receipt.fields.find(x=>x.name==='PAYMENT STATUS')?.value,/PAID/);
  r=await call('/api/v2/payment',{id:'PC-20261214-CLRAAE',actor:'Treasurer RP',
    reportId:'MO-20261214-CLRAAA',paymentStatus:'unpaid',notes:'Mistake, money was not sent'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  receipt=posted.at(-1).embeds[0];
  assert.equal(receipt.color,red,'Reversal to NOT PAID must be red');
  assert.match(receipt.fields.find(x=>x.name==='PAYMENT STATUS')?.value,/NOT PAID/);
  const final=await s();
  assert.equal(final.paymentLedger.find(x=>x.id==='MO-20261214-CLRAAA')?.paymentStatus,'unpaid');
  assert.equal(final.paymentLedger.find(x=>x.id==='MO-20261214-CLRAAC')?.paymentStatus,'paid');
});
test('Discord sales and crew wages inherit payment colours while stock-only actions stay neutral',async()=>{
  const red=0xE24A4A,gold=0xD4AF37,purple=0x9460B3;
  let r=await call('/api/v2/molly-buy',{id:'MO-20261214-CLRABA',actor:'Seller RP',
    seller:'Seller RP',source:'Buyer RP',quantity:1,paymentStatus:'unpaid',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(posted.at(-1).embeds[0].color,red);
  r=await call('/api/v2/molly-buy',{id:'MO-20261214-CLRABB',actor:'Seller RP',
    seller:'Seller RP',source:'Buyer RP',quantity:1,paymentStatus:'paid',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(posted.at(-1).embeds[0].color,gold);
  r=await call('/api/v2/withdrawal',{id:'MO-20261214-CLRABC',actor:'Seller RP',
    product:'molly',action:'sell',quantity:1,unitPrice:10,paymentStatus:'pending',recipient:'Buyer RP',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(posted.at(-1).embeds[0].color,red);
  r=await call('/api/v2/withdrawal',{id:'MO-20261214-CLRABD',actor:'Seller RP',
    product:'molly',action:'use',quantity:1,unitPrice:0,paymentStatus:'na',recipient:'Crew RP',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(posted.at(-1).embeds[0].color,purple);
  r=await call('/api/v2/stock',{id:'MO-20261214-CLRABE',actor:'Stock RP',
    sku:'ing:water',delta:1,reason:'Colour verification',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(posted.at(-1).embeds[0].color,purple);
});
test('All money forms default to NOT PAID and selecting a receipt does not auto-confirm payment',()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  for(const name of ['purchase-status','mb-status','out-status','pay-status']){
    assert.match(app,new RegExp('name="'+name+'" value="unpaid" checked'),
      name+' must default to NOT PAID');
    assert.doesNotMatch(app,new RegExp('name="'+name+'" value="paid" checked'),
      name+' must never default PAID');
  }
  assert.match(app,/receipt\?\.paymentStatus==='paid'\?'paid':'unpaid'/);
  assert.ok(app.includes("APP.querySelector('[name=\"pay-status\"]:checked')?.value||'unpaid'"));
  assert.match(app,/value\|\|'unpaid'/);
});

test('Two Meth batches accrue $600 wages while bank cash stays unchanged until payment',async()=>{
  const before=await s();
  // Verify the earlier $300 wage report remains unchanged by new production.
  const previousWage=db.prepare('SELECT amount_cents FROM mo_events WHERE id=?').get(id(1))?.amount_cents;
  assert.equal(previousWage,30000);
  const ingredients=meth.map(x=>({...x,quantity:x.quantity*2}));
  const r=await call('/api/v2/production',{id:'MO-20261214-METHAA',actor:'Meth Test Reporter',
    payee:'Meth Test Payee',product:'meth',batches:2,made:24,ingredients,
    notes:'Two $300 wage batches',batchLabel:'Double batch'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const after=await s();
  const receipt=after.events.find(x=>x.id==='MO-20261214-METHAA');
  assert.equal(receipt.amountCents,60000);
  assert.equal(receipt.details.batches,2);
  assert.equal(db.prepare('SELECT amount_cents FROM mo_events WHERE id=?').get(id(1)).amount_cents,previousWage);
  assert.equal(receipt.paymentStatus,'pending');
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  assert.equal(after.bank.owedCents,before.bank.owedCents+60000);
  assert.equal(after.stock['product:meth'],before.stock['product:meth']+24);
  assert.equal(posted.at(-1).embeds[0].color,0xE24A4A);
  assert.match(posted.at(-1).embeds[0].description,/\$600\.00/);
});


test('Family dossier roster names The Donna Tiff first, then underboss Rick and consigliere Megan',async()=>{
  const r=await call('/api/v2/dossiers');
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.deepEqual(r.body.profiles.map(p=>p.id),['tiff','rick','megan','ana','tink','frost','ice','david']);
  assert.equal(r.body.profiles.length,8);
  assert.equal(r.body.profiles[0].rank,'THE DONNA • BOSS');
  assert.equal(r.body.profiles[0].role,'Alchemist');
  assert.equal(r.body.profiles[1].rank,'UNDERBOSS');
  assert.equal(r.body.profiles[1].role,'Ironkeeper');
  assert.equal(r.body.profiles[2].rank,'CONSIGLIERE');
  assert.equal(r.body.profiles[2].role,'Quartermaster');
  assert.deepEqual(r.body.profiles.slice(0,3).map(p=>p.rankLevel),[1,2,3]);
  assert.equal(r.body.profiles.find(p=>p.id==='ana').role,'Outrider');
  assert.equal(r.body.profiles.find(p=>p.id==='david').role,'Scout');
  assert.equal(r.body.profiles.find(p=>p.id==='frost').role,'Botanist');
  assert.equal(r.body.profiles.find(p=>p.id==='ice').role,'Botanist');
  assert.equal(r.body.profiles.find(p=>p.id==='tink').role,'Apothecary');
  assert.ok(Array.isArray(r.body.spending));
});
test('RP dossiers persist editable descriptions, histories and photos with archive notices and no stock or money movement',async()=>{
  const before=await s(),n=posted.length,profileId='tiff';
  const r=await call('/api/v2/dossier',{
    actor:'Family Archivist',id:profileId,
    description:'Alchemist and the Donna. A loyal family leader.',
    history:'Chapter one: The Midnight Order formed. Chapter two: the family grew.',
    photo:'https://example.com/tiff-rp-portrait.png'
  });
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.profile.rank,'THE DONNA • BOSS');
  assert.equal(r.body.profile.updatedBy,'Family Archivist');
  assert.equal(r.body.profile.photo,'https://example.com/tiff-rp-portrait.png');
  assert.equal(r.body.noBankChange,true);
  assert.equal(r.body.noStockChange,true);
  const fromDb=db.prepare('SELECT * FROM mo_family_dossiers WHERE id=?').get(profileId);
  assert.match(fromDb.description,/the Donna/);
  assert.match(fromDb.history,/Chapter one/);
  const list=await call('/api/v2/dossiers');
  assert.equal(list.body.profiles[0].description,fromDb.description);
  const after=await s();
  assert.deepEqual(after.stock,before.stock);
  assert.deepEqual(after.bank,before.bank);
  assert.equal(posted.length,n+1);assert.ok(posted.slice(n).every(m=>m.embeds[0].color===0xd3ab69));
  const cleared=await call('/api/v2/dossier',{
    actor:'Family Archivist',id:profileId,
    description:'New description',history:'New history',photo:''
  });
  assert.equal(cleared.status,200,JSON.stringify(cleared.body));
  assert.equal(cleared.body.profile.photo,'');
  assert.equal(cleared.body.profile.description,'New description');
});
test('Photo uploads and profile edits validate size, target member, HTTPS and author',async()=>{
  const uploaded=await call('/api/v2/dossier',{
    actor:'Archivist RP',id:'ana',description:'RP scout notes',
    history:'First outing.',photo:'data:image/png;base64,aGVsbG8='
  });
  assert.equal(uploaded.status,200,JSON.stringify(uploaded.body));
  assert.match((await call('/api/v2/dossiers')).body.profiles.find(p=>p.id==='ana').photo,
    /^data:image\/png;base64,/);
  const cases=[
    {id:'unknown',actor:'Archivist RP',description:'X',history:'Y',photo:''},
    {id:'rick',actor:'Archivist RP',description:'X',history:'Y',photo:'http://example.org/portrait.jpg'},
    {id:'rick',actor:'Archivist RP',description:'X',history:'Y',photo:'javascript:alert(1)'},
    {id:'rick',actor:'Archivist RP',description:'X'.repeat(1601),history:'Y',photo:''},
    {id:'rick',actor:'Archivist RP',description:'X',history:'Y',photo:'data:image/svg+xml;base64,AAAA'},
    {id:'rick',actor:'Archivist RP',description:'X',history:'Y',photo:'data:image/jpeg;base64,'+'A'.repeat(100001)}
  ];
  for(const p of cases){
    const response=await call('/api/v2/dossier',p);
    assert.equal(response.status,422,JSON.stringify({input:p.id,photoLength:p.photo.length,body:response.body}));
  }
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM mo_family_dossiers WHERE id='rick'").get().n,0);
});
test('Dossiers link supply spending to payee and preserve paid vs outstanding totals',async()=>{
  const previous=await call('/api/v2/dossiers');
  const before=previous.body.spending.filter(p=>p.person.toLowerCase()==='tiff')
    .reduce((a,p)=>a+p.supplyCents,0);
  const bankBefore=(await s()).bank;
  const purchase=await call('/api/v2/supplies',{
    id:'MO-20261214-DOSAAA',actor:'Shop Clerk',payee:'Tiff',vendor:'Unlisted store',
    items:[ingred('ing:water','Water',1,8)],
    customItems:[{name:'Special nonstock package',quantity:2,unitCost:3}],
    deliveryFee:true,paymentStatus:'pending',notes:'Dossier finance test'
  });
  assert.equal(purchase.status,200,JSON.stringify(purchase.body));
  let after=(await call('/api/v2/dossiers')).body;
  const tiff=after.spending.filter(p=>p.person.toLowerCase()==='tiff')
    .reduce((a,p)=>a+p.supplyCents,0);
  assert.equal(tiff,before+1900);
  assert.equal(after.spending.some(p=>p.person==='Shop Clerk'&&p.supplyCents===1900),false,
    'Spending belongs to the reimbursed member, not the clerk');
  assert.equal((await s()).bank.balanceCents,bankBefore.balanceCents,'Pending payment must not debit bank');
  const paid=await call('/api/v2/payment',{
    id:'PC-20261214-DOSAAB',actor:'Bank Clerk',reportId:'MO-20261214-DOSAAA',
    paymentStatus:'paid',notes:'Family spending settled'
  });
  assert.equal(paid.status,200,JSON.stringify(paid.body));
  after=(await call('/api/v2/dossiers')).body;
  const tiffPaid=after.spending.filter(p=>p.person.toLowerCase()==='tiff')
    .reduce((a,p)=>a+p.supplyPaidCents,0);
  assert.ok(tiffPaid>=1900);
  assert.equal((await s()).bank.balanceCents,bankBefore.balanceCents-1900);
});
test('Immersive dossiers render eight career-themed rooms with click-only chapter navigation',()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  const css=readFileSync(new URL('../site/dossier-world.css',import.meta.url),'utf8');
  const world=readFileSync(new URL('../site/dossier-world.js',import.meta.url),'utf8');
  assert.match(html,/data-view="dossiers"/);
  assert.match(html,/dossier-world\.js\?v=megan-dossier-v1-20261215/);
  assert.match(html,/dossier-world\.css\?v=rick-archive-v1-20261218/);
  assert.match(html,/dossier-particles\.js\?v=dossier-particles-v5-20261214/);
  assert.match(html,/dossier-particles\.css\?v=dossier-particles-v5-20261214/);
  assert.match(app,/return \['tiff','rick','megan',\.\.\.other\]/);
  assert.match(app,/function dossierMoney/);
  assert.match(app,/function dossierPlayAudio/);
  assert.match(app,/function dossierEnter/);
  assert.match(app,/function dossierFlipChapter/);
  assert.match(app,/function dossierInspectRoom/);
  assert.match(app,/MIDNIGHT_DOSSIER_PARTICLES\?\.archive\(\)/);
  assert.match(app,/MIDNIGHT_DOSSIER_PARTICLES\?\.room\(person.id\)/);
  assert.match(app,/dossier-game-volume/);
  assert.match(app,/through-the-misty-halls\.mp3/);
  assert.match(app,/S\.remote\.memberEarnings/);
  assert.doesNotMatch(app,/DOSSIER_FEATURED_VIDEO/);
  assert.doesNotMatch(app,/dossierToggleFeatured/);
  assert.match(css,/\.mo-world-office/);
  assert.match(css,/\.mo-world-greenhouse/);
  assert.match(css,/@keyframes moPageTurnOut/);
  assert.match(css,/@keyframes moRoomDoor/);
  const particles=readFileSync(new URL('../site/dossier-particles.js',import.meta.url),'utf8');
  const particleCss=readFileSync(new URL('../site/dossier-particles.css',import.meta.url),'utf8');
  assert.match(particles,/function midnightParticleSystem/);
  assert.match(particles,/mo-archive-particles/);
  assert.match(particles,/mo-room-particles/);
  assert.match(particleCss,/@keyframes moParticleDrift/);
  assert.match(particleCss,/prefers-reduced-motion:reduce/);
  assert.match(particleCss,/pointer-events:none/);
  for(const id of ['tiff','rick','megan','ana','tink','frost','ice','david'])
    assert.match(world,new RegExp(id+':\\{scene:'));
  const workerCode=readFileSync(new URL('../worker/midnight-order-worker.mjs',import.meta.url),'utf8');
  assert.match(workerCode,/MO_DOSSIER_TABLE/);
  assert.match(workerCode,/moDossierLoadRows/);
  assert.match(workerCode,/"\/api\/v2\/dossiers":"GET"/);
});


test("Tink's Medical Bay records four $0-priced stock purchases without changing cash",async()=>{
  const before=await s();
  const receipt='MO-20261215-MEDAAA';
  const supplies=[
    ingred('med:bandages','Bandages',12,0),
    ingred('med:oxy','Oxy',7,0),
    ingred('med:morphine','Morphine',4,0),
    ingred('med:xanax','Xanax',9,0)
  ];
  const payload={id:receipt,actor:'Tink RP',department:'medical',
    payee:'Tink RP',vendor:'RP Medical Bay Supplier',paymentStatus:'pending',
    deliveryFee:false,customItems:[],items:supplies,notes:'First Medical Bay intake'};
  let r=await call('/api/v2/supplies',payload);
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.discordPosted,true);
  assert.equal(r.body.stockUpdated,true);
  assert.equal(r.body.bankDeltaCents,0);
  let after=await s();
  for(const x of supplies)assert.equal(after.stock[x.sku],(before.stock[x.sku]||0)+x.quantity);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  assert.equal(after.bank.owedCents,before.bank.owedCents);
  const e=after.events.find(x=>x.id===receipt);
  assert.equal(e.amountCents,0);
  assert.equal(e.details.department,'medical');
  assert.equal(e.details.items.length,4);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM mo_stock_moves WHERE event_id=?').get(receipt).n,4);
  assert.match(posted.at(-1).embeds[0].title,/MEDICAL BAY/);
  assert.match(posted.at(-1).embeds[0].description,/placeholders/i);
  const oldPosts=posted.length;
  r=await call('/api/v2/supplies',payload);
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.alreadyProcessed,true);
  assert.equal(posted.length,oldPosts);
  after=await s();
  assert.equal(after.stock['med:bandages'],(before.stock['med:bandages']||0)+12);
  assert.equal(after.capabilities.medicalBay,true);
});

test("Medical Bay usage removes shared stock and never changes bank cash",async()=>{
  const before=await s(),reportId='MO-20261215-MEDAAB';
  const r=await call('/api/v2/stock',{id:reportId,actor:'Tink RP',
    action:'medical_use',sku:'med:bandages',delta:-3,
    reason:'RP family first aid supplies used',notes:'Inventory record only'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  const after=await s();
  assert.equal(after.stock['med:bandages'],before.stock['med:bandages']-3);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  assert.equal(after.bank.owedCents,before.bank.owedCents);
  const e=after.events.find(x=>x.id===reportId);
  assert.equal(e.action,'medical_use');
  assert.equal(e.details.reason,'RP family first aid supplies used');
  assert.match(posted.at(-1).embeds[0].title,/MEDICAL BAY.*STOCK USED/);
  const earlierPosts=posted.length;
  const duplicate=await call('/api/v2/stock',{id:reportId,actor:'Tink RP',
    action:'medical_use',sku:'med:bandages',delta:-3,
    reason:'RP family first aid supplies used',notes:'Inventory record only'});
  assert.equal(duplicate.status,200,JSON.stringify(duplicate.body));
  assert.equal(duplicate.body.alreadyProcessed,true);
  assert.equal(posted.length,earlierPosts);
  assert.equal((await s()).stock['med:bandages'],after.stock['med:bandages']);
});

test("Medical Bay rejects unlisted supplies, fractions, and using stock not held",async()=>{
  const original=await s();
  const invalidBuy=[
    {items:[ingred('med:bandages','Bandages',0.5,0)]},
    {items:[ingred('med:other','Other item',1,0)]},
    {items:[ingred('ing:water','Water',1,0)]},
    {items:[ingred('med:bandages','Bandages',1,0)],customItems:[{name:'Other',quantity:1,unitCost:0}]},
    {items:[ingred('med:bandages','Bandages',1,0)],deliveryFee:true}
  ];
  for(let i=0;i<invalidBuy.length;i++){
    const id='MO-20261215-MEDAB'+String.fromCharCode(65+i);
    const r=await call('/api/v2/supplies',{
      id,actor:'Tink RP',department:'medical',items:[],paymentStatus:'pending',...invalidBuy[i]
    });
    assert.equal(r.status,422,JSON.stringify(r.body));
  }
  const invalidUse=[
    {sku:'med:bandages',delta:0.5,action:'medical_use',status:422},
    {sku:'med:bandages',delta:1,action:'medical_use',status:422},
    {sku:'ing:water',delta:-1,action:'medical_use',status:422},
    {sku:'med:bandages',delta:-10000,action:'medical_use',status:409},
    {sku:'med:bandages',delta:0.5,status:422}
  ];
  for(let i=0;i<invalidUse.length;i++){
    const x=invalidUse[i],id='MO-20261215-MEDAC'+String.fromCharCode(65+i);
    const r=await call('/api/v2/stock',{
      id,actor:'Tink RP',sku:x.sku,delta:x.delta,action:x.action,
      reason:'Invalid Medical Bay stock check',notes:''
    });
    assert.equal(r.status,x.status,JSON.stringify({index:i,body:r.body}));
  }
  const after=await s();
  assert.equal(after.stock['med:bandages'],original.stock['med:bandages']);
  assert.equal(after.bank.balanceCents,original.bank.balanceCents);
});

test("Medical Bay exact stock counting supports whole items only",async()=>{
  const before=await s();
  const sku='med:morphine',previous=before.stock[sku]||0;
  let r=await call('/api/v2/stock-set',{id:'MO-20261215-MEDADA',actor:'Tink RP',
    sku,expectedQuantity:previous,exactQuantity:11,reason:'Medical cabinet count',notes:''});
  assert.equal(r.status,200,JSON.stringify(r.body));
  let after=await s();
  assert.equal(after.stock[sku],11);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  r=await call('/api/v2/stock-set',{id:'MO-20261215-MEDADB',actor:'Tink RP',
    sku,expectedQuantity:11,exactQuantity:11.5,reason:'Fractional count',notes:''});
  assert.equal(r.status,422,JSON.stringify(r.body));
  assert.equal((await s()).stock[sku],11);
});

test("Medical Bay frontend integrates with stock, navigation and price configuration",()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const config=readFileSync(new URL('../site/config.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  const css=readFileSync(new URL('../site/medical-bay.css',import.meta.url),'utf8');
  assert.match(html,/data-view="medical"/);
  assert.match(html,/medical-bay\.css\?v=medical-joints-v2-20261217/);
  assert.match(app,/function medicalPage/);
  assert.match(app,/function medicalPurchaseDraft/);
  assert.match(app,/function submitMedicalPurchase/);
  assert.match(app,/function submitMedicalUse/);
  assert.match(app,/department:'medical'/);
  assert.match(app,/action:'medical_use'/);
  assert.match(app,/medicalRows=all\.filter/);
  assert.match(app,/medicalBaySupported/);
  assert.match(app,/function medicalBayConfirmed/);
  assert.match(app,/function medicalCheckWorker/);
  assert.match(app,/The Worker connection is live, but Medical Bay support is not confirmed/);
  assert.match(app,/Check Worker connection/);
  assert.match(app,/D1: /);
  assert.match(app,/if\(S\.view==='medical'\)\{syncMedicalLive\(\);return;\}/);
  assert.match(css,/medical-stock-grid/);
  for(const [sku,item,price] of [
    ['med:bandages','Bandages',10],['med:oxy','Oxy',80],
    ['med:morphine','Morphine',100],['med:xanax','Xanax',60],
    ['med:ephedriane','Ephedriane',40],['med:promethazine','Promethazine',40]
  ]){
    assert.match(config,new RegExp('sku:"'+sku+'",name:"'+item+'",cost:'+price+'\\}'));
  }
  assert.match(html,/Tink’s Medical Bay<\/span><span class="nav-tag">8 items<\/span>/);
  assert.match(css,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(html,/config\.js\?v=armour-plates-900-v1-20261219/);
});

test("Medical Bay paid receipts update stock, joint bank and payment ledger together",async()=>{
  const before=await s(),id='MO-20261215-MEDPAA';
  const r=await call('/api/v2/supplies',{
    id,actor:'Tink RP',department:'medical',payee:'Tink RP',
    items:[ingred('med:oxy','Oxy',3,18.25)],
    customItems:[],deliveryFee:false,vendor:'RP clinic shop',
    paymentStatus:'paid',notes:'Medical Bay price known for this receipt'
  });
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.stockUpdated,true);
  assert.equal(r.body.bankDeltaCents,-5475);
  const after=await s();
  assert.equal(after.stock['med:oxy'],(before.stock['med:oxy']||0)+3);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents-5475);
  assert.equal(after.bank.owedCents,before.bank.owedCents);
  const evt=after.events.find(e=>e.id===id);
  assert.equal(evt.amountCents,5475);
  assert.equal(evt.bankDeltaCents,-5475);
  assert.equal(evt.details.department,'medical');
  assert.equal(evt.details.items[0].unitCents,1825);
  const receipt=after.paymentLedger.find(x=>x.id===id);
  assert.ok(receipt,'Priced Medical Bay purchase appears in the shared Payments ledger');
  assert.equal(receipt.person,'Tink RP');
  assert.equal(receipt.paymentStatus,'paid');
  assert.equal(receipt.amountCents,5475);
  assert.match(posted.at(-1).embeds[0].title,/MEDICAL BAY/);
});
test("Medical Bay pending receipts show money owed and can be paid exactly once",async()=>{
  const before=await s(),id='MO-20261215-MEDPAB';
  let r=await call('/api/v2/supplies',{
    id,actor:'Tink RP',department:'medical',payee:'Tink RP',
    items:[ingred('med:xanax','Xanax',2,7.50)],
    customItems:[],deliveryFee:false,paymentStatus:'pending',notes:'Awaiting reimbursement'
  });
  assert.equal(r.status,200,JSON.stringify(r.body));
  let state=await s();
  assert.equal(state.bank.balanceCents,before.bank.balanceCents);
  assert.equal(state.bank.owedCents,before.bank.owedCents+1500);
  assert.equal(state.paymentLedger.find(x=>x.id===id)?.paymentStatus,'pending');
  r=await call('/api/v2/payment',{
    id:'PC-20261215-MEDPAC',actor:'Bank RP',reportId:id,paymentStatus:'paid',notes:'Tink reimbursed'
  });
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.bankDeltaCents,-1500);
  state=await s();
  assert.equal(state.bank.balanceCents,before.bank.balanceCents-1500);
  assert.equal(state.bank.owedCents,before.bank.owedCents);
  assert.equal(state.paymentLedger.find(x=>x.id===id)?.paymentStatus,'paid');
  assert.ok(state.events.some(x=>x.kind==='payment'&&x.relatedId===id));
  const duplicate=await call('/api/v2/payment',{
    id:'PC-20261215-MEDPAC',actor:'Bank RP',reportId:id,paymentStatus:'paid',notes:'Tink reimbursed'
  });
  assert.equal(duplicate.status,200);
  assert.equal(duplicate.body.alreadyProcessed,true);
  assert.equal((await s()).bank.balanceCents,before.bank.balanceCents-1500);
});
test("Medical Bay UI prices, reports, bank timeline and Tink dossier share one ledger",()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('../site/medical-bay.css',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  assert.match(app,/data-med-price/);
  assert.match(app,/data-med-line-total/);
  assert.match(app,/function medicalPurchaseDraft/);
  assert.match(app,/function medicalBuyPreview/);
  assert.match(app,/function isMedicalLedgerEvent/);
  assert.match(app,/medicalRecentMarkup\(10\)/);
  assert.match(app,/S\.filter==='medical'\?isMedicalLedgerEvent\(e\)/);
  assert.match(app,/medical-bank-linked/);
  assert.match(app,/medical-bank-balance/);
  assert.match(app,/medical-bank-owed/);
  assert.match(app,/medical-report-count/);
  assert.match(app,/TINK’S MEDICAL BAY • LIVE CHEST STOCK/);
  assert.match(app,/ENTER THE MEDICAL BAY/);
  assert.match(css,/medical-buy-price/);
  assert.match(css,/medical-line-total/);
  assert.match(html,/app\.js\?v=armour-plates-900-v1-20261219/);
});

test("Bandages cost $10 and Medical Bay Discord colours match regular purchase receipts",async()=>{
  const config=readFileSync(new URL('../site/config.js',import.meta.url),'utf8');
  assert.match(config,/sku:"med:bandages",name:"Bandages",cost:10/);
  const price=10;
  const before=await s();
  const paid='MO-20261215-BNDGAA';
  let r=await call('/api/v2/supplies',{
    id:paid,actor:'Tink RP',department:'medical',payee:'Tink RP',
    items:[ingred('med:bandages','Bandages',3,price)],
    customItems:[],deliveryFee:false,paymentStatus:'paid',notes:'Purchased bandages'
  });
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.bankDeltaCents,-3000);
  assert.equal(posted.at(-1).embeds[0].color,0xD4AF37,'Paid medical purchases use the same gold colour as normal paid purchases');
  assert.match(posted.at(-1).embeds[0].title,/MEDICAL BAY/);
  assert.match(posted.at(-1).embeds[0].fields.find(x=>x.name==='PAYMENT STATUS')?.value,/PAID/);
  const pending='MO-20261215-BNDGAB';
  r=await call('/api/v2/supplies',{
    id:pending,actor:'Tink RP',department:'medical',payee:'Tink RP',
    items:[ingred('med:bandages','Bandages',2,price)],
    customItems:[],deliveryFee:false,paymentStatus:'pending',notes:'Pending bandages reimbursement'
  });
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.bankDeltaCents,0);
  assert.equal(posted.at(-1).embeds[0].color,0xE24A4A,'Pending medical receipts use normal unpaid red');
  const unpaid='MO-20261215-BNDGAC';
  r=await call('/api/v2/supplies',{
    id:unpaid,actor:'Tink RP',department:'medical',payee:'Tink RP',
    items:[ingred('med:bandages','Bandages',1,price)],
    customItems:[],deliveryFee:false,paymentStatus:'unpaid',notes:'Unpaid bandages'
  });
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.bankDeltaCents,0);
  assert.equal(posted.at(-1).embeds[0].color,0xE24A4A,'Unpaid medical receipts use normal unpaid red');
  const after=await s();
  assert.equal(after.stock['med:bandages'],(before.stock['med:bandages']||0)+6);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents-3000);
  assert.equal(after.bank.owedCents,before.bank.owedCents+3000);
  const receipt=after.paymentLedger.find(x=>x.id===paid);
  assert.equal(receipt?.amountCents,3000);
  assert.equal(receipt?.paymentStatus,'paid');
});

test("Greenhouse rolling one joint consumes exactly one Rolling Paper atomically",async()=>{
  const before=await s();
  const buyId='MO-20261215-GHPAAB';
  let response=await call('/api/v2/supplies',{
    id:buyId,actor:'Ice RP',department:'greenhouse',payee:'Ice RP',
    items:[ingred('ing:rolling_paper','Rolling Paper',12,5),
      ingred('ing:water','Water',5,10),
      ingred('ing:plant_nutrition','Plant Nutrition',5,25)],
    customItems:[],deliveryFee:false,paymentStatus:'paid',notes:'Greenhouse purchasing'
  });
  assert.equal(response.status,200,JSON.stringify(response.body));
  assert.equal(response.body.bankDeltaCents,-23500);
  const afterBuy=await s();
  assert.equal(afterBuy.stock['ing:rolling_paper'],(before.stock['ing:rolling_paper']||0)+12);
  assert.equal(afterBuy.stock['ing:water'],(before.stock['ing:water']||0)+5);
  assert.equal(afterBuy.stock['ing:plant_nutrition'],(before.stock['ing:plant_nutrition']||0)+5);
  assert.equal(afterBuy.bank.balanceCents,before.bank.balanceCents-23500);
  assert.equal(afterBuy.paymentLedger.find(x=>x.id===buyId)?.amountCents,23500);
  assert.equal(posted.at(-1).embeds[0].color,0xD4AF37);
  const rollId='MO-20261215-GHPAAC';
  response=await call('/api/v2/greenhouse-roll',{id:rollId,actor:'Frost RP',sku:'joint:og_kush',quantity:4,notes:'Four joints rolled'});
  assert.equal(response.status,200,JSON.stringify(response.body));
  const afterRoll=await s();
  assert.equal(afterRoll.stock['ing:rolling_paper'],afterBuy.stock['ing:rolling_paper']-4);
  assert.equal(afterRoll.stock['joint:og_kush'],(afterBuy.stock['joint:og_kush']||0)+4);
  assert.equal(afterRoll.stock['ing:water'],afterBuy.stock['ing:water']);
  assert.equal(afterRoll.stock['ing:plant_nutrition'],afterBuy.stock['ing:plant_nutrition']);
  assert.equal(afterRoll.bank.balanceCents,afterBuy.bank.balanceCents);
  assert.equal(afterRoll.events.find(e=>e.id===rollId)?.details?.paperUsed,4);
  assert.match(posted.at(-1).embeds[0].description,/Rolling Paper consumed.*4/);
  const postedCount=posted.length;
  response=await call('/api/v2/greenhouse-roll',{id:rollId,actor:'Frost RP',sku:'joint:og_kush',quantity:4,notes:'Four joints rolled'});
  assert.equal(response.status,200);
  assert.equal(response.body.alreadyProcessed,true);
  assert.equal(posted.length,postedCount);
  assert.equal((await s()).stock['ing:rolling_paper'],afterRoll.stock['ing:rolling_paper']);
});
test("Greenhouse prevents rolling more than paper held, with no partial joint stock",async()=>{
  const before=await s();
  const response=await call('/api/v2/greenhouse-roll',{
    id:'MO-20261215-GHPAAD',actor:'Ice RP',sku:'joint:gelato',
    quantity:1000000,notes:'Expected shortage'
  });
  assert.equal(response.status,409,JSON.stringify(response.body));
  const after=await s();
  assert.equal(after.stock['joint:gelato']||0,before.stock['joint:gelato']||0);
  assert.equal(after.stock['ing:rolling_paper'],before.stock['ing:rolling_paper']);
  assert.equal(after.events.some(e=>e.id==='MO-20261215-GHPAAD'),false);
});
test("Greenhouse UI shows five joints and $5/$10/$25 supply prices",()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const config=readFileSync(new URL('../site/config.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  assert.match(html,/data-view="greenhouse"/);
  assert.match(html,/greenhouse\.css/);
  assert.match(app,/function greenhouseGrowDraft/);
  assert.match(app,/function submitGreenhouseGrow/);
  assert.match(app,/greenhouseGrowFormMarkup/);
  assert.match(app,/function isGreenhouseLedgerEvent/);
  assert.match(app,/greenhouse-grow/);
  assert.match(config,/sku:"ing:rolling_paper",name:"Rolling Paper",cost:5/);
  assert.match(config,/sku:"ing:water",name:"Water",qty:5,cost:10/);
  assert.match(config,/sku:"ing:plant_nutrition",name:"Plant Nutrition",qty:5,cost:25/);
  for(const sku of ['joint:og_kush','joint:gelato','joint:shake','joint:ak47','joint:purple_haze'])
    assert.match(config,new RegExp(sku));
});

test("Completed Greenhouse grow records multiple joint varieties and exactly reported materials in one transaction",async()=>{
  const before=await s();
  const restock=await call('/api/v2/supplies',{
    id:'MO-20261215-GROAAA',actor:'Ice RP',department:'greenhouse',payee:'Ice RP',
    items:[ingred('ing:water','Water',24,10),
      ingred('ing:plant_nutrition','Plant Nutrition',18,25),
      ingred('ing:rolling_paper','Rolling Paper',30,5)],
    customItems:[],deliveryFee:false,paymentStatus:'paid',notes:'Restock for completed grow'
  });
  assert.equal(restock.status,200,JSON.stringify(restock.body));
  const ready=await s();
  const id='MO-20261215-GROAAB';
  const grow={
    id,actor:'Frost RP',growLabel:'Evening harvest mixed strains',
    waterUsed:7.5,plantNutritionUsed:3.25,rollingPaperUsed:17,
    joints:[{sku:'joint:og_kush',quantity:8},{sku:'joint:gelato',quantity:3},
      {sku:'joint:purple_haze',quantity:4}],
    notes:'Grower reported actual amounts'
  };
  const outcome=await call('/api/v2/greenhouse-grow',grow);
  assert.equal(outcome.status,200,JSON.stringify(outcome.body));
  assert.equal(outcome.body.stockUpdated,true);
  assert.equal(outcome.body.jointsMade,15);
  assert.equal(outcome.body.bankDeltaCents,0);
  const now=await s();
  assert.equal(now.stock['ing:water'],ready.stock['ing:water']-7.5);
  assert.equal(now.stock['ing:plant_nutrition'],ready.stock['ing:plant_nutrition']-3.25);
  assert.equal(now.stock['ing:rolling_paper'],ready.stock['ing:rolling_paper']-17);
  for(const [sku,qty] of [['joint:og_kush',8],['joint:gelato',3],['joint:purple_haze',4]])
    assert.equal(now.stock[sku],(ready.stock[sku]||0)+qty,sku);
  assert.equal(now.stock['joint:ak47']||0,ready.stock['joint:ak47']||0);
  assert.equal(now.bank.balanceCents,ready.bank.balanceCents);
  assert.equal(now.bank.owedCents,ready.bank.owedCents);
  const evt=now.events.find(e=>e.id===id);
  assert.equal(evt.action,'greenhouse_grow');
  assert.equal(evt.details.joints.length,3);
  assert.equal(evt.details.rollingPaperUsed,17);
  assert.equal(evt.details.growLabel,'Evening harvest mixed strains');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM mo_stock_moves WHERE event_id=?').get(id).n,6);
  assert.match(posted.at(-1).embeds[0].title,/COMPLETED GROW/);
  assert.match(posted.at(-1).embeds[0].description,/Gelato Joints/);
  assert.match(posted.at(-1).embeds[0].description,/Water used.*7.5/);
  const count=posted.length;
  const again=await call('/api/v2/greenhouse-grow',grow);
  assert.equal(again.status,200,JSON.stringify(again.body));
  assert.equal(again.body.alreadyProcessed,true);
  assert.equal(posted.length,count);
  assert.equal((await s()).stock['joint:og_kush'],now.stock['joint:og_kush']);
});
test("Completed Greenhouse grows reject missing stock and bad multi-variety entries without partial mutations",async()=>{
  const previous=await s();
  const tooMuch=await call('/api/v2/greenhouse-grow',{
    id:'MO-20261215-GROAAC',actor:'Ice RP',waterUsed:1000000,
    plantNutritionUsed:1,rollingPaperUsed:2,
    joints:[{sku:'joint:shake',quantity:2}]
  });
  assert.equal(tooMuch.status,409,JSON.stringify(tooMuch.body));
  let after=await s();
  assert.equal(after.stock['ing:water'],previous.stock['ing:water']);
  assert.equal(after.stock['joint:shake']||0,previous.stock['joint:shake']||0);
  assert.equal(after.events.some(e=>e.id==='MO-20261215-GROAAC'),false);
  const cases=[
    {waterUsed:0,plantNutritionUsed:0,rollingPaperUsed:0,joints:[]},
    {waterUsed:0,plantNutritionUsed:0,rollingPaperUsed:0,joints:[{sku:'joint:shake',quantity:0}]},
    {waterUsed:-1,plantNutritionUsed:0,rollingPaperUsed:0,joints:[{sku:'joint:shake',quantity:1}]},
    {waterUsed:0,plantNutritionUsed:1,rollingPaperUsed:1.5,joints:[{sku:'joint:shake',quantity:1}]},
    {waterUsed:0,plantNutritionUsed:0,rollingPaperUsed:0,joints:[{sku:'joint:shake',quantity:1.5}]},
    {waterUsed:0,plantNutritionUsed:0,rollingPaperUsed:0,joints:[{sku:'joint:shake',quantity:1},{sku:'joint:shake',quantity:1}]},
    {waterUsed:1,plantNutritionUsed:1,rollingPaperUsed:1,joints:[{sku:'joint:shake',quantity:2}]},
    {waterUsed:1,plantNutritionUsed:0,rollingPaperUsed:1,joints:[{sku:'joint:shake',quantity:1}]},
    {waterUsed:0,plantNutritionUsed:0,rollingPaperUsed:0,joints:[{sku:'product:weed',quantity:1}]}
  ];
  for(let i=0;i<cases.length;i++){
    const id='MO-20261215-GROB'+String.fromCharCode(65+i)+'A';
    const r=await call('/api/v2/greenhouse-grow',{id,actor:'Ice RP',...cases[i]});
    assert.equal(r.status,422,JSON.stringify({case:i,body:r.body}));
  }
  after=await s();
  assert.equal(after.stock['joint:shake']||0,previous.stock['joint:shake']||0);
  assert.equal(after.bank.balanceCents,previous.bank.balanceCents);
});
test("Weed navigation is consolidated into Greenhouse without touching historical production data",()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  const config=readFileSync(new URL('../site/config.js',import.meta.url),'utf8');
  assert.doesNotMatch(html,/data-view="weed"/);
  assert.match(html,/data-view="greenhouse"/);
  assert.match(app,/if\(view==='weed'\)view='greenhouse'/);
  assert.match(app,/function greenhouseGrowDraft/);
  assert.match(app,/data-gh-grow-joint/);
  assert.match(app,/gh-grow-water/);
  assert.match(app,/gh-grow-nutrition/);
  assert.match(app,/gh-grow-paper/);
  assert.match(app,/data-gh-stock="product:weed"/);
  assert.match(config,/recipes:\s*\{/); // Preserve historic Weed configuration and API compatibility.
  assert.match(html,/greenhouse\.css\?v=greenhouse-grow-v2-20261215/);
});

test("Glitch Logistics lazily creates shared job table without a D1 migration",async()=>{
  db.exec('DROP TABLE IF EXISTS mo_logistics_jobs');
  const before=await s(),posts=posted.length;
  const result=await call('/api/v2/logistics');
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.deepEqual(result.body.jobs,[]);
  assert.equal(result.body.feature,'glitches-logistics');
  assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mo_logistics_jobs'").get());
  assert.equal(posted.length,posts,'Job list does not produce Discord financial receipts');
  assert.equal((await s()).bank.balanceCents,before.bank.balanceCents);
});
test("Glitch creates clickable job dossier with places, tools, storage backpack quantities and author",async()=>{
  const before=await s(),posts=posted.length;
  const id='MO-20261215-GLITAA';
  const payload={id,revision:0,actor:'Glitch RP',title:'Operation Nightfall',
    objective:'Fictional RP mission briefing for the crew.',
    places:['RP Warehouse District','Grand Arcade','Old Clock Tower'],
    tools:['Radio','Access Card','Repair Kit'],
    backpacks:[{name:'Blue Equipment Pack',quantity:2,storage:'Locker A3'},
      {name:'Supply Satchel',quantity:1,storage:'Upper storage shelf'}],
    crew:'Glitch / Megan / Ana',notes:'Bring the listed bags and review the dossier.',
    status:'planning'};
  const saved=await call('/api/v2/logistics-save',payload);
  assert.equal(saved.status,200,JSON.stringify(saved.body));
  assert.equal(saved.body.saved,true);
  assert.equal(saved.body.job.title,'Operation Nightfall');
  assert.equal(saved.body.job.revision,1);
  assert.equal(saved.body.job.createdBy,'Glitch RP');
  assert.deepEqual(saved.body.job.places,payload.places);
  assert.deepEqual(saved.body.job.tools,payload.tools);
  assert.deepEqual(saved.body.job.backpacks,payload.backpacks);
  assert.equal(saved.body.noBankChange,true);
  assert.equal(saved.body.noStockChange,true);
  const list=await call('/api/v2/logistics');
  assert.equal(list.status,200,JSON.stringify(list.body));
  assert.equal(list.body.jobs.find(x=>x.id===id).backpacks[0].storage,'Locker A3');
  assert.equal(posted.length,posts+1);assert.ok(posted.slice(posts).every(m=>m.embeds[0].color===0x02e1e6));
  const after=await s();
  assert.deepEqual(after.stock,before.stock);
  assert.deepEqual(after.bank,before.bank);
});
test("Glitch updates job dossiers safely and rejects stale simultaneous edits",async()=>{
  const id='MO-20261215-GLITAA';
  const current=(await call('/api/v2/logistics')).body.jobs.find(x=>x.id===id);
  assert.equal(current.revision,1);
  let r=await call('/api/v2/logistics-save',{
    id,revision:current.revision,actor:'Glitch RP',title:current.title,
    objective:current.objective,places:current.places,tools:[...current.tools,'Flashlight'],
    backpacks:[{name:'Blue Equipment Pack',quantity:3,storage:'Locker A3'}],
    crew:current.crew,notes:'Updated kit list',status:'ready'
  });
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.job.revision,2);
  assert.equal(r.body.job.status,'ready');
  assert.equal(r.body.job.backpacks[0].quantity,3);
  const stale=await call('/api/v2/logistics-save',{
    id,revision:1,actor:'Another RP',title:'Stale copy',objective:'old',
    places:[],tools:[],backpacks:[],crew:'',notes:'',status:'planning'
  });
  assert.equal(stale.status,409,JSON.stringify(stale.body));
  const list=await call('/api/v2/logistics');
  const job=list.body.jobs.find(x=>x.id===id);
  assert.equal(job.revision,2);
  assert.equal(job.title,'Operation Nightfall');
  assert.equal(job.tools.at(-1),'Flashlight');
  assert.equal(job.updatedBy,'Glitch RP');
});
test("Glitch job deletes require current revision and do not touch bank or stock",async()=>{
  const before=await s();
  const stale=await call('/api/v2/logistics-delete',{
    id:'MO-20261215-GLITAA',revision:1,actor:'Glitch RP'
  });
  assert.equal(stale.status,409,JSON.stringify(stale.body));
  const deleted=await call('/api/v2/logistics-delete',{
    id:'MO-20261215-GLITAA',revision:2,actor:'Glitch RP'
  });
  assert.equal(deleted.status,200,JSON.stringify(deleted.body));
  assert.equal(deleted.body.deleted,true);
  const list=(await call('/api/v2/logistics')).body;
  assert.equal(list.jobs.some(x=>x.id==='MO-20261215-GLITAA'),false);
  const repeat=await call('/api/v2/logistics-delete',{
    id:'MO-20261215-GLITAA',revision:2,actor:'Glitch RP'
  });
  assert.equal(repeat.status,409);
  const after=await s();
  assert.deepEqual(after.stock,before.stock);
  assert.deepEqual(after.bank,before.bank);
});
test("Glitch Logistics validates job names, tools, backpacks, statuses and duplicates",async()=>{
  const base={id:'MO-20261215-GLITAB',revision:0,actor:'Glitch RP',title:'Equipment audit',
    objective:'RP preparation',places:['RP Hangar'],tools:['Radio'],backpacks:[],
    crew:'Glitch',notes:'',status:'planning'};
  const invalid=[
    {...base,title:''},
    {...base,status:'unlisted'},
    {...base,places:['Same place','same place']},
    {...base,places:'not a list'},
    {...base,tools:['Radio','radio']},
    {...base,backpacks:[{name:'Missing count',quantity:0,storage:'Locker'}]},
    {...base,backpacks:[{name:'Kit',quantity:1.5,storage:''}]},
    {...base,backpacks:[{name:'Kit',quantity:1,storage:'Shelf'},{name:'kit',quantity:2,storage:'Shelf'}]}
  ];
  for(const payload of invalid){
    const r=await call('/api/v2/logistics-save',payload);
    assert.equal(r.status,422,JSON.stringify({payload,body:r.body}));
  }
  assert.equal((await call('/api/v2/logistics')).body.jobs.some(x=>x.id===base.id),false);
});
test("Glitch Logistics frontend includes responsive job board, accessible glitch sound and job editing",()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  const css=readFileSync(new URL('../site/logistics.css',import.meta.url),'utf8');
  assert.match(html,/data-view="logistics"/);
  assert.match(html,/logistics\.css\?v=logistics-v1-20261215/);
  assert.match(html,/app\.js\?v=armour-plates-900-v1-20261219/);
  assert.match(app,/function logisticsPage\(/);
  assert.match(app,/function logisticsDossierMarkup/);
  assert.match(app,/function logisticsSaveJob/);
  assert.match(app,/function logisticsDeleteJob/);
  assert.match(app,/function logisticsCopyBackpacks/);
  assert.match(app,/function logisticsPlayGlitchSound/);
  assert.match(app,/window\.AudioContext\|\|window\.webkitAudioContext/);
  assert.match(app,/logisticsSoundEnabled/);
  assert.match(app,/logisticsFetchJobs/);
  assert.match(app,/data-logi-open/);
  assert.match(app,/logi-backpack-rows/);
  assert.match(css,/@keyframes logiPageEnter/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(css,/pointer-events:none/);
});

test("All six Medical Bay items use the current RP prices and the two new stock SKUs",async()=>{
  const config=readFileSync(new URL('../site/config.js',import.meta.url),'utf8');
  const medicalPrices=[
    ['med:bandages','Bandages',10,1],
    ['med:oxy','Oxy',80,2],
    ['med:morphine','Morphine',100,1],
    ['med:xanax','Xanax',60,3],
    ['med:ephedriane','Ephedriane',40,2],
    ['med:promethazine','Promethazine',40,4]
  ];
  for(const [sku,name,unitCost] of medicalPrices){
    assert.match(config,new RegExp('sku:"'+sku+'",name:"'+name+'",cost:'+unitCost+'\\}'));
  }
  const before=await s(),receiptId='MO-20261215-MDPSAA';
  const items=medicalPrices.map(([sku,name,unitCost,quantity])=>ingred(sku,name,quantity,unitCost));
  const expected=69000;
  const paid=await call('/api/v2/supplies',{
    id:receiptId,actor:'Tink RP',department:'medical',payee:'Tink RP',
    vendor:'RP supplier',items,customItems:[],deliveryFee:false,
    paymentStatus:'paid',notes:'Updated six-item medical stock prices'
  });
  assert.equal(paid.status,200,JSON.stringify(paid.body));
  assert.equal(paid.body.bankDeltaCents,-expected);
  assert.equal(paid.body.stockUpdated,true);
  assert.equal(paid.body.discordPosted,true);
  assert.equal(posted.at(-1).embeds[0].color,0xD4AF37);
  const after=await s();
  for(const [sku,_,__,quantity] of medicalPrices){
    assert.equal(after.stock[sku],(before.stock[sku]||0)+quantity,sku);
  }
  assert.equal(after.bank.balanceCents,before.bank.balanceCents-expected);
  assert.equal(after.bank.owedCents,before.bank.owedCents);
  assert.equal(after.paymentLedger.find(e=>e.id===receiptId)?.amountCents,expected);
  const event=after.events.find(e=>e.id===receiptId);
  assert.equal(event.details.department,'medical');
  assert.equal(event.details.items.length,6);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM mo_stock_moves WHERE event_id=?').get(receiptId).n,6);
  assert.match(posted.at(-1).embeds[0].description,/Ephedriane/);
  assert.match(posted.at(-1).embeds[0].description,/Promethazine/);
});
test("New Medical Bay items support unpaid receipts, real stock use and whole-item controls",async()=>{
  const before=await s();
  const id='MO-20261215-MDPSAB';
  let result=await call('/api/v2/supplies',{
    id,actor:'Tink RP',department:'medical',payee:'Tink RP',
    items:[ingred('med:promethazine','Promethazine',2,40)],
    customItems:[],deliveryFee:false,paymentStatus:'pending',
    notes:'Promethazine replenishment awaiting payment'
  });
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.equal(posted.at(-1).embeds[0].color,0xE24A4A);
  let after=await s();
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  assert.equal(after.bank.owedCents,before.bank.owedCents+8000);
  assert.equal(after.stock['med:promethazine'],(before.stock['med:promethazine']||0)+2);
  const useId='MO-20261215-MDPSAC';
  result=await call('/api/v2/stock',{
    id:useId,actor:'Tink RP',action:'medical_use',sku:'med:ephedriane',delta:-1,
    reason:'Roleplay medical supplies used',notes:'Medical Bay deduction'
  });
  assert.equal(result.status,200,JSON.stringify(result.body));
  after=await s();
  assert.equal(after.stock['med:ephedriane'],before.stock['med:ephedriane']-1);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  const invalid=await call('/api/v2/stock',{
    id:'MO-20261215-MDPSAD',actor:'Tink RP',action:'medical_use',
    sku:'med:promethazine',delta:-0.5,reason:'Fractional item not allowed',notes:''
  });
  assert.equal(invalid.status,422,JSON.stringify(invalid.body));
});

test("Tiff's Alchemist Chamber replaces the Molly navigation but preserves RP production accounting",()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const index=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  assert.match(index,/data-view="molly"/);
  assert.match(index,/Tiff’s Alchemist Chamber/);
  assert.match(index,/alchemist-chamber\.css\?v=alchemist-v1-20261215/);
  assert.match(index,/app\.js\?v=armour-plates-900-v1-20261219/);
  assert.match(app,/molly:"Tiff's Alchemist Chamber"/);
  assert.match(app,/function alchemistHeroMarkup\(\)/);
  assert.match(app,/function production\(product,enteringAlchemy=false\)/);
  assert.match(app,/const isAlchemy=product==='molly'/);
  assert.match(app,/production\(view,enteringAlchemy\)/);
  assert.match(app,/if\(isAlchemy\)alchemistBindScene\(\)/);
  assert.match(app,/function draftProduction\(product\)/);
  assert.match(app,/function prodPreview\(\)/);
  assert.match(app,/async function submitProduction\(product\)/);
  assert.match(app,/await send\('production'/);
  assert.match(app,/function recipesInputRows\(product,batches\)/);
});
test("Alchemist boiling entrance lasts at least eight seconds with optional original sound and reduced-motion support",()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('../site/alchemist-chamber.css',import.meta.url),'utf8');
  assert.match(app,/function alchemistPlaySound\(\)/);
  assert.match(app,/function alchemistStopSound\(\)/);
  assert.match(app,/function alchemistToggleSound\(\)/);
  assert.match(app,/function alchemistReplayBoil\(\)/);
  assert.match(app,/localStorage\.getItem\('midnight-order-alchemist-sfx'\)/);
  assert.match(app,/window\.AudioContext\|\|window\.webkitAudioContext/);
  assert.match(app,/prefers-reduced-motion: reduce/);
  assert.match(app,/createOscillator\(\)/);
  assert.match(app,/function alchemistBindScene\(\)/);
  assert.match(css,/\.alch-entering \.alch-intro/);
  assert.match(css,/animation:alchIntro 8\.2s/);
  assert.match(css,/@keyframes alchBubble/);
  assert.match(css,/@keyframes alchSteam/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(css,/pointer-events:none/);
});

test("Megan Dexter's complete RP dossier is separated into biography and pre-family history",()=>{
  const profileSrc=readFileSync(new URL('../site/megan-dossier.js',import.meta.url),'utf8');
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  const css=readFileSync(new URL('../site/dossier-world.css',import.meta.url),'utf8');
  const world=readFileSync(new URL('../site/dossier-world.js',import.meta.url),'utf8');
  const worker=readFileSync(new URL('../worker/midnight-order-worker.mjs',import.meta.url),'utf8');
  const fixture={};
  new Function('window',profileSrc)(fixture);
  const profile=fixture.MIDNIGHT_MEGAN_DOSSIER;
  assert.equal(profile.name,'Megan');
  assert.equal(profile.fullName,'Megan Dexter');
  assert.equal(profile.alias,'The Glitch');
  assert.equal(profile.role,'Quartermaster');
  assert.equal(profile.rank,'CONSIGLIERE');
  assert.equal(profile.level,3);
  assert.match(profile.description,/Megan is not a woman who needs to announce her authority/);
  assert.match(profile.description,/Quartermaster and Consigliere/);
  assert.match(profile.description,/loyalty is currency\. Respect is earned/);
  assert.match(profile.history,/Ballas/);
  assert.match(profile.history,/The Underground/);
  assert.match(profile.history,/motorcycle clubs/);
  assert.match(profile.history,/The Sanctuary/);
  assert.match(profile.history,/Rank 03 — Consigliere and Quartermaster/);
  assert.match(profile.history,/now, her allegiance has a home\./);
  assert.ok(profile.description.length>900&&profile.description.length<=1600);
  assert.ok(profile.history.length<4000);
  assert.match(profile.photo,/assets\/megan-dexter-portrait-hd\.webp$/);
  assert.match(html,/megan-dossier\.js\?v=hd-portraits-v4-20261215/);
  assert.match(html,/dossier-world\.css\?v=rick-archive-v1-20261218/);
  assert.match(html,/app\.js\?v=armour-plates-900-v1-20261219/);
  assert.match(app,/function dossierPagedText/);
  assert.match(css,/white-space:pre-line/);
  assert.match(app,/maxlength="1600"/);
  assert.match(worker,/mo2Text\(body\.description\?\?'',1600,'Description'\)/);
  assert.match(world,/THE GLITCH’S PLANNING ROOM/);
  const image=readFileSync(new URL('../site/assets/megan-dexter-portrait-hd.webp',import.meta.url));
  assert.ok(image.length>=4000);
  assert.equal(image.subarray(0,4).toString(),'RIFF');
  assert.equal(image.subarray(8,12).toString(),'WEBP');
});

test("Megan's supplied profile is shown until a new D1 dossier is deliberately saved",()=>{
  const profileSrc=readFileSync(new URL('../site/megan-dossier.js',import.meta.url),'utf8');
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const win={};
  new Function('window',profileSrc)(win);
  const start=app.indexOf('function dossierMembers(){');
  const end=app.indexOf('function dossierEnsureAudio(){',start);
  assert.ok(start>0&&end>start);
  const membersFn=new Function('dossierCache','DOSSIER_ORDER','DOSSIER_ROSTER','DOSSIER_ROLES','DOSSIER_DEFAULT_PORTRAITS','window',
    app.slice(start,end)+'\nreturn dossierMembers();');
  const roster=[
    {id:'megan',name:'Megan',role:'Quartermaster',rank:'CONSIGLIERE',level:3},
    {id:'ana',name:'Ana',role:'Outrider',rank:'FAMILY',level:0}
  ];
  const officialPhotos={megan:win.MIDNIGHT_MEGAN_DOSSIER.photo,ana:'https://example.com/ana-portrait-hd.webp'};
  const args=(cache)=>membersFn(cache,['megan','ana'],roster,
    {megan:'Quartermaster',ana:'Outrider'},officialPhotos,win);
  const noSaved=args(null);
  assert.equal(noSaved[0].description,win.MIDNIGHT_MEGAN_DOSSIER.description);
  assert.equal(noSaved[0].history,win.MIDNIGHT_MEGAN_DOSSIER.history);
  assert.equal(noSaved[0].photo,win.MIDNIGHT_MEGAN_DOSSIER.photo);
  assert.equal(noSaved[0].name,'Megan','Ledger identity stays Megan');
  assert.equal(noSaved[1].description,undefined,'Other dossiers do not change');
  const oldRecord=args({profiles:[{id:'megan',description:'Old short notes',
    history:'Old history',photo:'',updatedAt:'2026-12-14T12:00:00Z'}]});
  assert.equal(oldRecord[0].description,win.MIDNIGHT_MEGAN_DOSSIER.description);
  const edited=args({profiles:[{id:'megan',description:'New personal edit',
    history:'Edited background',photo:'',updatedAt:'2026-12-16T12:00:00Z'}]});
  assert.equal(edited[0].description,'New personal edit');
  assert.equal(edited[0].history,'Edited background');
  assert.equal(edited[0].photo,officialPhotos.megan,'Missing saved photos now fall back to the original HD upload');
  const custom=args({profiles:[{id:'megan',description:'New edit',history:'New chapter',
    photo:'https://example.com/custom-portrait.webp',updatedAt:'2026-12-16T12:00:00Z'}]});
  assert.equal(custom[0].photo,'https://example.com/custom-portrait.webp','A real custom photo still wins');
});

test("Tiff's supplied photo is bundled as a real WebP portrait for her Rank 01 dossier",()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  const image=readFileSync(new URL('../site/assets/tiff-portrait-hd.webp',import.meta.url));
  assert.ok(image.length>=3500);
  assert.equal(image.subarray(0,4).toString(),'RIFF');
  assert.equal(image.subarray(8,12).toString(),'WEBP');
  assert.match(app,/tiff:'https:\/\/gnachonbot\.github\.io\/midnight-order\/assets\/tiff-portrait-hd\.webp'/);
  assert.match(html,/app\.js\?v=armour-plates-900-v1-20261219/);
});
test("Tiff's official portrait appears by default but an existing custom D1 picture takes priority",()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const source=app.slice(app.indexOf('function dossierMembers(){'),app.indexOf('function dossierEnsureAudio(){'));
  const defaults={tiff:'https://gnachonbot.github.io/midnight-order/assets/tiff-portrait-hd.webp'};
  const roster=[{id:'tiff',name:'Tiff',role:'Alchemist',rank:'THE DONNA • BOSS',level:1},
    {id:'rick',name:'Rick',role:'Ironkeeper',rank:'UNDERBOSS',level:2}];
  const fn=new Function('dossierCache','DOSSIER_ORDER','DOSSIER_ROSTER','DOSSIER_ROLES','DOSSIER_DEFAULT_PORTRAITS','window',
    source+'\nreturn dossierMembers();');
  const run=cache=>fn(cache,['tiff','rick'],roster,{tiff:'Alchemist',rick:'Ironkeeper'},defaults,{});
  const fallback=run(null);
  assert.equal(fallback[0].photo,defaults.tiff);
  assert.equal(fallback[0].rank,'THE DONNA • BOSS');
  assert.equal(fallback[0].level,1);
  assert.equal(fallback[1].photo,undefined,'Rick does not inherit Tiff portrait');
  const withNotes=run({profiles:[{id:'tiff',description:'Existing story',history:'Old chapter',photo:'',updatedAt:'2026-12-14T12:00:00Z'}]});
  assert.equal(withNotes[0].photo,defaults.tiff);
  assert.equal(withNotes[0].description,'Existing story');
  const custom=run({profiles:[{id:'tiff',description:'Existing story',history:'Old chapter',
    photo:'https://example.com/custom-tiff.webp',updatedAt:'2026-12-16T12:00:00Z'}]});
  assert.equal(custom[0].photo,'https://example.com/custom-tiff.webp');
});


test("Rick's user-supplied WebP portrait is shipped with the site, not just referenced",()=>{
  const bytes=readFileSync(new URL('../site/assets/rick-portrait-hd.webp',import.meta.url));
  assert.ok(bytes.length>9000,'Portrait should be a genuine image, not a tiny placeholder');
  assert.equal(bytes.subarray(0,4).toString(),'RIFF');
  assert.equal(bytes.subarray(8,12).toString(),'WEBP');
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  assert.match(app,/rick:'https:\/\/gnachonbot\.github\.io\/midnight-order\/assets\/rick-portrait-hd\.webp'/);
});

test("Rick's Underboss / Ironkeeper dossier receives his picture without touching anyone else's profile",()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const src=app.slice(app.indexOf('function dossierMembers(){'),app.indexOf('function dossierEnsureAudio(){'));
  const defaults={tiff:'https://example.com/tiff.webp',rick:'https://example.com/rick.webp',ana:'https://example.com/ana.webp'};
  const roster=[{id:'rick',name:'Rick',role:'Ironkeeper',rank:'UNDERBOSS',level:2},
    {id:'ana',name:'Ana',role:'Outrider',rank:'FAMILY',level:0}];
  const get=(cache)=>new Function(
    'dossierCache','DOSSIER_ORDER','DOSSIER_ROSTER','DOSSIER_ROLES','DOSSIER_DEFAULT_PORTRAITS','window',
    src+'\nreturn dossierMembers();'
  )(cache,['rick','ana'],roster,{rick:'Ironkeeper',ana:'Outrider'},defaults,{});
  const first=get(null);
  assert.equal(first[0].photo,defaults.rick);
  assert.equal(first[0].rank,'UNDERBOSS');
  assert.equal(first[0].role,'Ironkeeper');
  assert.equal(first[0].level,2);
  assert.equal(first[1].photo,defaults.ana,'Ana receives her own portrait rather than inheriting Rick’s');
  const updated=get({profiles:[{id:'rick',photo:'https://example.com/custom.webp',description:'Family lore',updatedAt:'2026-12-15T05:00:00Z'}]});
  assert.equal(updated[0].photo,'https://example.com/custom.webp','Existing custom portraits take priority');
  assert.equal(updated[0].description,'Family lore','Existing Rick lore is left unchanged');
});

test("All dossier room portraits have a substantially larger image on desktop and mobile",()=>{
  const css=readFileSync(new URL('../site/dossier-world.css',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  assert.match(css,/Family archive portrait upgrade/);
  assert.match(css,/\.dossier-game-room-stage \.mo-room-portrait\s*\{/);
  assert.match(css,/width:min\(78%,460px\)/);
  assert.match(css,/height:min\(80%,650px\)/);
  assert.match(css,/@media\(max-width:700px\)/);
  assert.match(css,/width:min\(74%,350px\)/);
  assert.match(css,/\.dossier-game-file-body \.dossier-game-room-stage:has\(\.mo-room-portrait\)/);
  assert.match(css,/\.dossier-game-room-stage \.mo-room-portrait img/);
  assert.match(css,/object-position:center 27%/);
  assert.match(html,/dossier-world\.css\?v=rick-archive-v1-20261218/);
  assert.match(html,/app\.js\?v=armour-plates-900-v1-20261219/);
});

test("Six uploaded full-resolution personnel portraits preserve their original image sizes",()=>{
  const originals=[
    {name:'Ana',path:'ana-portrait-hd.webp',width:1254,height:1254,minBytes:200000},
    {name:'Rick',path:'rick-portrait-hd.webp',width:1122,height:1402,minBytes:140000},
    {name:'Tiff',path:'tiff-portrait-hd.webp',width:1121,height:1403,minBytes:125000},
    {name:'Megan',path:'megan-dexter-portrait-hd.webp',width:1254,height:1254,minBytes:280000},
    {name:'Tink',path:'tink-portrait-hd.webp',width:1053,height:1494,minBytes:275000},
    {name:'David',path:'david-portrait-hd.webp',width:1068,height:1473,minBytes:222000}
  ];
  for(const item of originals){
    const image=readFileSync(new URL('../site/assets/'+item.path,import.meta.url));
    assert.equal(image.subarray(0,4).toString(),'RIFF',item.name);
    assert.equal(image.subarray(8,12).toString(),'WEBP',item.name);
    assert.equal(image.subarray(12,16).toString(),'VP8X',item.name);
    assert.equal(image.readUIntLE(24,3)+1,item.width,item.name+' width');
    assert.equal(image.readUIntLE(27,3)+1,item.height,item.name+' height');
    assert.ok(image.length>=item.minBytes,item.name+' should not be recompressed to thumbnail quality');
  }
});
test("Tink, David and updated Ana get their own HD dossier portraits without erasing custom photos",()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  assert.ok(html.includes('app.js?v=armour-plates-900-v1-20261219'));
  const official={
    tink:'https://gnachonbot.github.io/midnight-order/assets/tink-portrait-hd.webp',
    david:'https://gnachonbot.github.io/midnight-order/assets/david-portrait-hd.webp',
    ana:'https://gnachonbot.github.io/midnight-order/assets/ana-portrait-hd.webp?v=20261216'
  };
  for(const [name,url] of Object.entries(official)){
    assert.ok(app.includes(name+":'"+url+"'"),name+' official picture is mapped to its own profile');
  }
  const source=app.slice(app.indexOf('function dossierMembers(){'),app.indexOf('function dossierEnsureAudio(){'));
  const roster=[
    {id:'tink',name:'Tink',role:'Apothecary',rank:'FAMILY',level:0},
    {id:'david',name:'David',role:'Scout',rank:'FAMILY',level:0},
    {id:'ana',name:'Ana',role:'Outrider',rank:'FAMILY',level:0}
  ];
  const run=dossierCache=>new Function(
    'dossierCache','DOSSIER_ORDER','DOSSIER_ROSTER','DOSSIER_ROLES','DOSSIER_DEFAULT_PORTRAITS','window',
    source+'\nreturn dossierMembers();'
  )(dossierCache,['tink','david','ana'],roster,
    {tink:'Apothecary',david:'Scout',ana:'Outrider'},official,{});
  const fallback=run(null);
  assert.deepEqual(fallback.map(person=>person.photo),[official.tink,official.david,official.ana]);
  const existing=run({profiles:[
    {id:'tink',photo:'https://example.com/custom-tink.webp',description:'Existing Tink lore'},
    {id:'david',photo:'https://example.com/custom-david.webp',history:'Existing David lore'},
    {id:'ana',photo:'https://gnachonbot.github.io/midnight-order/assets/ana-portrait-hd.webp',description:'Existing Ana lore'}
  ]});
  assert.equal(existing[0].photo,'https://example.com/custom-tink.webp');
  assert.equal(existing[0].description,'Existing Tink lore');
  assert.equal(existing[1].photo,'https://example.com/custom-david.webp');
  assert.equal(existing[1].history,'Existing David lore');
  assert.equal(existing[2].photo,official.ana,'Previous official Ana image refreshes with a new cache version');
  assert.equal(existing[2].description,'Existing Ana lore');
});

test("Dossier uses HD files for every supplied photo and preserves custom D1 image overrides",()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('../site/dossier-world.css',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  const megan=readFileSync(new URL('../site/megan-dossier.js',import.meta.url),'utf8');
  for(const basename of ['ana-portrait-hd.webp','rick-portrait-hd.webp',
    'tiff-portrait-hd.webp','megan-dexter-portrait-hd.webp']){
    assert.ok(app.includes('/assets/'+basename),'Current dossier defaults reference '+basename);
  }
  assert.match(megan,/megan-dexter-portrait-hd\.webp/);
  assert.match(app,/if\(builtin&&\(!saved\.photo\|\|oldBuiltin\)\)member\.photo=builtin/);
  assert.match(app,/fetchpriority="high"/);
  assert.match(css,/image-rendering:auto/);
  assert.match(css,/filter:none/);
  assert.match(html,/app\.js\?v=armour-plates-900-v1-20261219/);
  assert.match(html,/dossier-world\.css\?v=rick-archive-v1-20261218/);
  assert.match(html,/megan-dossier\.js\?v=hd-portraits-v4-20261215/);
});

test("David's City Intelligence creates shared D1 tables without a database reset",async()=>{
  db.exec("DROP TABLE IF EXISTS mo_david_pins; DROP TABLE IF EXISTS mo_david_people;");
  const before=await s(),discordCount=posted.length;
  const r=await call('/api/v2/david-intel');
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.deepEqual(r.body.pins,[]);
  assert.deepEqual(r.body.people,[]);
  assert.equal(r.body.feature,'david-city-intelligence');
  assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE name='mo_david_pins'").get());
  assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE name='mo_david_people'").get());
  assert.equal(posted.length,discordCount,'Scout map views must not send purchase receipts');
  assert.deepEqual((await s()).bank,before.bank);
});
test("Any crew RP character can add searchable map pins and edit with safe revisions",async()=>{
  const before=await s(),n=posted.length;
  const examples=[
    {id:'MO-20261215-DAVAAA',title:'East LS hand-off',category:'handoff',
      x:4213.45,y:5732.16,district:'East Los Santos',faction:'Example gang',
      details:'Roleplay-only hand-off observation. Reported by Ana.',
      tags:['gang','handoff','evening'],confidence:'reported',actor:'Ana RP',revision:0},
    {id:'MO-20261215-DAVAAB',title:'Rival territory',category:'turf',
      x:2700,y:4020,district:'Blaine County',faction:'RP rival crew',
      details:'Roleplay territory boundaries, unverified.',tags:['territory'],confidence:'confirmed',
      actor:'David RP',revision:0},
    {id:'MO-20261215-DAVAAC',title:'Downtown selling zone',category:'selling',
      x:5300,y:6700,district:'Downtown LS',faction:'',
      details:'Fictional RP selling zone.',tags:['selling'],confidence:'reported',
      actor:'Megan RP',revision:0}
  ];
  for(const pin of examples){
    const r=await call('/api/v2/david-save',{...pin,kind:'pin'});
    assert.equal(r.status,200,JSON.stringify(r.body));
    assert.equal(r.body.saved,true);
    assert.equal(r.body.record.revision,1);
    assert.equal(r.body.record.createdBy,pin.actor);
    assert.equal(r.body.record.x,pin.x);
    assert.equal(r.body.noBankChange,true);
  }
  let state=(await call('/api/v2/david-intel')).body;
  assert.equal(state.pins.length,3);
  assert.deepEqual(state.pins.find(p=>p.category==='handoff').tags,['gang','handoff','evening']);
  const updated=await call('/api/v2/david-save',{
    ...examples[0],kind:'pin',actor:'Rick RP',revision:1,
    title:'East LS hand-off (rechecked)',confidence:'confirmed'
  });
  assert.equal(updated.status,200,JSON.stringify(updated.body));
  assert.equal(updated.body.record.revision,2);
  assert.equal(updated.body.record.updatedBy,'Rick RP');
  const stale=await call('/api/v2/david-save',{
    ...examples[0],kind:'pin',actor:'Ana RP',revision:1,title:'Old edit'
  });
  assert.equal(stale.status,409,JSON.stringify(stale.body));
  state=(await call('/api/v2/david-intel')).body;
  assert.equal(state.pins.find(p=>p.id===examples[0].id).title,'East LS hand-off (rechecked)');
  assert.deepEqual((await s()).bank,before.bank);
  assert.deepEqual((await s()).stock,before.stock);
  assert.equal(posted.length,n+4);assert.ok(posted.slice(n).every(m=>m.embeds[0].color===0x4285ff));
});
test("David's people dossiers link to map intel and retain other characters' edits",async()=>{
  const before=await s();
  const id='MO-20261215-DAVBAA';
  const r=await call('/api/v2/david-save',{
    id,kind:'person',actor:'Frost RP',revision:0,
    title:'RP Contact',alias:'The Driver',faction:'Example faction',
    description:'Fictional character encountered around the city.',
    details:'Last RP conversation notes.',lastSeen:'East Los Santos',
    linkedPins:['MO-20261215-DAVAAA','MO-20261215-DAVAAC'],
    confidence:'reported'
  });
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.record.title,'RP Contact');
  assert.equal(r.body.record.alias,'The Driver');
  assert.equal(r.body.record.createdBy,'Frost RP');
  assert.deepEqual(r.body.record.linkedPins,['MO-20261215-DAVAAA','MO-20261215-DAVAAC']);
  const changed=await call('/api/v2/david-save',{
    id,kind:'person',actor:'Ice RP',revision:1,
    title:'RP Contact',alias:'The Driver',faction:'Example faction',
    description:'Updated fictional contact file.',details:'New RP encounter',
    lastSeen:'Vespucci Beach',linkedPins:['MO-20261215-DAVAAA'],
    confidence:'confirmed'
  });
  assert.equal(changed.status,200,JSON.stringify(changed.body));
  assert.equal(changed.body.record.updatedBy,'Ice RP');
  assert.equal(changed.body.record.revision,2);
  assert.equal(changed.body.record.confidence,'confirmed');
  const list=(await call('/api/v2/david-intel')).body;
  const record=list.people.find(p=>p.id===id);
  assert.deepEqual(record.linkedPins,['MO-20261215-DAVAAA']);
  assert.equal(record.lastSeen,'Vespucci Beach');
  assert.deepEqual((await s()).bank,before.bank);
  assert.deepEqual((await s()).stock,before.stock);
});
test("David's intelligence refuses invalid map positions, duplicate tags and unrecognised references",async()=>{
  const base={id:'MO-20261215-DAVCAA',actor:'David RP',kind:'pin',revision:0,
    title:'Example RP location',category:'turf',x:4096,y:4096,district:'Los Santos',
    faction:'',details:'',tags:[],confidence:'reported'};
  for(const changed of [
    {x:-1},{y:8193},{x:'42'},{category:'real_world'},
    {confidence:'bogus'},{title:''},{tags:['one','ONE']},
    {tags:'string instead of array'},{revision:-1},
    {title:'X'.repeat(101)}
  ]){
    const r=await call('/api/v2/david-save',{...base,...changed});
    assert.equal(r.status,422,JSON.stringify({changed,body:r.body}));
  }
  const person={id:'MO-20261215-DAVCAB',actor:'Ana RP',kind:'person',revision:0,
    title:'Fictional person',alias:'',faction:'',description:'',details:'',lastSeen:'',
    confidence:'reported',linkedPins:['not-a-valid-id']};
  assert.equal((await call('/api/v2/david-save',person)).status,422);
  const board=(await call('/api/v2/david-intel')).body;
  assert.ok(!board.pins.some(p=>p.id===base.id));
  assert.ok(!board.people.some(p=>p.id===person.id));
});
test("Deleting a map marker or person file checks latest revision and preserves joint bank",async()=>{
  const before=await s();
  const conflict=await call('/api/v2/david-delete',{
    id:'MO-20261215-DAVAAA',kind:'pin',revision:1,actor:'David RP'
  });
  assert.equal(conflict.status,409,JSON.stringify(conflict.body));
  const good=await call('/api/v2/david-delete',{
    id:'MO-20261215-DAVAAA',kind:'pin',revision:2,actor:'David RP'
  });
  assert.equal(good.status,200,JSON.stringify(good.body));
  const people=await call('/api/v2/david-delete',{
    id:'MO-20261215-DAVBAA',kind:'person',revision:2,actor:'Megan RP'
  });
  assert.equal(people.status,200,JSON.stringify(people.body));
  const board=(await call('/api/v2/david-intel')).body;
  assert.equal(board.pins.some(p=>p.id==='MO-20261215-DAVAAA'),false);
  assert.equal(board.people.some(p=>p.id==='MO-20261215-DAVBAA'),false);
  assert.deepEqual((await s()).bank,before.bank);
  assert.deepEqual((await s()).stock,before.stock);
});
test("David's new GTA V command room has a real interactive map, searchable pin types and person files",()=>{
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const index=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  const css=readFileSync(new URL('../site/david-intel.css',import.meta.url),'utf8');
  const js=readFileSync(new URL('../site/david-intel.js',import.meta.url),'utf8');
  assert.match(index,/data-view="david"/);
  assert.match(index,/david-intel\.css\?v=david-directory-v5-20261216/);
  assert.match(index,/david-intel\.js\?v=david-directory-v5-20261216/);
  assert.match(index,/leaflet@1\.9\.4\/dist\/leaflet\.js/);
  assert.match(app,/david:"David's City Intelligence"/);
  assert.match(app,/MIDNIGHT_DAVID_INTEL\?\.mount/);
  assert.match(app,/OPEN THE CITY INTELLIGENCE MAP/);
  assert.match(js,/viruxe\.github\.io\/gtav-map-tiles/);
  assert.match(js,/new L\.Transformation\(1\/32,0,1\/32,0\)/);
  assert.match(js,/function diOpenEditor/);
  assert.match(js,/function diReadForm/);
  assert.match(js,/function diUpdateMarkers/);
  assert.match(js,/function diDelete/);
  assert.match(js,/function diFilteredPins/);
  assert.match(js,/function diFilteredPeople/);
  assert.match(js,/MO-|[Mm]ap pixel positions/);
  assert.match(css,/@keyframes diSweep/);
  assert.match(css,/@media\(max-width:900px\)/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.doesNotThrow(()=>new Function(js));
});


test("David's pins save individually selected SVG symbols and hex colours with revision-safe edits",async()=>{
  const initial=await s(),numPosts=posted.length;
  const id='MO-20261215-DAVPIN';
  const data={id,kind:'pin',actor:'Tiff RP',revision:0,title:'Safe house for the crew',
    category:'safehouse',x:4980.45,y:6270.3,district:'Los Santos',faction:'Order',
    details:'Fictional RP house location',tags:['safehouse','home'],
    confidence:'reported',icon:'house',color:'#ff48aa'};
  const save=await call('/api/v2/david-save',data);
  assert.equal(save.status,200,JSON.stringify(save.body));
  assert.equal(save.body.record.icon,'house');
  assert.equal(save.body.record.color,'#ff48aa');
  const reloaded=(await call('/api/v2/david-intel')).body.pins.find(p=>p.id===id);
  assert.equal(reloaded.icon,'house');
  assert.equal(reloaded.color,'#ff48aa');
  const recolour=await call('/api/v2/david-save',{...data,revision:1,actor:'Rick RP',
    icon:'car',color:'#00C3ff'});
  assert.equal(recolour.status,200,JSON.stringify(recolour.body));
  assert.equal(recolour.body.record.color,'#00c3ff');
  assert.equal(recolour.body.record.icon,'car');
  assert.equal(recolour.body.record.revision,2);
  assert.equal(recolour.body.record.updatedBy,'Rick RP');
  assert.equal((await call('/api/v2/david-save',{...data,revision:1})).status,409);
  assert.deepEqual((await s()).bank,initial.bank);
  assert.deepEqual((await s()).stock,initial.stock);
  assert.equal(posted.length,numPosts+2);assert.ok(posted.slice(numPosts).every(m=>m.embeds[0].color===0x4285ff));
});
test("David's marker symbol and colour fields reject unsupported or unsafe values",async()=>{
  const base={id:'MO-20261215-DAVPBA',kind:'pin',actor:'Ana RP',revision:0,
    title:'RP marker',category:'other',x:1500,y:3000,district:'',faction:'',
    details:'',tags:[],confidence:'reported',icon:'pin',color:'#abcdef'};
  for(const invalid of [{icon:'custom<script>'},{icon:'dragon'},{color:'red'},
    {color:'#123'},{color:'#ff0000;background:url(x)'},{color:1234}]){
    const response=await call('/api/v2/david-save',{...base,...invalid});
    assert.equal(response.status,422,JSON.stringify({invalid,body:response.body}));
  }
  const oldClient=await call('/api/v2/david-save',{...base,id:'MO-20261215-DAVPBB',icon:undefined,color:undefined});
  assert.equal(oldClient.status,200,JSON.stringify(oldClient.body));
  assert.equal(oldClient.body.record.icon,'pin');
  assert.equal(oldClient.body.record.color,'#4c9cad');
  const columns=db.prepare('PRAGMA table_info(mo_david_pins)').all();
  assert.ok(columns.some(c=>c.name==='marker_icon'));
  assert.ok(columns.some(c=>c.name==='marker_color'));
});
test("David's map supports independent visible layers, reusable house pin styles, and closer zoom",()=>{
  const js=readFileSync(new URL('../site/david-intel.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('../site/david-intel.css',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  assert.match(js,/const ICONS=/);
  for(const id of ['pin','house','car','shop','cash','package','handshake',
    'shield','flag','warehouse','star','skull','radio','eye']){
    assert.match(js,new RegExp('"id":"'+id+'"'));
  }
  assert.match(js,/diSvg\(/);
  assert.match(js,/name="di-icon"/);
  assert.match(js,/type="color" value=/);
  assert.match(js,/diMarkerMarkup/);
  assert.match(js,/data-di-swatch/);
  assert.match(js,/data-di-layer-action="all"/);
  assert.match(js,/data-di-layer-action="none"/);
  assert.match(js,/data-di-layer="/);
  assert.match(js,/midnight-order-david-visible-layers/);
  assert.match(js,/visibleCategories\.has\(pin\.category\)/);
  assert.match(js,/const MAX_PIN_ZOOM=6/);
  assert.match(js,/maxZoom:MAX_PIN_ZOOM/);
  assert.match(js,/maxNativeZoom:5/);
  assert.match(js,/\.flyTo\(\[item\.y,item\.x\],targetZoom/);
  assert.match(js,/diOpen\("pin",pin\.id,true\)/);
  assert.match(css,/\.di-layer-item:has\(input:not\(:checked\)\)/);
  assert.match(css,/\.di-marker-editor/);
  assert.match(css,/\.di-icon-picker/);
  assert.match(css,/\.di-colour-swatch/);
  assert.match(css,/\.di-map-wrap \.di-map-pin/);
  assert.match(css,/@media\(max-width:590px\)/);
  assert.match(html,/david-intel\.css\?v=david-directory-v5-20261216/);
  assert.match(html,/david-intel\.js\?v=david-directory-v5-20261216/);
  assert.doesNotThrow(()=>new Function(js));
});
test("Existing David map pins acquire safe marker columns without deleting historical D1 data",async()=>{
  // Recreate the old layout exactly as it exists on deployed Cloudflare Workers.
  db.exec("DROP TABLE IF EXISTS mo_david_pins");
  db.exec("CREATE TABLE mo_david_pins ("+
    "id TEXT PRIMARY KEY,title TEXT NOT NULL,category TEXT NOT NULL,"+
    "pos_x REAL NOT NULL,pos_y REAL NOT NULL,district TEXT NOT NULL DEFAULT '',"+
    "faction TEXT NOT NULL DEFAULT '',details TEXT NOT NULL DEFAULT '',"+
    "tags_json TEXT NOT NULL DEFAULT '[]',confidence TEXT NOT NULL DEFAULT 'reported',"+
    "created_by TEXT NOT NULL,updated_by TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,"+
    "created_at TEXT NOT NULL,updated_at TEXT NOT NULL)");
  db.prepare("INSERT INTO mo_david_pins ("+
    "id,title,category,pos_x,pos_y,district,faction,details,tags_json,confidence,"+
    "created_by,updated_by,revision,created_at,updated_at"+
    ") VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
   .run('MO-20261215-DAVOLD','Old Los Santos hideout','safehouse',1234,3456,
    'Vespucci','Old gang','An existing RP report','["history"]','confirmed',
    'David RP','Ana RP',3,'2026-12-13T09:00:00Z','2026-12-14T10:00:00Z');
  const result=await call('/api/v2/david-intel');
  assert.equal(result.status,200,JSON.stringify(result.body));
  const pin=result.body.pins.find(p=>p.id==='MO-20261215-DAVOLD');
  assert.ok(pin,'The existing pin should not have been erased by the migration');
  assert.equal(pin.title,'Old Los Santos hideout');
  assert.equal(pin.revision,3);
  assert.equal(pin.confidence,'confirmed');
  assert.deepEqual(pin.tags,['history']);
  assert.equal(pin.icon,'pin');
  assert.equal(pin.color,'#4c9cad');
  const columns=db.prepare('PRAGMA table_info(mo_david_pins)').all();
  assert.ok(columns.some(c=>c.name==='marker_icon'));
  assert.ok(columns.some(c=>c.name==='marker_color'));
});

test("Ana Dexter's Knightmare file preserves every chapter and fits the dossier editor",()=>{
  const anaSrc=readFileSync(new URL('../site/ana-dossier.js',import.meta.url),'utf8');
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
  const w={};
  new Function('window',anaSrc)(w);
  const ana=w.MIDNIGHT_ANA_DOSSIER;
  assert.equal(ana.id,'ana');
  assert.equal(ana.name,'Ana');
  assert.equal(ana.fullName,'Ana Dexter');
  assert.equal(ana.alias,'The Knightmare');
  assert.equal(ana.role,'Outrider');
  assert.equal(ana.rank,'FAMILY');
  assert.equal(ana.level,0);
  assert.match(ana.photo,/ana-portrait-hd\.webp\?v=20261216$/);
  assert.match(ana.description,/not a woman who was built for sitting still/);
  assert.match(ana.description,/wife, Megan/);
  assert.match(ana.description,/professionally unprofessional/);
  assert.match(ana.description,/Her patience is limited\. Her loyalty is not/);
  assert.match(ana.history,/Born Ana Steele/);
  for(const name of ['Jamie','Ammu-Nation',"Benny's",'Megan Dexter','Angels of Death','Ursa Major','Iron Saints MC','The Sanctuary']){
    assert.ok(ana.history.includes(name),'Preserve lore chapter '+name);
  }
  assert.match(ana.history,/The rest is just horsepower and history\.$/);
  assert.ok(ana.description.includes('\n\n')&&ana.history.includes('\n\n'),'Keep paragraphs for dossier paging');
  assert.ok(ana.description.length<=1600&&ana.history.length<=4000,'Respect existing Cloudflare save limits');
  assert.ok(html.includes('ana-dossier.js?v=ana-story-v1-20261216'));
  assert.ok(html.includes('app.js?v=armour-plates-900-v1-20261219'));
  assert.match(app,/function dossierPagedText/);
});
test("Ana's official story supersedes older D1 drafts, not newer edits or personal portrait uploads",()=>{
  const anaSrc=readFileSync(new URL('../site/ana-dossier.js',import.meta.url),'utf8');
  const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
  const w={};
  new Function('window',anaSrc)(w);
  const official=w.MIDNIGHT_ANA_DOSSIER;
  const start=app.indexOf('function dossierMembers(){');
  const end=app.indexOf('function dossierEnsureAudio(){',start);
  assert.ok(start>0&&end>start);
  const membersFn=new Function('dossierCache','DOSSIER_ORDER','DOSSIER_ROSTER','DOSSIER_ROLES','DOSSIER_DEFAULT_PORTRAITS','window',
    app.slice(start,end)+'\nreturn dossierMembers();');
  const roster=[{id:'ana',name:'Ana',role:'Outrider',rank:'FAMILY',level:0}];
  const photos={ana:official.photo};
  const run=cache=>membersFn(cache,['ana'],roster,{ana:'Outrider'},photos,w)[0];
  const fresh=run(null);
  assert.equal(fresh.description,official.description);
  assert.equal(fresh.history,official.history);
  assert.equal(fresh.photo,official.photo);
  assert.equal(fresh.fullName,'Ana Dexter');
  assert.equal(fresh.alias,'The Knightmare');
  const oldDraft=run({profiles:[{id:'ana',description:'Old draft',history:'Older text',
    photo:'https://example.com/ana-custom.webp',updatedAt:'2026-12-14T10:00:00Z'}]});
  assert.equal(oldDraft.description,official.description);
  assert.equal(oldDraft.history,official.history);
  assert.equal(oldDraft.photo,'https://example.com/ana-custom.webp');
  const newer=run({profiles:[{id:'ana',description:'New personal edit',history:'New history',
    photo:'https://example.com/another.webp',updatedAt:'2026-12-17T10:00:00Z'}]});
  assert.equal(newer.description,'New personal edit');
  assert.equal(newer.history,'New history');
  assert.equal(newer.photo,'https://example.com/another.webp');
});

test("David's custom map categories and information sources persist with no bank movement",async()=>{
  const before=await s(),discordBefore=posted.length;
  const category=await call('/api/v2/david-category-save',{
    kind:'pin',name:'Rival Hideouts',actor:'David RP'
  });
  assert.equal(category.status,200,JSON.stringify(category.body));
  assert.equal(category.body.category.id,'pin-rival-hideouts');
  const id='MO-20261216-PINAAA';
  const r=await call('/api/v2/david-save',{
    id,kind:'pin',title:'East LS mechanic yard',category:'pin-rival-hideouts',
    x:4300,y:5900,district:'Los Santos',faction:'RP contacts',
    sourceInfo:'Ana observed the vehicle handover during a roleplay encounter.',
    details:'Fictional scout report.',tags:['cars'],confidence:'reported',
    actor:'David RP',revision:0,icon:'car',color:'#112233'
  });
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.record.sourceInfo,'Ana observed the vehicle handover during a roleplay encounter.');
  const intel=(await call('/api/v2/david-intel')).body;
  assert.equal(intel.pins.find(p=>p.id===id).category,'pin-rival-hideouts');
  assert.equal(intel.pins.find(p=>p.id===id).sourceInfo,r.body.record.sourceInfo);
  assert.ok(intel.categories.some(c=>c.id==='pin-rival-hideouts'&&c.kind==='pin'));
  assert.deepEqual((await s()).bank,before.bank);
  assert.deepEqual((await s()).stock,before.stock);
  assert.equal(posted.length,discordBefore+2);assert.ok(posted.slice(discordBefore).every(m=>m.embeds[0].color===0x4285ff));
});
test("David has interconnected person, gang and group dossiers with multiple categories and pictures",async()=>{
  const before=await s();
  const known=await call('/api/v2/david-category-save',{kind:'file',name:'Reliable Contacts',actor:'Tiff RP'});
  const danger=await call('/api/v2/david-category-save',{kind:'file',name:'High Risk',actor:'David RP'});
  assert.equal(known.status,200);assert.equal(danger.status,200);
  const id='MO-20261216-PERAAA',gangId='MO-20261216-GANGAA';
  const person=await call('/api/v2/david-save',{
    id,kind:'person',entityType:'person',title:'The Driver',alias:'Night Shift',
    faction:'Independent',description:'RP scout contact.',details:'Known from in-game convoy.',
    lastSeen:'Vespucci',categories:[known.body.category.id,danger.body.category.id],
    linkedPins:['MO-20261216-PINAAA'],linkedRecords:[],
    photos:['https://example.com/driver-one.webp','https://example.com/driver-two.webp'],
    references:['https://example.com/roleplay-scout-report'],
    confidence:'reported',actor:'David RP',revision:0
  });
  assert.equal(person.status,200,JSON.stringify(person.body));
  const gang=await call('/api/v2/david-save',{
    id:gangId,kind:'person',entityType:'gang',title:'Example Gang',
    alias:'',faction:'Fictional district',description:'Gang dossier.',details:'Unverified RP notes.',
    lastSeen:'Los Santos',categories:[danger.body.category.id],
    linkedPins:['MO-20261216-PINAAA'],linkedRecords:[id],
    photos:['https://example.com/crew-photo.webp'],
    references:['https://example.com/another-report'],
    confidence:'reported',actor:'Ana RP',revision:0
  });
  assert.equal(gang.status,200,JSON.stringify(gang.body));
  const list=(await call('/api/v2/david-intel')).body;
  const stored=list.people.find(p=>p.id===id),storedGang=list.people.find(p=>p.id===gangId);
  assert.deepEqual(stored.categories,[known.body.category.id,danger.body.category.id]);
  assert.deepEqual(stored.photos,['https://example.com/driver-one.webp','https://example.com/driver-two.webp']);
  assert.deepEqual(stored.references,['https://example.com/roleplay-scout-report']);
  assert.equal(stored.entityType,'person');
  assert.equal(storedGang.entityType,'gang');
  assert.deepEqual(storedGang.linkedRecords,[id]);
  const update=await call('/api/v2/david-save',{
    id:gangId,kind:'person',entityType:'group',title:'Example Organisation',
    alias:'',faction:'Fictional district',description:'Updated group details.',details:'Rechecked.',
    lastSeen:'Los Santos',categories:[known.body.category.id,danger.body.category.id],
    linkedPins:[],linkedRecords:[id],photos:storedGang.photos,references:storedGang.references,
    confidence:'confirmed',actor:'Megan RP',revision:1
  });
  assert.equal(update.status,200,JSON.stringify(update.body));
  assert.equal(update.body.record.entityType,'group');
  assert.deepEqual(update.body.record.categories,[known.body.category.id,danger.body.category.id]);
  assert.equal(update.body.record.revision,2);
  assert.deepEqual((await s()).bank,before.bank);
  assert.deepEqual((await s()).stock,before.stock);
});
test("David refuses unsafe images, links, invalid category IDs and self-linked dossiers",async()=>{
  const pin={kind:'pin',title:'Test place',category:'unknown-custom',x:4200,y:4200,
    details:'',sourceInfo:'',district:'',faction:'',tags:[],confidence:'reported',
    actor:'David RP',revision:0,id:'MO-20261216-CATBAD'};
  assert.equal((await call('/api/v2/david-save',pin)).status,422);
  const base={id:'MO-20261216-PERBAD',kind:'person',actor:'David RP',revision:0,
    title:'Test file',entityType:'person',alias:'',faction:'',description:'',details:'',lastSeen:'',
    categories:[],linkedPins:[],linkedRecords:[],photos:[],references:[],confidence:'reported'};
  for(const changed of [
    {entityType:'unverified'}, {categories:['file-does-not-exist']},
    {photos:['javascript:alert(1)']},{photos:['http://example.com/pic.webp']},
    {references:['javascript:alert(1)']},{linkedRecords:[base.id]},
    {photos:Array.from({length:5},(_,i)=>'https://example.com/'+i+'.webp')}
  ]){
    const response=await call('/api/v2/david-save',{...base,...changed});
    assert.equal(response.status,422,JSON.stringify({changed,body:response.body}));
  }
});
test("David's command screen exposes above-map pin actions and complete no-page-scroll dossier workspace",()=>{
  const js=readFileSync(new URL('../site/david-intel.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('../site/david-intel.css',import.meta.url),'utf8');
  const worker=readFileSync(new URL('../worker/midnight-order-worker.mjs',import.meta.url),'utf8');
  for(const text of ['id="di-drop-pin"','id="di-new-pin"','id="di-add-pin-category"',
    'area("di-source-info"','id="di-type-filter"','id="di-file-filter"',
    'id="di-add-person"','id="di-editor-add-file-category"','data-di-record-link',
    'data-di-file-category','data-di-photo-keep','id="di-photo-upload"',
    'area("di-reference-urls"','data-di-related','di-dossier-gallery']){
    assert.ok(js.includes(text),'Missing David intel UI: '+text);
  }
  assert.match(css,/height:calc\(100dvh - 86px\)/);
  assert.match(css,/body:has\(#david-intel-root\)\{overflow-y:auto\}/);
  assert.match(css,/\.di-directory-mode \.di-map-panel\{display:none\}/);
  assert.match(css,/\.di-editor-modal:not\(\[hidden\]\)/);
  assert.match(worker,/CREATE TABLE IF NOT EXISTS mo_david_categories/);
  assert.match(worker,/source_info/);
  assert.match(worker,/linked_records_json/);
  assert.doesNotThrow(()=>new Function(js));
});

test("David's dossier photos enlarge without leaving the fixed command screen and links work both ways",()=>{
  const js=readFileSync(new URL('../site/david-intel.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('../site/david-intel.css',import.meta.url),'utf8');
  assert.ok(js.includes('id="di-image-lightbox"'));
  assert.ok(js.includes('data-di-photo-preview'));
  assert.ok(js.includes('data-di-lightbox-close'));
  assert.ok(js.includes('pinConnections'));
  assert.ok(js.includes('linkedRecords'));
  assert.ok(js.includes('backlinks'));
  assert.match(css,/\.di-image-lightbox:not\(\[hidden\]\)/);
  assert.match(css,/\.di-photo-preview/);
  assert.doesNotThrow(()=>new Function(js));
});

test("Megan heist plans support any named crew up to the server limit and exact 100% cuts",async()=>{
 const before=await s(),postedBefore=posted.length;
 const id='MO-20261217-HSTAAA';
 const data={id,heistType:'cayo_perico',title:'The Cayo Perico Heist',
   actor:'Megan RP',revision:0,status:'planning',notes:'RP planning notes',
   familyCashPercent:0,familyDeliriumPercent:0,
   participants:[{name:'Megan',percent:34},{name:'Ana',percent:33},{name:'David',percent:33}],
   income:0};
 const draft=await call('/api/v2/megan-heist-save',data);
 assert.equal(draft.status,200,JSON.stringify(draft.body));
 assert.equal(draft.body.record.revision,1);
 assert.equal(draft.body.record.status,'planning');
 assert.deepEqual(draft.body.record.payouts,[]);
 const list=await call('/api/v2/megan-heists');
 assert.equal(list.status,200,JSON.stringify(list.body));
 assert.equal(list.body.heists.find(x=>x.id===id).participants.length,3);
 const revised=await call('/api/v2/megan-heist-save',{
   ...data,revision:1,actor:'Tiff RP',notes:'Approach agreed'});
 assert.equal(revised.status,200,JSON.stringify(revised.body));
 assert.equal(revised.body.record.revision,2);
 assert.equal(revised.body.record.updatedBy,'Tiff RP');
 const complete=await call('/api/v2/megan-heist-save',{
   ...data,revision:2,actor:'Megan RP',status:'completed',income:101.03});
 assert.equal(complete.status,200,JSON.stringify(complete.body));
 assert.equal(complete.body.record.incomeCents,10103);
 assert.deepEqual(complete.body.record.payouts.map(p=>p.amountCents),[3435,3334,3334]);
 assert.equal(complete.body.record.payouts.reduce((a,p)=>a+p.amountCents,0),10103);
 assert.equal(complete.body.record.revision,3);
 assert.ok(complete.body.record.completedAt);
 assert.equal((await call('/api/v2/megan-heist-save',{
   ...data,revision:3,status:'planning'})).status,409,'Sealed payouts must remain immutable');
 assert.equal((await call('/api/v2/megan-heist-delete',{id,revision:3,actor:'Megan RP'})).status,409);
 assert.deepEqual((await s()).bank,before.bank,'Split calculations never transfer bank funds');
 assert.deepEqual((await s()).stock,before.stock,'Heists never touch inventory');
  assert.equal(posted.length,postedBefore+3);assert.ok(posted.slice(postedBefore).every(m=>m.embeds[0].color===0xf15491));
});
test("Megan heist payout validation rejects overallocated, duplicate or fractional cuts",async()=>{
 const base={id:'MO-20261217-HSTBAD',heistType:'fleeca',title:'Fleeca',
    actor:'Megan RP',revision:0,status:'planning',notes:'',
    familyCashPercent:0,familyDeliriumPercent:0,
    participants:[{name:'Ana',percent:50},{name:'Megan',percent:50}],income:0};
 for(const changed of [
  {participants:[{name:'Ana',percent:49},{name:'Megan',percent:50}]},
  {participants:[{name:'Ana',percent:51},{name:'Megan',percent:50}]},
  {participants:[{name:'Ana',percent:50.5},{name:'Megan',percent:49.5}]},
  {participants:[{name:'Ana',percent:100},{name:'ana',percent:0}]},
  {participants:[{name:'Ana',percent:101}]},
  {participants:[]},
  {heistType:'fake heist'},
  {status:'completed',income:1.234},
  {status:'completed',income:-1}
 ]){
  const response=await call('/api/v2/megan-heist-save',{...base,...changed});
  assert.equal(response.status,422,JSON.stringify({changed,result:response.body}));
 }
 const start=await call('/api/v2/megan-heist-save',{...base,id:'MO-20261217-HSTDEL'});
 assert.equal(start.status,200,JSON.stringify(start.body));
 const gone=await call('/api/v2/megan-heist-delete',{
  id:'MO-20261217-HSTDEL',revision:1,actor:'Megan RP'});
 assert.equal(gone.status,200,JSON.stringify(gone.body));
 assert.equal((await call('/api/v2/megan-heists')).body.heists.some(x=>x.id==='MO-20261217-HSTDEL'),false);
});
test("Ana's Garage saves custom purple drop and jump locations with safe revisions",async()=>{
 const initial=await s(),postedBefore=posted.length;
 const category=await call('/api/v2/ana-garage-category',{name:'Midnight Rally',actor:'Ana RP'});
 assert.equal(category.status,200,JSON.stringify(category.body));
 assert.equal(category.body.category.id,'custom-midnight-rally');
 const id='MO-20261217-GARAAA';
 const base={id,revision:0,actor:'Ana RP',title:'Vespucci mechanic handoff',
   category:'drop',x:4551.25,y:5090.75,expected:'Purple Elegy and parts',
   instructions:'Drop the car beside the RP garage door.',
   approach:'Take the fictional alley from the north.',
   caution:'RP lookout sometimes near the overpass.',
   contact:'Ana',tags:['car','drop','purple'],status:'active'};
 const created=await call('/api/v2/ana-garage-save',base);
 assert.equal(created.status,200,JSON.stringify(created.body));
 assert.equal(created.body.record.revision,1);
 assert.equal(created.body.record.expected,'Purple Elegy and parts');
 const next=await call('/api/v2/ana-garage-save',{
    ...base,revision:1,category:'custom-midnight-rally',actor:'David RP',
    status:'watch',caution:'New RP danger report'});
 assert.equal(next.status,200,JSON.stringify(next.body));
 assert.equal(next.body.record.status,'watch');
 assert.equal(next.body.record.category,'custom-midnight-rally');
 assert.equal(next.body.record.updatedBy,'David RP');
 assert.equal((await call('/api/v2/ana-garage-save',{
    ...base,revision:1,actor:'Ana RP'})).status,409);
 const jump=await call('/api/v2/ana-garage-save',{
    ...base,id:'MO-20261217-GARJMP',revision:0,
    title:'Airport ramp',category:'jump',expected:'Clean landing spot',
    approach:'Jump toward the RP landing zone'});
 assert.equal(jump.status,200,JSON.stringify(jump.body));
 const rats=await call('/api/v2/ana-garage-save',{
    ...base,id:'MO-20261217-GARRAT',revision:0,
    title:'Vespucci lookout',category:'rats',expected:'Nothing stored',
    caution:'Check for watchers'});
 assert.equal(rats.status,200,JSON.stringify(rats.body));
 const listed=(await call('/api/v2/ana-garage')).body;
 assert.ok(listed.categories.some(x=>x.id==='custom-midnight-rally'));
 assert.ok(listed.pins.some(x=>x.id==='MO-20261217-GARRAT'&&x.category==='rats'));
 assert.ok(listed.pins.some(x=>x.id==='MO-20261217-GARJMP'&&x.category==='jump'));
 assert.equal((await call('/api/v2/ana-garage-delete',{
    id:'MO-20261217-GARJMP',revision:1,actor:'Ana RP'})).status,200);
 assert.equal((await call('/api/v2/ana-garage')).body.pins.some(p=>p.id==='MO-20261217-GARJMP'),false);
 assert.deepEqual((await s()).bank,initial.bank);
 assert.deepEqual((await s()).stock,initial.stock);
  assert.equal(posted.length,postedBefore+6);assert.ok(posted.slice(postedBefore).every(m=>m.embeds[0].color===0xb467fa));
});
test("Ana garage map rejects unsafe categories, invalid coordinates, and duplicate tags",async()=>{
 const base={id:'MO-20261217-GARBAD',revision:0,actor:'Ana RP',title:'RP test spot',
   category:'jump',x:4096,y:4096,expected:'',instructions:'',approach:'',
   caution:'',contact:'',tags:[],status:'active'};
 for(const changed of [
  {category:'unknown'}, {category:'custom-not-created'}, {x:-1},{y:8193},
  {x:'4096'}, {tags:['car','CAR']},{tags:'cars'},{status:'invalid'},
  {title:''},{revision:-1},{expected:'x'.repeat(901)}
 ]){
  const response=await call('/api/v2/ana-garage-save',{...base,...changed});
  assert.equal(response.status,422,JSON.stringify({changed,result:response.body}));
 }
});
test("Megan heist and Ana garage frontends are linked from dossiers and work with original RP reference IDs",()=>{
 const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8'),
   html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8'),
   heist=readFileSync(new URL('../site/megan-heists.js',import.meta.url),'utf8'),
   garage=readFileSync(new URL('../site/ana-garage.js',import.meta.url),'utf8'),
   medicalCSS=readFileSync(new URL('../site/medical-bay.css',import.meta.url),'utf8'),
   heistCSS=readFileSync(new URL('../site/megan-heists.css',import.meta.url),'utf8'),
   garageCSS=readFileSync(new URL('../site/ana-garage.css',import.meta.url),'utf8');
 assert.match(html,/data-view="heists"/);
 assert.match(html,/data-view="garage"/);
 assert.match(html,/megan-heists\.js\?v=cash-20261230/);
 assert.match(html,/ana-garage\.js\?v=heist-garage-v3-20261217/);
 assert.match(app,/MIDNIGHT_MEGAN_HEISTS\?\.mount/);
 assert.match(app,/MIDNIGHT_ANA_GARAGE\?\.mount/);
 assert.match(app,/OPEN THE HEIST PLANNING LEDGER/);
 assert.match(app,/ENTER ANA’S GARAGE ATLAS/);
 assert.match(app,/function medicalJointCabinetMarkup/);
 assert.match(app,/data-med-joint-stock/);
 assert.match(app,/data-go="greenhouse"/);
 assert.match(app,/medical-joint-total/);
 assert.match(medicalCSS,/\.medical-joint-cabinet/);
 assert.match(medicalCSS,/\.medical-joint-grid/);
 for(const type of ['fleeca','prison_break','humane_labs','series_a','pacific_standard',
   'doomsday','diamond_casino','cayo_perico','union_depository','custom']){
  assert.ok(heist.includes(type),'Missing heist choice '+type);
 }
 for(const field of ['mh-crew-name','mh-cut-slider','mh-cut-input','mh-live-preview',
   'mh-income','mh-add-person','mh-complete','mh-save-plan']){
  assert.ok(heist.includes(field));
 }
 assert.ok(heist.includes('H.makeRef()'),'Heist must use valid MO reference IDs');
 assert.ok(garage.includes('G.makeRef()'),'Garage must use valid MO reference IDs');
 for(const type of ['drop','pickup','jump','rats','garage','storage','route']){
   assert.ok(garage.includes("id:'"+type+"'"),type);
 }
 assert.match(garage,/new L\.Transformation\(1\/32,0,1\/32,0\)/);
 assert.match(garage,/id="ag-place"/);
 assert.ok(garage.includes("area('ag-expected'"));
 assert.ok(garage.includes("area('ag-caution'"));
 assert.ok(garage.includes('id="ag-back"'), 'Garage file needs a return-to-list button');
 assert.ok(garage.includes('mount:opts=>{leave();Object.assign(G,opts);render();}'),
   'Refreshing the garage must dispose of previous Leaflet map instances');
 assert.match(garageCSS,/\.ag-shell/);
 assert.match(heistCSS,/\.mh-shell/);
 assert.doesNotThrow(()=>new Function(heist));
 assert.doesNotThrow(()=>new Function(garage));
 assert.doesNotThrow(()=>new Function(app));
});

test('IronCloud wallet numbers are shared but revision-checked and never alter USD balances',async()=>{
 const before=await call('/api/v2/state');
 const a=await call('/api/v2/ironcloud-wallet',{member:'Rick',walletNumber:'RP-D3L-IR0N-001',actor:'Rick',revision:0});
 assert.equal(a.status,200,JSON.stringify(a.body));
 const first=a.body.wallet;assert.equal(first.walletNumber,'RP-D3L-IR0N-001');
 const duplicate=await call('/api/v2/ironcloud-wallet',{member:'Rick',walletNumber:'RP-D3L-IR0N-002',actor:'Rick',revision:0});
 assert.equal(duplicate.status,409);
 const updated=await call('/api/v2/ironcloud-wallet',{member:'Rick',walletNumber:'RP-D3L-IR0N-002',actor:'Ana',revision:1});
 assert.equal(updated.status,200);
 assert.equal(updated.body.wallet.revision,2);
 const stale=await call('/api/v2/ironcloud-wallet',{member:'Rick',walletNumber:'RP-D3L-IR0N-003',actor:'David',revision:1});
 assert.equal(stale.status,409);
 assert.equal((await call('/api/v2/ironcloud-wallet',{member:'Rick',walletNumber:'***PRIVATE KEY***',actor:'Rick',revision:2})).status,422);
 const list=await call('/api/v2/ironcloud');
 assert.equal(list.status,200,JSON.stringify(list.body));
 assert.ok(list.body.wallets.some(w=>w.member==='Rick'&&w.walletNumber==='RP-D3L-IR0N-002'));
 assert.deepEqual((await s()).bank,before.body.bank);
});
test('Delirium collection credits the treasury exactly once while keeping 5-hour reminders',async()=>{
 const bank=(await s()).bank,stock=(await s()).stock,prior=(await call('/api/v2/ironcloud')).body.balance;
 const id='MO-20261217-DIRAAA';
 const payload={id,actor:'Rick',notes:'Collected 2400 D in RP',deliriumAmount:2400};
 const first=await call('/api/v2/d-collect',payload);
 assert.equal(first.status,200,JSON.stringify(first.body));
 assert.equal(first.body.deliriumAdded,2400);
 assert.equal((await call('/api/v2/ironcloud')).body.balance,prior+2400);
 const again=await call('/api/v2/d-collect',payload);
 assert.equal(again.status,200);assert.equal(again.body.alreadyProcessed,true);
 assert.equal((await call('/api/v2/ironcloud')).body.balance,prior+2400);
 assert.equal((await call('/api/v2/ironcloud')).body.lastCollection.id,id);
 const last= (await s()).dCollection;
 assert.equal(last.id,id);
 assert.ok(new Date(last.dueAt)-new Date(last.collectedAt)>=5*3600000-3000);
 assert.deepEqual((await s()).bank,bank);
 assert.deepEqual((await s()).stock,stock);
 assert.equal((await call('/api/v2/d-collect',{id:'MO-20261217-DIRBAD',actor:'Rick',notes:'',deliriumAmount:1.5})).status,422);
});
test('Megan heists split Delirium independently from cash and credit IronCloud once on completion',async()=>{
 const starting=(await call('/api/v2/ironcloud')).body.balance;
 const before=await s(),id='MO-20261217-HIRAAA';
 const basic={id,revision:0,actor:'Megan',heistType:'diamond_casino',title:'Diamond Casino test',
  notes:'Two separate currency cuts',status:'planning',income:0,deliriumAmount:0,
  familyCashPercent:20,familyDeliriumPercent:20,
  participants:[{name:'Megan',percent:40,deliriumPercent:25},
   {name:'Ana',percent:40,deliriumPercent:55}]};
 const plan=await call('/api/v2/megan-heist-save',basic);
 assert.equal(plan.status,200,JSON.stringify(plan.body));
 assert.equal((await call('/api/v2/ironcloud')).body.balance,starting);
 const done=await call('/api/v2/megan-heist-save',{...basic,revision:1,status:'completed',income:101,deliriumAmount:1201});
 assert.equal(done.status,200,JSON.stringify(done.body));
 assert.deepEqual(done.body.record.payouts.map(p=>p.amountCents),[4040,4040]);
 assert.equal(done.body.record.familyCashCents,2020);
 assert.equal(done.body.record.familyDeliriumAmount,240);
 assert.deepEqual(done.body.record.deliriumPayouts.map(p=>p.amount),[300,661]);
 assert.equal((await call('/api/v2/ironcloud')).body.balance,starting+240);
 assert.equal((await call('/api/v2/ironcloud')).body.events.filter(e=>e.sourceId==='heist:'+id).length,1);
 const repeat=await call('/api/v2/megan-heist-save',{...basic,revision:2,status:'completed',income:101,deliriumAmount:1201});
 assert.equal(repeat.status,409);
 assert.equal((await call('/api/v2/ironcloud')).body.balance,starting+240);
 assert.deepEqual((await s()).bank,{...before.bank,balanceCents:before.bank.balanceCents+2020,inCents:before.bank.inCents+2020});
 assert.deepEqual((await s()).stock,before.stock);
 const invalid=await call('/api/v2/megan-heist-save',{...basic,id:'MO-20261217-HIRBAD',
  participants:[{name:'Megan',percent:40,deliriumPercent:10},{name:'Ana',percent:40,deliriumPercent:75}]});
 assert.equal(invalid.status,422);
});
test('Coke Run can request 800 D while USD crew pay is still owed; IronCloud pays once',async()=>{
 const initial=(await call('/api/v2/ironcloud')).body.balance,previous=await s();
 const id='MO-20261217-CIRAAA';
 const payload={id,actor:'Ana RP',product:'coke',batches:1,bricksHandedIn:1,
   made:0,ingredients:[],payee:'Ana RP',batchLabel:'Delirium test run',
   notes:'Request 800 Delirium',deliriumRequested:true};
 const first=await call('/api/v2/production',payload);
 assert.equal(first.status,200,JSON.stringify(first.body));
 const intel=(await call('/api/v2/ironcloud')).body;
 const claim=intel.claims.find(x=>x.runId===id);
 assert.ok(claim);assert.equal(claim.amount,800);assert.equal(claim.status,'pending');
 assert.equal(intel.balance,initial,'Request alone cannot spend the currency');
 const repeat=await call('/api/v2/production',payload);
 assert.equal(repeat.status,200);assert.equal(repeat.body.alreadyProcessed,true);
 assert.equal((await call('/api/v2/ironcloud')).body.claims.filter(x=>x.runId===id).length,1);
 const settle=await call('/api/v2/ironcloud-pay',{runId:id,actor:'Rick'});
 assert.equal(settle.status,200,JSON.stringify(settle.body));
 assert.equal(settle.body.balance,initial-800);
 assert.equal((await call('/api/v2/ironcloud-pay',{runId:id,actor:'Rick'})).body.alreadyProcessed,true);
 assert.equal((await call('/api/v2/ironcloud')).body.balance,initial-800);
 assert.equal((await s()).bank.owedCents,previous.bank.owedCents+50000,
  'Old $500 Coke wage must remain pending in the USD ledger');
 assert.equal((await s()).stock['ing:brick'],(previous.stock['ing:brick']||0)+1);
});
test('IronCloud custom checkout prevents negative balances and is idempotent',async()=>{
 const before=(await call('/api/v2/ironcloud')).body.balance,usd=(await s()).bank;
 const id='MO-20261217-IKRAAA';
 const tx=await call('/api/v2/ironcloud-checkout',{id,kind:'checkout',title:'Rick RP laptop kit',
   amount:250,actor:'Rick',person:'Market',notes:'Custom checkout'});
 assert.equal(tx.status,200,JSON.stringify(tx.body));
 assert.equal(tx.body.balance,before-250);
 assert.equal((await call('/api/v2/ironcloud-checkout',{id,kind:'checkout',title:'Rick RP laptop kit',
   amount:250,actor:'Rick',person:'Market',notes:'Custom checkout'})).body.alreadyProcessed,true);
 assert.equal((await call('/api/v2/ironcloud')).body.balance,before-250);
 const insufficient=await call('/api/v2/ironcloud-checkout',{id:'MO-20261217-IKRBAD',
   kind:'checkout',title:'Overspend',amount:1000000,actor:'Rick',person:'RP Market',notes:''});
 assert.equal(insufficient.status,409);
 assert.equal((await call('/api/v2/ironcloud')).body.balance,before-250);
 assert.deepEqual((await s()).bank,usd);
});

test('Medical and Trauma Kits restock at zero and use shared inventory',async()=>{
 const before=await s();
 const kits=[['med:medical_kit','Medical Kits'],['med:trauma_kit','Trauma Kits']];
 const r=await call('/api/v2/supplies',{id:'MO-20261229-KITSAA',actor:'Tink RP',department:'medical',
   items:kits.map(([sku,name])=>ingred(sku,name,2,0)),paymentStatus:'pending',notes:'',vendor:''});
 assert.equal(r.status,200,JSON.stringify(r.body));
 assert.equal(r.body.bankDeltaCents,0);
 const after=await s(),catalog=(await call('/api/v2/shop-catalog')).body;
 for(const [sku] of kits){
   assert.equal(after.stock[sku],(before.stock[sku]||0)+2);
   assert.equal(catalog.prices[sku],5000);
 }
});

test('Family Shop charges Molly $100, joints $10, other medical $50 and bandages $0',async()=>{
 const before=await s(),bankBefore=before.bank.balanceCents;
 const items=[{sku:'product:molly',quantity:1},{sku:'med:bandages',quantity:1},{sku:'joint:og_kush',quantity:1}];
 // Set exact stock in current test database for the items being sold.
 for(let i=0;i<items.length;i++){
  const item=items[i],now=(await s()).stock[item.sku]||0;
  if(now<3) {
    const correction=await call('/api/v2/stock-set',{
     id:['MO-20261217-SHPAAB','MO-20261217-SHPAAC','MO-20261217-SHPAAD'][i],
     actor:'Tink',sku:item.sku,quantity:3,reason:'Test shop stock',notes:''});
    assert.equal(correction.status,200,JSON.stringify(correction.body));
  }
 }
 const id='MO-20261217-SHPAAX',balance=(await s()).bank.balanceCents,stock=(await s()).stock;
 const sale=await call('/api/v2/shop-buy',{id,actor:'Tiff',buyer:'Ana',seller:'Tink',
  items,paymentStatus:'paid',notes:'Mixed test shop cart'});
 assert.equal(sale.status,200,JSON.stringify(sale.body));
 assert.equal(sale.body.totalCents,11000);
 const state=await s();
 assert.equal(state.bank.balanceCents,balance+11000);
 for(const item of items)assert.equal(state.stock[item.sku],stock[item.sku]-1);
 const dupe=await call('/api/v2/shop-buy',{id,actor:'Tiff',buyer:'Ana',seller:'Tink',
  items,paymentStatus:'paid',notes:'Mixed test shop cart'});
 assert.equal(dupe.status,200);assert.equal(dupe.body.alreadyProcessed,true);
 const afterPaid=await s();
 const pending=await call('/api/v2/shop-buy',{id:'MO-20261217-SHPAAZ',actor:'Tiff',buyer:'David',seller:'Tink',
  items:[{sku:'med:bandages',quantity:1}],paymentStatus:'unpaid',notes:''});
 assert.equal(pending.status,200,JSON.stringify(pending.body));
 assert.equal(pending.body.totalCents,0,'Bandages are free, even when client requests unpaid');
 assert.equal(pending.body.bankDeltaCents,0,'Free bandages cannot move the bank');
 const afterFree=await s();
 assert.equal(afterFree.bank.balanceCents,balance+11000);
 assert.equal(afterFree.bank.receivableCents,afterPaid.bank.receivableCents,
  'Free bandages must never create a debt');
 assert.equal(afterFree.stock['med:bandages'],afterPaid.stock['med:bandages']-1);
 const freeEvent=afterFree.events.find(e=>e.id==='MO-20261217-SHPAAZ');
 assert.equal(freeEvent?.paymentStatus,'na','Free stock issue must require no payment');
 assert.ok(!afterFree.paymentLedger.some(e=>e.id==='MO-20261217-SHPAAZ'&&
   (e.paymentStatus==='unpaid'||e.paymentStatus==='pending')),
   'Free bandages are not unpaid receivables');
 const noStock=await call('/api/v2/shop-buy',{id:'MO-20261217-SHPBAD',actor:'Tiff',buyer:'Ana',seller:'Tink',
  items:[{sku:'joint:gelato',quantity:900000}],paymentStatus:'paid',notes:''});
 assert.equal(noStock.status,409,JSON.stringify(noStock.body));
 assert.equal((await s()).bank.balanceCents,balance+11000);
});

test('New storefront, IronCloud terminal and two-currency heists are wired into navigation',()=>{
 const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
 const heist=readFileSync(new URL('../site/megan-heists.js',import.meta.url),'utf8');
 const shop=readFileSync(new URL('../site/family-shop.js',import.meta.url),'utf8');
 const iron=readFileSync(new URL('../site/ironcloud.js',import.meta.url),'utf8');
 const worker=readFileSync(new URL('../worker/midnight-order-worker.mjs',import.meta.url),'utf8');
 for(const route of ['shop','ironcloud','heists'])assert.match(html,new RegExp('data-view="'+route+'"'));
 assert.match(html,/family-shop\.js\?v=armour-plates-900-v1-20261219/);
 assert.match(html,/ironcloud\.js\?v=family-only-v1-20261218/);
 assert.match(html,/megan-heists\.js\?v=cash-20261230/);
 assert.match(app,/MIDNIGHT_IRONCLOUD\?\.mount/);
 assert.match(app,/MIDNIGHT_FAMILY_SHOP\?\.mount/);
 assert.match(app,/data-go="ironcloud"/);
 assert.match(app,/data-go="armoury"/);
 assert.match(app,/MIDNIGHT_IRON_ARMOURY\?\.mount/);
 assert.match(app,/id="coke-run-delirium-request"/);
 assert.match(app,/deliriumRequested/);
 assert.ok(app.includes("field('d-delirium-amount'"));
 for(const field of ['mh-d-cut-slider','mh-d-cut-input','mh-d-income',
   'mh-d-live-preview','deliriumPayouts','deliriumAmount'])assert.ok(heist.includes(field),field);
 assert.ok(heist.includes('H.makeRef()'));
 for(const field of ['shop-buyer','shop-seller','shop-status','shop-submit','product:molly'])assert.ok(shop.includes(field),field);
 assert.ok(shop.includes("group:'molly',price:100"),'Molly retail must be $100');
 assert.ok(shop.includes("group:'joints',price:10"),'All joint retail must be $10');
 assert.ok(shop.includes('pendingId'), 'Shop must reuse a pending receipt ID after a timeout');
 for(const action of ['ironcloud-wallet','d-collect','ironcloud-checkout','ironcloud-pay'])assert.ok(iron.includes(action),action);
 assert.match(worker,/const MO_SHOP_PRICES/);
 assert.match(worker,/async function moShopBuy/);
 assert.match(worker,/async function moIronPayClaim/);
 for(const code of [app,heist,shop,iron])assert.doesNotThrow(()=>new Function(code));
});

test('IronCloud collection credits and paid Coke claims cannot be silently removed by deleting the old report',async()=>{
 const bank=(await s()).bank;
 const credited=await call('/api/v2/delete',{id:'MO-20261217-ICDBAD',
  actor:'Rick',reportId:'MO-20261217-DIRAAA',
  reason:'Attempt to erase credited D collection',confirm:'DELETE'});
 assert.equal(credited.status,409,JSON.stringify(credited.body));
 const paidClaim=await call('/api/v2/delete',{id:'MO-20261217-ICDBBB',
  actor:'Rick',reportId:'MO-20261217-CIRAAA',
  reason:'Attempt to erase paid Coke Run',confirm:'DELETE'});
 assert.equal(paidClaim.status,409,JSON.stringify(paidClaim.body));
 assert.deepEqual((await s()).bank,bank);
});

test('Delirium pages explicitly reject old Cloudflare Workers that ignore new currency fields',()=>{
 const heist=readFileSync(new URL('../site/megan-heists.js',import.meta.url),'utf8');
 const shop=readFileSync(new URL('../site/family-shop.js',import.meta.url),'utf8');
 const iron=readFileSync(new URL('../site/ironcloud.js',import.meta.url),'utf8');
 const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
 assert.match(heist,/H\.api\('ironcloud'\)/);
 assert.match(heist,/!H\.ready/);
 assert.match(shop,/S\.api\('shop-catalog'\)/);
 assert.match(shop,/!S\.ready/);
 assert.match(iron,/C\.error\|\|!C\.data/);
 assert.match(app,/The 800-D claim needs the updated Cloudflare Worker/);
 assert.match(app,/Delirium cannot be recorded on the old Worker/);
 assert.doesNotThrow(()=>new Function(heist));
 assert.doesNotThrow(()=>new Function(shop));
 assert.doesNotThrow(()=>new Function(iron));
 assert.doesNotThrow(()=>new Function(app));
});

test('Collect D menu is consolidated inside IronCloud; Family Shop uses the short label',()=>{
 const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
 const shop=readFileSync(new URL('../site/family-shop.js',import.meta.url),'utf8');
 const iron=readFileSync(new URL('../site/ironcloud.js',import.meta.url),'utf8');
 assert.doesNotMatch(html,/data-view="dcollect"/,'The old Collect D sidebar button must be hidden');
 assert.match(html,/data-view="ironcloud"/,'IronCloud remains in the main menu');
 assert.match(html,/<span>Family Shop<\/span>/,'The store name has no price suffix');
 assert.doesNotMatch(html,/Family Shop • \$50 \/ \$10/);
 assert.match(app,/shop:"Family Shop"/);
 assert.match(app,/if\(view==='dcollect'\)view='ironcloud'/,'Old D navigation should redirect safely');
 assert.ok(iron.includes("['collect','◷ COLLECT D']"),'IronCloud still has its collection action');
 assert.match(shop,/FAMILY <em>SHOP<\/em>/);
 assert.doesNotThrow(()=>new Function(app));
 assert.doesNotThrow(()=>new Function(shop));
});


test('Free bandages stay zero cost in both client catalogue and authoritative Worker rules',async()=>{
 const shop=readFileSync(new URL('../site/family-shop.js',import.meta.url),'utf8');
 const worker=readFileSync(new URL('../worker/midnight-order-worker.mjs',import.meta.url),'utf8');
 const css=readFileSync(new URL('../site/family-shop.css',import.meta.url),'utf8');
 assert.ok(shop.includes("price:x.sku==='med:bandages'?0:50"));
 assert.ok(shop.includes("x.price===0?'FREE'"));
 assert.ok(shop.includes("id=\"shop-stock-count\""),'Shop stock counter must be present');
 assert.match(worker,/'med:bandages':0/);
 assert.match(worker,/const status=total===0\?'na':mo2Status\(body.paymentStatus\)/);
 assert.match(css,/\.fs-product\.fs-free/);
 assert.doesNotThrow(()=>new Function(shop));
});

test('Free-bandage checkout uses a server-authoritative price handshake to prevent old Worker overcharges',async()=>{
 const response=await call('/api/v2/shop-catalog');
 assert.equal(response.status,200,JSON.stringify(response.body));
 assert.equal(response.body.priceRulesVersion,'armour-plates-900-v1');
 assert.equal(response.body.prices['med:bandages'],0);
 assert.equal(response.body.prices['product:molly'],10000);
 assert.equal(response.body.prices['med:morphine'],5000);
 assert.equal(response.body.prices['joint:og_kush'],1000);
 const client=readFileSync(new URL('../site/family-shop.js',import.meta.url),'utf8');
 assert.ok(client.includes("S.api('shop-catalog')"));
 assert.ok(client.includes("v.priceRulesVersion==='armour-plates-900-v1'"));
 assert.ok(client.includes("S.items.every(item=>v.prices?.[item.sku]===item.price*100)"));
 assert.ok(client.includes("!S.ready"),'Do not permit checkout before Worker confirms all prices');
 assert.doesNotThrow(()=>new Function(client));
});

test('Molly $100 receipts preserve bank arithmetic and reject the old price handshake',async()=>{
 const catalogue=(await call('/api/v2/shop-catalog')).body;
 assert.equal(catalogue.priceRulesVersion,'armour-plates-900-v1');
 assert.equal(catalogue.prices['product:molly'],10000);
 assert.equal(catalogue.prices['med:bandages'],0);
 assert.equal(catalogue.prices['med:morphine'],5000);
 assert.equal(catalogue.prices['joint:gelato'],1000);
 const client=readFileSync(new URL('../site/family-shop.js',import.meta.url),'utf8');
 const page=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
 assert.ok(client.includes("name:'Molly Pills',group:'molly',price:100"));
 assert.ok(client.includes('MOLLY <b>$100 EACH</b>'));
 assert.ok(client.includes("v.priceRulesVersion==='armour-plates-900-v1'"));
 assert.match(page,/family-shop\.js\?v=armour-plates-900-v1-20261219/);
});

test('Greenhouse, Medical Bay and Alchemist Chamber live together inside Command Centre navigation',()=>{
 const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
 const command=html.split('<div class="nav-label">COMMAND CENTRE</div>')[1]
   ?.split('<div class="nav-label">PRODUCTION & RUNS</div>')[0];
 const production=html.split('<div class="nav-label">PRODUCTION & RUNS</div>')[1]
   ?.split('<div class="nav-label">SUPPLIES & STOCK</div>')[0];
 const supplies=html.split('<div class="nav-label">SUPPLIES & STOCK</div>')[1]
   ?.split('<div class="nav-label">TREASURY & REPORTS</div>')[0];
 assert.ok(command&&production&&supplies,'All navigation groups must be present');
 for(const view of ['greenhouse','medical','molly']){
  const marker='data-view="'+view+'"';
  assert.ok(command.includes(marker),view+' must appear in Command Centre');
  assert.ok(!production.includes(marker),view+' must not remain in Production & Runs');
  assert.ok(!supplies.includes(marker),view+' must not remain in Supplies & Stock');
  assert.equal(html.split(marker).length-1,1,view+' must have one menu entry');
 }
 assert.ok(command.indexOf('data-view="greenhouse"')<command.indexOf('data-view="medical"'));
 assert.ok(command.indexOf('data-view="medical"')<command.indexOf('data-view="molly"'));
 assert.ok(!production.includes('data-view="meth"'));
 assert.ok(production.includes('data-view="coke"'));
 assert.ok(!supplies.includes('data-view="shop"'));
 assert.match(html,/<section class="family-market"[^>]*>[^]*?data-view="shop"[^]*?<\/section>/);
 assert.equal(html.split('data-view="shop"').length-1,1);
 assert.ok(supplies.includes('data-view="stock"'));
 assert.doesNotMatch(html,/<div class="nav-label">D COLLECTION<\/div>/);
 assert.match(app,/else if\(view==='greenhouse'\)/);
 assert.match(app,/else if\(view==='medical'\)/);
 assert.match(app,/view==='molly'/,'Alchemist Chamber remains a valid production view');
 assert.ok(app.includes('if(CFG.recipes?.[view])production(view,enteringAlchemy)'),
   'Tiff production workflow must still run after moving its nav button');
});

test('Heist house cut defaults to 20% in both currencies and books only family D into IronCloud',async()=>{
 const startD=(await call('/api/v2/ironcloud')).body.balance,before=await s();
 const id='MO-20261218-HOUAAA';
 const base={id,revision:0,actor:'Megan RP',heistType:'cayo_perico',
  title:'Family 20 test',notes:'20% of each take',status:'planning',
  participants:[{name:'Megan',percent:30,deliriumPercent:35},
    {name:'Ana',percent:50,deliriumPercent:45}],income:0,deliriumAmount:0};
 const plan=await call('/api/v2/megan-heist-save',base);
 assert.equal(plan.status,200,JSON.stringify(plan.body));
 assert.equal(plan.body.record.familyCashPercent,20);
 assert.equal(plan.body.record.familyDeliriumPercent,20);
 const done=await call('/api/v2/megan-heist-save',{
  ...base,revision:1,status:'completed',income:1000,deliriumAmount:1000});
 assert.equal(done.status,200,JSON.stringify(done.body));
 assert.equal(done.body.record.familyCashCents,20000);
 assert.equal(done.body.record.familyDeliriumAmount,200);
 assert.equal(done.body.record.creditedToIronCloud,200);
 assert.deepEqual(done.body.record.payouts.map(p=>p.amountCents),[30000,50000]);
 assert.deepEqual(done.body.record.deliriumPayouts.map(p=>p.amount),[350,450]);
 const iron=(await call('/api/v2/ironcloud')).body;
 assert.equal(iron.balance,startD+200);
 assert.equal(iron.events.filter(e=>e.sourceId==='heist:'+id).length,1);
 assert.equal(iron.events.find(e=>e.sourceId==='heist:'+id).delta,200);
 assert.equal((await call('/api/v2/megan-heist-save',{...base,revision:2,status:'completed',income:1000,deliriumAmount:1000})).status,409);
 assert.equal((await call('/api/v2/ironcloud')).body.balance,startD+200);
 assert.deepEqual((await s()).bank,{...before.bank,balanceCents:before.bank.balanceCents+20000,inCents:before.bank.inCents+20000});
 assert.deepEqual((await s()).stock,before.stock);
});
test('Heists may close with $0 and 0 D; no money, stock or IronCloud movement',async()=>{
 const before=await s(),startD=(await call('/api/v2/ironcloud')).body.balance;
 const id='MO-20261218-ZERAAA';
 const basic={id,revision:0,actor:'Megan RP',heistType:'fleeca',title:'No take RP heist',
  notes:'No successful loot',status:'completed',income:0,deliriumAmount:0,
  familyCashPercent:20,familyDeliriumPercent:20,
  participants:[{name:'Megan',percent:0,deliriumPercent:0},
   {name:'Ana',percent:80,deliriumPercent:80}]};
 const result=await call('/api/v2/megan-heist-save',basic);
 assert.equal(result.status,200,JSON.stringify(result.body));
 assert.equal(result.body.record.familyCashCents,0);
 assert.equal(result.body.record.familyDeliriumAmount,0);
 assert.deepEqual(result.body.record.payouts.map(p=>p.amountCents),[0,0]);
 assert.deepEqual(result.body.record.deliriumPayouts.map(p=>p.amount),[0,0]);
 assert.equal((await call('/api/v2/ironcloud')).body.balance,startD);
 assert.equal((await call('/api/v2/ironcloud')).body.events.some(e=>e.sourceId==='heist:'+id),false);
 assert.deepEqual((await s()).bank,before.bank);
 assert.deepEqual((await s()).stock,before.stock);
});
test('Legacy completed heists keep old credited D and original 100% crew allocations',async()=>{
 const id='MO-20261218-LEGAAA',now=new Date().toISOString();
 db.prepare("INSERT INTO mo_megan_heists (id,heist_type,title,participants_json,status,income_cents,notes,created_by,updated_by,revision,created_at,updated_at,completed_at,delirium_amount) VALUES(?,?,?,?,?,?,?,?,?,1,?,?,?,?)")
  .run(id,'custom','Previous completed heist',JSON.stringify([{name:'Rick',percent:60,deliriumPercent:60},{name:'Tiff',percent:40,deliriumPercent:40}]),
   'completed',50000,'Historic ledger','Rick','Rick',now,now,now,1000);
 const heists=await call('/api/v2/megan-heists');
 assert.equal(heists.status,200,JSON.stringify(heists.body));
 assert.equal(heists.body.familyCutRulesVersion,'family-20-v1');
 const old=heists.body.heists.find(x=>x.id===id);
 assert.ok(old);assert.equal(old.legacyAllocation,true);
 assert.equal(old.familyCashPercent,0);assert.equal(old.familyDeliriumPercent,0);
 assert.equal(old.familyCashCents,0);assert.equal(old.familyDeliriumAmount,0);
 assert.equal(old.creditedToIronCloud,1000,'Historic credit remains visible and unmodified');
 assert.deepEqual(old.payouts.map(x=>x.amountCents),[30000,20000]);
 assert.deepEqual(old.deliriumPayouts.map(x=>x.amount),[600,400]);
 assert.equal((await call('/api/v2/megan-heist-save',{
  id,revision:1,actor:'Rick',heistType:'custom',title:'Edit old heist',
  status:'completed',income:100,deliriumAmount:500,
  familyCashPercent:20,familyDeliriumPercent:20,
  participants:[{name:'Rick',percent:80,deliriumPercent:80}]})).status,409);
});
test('Armoury category and equipment files accept custom attachments and preserve the money ledgers',async()=>{
 const bank=(await s()).bank,D=(await call('/api/v2/ironcloud')).body.balance;
 const open=await call('/api/v2/armoury');
 assert.equal(open.status,200,JSON.stringify(open.body));
 assert.equal(open.body.armouryVersion,'vault-v1');
 assert.ok(open.body.categories.some(c=>c.id==='sidearms'));
 const category=await call('/api/v2/armoury-category',{name:'Special Lockers',actor:'Rick'});
 assert.equal(category.status,200,JSON.stringify(category.body));
 assert.equal(category.body.category.id,'custom-special-lockers');
 const same=await call('/api/v2/armoury-category',{name:'Special Lockers',actor:'Ana'});
 assert.equal(same.status,200);assert.equal(same.body.category.id,category.body.category.id);
 const id='MO-20261218-VLTAAA',input={id,revision:0,actor:'Rick',
  title:'RP Purple Sidearm',type:'weapon',category:category.body.category.id,
  serial:'IN-GAME-A42',attachments:['Extended Mag','Purple Finish'],
  condition:'ready',location:'Locked display A',notes:'GTA V prop only',
  active:true,initialStock:5};
 const created=await call('/api/v2/armoury-item',input);
 assert.equal(created.status,200,JSON.stringify(created.body));
 assert.deepEqual(created.body.item.attachments,input.attachments);
 const list=await call('/api/v2/armoury');
 const item=list.body.items.find(x=>x.id===id);
 assert.ok(item);assert.equal(item.total,5);assert.equal(item.available,5);
 assert.equal(item.revision,1);
 assert.equal((await call('/api/v2/armoury-item',input)).status,409);
 const edited=await call('/api/v2/armoury-item',{
  ...input,revision:1,actor:'Ana',attachments:['Scope','RP Decoration'],notes:'Updated file'});
 assert.equal(edited.status,200,JSON.stringify(edited.body));
 assert.equal(edited.body.item.revision,2);
 assert.equal(edited.body.item.updatedBy,'Ana');
 assert.deepEqual(edited.body.item.attachments,['Scope','RP Decoration']);
 assert.equal((await call('/api/v2/armoury-item',{...input,revision:1,actor:'Tiff'})).status,409);
 assert.deepEqual((await s()).bank,bank);
 assert.equal((await call('/api/v2/ironcloud')).body.balance,D);
});
test('Armoury clock-out guards inventory, supports partial returns and records custody',async()=>{
 const itemId='MO-20261218-VLTAAA';
 const issue=await call('/api/v2/armoury-checkout',{id:'MO-20261218-ISUAAA',
  itemId,actor:'Rick',person:'David',quantity:3,purpose:'Family RP delivery'});
 assert.equal(issue.status,200,JSON.stringify(issue.body));
 assert.equal(issue.body.loan.remaining,3);
 const again=await call('/api/v2/armoury-checkout',{id:'MO-20261218-ISUAAA',
  itemId,actor:'Rick',person:'David',quantity:3,purpose:'Family RP delivery'});
 assert.equal(again.status,200);assert.equal(again.body.alreadyProcessed,true);
 const over=await call('/api/v2/armoury-checkout',{id:'MO-20261218-ISUBBB',
  itemId,actor:'Rick',person:'Ana',quantity:3,purpose:'Too many'});
 assert.equal(over.status,409);
 let state=(await call('/api/v2/armoury')).body;
 assert.equal(state.items.find(x=>x.id===itemId).available,2);
 assert.equal(state.items.find(x=>x.id===itemId).out,3);
 assert.equal(state.loans.filter(x=>x.id==='MO-20261218-ISUAAA').length,1);
 const partly=await call('/api/v2/armoury-checkin',{id:'MO-20261218-RETAAA',
  loanId:'MO-20261218-ISUAAA',actor:'David',revision:1,quantity:1,notes:'Partial return'});
 assert.equal(partly.status,200,JSON.stringify(partly.body));
 assert.equal(partly.body.loan.remaining,2);
 assert.equal(partly.body.loan.revision,2);
 const stale=await call('/api/v2/armoury-checkin',{id:'MO-20261218-RETBBB',
  loanId:'MO-20261218-ISUAAA',actor:'Rick',revision:1,quantity:1,notes:''});
 assert.equal(stale.status,409);
 assert.equal((await call('/api/v2/armoury-checkin',{id:'MO-20261218-RETAAA',
  loanId:'MO-20261218-ISUAAA',actor:'David',revision:1,quantity:1,notes:''})).body.alreadyProcessed,true);
 const remaining=await call('/api/v2/armoury-checkin',{id:'MO-20261218-RETCCC',
  loanId:'MO-20261218-ISUAAA',actor:'Tiff',revision:2,quantity:2,notes:'Checked back in'});
 assert.equal(remaining.status,200);
 assert.equal(remaining.body.loan.remaining,0);
 state=(await call('/api/v2/armoury')).body;
 assert.equal(state.items.find(x=>x.id===itemId).available,5);
 assert.equal(state.items.find(x=>x.id===itemId).out,0);
 assert.equal(state.events.filter(e=>e.itemId===itemId&&e.kind==='checkin').length,2);
});
test('Armoury repair reservations, completion and stock changes cannot double-issue gear',async()=>{
 const itemId='MO-20261218-VLTAAA',start=(await call('/api/v2/armoury')).body.items.find(x=>x.id===itemId);
 assert.equal(start.available,5);
 const repair=await call('/api/v2/armoury-repair-start',{id:'MO-20261218-RPRAAA',
  itemId,actor:'Rick',quantity:4,problem:'Needs RP servicing',notes:'Workshop A'});
 assert.equal(repair.status,200,JSON.stringify(repair.body));
 assert.equal(repair.body.repair.status,'open');
 assert.equal((await call('/api/v2/armoury')).body.items.find(x=>x.id===itemId).available,1);
 assert.equal((await call('/api/v2/armoury-repair-start',{id:'MO-20261218-RPRBBB',
  itemId,actor:'Rick',quantity:2,problem:'Too much',notes:''})).status,409);
 assert.equal((await call('/api/v2/armoury-checkout',{id:'MO-20261218-ISUCCC',
  itemId,actor:'Rick',person:'Ana',quantity:2,purpose:'Unavailable while repairing'})).status,409);
 const fails=await call('/api/v2/armoury-stock',{id:'MO-20261218-STKAAA',
  itemId,actor:'Rick',revision:start.revision,delta:-2,reason:'Over-reduction'});
 assert.equal(fails.status,409);
 const finished=await call('/api/v2/armoury-repair-finish',{id:'MO-20261218-FIXAAA',
  repairId:'MO-20261218-RPRAAA',actor:'Rick',revision:1,resolution:'GTA RP gear fixed'});
 assert.equal(finished.status,200,JSON.stringify(finished.body));
 assert.equal(finished.body.repair.status,'finished');
 assert.equal((await call('/api/v2/armoury-repair-finish',{id:'MO-20261218-FIXBBB',
  repairId:'MO-20261218-RPRAAA',actor:'Rick',revision:1,resolution:''})).status,409);
 const afterRepair=(await call('/api/v2/armoury')).body.items.find(x=>x.id===itemId);
 assert.equal(afterRepair.available,5);
 const adjust=await call('/api/v2/armoury-stock',{id:'MO-20261218-STKBBB',
  itemId,actor:'Rick',revision:afterRepair.revision,delta:-2,reason:'Removed surplus RP props'});
 assert.equal(adjust.status,200,JSON.stringify(adjust.body));
 assert.equal((await call('/api/v2/armoury')).body.items.find(x=>x.id===itemId).available,3);
 assert.equal((await call('/api/v2/armoury-stock',{id:'MO-20261218-STKBBB',
  itemId,actor:'Rick',revision:afterRepair.revision,delta:-2,reason:'Retry'})).body.alreadyProcessed,true);
 const afterStock=(await call('/api/v2/armoury')).body.items.find(x=>x.id===itemId);
 const plus=await call('/api/v2/armoury-stock',{id:'MO-20261218-STKCCC',
  itemId,actor:'Ana',revision:afterStock.revision,delta:7,reason:'New vault intake'});
 assert.equal(plus.status,200,JSON.stringify(plus.body));
 assert.equal((await call('/api/v2/armoury')).body.items.find(x=>x.id===itemId).available,10);
});
test('Armoury accepts different types while rejecting malformed quantities and bad custom categories',async()=>{
 const types=[['armour','protective'],['ammo','rounds'],['attachment','mods'],['repair','maintenance']];
 for(let i=0;i<types.length;i++){
  const id=['MO-20261218-TYPAAA','MO-20261218-TYPBBB','MO-20261218-TYPCCC','MO-20261218-TYPDDD'][i];
  const response=await call('/api/v2/armoury-item',{
   id,actor:'Tiff',revision:0,title:types[i][0]+' test asset',
   type:types[i][0],category:types[i][1],serial:'',condition:'ready',
   location:'Locker',attachments:[],notes:'',initialStock:1});
  assert.equal(response.status,200,JSON.stringify(response.body));
 }
 const base={id:'MO-20261218-BADAAA',actor:'Rick',revision:0,
  title:'RP test item',type:'weapon',category:'sidearms',
  serial:'',condition:'ready',location:'',attachments:[],notes:'',initialStock:1};
 for(const patch of [{type:'not-a-type'},{category:'custom-does-not-exist'},
    {initialStock:-1},{initialStock:1.5},{initialStock:'10'},
    {attachments:['scope','SCOPE']},{attachments:'fake'}, {title:''},
    {condition:'unknown'},{revision:-1}]){
  const response=await call('/api/v2/armoury-item',{...base,...patch});
  assert.equal(response.status,422,JSON.stringify({patch,result:response.body}));
 }
 assert.equal((await call('/api/v2/armoury-checkout',{id:'MO-20261218-ISUBAD',
  itemId:'MO-20261218-TYPAAA',actor:'Rick',person:'David',quantity:1.2})).status,422);
});
test('Iron Armoury is wired into Rick dossier, Command Centre and client-side vault editor',()=>{
 const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8'),
  app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8'),
  armoury=readFileSync(new URL('../site/iron-armoury.js',import.meta.url),'utf8'),
  css=readFileSync(new URL('../site/iron-armoury.css',import.meta.url),'utf8');
 assert.match(html,/data-view="armoury"/);
 assert.match(html,/iron-armoury\.js\?v=iron-armoury-v1-20261218/);
 assert.match(app,/MIDNIGHT_IRON_ARMOURY\?\.mount/);
 assert.match(app,/OPEN IRON ARMOURY/);
 for(const feature of ['armouryVersion','armoury-checkout','armoury-checkin',
  'armoury-repair-start','armoury-repair-finish','armoury-stock',
  'armoury-category','ia-attachments','ia-quantity','data-ia-return',
  'data-ia-fix','data-ia-item']){
   assert.ok(armoury.includes(feature),'Missing Armoury feature '+feature);
 }
 assert.match(css,/\.ia-root/);
 assert.match(css,/\.ia-vault-grid/);
 assert.doesNotThrow(()=>new Function(armoury));
 assert.doesNotThrow(()=>new Function(app));
 const inside=html.split('COMMAND CENTRE</div>')[1].split('PRODUCTION & RUNS</div>')[0];
 assert.ok(inside.includes('data-view="armoury"'));
});

test('New Armoury and family heist capability flags are visible on authorized health checks',async()=>{
 const health=await call('/api/health');
 assert.equal(health.status,200,JSON.stringify(health.body));
 assert.equal(health.body.ironArmoury,true);
 assert.equal(health.body.ironCloud,true);
 assert.equal(health.body.familyShop,true);
 assert.equal(health.body.meganHeists,true);
 const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
 assert.match(html,/ironcloud\.js\?v=family-only-v1-20261218/);
 const iron=readFileSync(new URL('../site/ironcloud.js',import.meta.url),'utf8');
 assert.ok(iron.includes('New heists credit only The Family’s Delirium share'));
});
test('Family cut uses whole Delirium rounding and does not credit crew shares',async()=>{
 const before=(await call('/api/v2/ironcloud')).body.balance;
 const heist={id:'MO-20261218-RNDAAA',revision:0,actor:'Megan RP',
  heistType:'custom',title:'Small RP D heist',notes:'Rounding',
  status:'completed',income:0,deliriumAmount:3,
  familyCashPercent:20,familyDeliriumPercent:20,
  participants:[{name:'David',percent:80,deliriumPercent:80}]};
 const res=await call('/api/v2/megan-heist-save',heist);
 assert.equal(res.status,200,JSON.stringify(res.body));
 assert.equal(res.body.record.familyDeliriumAmount,1);
 assert.deepEqual(res.body.record.deliriumPayouts.map(p=>p.amount),[2]);
 assert.equal((await call('/api/v2/ironcloud')).body.balance,before+1);
 const noFamily={...heist,id:'MO-20261218-RNDBBB',deliriumAmount:2,
  familyCashPercent:20,familyDeliriumPercent:0,
  participants:[{name:'David',percent:80,deliriumPercent:100}]};
 const second=await call('/api/v2/megan-heist-save',noFamily);
 assert.equal(second.status,200,JSON.stringify(second.body));
 assert.equal(second.body.record.familyDeliriumAmount,0);
 assert.equal(second.body.record.creditedToIronCloud,0);
 assert.equal((await call('/api/v2/ironcloud')).body.balance,before+1);
});

test('Stale heist completion cannot credit Delirium after another character sealed the job',async()=>{
 const before=(await call('/api/v2/ironcloud')).body.balance;
 const id='MO-20261218-RACAAA';
 const plan={id,revision:0,actor:'Megan RP',heistType:'custom',
   title:'Race prevention RP heist',notes:'Concurrent completion guard',
   status:'planning',income:0,deliriumAmount:0,
   familyCashPercent:20,familyDeliriumPercent:20,
   participants:[{name:'Megan',percent:80,deliriumPercent:80}]};
 const start=await call('/api/v2/megan-heist-save',plan);
 assert.equal(start.status,200,JSON.stringify(start.body));
 const first=await call('/api/v2/megan-heist-save',{...plan,revision:1,status:'completed',income:0,deliriumAmount:0});
 assert.equal(first.status,200,JSON.stringify(first.body));
 const stale=await call('/api/v2/megan-heist-save',{...plan,revision:1,status:'completed',income:200,deliriumAmount:1000});
 assert.equal(stale.status,409,JSON.stringify(stale.body));
 const after=(await call('/api/v2/ironcloud')).body;
 assert.equal(after.balance,before,'Stale submit must not add any currency');
 assert.equal(after.events.filter(e=>e.sourceId==='heist:'+id).length,0);
 const heists=(await call('/api/v2/megan-heists')).body.heists;
 const saved=heists.find(x=>x.id===id);
 assert.equal(saved.incomeCents,0);assert.equal(saved.deliriumAmount,0);
 assert.equal(saved.status,'completed');
});

test('Rick classified dossier fits the family editor and preserves distinct Hobo relationship titles',()=>{
 const src=readFileSync(new URL('../site/rick-dossier.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
 const w={};new Function('window',src)(w);
 const r=w.MIDNIGHT_RICK_DOSSIER;
 assert.equal(r.id,'rick');assert.equal(r.alias,'The Silence');
 assert.equal(r.rank,'UNDERBOSS');assert.equal(r.role,'Ironkeeper');assert.equal(r.level,2);
 assert.match(r.photo,/rick-portrait-hd\.webp$/);
 assert.deepEqual(r.formerAffiliations,['The Hobos','The Echo','Dale']);
 assert.deepEqual(r.responsibilities,['IronCloud','Iron Armoury']);
 assert.deepEqual(r.relationship,{title:'Hobo husband',partner:'Tiff',partnerTitle:'Hobo wife'});
 assert.match(r.description,/Tiff is Rick's Hobo wife, and Rick is Tiff's Hobo husband/);
 assert.match(r.description,/not interchangeable with the ordinary terms wife and husband/);
 for(const key of ['Sid','Ron','Chuck','Benny','Diego','Delilah','Ace','Dale','Huck',
   'Weazel News','JYS Towing','The Echo','The Silence','MIB','bunker','farm',
   'Hobo wife','Hobo husband','The Midnight Order']){
  assert.ok(r.history.includes(key),'Missing history: '+key);
 }
 assert.ok(r.description.length<=1600&&r.history.length<=4000,
   'Keep Rick editable under the existing Cloudflare D1 limits');
 assert.ok(r.description.includes('\n\n')&&r.history.includes('\n\n'));
 assert.ok(r.unabridged.length>12500,'Preserve the full submitted story');
 for(const chapter of ['THE BEGINNING — A CITY OF BROKEN PROMISES',
  'THE HOBOS — THE FAMILY HE NEVER EXPECTED','THE ECHO — THE BIRTH OF SILENCE',
  'THE WAR — WHEN THE CITY BURNED','THE FRACTURE — ANOTHER WORLD, ANOTHER LOSS',
  'FINAL ASSESSMENT — THE MAN BEHIND THE SILENCE']){
  assert.ok(r.unabridged.includes(chapter),'Missing unabridged chapter: '+chapter);
 }
 assert.ok(r.unabridged.includes('The woman who would become his Hobo wife.'));
 assert.ok(r.unabridged.includes('A Hobo husband.'));
 assert.ok(r.unabridged.includes('And his Hobo wife to come home to.'));
 assert.match(r.unabridged,/THE SILENCE HAS NOT BEEN BROKEN/);
 assert.match(html,/rick-dossier\.js\?v=rick-archive-v1-20261218/);
 assert.match(html,/dossier-world\.css\?v=rick-archive-v1-20261218/);
});
test('Rick supplied dossier overrides older D1 stories while respecting later family edits and custom HD photos',()=>{
 const src=readFileSync(new URL('../site/rick-dossier.js',import.meta.url),'utf8');
 const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
 const w={};new Function('window',src)(w);
 const official=w.MIDNIGHT_RICK_DOSSIER;
 const start=app.indexOf('function dossierMembers(){'),end=app.indexOf('function dossierEnsureAudio(){',start);
 const fn=new Function('dossierCache','DOSSIER_ORDER','DOSSIER_ROSTER','DOSSIER_ROLES','DOSSIER_DEFAULT_PORTRAITS','window',
    app.slice(start,end)+'\nreturn dossierMembers();');
 const roster=[{id:'rick',name:'Rick',role:'Ironkeeper',rank:'UNDERBOSS',level:2}];
 const run=c=>fn(c,['rick'],roster,{rick:'Ironkeeper'},{rick:official.photo},w)[0];
 const initial=run(null);
 assert.equal(initial.history,official.history);
 assert.equal(initial.description,official.description);
 assert.equal(initial.alias,'The Silence');
 const old=run({profiles:[{id:'rick',description:'Outdated',history:'Old Rick story',
   photo:'https://example.org/custom-rick.webp',updatedAt:'2026-12-17T10:00:00Z'}]});
 assert.equal(old.description,official.description);assert.equal(old.history,official.history);
 assert.equal(old.photo,'https://example.org/custom-rick.webp');
 const newer=run({profiles:[{id:'rick',description:'New family update',history:'Future new Rick lore',
   photo:'https://example.org/changed.webp',updatedAt:'2026-12-19T10:00:00Z'}]});
 assert.equal(newer.description,'New family update');
 assert.equal(newer.history,'Future new Rick lore');
 assert.equal(newer.photo,'https://example.org/changed.webp');
 assert.equal(newer.alias,'The Silence');
});
test('Unabridged Rick story opens inside existing dossier History without changing other profiles',()=>{
 const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../site/dossier-world.css',import.meta.url),'utf8');
 const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
 assert.match(app,/dossierChronicleUnabridged/);
 assert.match(app,/p\.id==='rick'\?window\.MIDNIGHT_RICK_DOSSIER\?\.unabridged:null/);
 assert.match(app,/data-rick-chronicle/);
 assert.match(app,/OPEN FULL CLASSIFIED FILE/);
 assert.match(app,/BACK TO FAMILY HISTORY/);
 assert.match(app,/dossierPagedText\(full\?archive:p\.history/);
 assert.match(css,/\.dossier-game-archive-switch/);
 assert.match(html,/app\.js\?v=armour-plates-900-v1-20261219/);
 assert.doesNotThrow(()=>new Function(app));
});

test('Armour Plates $900 appear on Family Shop shelves and in shared Stock inventory',async()=>{
 const config=readFileSync(new URL('../site/config.js',import.meta.url),'utf8');
 const shop=readFileSync(new URL('../site/family-shop.js',import.meta.url),'utf8');
 const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
 const css=readFileSync(new URL('../site/family-shop.css',import.meta.url),'utf8');
 assert.match(config,/sku:"gear:armour_plate",name:"Armour Plates",price:900/);
 assert.match(shop,/\['gear','ARMOUR'\]/);
 assert.match(shop,/S\.config\?\.shopEquipment/);
 assert.match(shop,/ARMOUR PLATES <b>\$900 EACH<\/b>/);
 assert.match(shop,/v\.priceRulesVersion==='armour-plates-900-v1'/);
 assert.match(app,/shopEquipmentRows/);
 assert.match(app,/SHOP • ARMOUR PLATES &amp; REPAIR KITS/);
 assert.match(css,/\.fs-product\.gear/);
 assert.match(html,/family-shop\.js\?v=armour-plates-900-v1-20261219/);
 assert.match(html,/config\.js\?v=armour-plates-900-v1-20261219/);
 assert.match(html,/app\.js\?v=armour-plates-900-v1-20261219/);
 assert.doesNotThrow(()=>new Function(shop));
 assert.doesNotThrow(()=>new Function(app));
 const c=await call('/api/v2/shop-catalog');
 assert.equal(c.status,200,JSON.stringify(c.body));
 assert.equal(c.body.priceRulesVersion,'armour-plates-900-v1');
 assert.equal(c.body.prices['gear:armour_plate'],90000);
 assert.equal(c.body.prices['product:molly'],10000);
 assert.equal(c.body.prices['med:bandages'],0);
 assert.equal(c.body.prices['med:morphine'],5000);
 assert.equal(c.body.prices['joint:gelato'],1000);
});
test('Armour Plates sell for $900 with stock deduction and accurate paid/unpaid bank receipts',async()=>{
 const sku='gear:armour_plate',prior=await s();
 const initialD=(await call('/api/v2/ironcloud')).body.balance;
 const stock=await call('/api/v2/stock',{id:'MO-20261219-PLTSTA',actor:'Rick',sku,delta:6,
  reason:'RP Armour Plates received',notes:''});
 assert.equal(stock.status,200,JSON.stringify(stock.body));
 const before=await s();
 assert.equal(before.stock[sku],(prior.stock[sku]||0)+6);
 const paid=await call('/api/v2/shop-buy',{id:'MO-20261219-PLTPAA',actor:'Rick',
  buyer:'Tiff',seller:'Rick',items:[{sku,quantity:2}],paymentStatus:'paid',notes:'Two plates'});
 assert.equal(paid.status,200,JSON.stringify(paid.body));
 assert.equal(paid.body.totalCents,180000);
 assert.equal(paid.body.bankDeltaCents,180000);
 const afterPaid=await s();
 assert.equal(afterPaid.stock[sku],before.stock[sku]-2);
 assert.equal(afterPaid.bank.balanceCents,before.bank.balanceCents+180000);
 assert.equal(afterPaid.bank.receivableCents,before.bank.receivableCents);
 const event=afterPaid.events.find(e=>e.id==='MO-20261219-PLTPAA');
 assert.ok(event);assert.equal(event.paymentStatus,'paid');
 assert.equal(event.amountCents,180000);
 const retry=await call('/api/v2/shop-buy',{id:'MO-20261219-PLTPAA',actor:'Rick',
  buyer:'Tiff',seller:'Rick',items:[{sku,quantity:2}],paymentStatus:'paid',notes:'Retry'});
 assert.equal(retry.status,200);assert.equal(retry.body.alreadyProcessed,true);
 assert.equal((await s()).stock[sku],afterPaid.stock[sku]);
 const unpaid=await call('/api/v2/shop-buy',{id:'MO-20261219-PLTUNA',actor:'Rick',
  buyer:'David',seller:'Rick',items:[{sku,quantity:1}],paymentStatus:'unpaid',notes:'Unpaid plate'});
 assert.equal(unpaid.status,200,JSON.stringify(unpaid.body));
 assert.equal(unpaid.body.totalCents,90000);
 assert.equal(unpaid.body.bankDeltaCents,0);
 const afterUnpaid=await s();
 assert.equal(afterUnpaid.stock[sku],afterPaid.stock[sku]-1);
 assert.equal(afterUnpaid.bank.balanceCents,afterPaid.bank.balanceCents);
 assert.equal(afterUnpaid.bank.receivableCents,afterPaid.bank.receivableCents+90000);
 assert.ok(afterUnpaid.paymentLedger.some(x=>x.id==='MO-20261219-PLTUNA'&&x.paymentStatus==='unpaid'));
 const over=await call('/api/v2/shop-buy',{id:'MO-20261219-PLTOOB',actor:'Rick',
  buyer:'Ana',seller:'Rick',items:[{sku,quantity:999999}],paymentStatus:'paid',notes:''});
 assert.equal(over.status,409,JSON.stringify(over.body));
 const invalid=await call('/api/v2/shop-buy',{id:'MO-20261219-PLTBAD',actor:'Rick',
  buyer:'Ana',seller:'Rick',items:[{sku,quantity:1.5}],paymentStatus:'paid',notes:''});
 assert.equal(invalid.status,422);
 assert.equal((await s()).stock[sku],afterUnpaid.stock[sku]);
 assert.equal((await s()).bank.balanceCents,afterUnpaid.bank.balanceCents);
 assert.equal((await call('/api/v2/ironcloud')).body.balance,initialD);
});
test('A free bandage bundled with a $900 Armour Plate creates a single $900 paid order',async()=>{
 let before=await s();
 if((before.stock['med:bandages']||0)<1){
  const stock=await call('/api/v2/stock',{id:'MO-20261219-PLTBND',actor:'Tink',
   sku:'med:bandages',delta:2,reason:'Stock for shop test',notes:''});
  assert.equal(stock.status,200);
 }
 before=await s();
 const result=await call('/api/v2/shop-buy',{id:'MO-20261219-PLTMIX',actor:'Rick',
  buyer:'Megan',seller:'Tiff',items:[
   {sku:'gear:armour_plate',quantity:1},{sku:'med:bandages',quantity:1}],
  paymentStatus:'paid',notes:'Armour and bandages'});
 assert.equal(result.status,200,JSON.stringify(result.body));
 assert.equal(result.body.totalCents,90000);
 const after=await s();
 assert.equal(after.bank.balanceCents,before.bank.balanceCents+90000);
 assert.equal(after.stock['gear:armour_plate'],before.stock['gear:armour_plate']-1);
 assert.equal(after.stock['med:bandages'],before.stock['med:bandages']-1);
});

test('Donna credentials stay server-side, individual job orders override default, including payees',async()=>{
 const path='/api/v2/operations';
 assert.equal((await call(path,{action:'read',days:1})).status,503);
 env.TIFF_PASSWORD='unit-test-secret';
 assert.equal((await call(path,{password:'wrong',action:'read',days:1})).status,403);
 const admin=b=>call(path,{...b,password:env.TIFF_PASSWORD});
 const read=await admin({action:'read',days:7});
 assert.equal(read.status,200,JSON.stringify(read.body).slice(0,150));
 assert.deepEqual(Object.keys(read.body.goods),Object.keys((await call('/api/v2/shop-catalog')).body.prices));
 assert.equal((await admin({action:'rule',key:'coke',member:'Test Member',value:false,revision:0})).status,200);
 const report={id:'MO-20261219-JOBABC',actor:'Other',payee:' test  MEMBER ',product:'coke',batches:1,made:0,bricksHandedIn:1,ingredients:[]};
 for(const url of ['/api/production','/api/v2/production'])assert.equal((await call(url,report)).status,403);
 assert.equal((await admin({action:'rule',key:'coke',value:false,revision:0})).status,409);
 assert.equal((await admin({action:'rule',key:'coke',value:false,revision:1})).status,200);
 assert.equal((await admin({action:'rule',key:'coke',member:'Test Member',value:true,revision:2})).status,200);
 assert.equal((await call('/api/v2/production',{...report,actor:'Test Member'})).status,200);
 assert.equal((await call('/api/v2/production',{...report,id:'MO-20261219-JOBABD'})).status,403);
 assert.ok(!JSON.stringify(posted).includes(env.TIFF_PASSWORD));
});
test('Allowances count paid, unpaid and free goods, protect mixed carts, and follow linked names',async()=>{
 const admin=b=>call('/api/v2/operations',{...b,password:env.TIFF_PASSWORD});
 let rev=(await admin({action:'read',days:1})).body.policy.revision;
 const set=async(key,value,member='')=>assert.equal((await admin({action:'rule',key,value,member,revision:rev++})).status,200);
 const sku='gear:armour_plate',buyer='Test Buyer';
 const sale=(id,items,who=buyer)=>call('/api/v2/shop-buy',{id:'MO-20261219-'+id,actor:'Seller',buyer:who,items,paymentStatus:'unpaid'});
 await set(sku,1);
 await set('med:bandages',0);
 await set('product:molly',0);
 const before=await s();
 assert.equal((await sale('ORDABC',[{sku,quantity:1},{sku:'med:bandages',quantity:1}])).status,409);
 assert.equal((await s()).stock[sku],before.stock[sku]);
 assert.equal((await sale('ORDABD',[{sku,quantity:1}])).status,200);
 assert.equal((await sale('ORDABE',[{sku,quantity:1}],' test   BUYER ')).status,409);
 assert.equal((await call('/api/v2/molly-buy',{id:'MO-20261219-ORDABF',actor:who,quantity:1,source:buyer,paymentStatus:'paid'})).status,409);
 await set(sku,2,buyer);
 const info=(await call('/api/v2/allowance',{buyer})).body;
 assert.equal(info.limits[sku],2);assert.equal(info.used[sku],1);
 assert.equal((await admin({action:'clock',revision:rev++,minutes:240,reset:75})).status,200);
 const {window}= (await admin({action:'read',days:7})).body;
 assert.equal(Date.parse(window.end)-Date.parse(window.start),14400000);
 assert.equal(new Date(window.end).getUTCMinutes(),15);
 await set(sku,null,buyer);
 assert.equal((await call('/api/v2/allowance',{buyer})).body.limits[sku],1);
});
test('Paid bonuses debit once, appear under recipient, send only one gold message',async()=>{
 const admin=b=>call('/api/v2/operations',{...b,password:env.TIFF_PASSWORD});
 const bonus={action:'bonus',id:'MO-20261219-BNSABC',member:'Test Member',amount:345.67,reason:'Helped everyone'};
 assert.equal((await admin(bonus)).status,422);
 const before=await s(),n=posted.length;
 assert.equal((await admin({...bonus,confirmed:true})).status,200);
 assert.equal((await admin({...bonus,confirmed:true})).body.alreadyProcessed,true);
 assert.equal((await s()).bank.balanceCents,before.bank.balanceCents-34567);
 assert.equal(posted.length,n+1);assert.equal(posted.at(-1).embeds[0].color,0xffcc55);
 const m=(await admin({action:'read',days:30})).body.activity.members.find(m=>m.name==='Test Member');
 assert.equal(m.bonus,34567);assert.equal(m.runs,1);
});
test('Personal clocks override the family reset, including aliases, and can be lifted',async()=>{
 const admin=b=>call('/api/v2/operations',{...b,password:env.TIFF_PASSWORD});
 let revision=(await admin({action:'read',days:1})).body.policy.revision;
 const allowance=async buyer=>(await call('/api/v2/allowance',{buyer})).body;
 assert.equal((await admin({action:'clock',member:'Frost',minutes:60,reset:23,revision:revision++})).status,200);
 assert.equal(new Date((await allowance('Roman Frost')).window.end).getUTCMinutes(),23);
 assert.equal(new Date((await allowance('Other')).window.end).getUTCMinutes(),15);
 assert.equal((await admin({action:'rule',member:'Roman Frost',key:'clock',value:null,revision:revision++})).status,200);
 assert.equal(new Date((await allowance('Frost')).window.end).getUTCMinutes(),15);
});
test('All catalogue SKUs support a personal zero allowance, including free goods',async()=>{
 const admin=b=>call('/api/v2/operations',{...b,password:env.TIFF_PASSWORD});
 let revision=(await admin({action:'read',days:1})).body.policy.revision;
 const {prices}=(await call('/api/v2/shop-catalog')).body;
 for(const key of Object.keys(prices)){
  const set=await admin({action:'rule',key,value:0,member:'Frost',revision:revision++});
  assert.equal(set.status,200);
  const denied=await call('/api/v2/shop-buy',{id:'MO-20261219-ZERABC',actor:'Seller',buyer:'Roman Frost',items:[{sku:key,quantity:1}],paymentStatus:'paid'});
  assert.equal(denied.status,409);assert.match(denied.body.error,/0 left/);
 }
});
test('A declined webhook leaves the successful room edit on file and visible to the Donna',async()=>{
 const previous=globalThis.fetch;
 try{
  globalThis.fetch=async()=>new Response('mock offline',{status:503});
  const admin=b=>call('/api/v2/operations',{...b,password:env.TIFF_PASSWORD});
  const read=await admin({action:'read',days:1});
  const result=await admin({action:'rule',key:'supplies',value:false,revision:read.body.policy.revision});
  assert.equal(result.body.discordPosted,false);
  const next=await admin({action:'read',days:1});
  assert.equal(next.body.activity.failed,read.body.activity.failed+1);
  assert.ok(next.body.policy.rules.some(r=>r.key==='supplies'&&r.value===false));
 }finally{globalThis.fetch=previous;}
});
test('Navigation destinations resolve and Tiff controls the exact shared shop catalogue',async()=>{
 const source=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8');
 const window={};
 Function('window',source('config.js'))(window);
 const cfg=window.MIDNIGHT_CONFIG,app=source('app.js'),html=source('index.html');
 const names=[...html.matchAll(/data-view="([a-z]+)"/g)].map(m=>m[1]);
 assert.equal(names.length,new Set(names).size);
 for(const name of names)assert.match(app.split('const LABELS=')[1].split('\n')[0],new RegExp('\\b'+name+':'));
 for(const f of ['app.js','field.js','family-shop.js','ironcloud.js','iron-armoury.js','megan-heists.js','david-intel.js','ana-garage.js']){
  for(const [,link] of source(f).matchAll(/data-go="([a-z]+)"/g))assert.ok(names.includes(link)||['mollybuy','dcollect','weed','meth'].includes(link),link);
 }
 const stock=[...cfg.medicalSupplies,...cfg.greenhouseJoints,...cfg.shopEquipment];
 const goods=(await call('/api/v2/operations',{action:'read',days:1,password:env.TIFF_PASSWORD})).body.goods;
 assert.deepEqual(Object.keys(goods).sort(),['product:molly',...stock.map(i=>i.sku)].sort());
 for(const i of stock)assert.equal(goods[i.sku],i.name);
});

test('Living Estate • room sharing is optional, hides sessions and expires',async()=>{
 const room=b=>call('/api/v2/estate',b),session='MO-20261219-VISITA',actor='Visitor';
 const n=posted.length,before=await s();
 assert.equal((await call('/api/health')).body.livingEstate,true);
 assert.deepEqual((await room({action:'read'})).body.people,[]);
 assert.equal((await room({action:'visit',session,actor,room:'fake'})).status,422);
 const visit=await room({action:'visit',session,actor,room:'operations'});
 assert.equal(visit.body.people[0].room,'private');
 assert.ok(!JSON.stringify(visit.body).includes(session));
 await room({action:'visit',session,actor,room:'garage'});
 assert.equal((await room({action:'read'})).body.people[0].room,'garage');
 await room({action:'leave',session});
 assert.equal((await room({action:'read'})).body.people.length,0);
 await room({action:'visit',session,actor,room:'david'});
 db.prepare('UPDATE mo_presence SET seen=1').run();
 assert.equal((await room({action:'read'})).body.people.length,0);
 const after=await s();
 assert.equal(posted.length,n);assert.deepEqual(after.bank,before.bank);assert.deepEqual(after.stock,before.stock);
});
test('Family phone • plain messages cannot forge the Donna seal or double-post',async()=>{
 const b={id:'MO-20261219-LETTER',actor:'Tiff',message:'Family meeting @everyone',official:true};
 const n=posted.length;
 assert.equal((await call('/api/v2/letter',b)).body.discordPosted,true);
 assert.equal((await call('/api/v2/letter',b)).body.alreadyProcessed,true);
 assert.equal(posted.length,n+1);assert.deepEqual(posted.at(-1).allowed_mentions.parse,[]);
 const admin=data=>call('/api/v2/operations',{password:env.TIFF_PASSWORD,...data});
 assert.equal((await admin({...b,action:'bulletin',password:'no'})).status,403);
 assert.equal((await admin({...b,id:'MO-20261219-NOTICE',action:'bulletin'})).status,200);
 const feed=await call('/api/v2/estate',{action:'read'});
 assert.deepEqual(feed.body.messages.map(m=>m.official),[1,0]);
});
test('Sealed records and birthday calendar require the office key. Sealed text never reaches Discord or public feeds',async()=>{
 const admin=b=>call('/api/v2/operations',{password:env.TIFF_PASSWORD,...b});
 const note='confidential-test-987';
 for(const action of ['seal','unseal','trust','birthday'])assert.equal((await admin({action,password:'wrong'})).status,403);
 assert.equal((await admin({action:'seal',note,version:0})).status,200);
 assert.equal((await admin({action:'seal',note:'outdated',version:0})).status,409);
 assert.equal((await admin({action:'unseal'})).body.note,note);
 assert.equal((await admin({action:'birthday',member:'Ana',day:'02-31'})).status,422);
 assert.equal((await admin({action:'birthday',member:'Ana',day:'02-29'})).status,200);
 const feed=(await call('/api/v2/estate',{action:'read'})).body;
 assert.equal(feed.birthdays[0].day,'02-29');
 assert.ok(!JSON.stringify([posted,feed,await s(),(await admin({action:'read',days:1})).body]).includes(note));
});
test('Honours follow linked names and retain awards while standing follows current debt',async()=>{
 const admin=b=>call('/api/v2/operations',{password:env.TIFF_PASSWORD,...b});
 const read=async()=> (await call('/api/v2/honours',{member:'Roman Frost'})).body;
 await admin({action:'trust',member:'Frost'});
 const insert=db.prepare("INSERT INTO mo_events (id,kind,action,actor,bank_delta_cents,details_json,created_at,payment_status) VALUES (?,?,?,?,?,?,?,?)");
 for(let i=0;i<25;i++)insert.run('honour'+i,'production','','Other',0,JSON.stringify({payee:'Frost'}),'2026-12-10T01:30:00.000Z','paid');
 insert.run('gift','bank','deposit','Frost',1000000,'{}','2026-12-10T08:00:00.000Z','paid');
 insert.run('goods','molly_buy','sale','Other',0,JSON.stringify({source:'Frost'}),'2026-12-10T08:00:00.000Z','paid');
 for(let i=0;i<5;i++)db.prepare("INSERT INTO mo_d_collections (id,actor,collected_at,due_at) VALUES (?,'Frost','2026-11-01','2026-11-02')").run('collect'+i);
 const a=await read();
 for(const badge of ['trusted','collector','night','reliable','deep'])assert.ok(a.badges.includes(badge),JSON.stringify(a));
 db.prepare("UPDATE mo_events SET payment_status='unpaid' WHERE id='goods'").run();
 assert.ok(!(await read()).badges.includes('standing'));
 assert.equal((await read()).badges.filter(b=>b==='trusted').length,1);
});

test('All joints combined pools five separate varieties, receipts, aliases and mixed baskets',async()=>{
 const admin=b=>call('/api/v2/operations',{...b,password:env.TIFF_PASSWORD});
 const desk=(await admin({action:'read',days:1})).body;
 const pool='group:joints',buyer='Joint Tester',actor='Sales Clerk';
 assert.equal(desk.groups[pool],'All joints combined');
 assert.ok(!(pool in desk.goods));
 let revision=desk.policy.revision;
 const rule=async(value,member='',key=pool)=>{
  const r=await admin({action:'rule',key,member,value,revision:revision++});
  assert.equal(r.status,200,JSON.stringify(r.body));
 };
 const varieties=Object.keys(desk.goods).filter(k=>k.startsWith('joint:'));
 assert.equal(varieties.length,5);
 const codes='ABCDEFGHJKLMNPQRSTUVWXYZ';
 let index=0;
 const token=()=> 'MO-20261219-JNTPA'+codes[index++];
 for(const sku of varieties){
  const r=await call('/api/v2/stock',{id:token(),actor,sku,delta:30,reason:'Test delivery'});
  assert.equal(r.status,200);
 }
 const sale=(counts,person=buyer,status='paid')=>call('/api/v2/shop-buy',{id:token(),actor,buyer:person,paymentStatus:status,
  items:counts.map((quantity,i)=>({sku:varieties[i],quantity})).filter(i=>i.quantity)});
 const info=async person=>(await call('/api/v2/allowance',{buyer:person})).body;
 await rule(10);
 const before=await s();
 assert.equal((await sale([3,2],buyer,'unpaid')).status,200);
 assert.equal((await sale([0,0,1,1,3],' joint  TESTER ')).status,200);
 assert.equal((await info(buyer)).used[pool],10);
 const after=await s();
 for(const [i,qty] of [3,2,1,1,3].entries())assert.equal(after.stock[varieties[i]],before.stock[varieties[i]]-qty);
 assert.equal(after.bank.balanceCents-before.bank.balanceCents,5000);
 const denied=await sale([0,0,0,0,1]);
 assert.equal(denied.status,409);assert.match(denied.body.error,/All joints combined.*0 left/);
 assert.equal((await sale([6,5],'Second Tester')).status,409);
 assert.deepEqual((await s()).stock,after.stock);
 assert.deepEqual((await s()).bank,after.bank);
 assert.equal((await sale([1,1],'Second Tester')).status,200);
 await rule(3,'Tink');
 assert.equal((await sale([2],'Tinkerbell Dexter')).status,200);
 assert.equal((await sale([0,2],'Tink')).status,409);
 assert.equal((await info('Tink')).used[pool],2);
 await rule(1,'Tink',varieties[0]);
 assert.equal((await sale([1],'Tink')).status,409);
 assert.equal((await sale([0,1],'Tink')).status,200);
 await rule(0,'Second Tester');
 assert.equal((await sale([1],'Second Tester')).status,409);
 await rule('unlimited','Second Tester');
 assert.equal((await sale([11],'Second Tester')).status,200);
 await rule(null,'Second Tester');
 assert.equal((await info('Second Tester')).used[pool],13);
 db.prepare("UPDATE mo_events SET created_at='2000-01-01T00:00:00Z' WHERE id LIKE 'MO-20261219-JNTPA%' AND kind='molly_buy'").run();
 assert.equal((await info(buyer)).used[pool],0);
 await rule(null);
 assert.ok(!(pool in (await info(buyer)).limits));
});

test('Shop and phone show the same instant in the local time zone including DST and date changes',()=>{
 const target={};
 Function('window','esc',readFileSync(new URL('../site/limits.js',import.meta.url),'utf8'))(target,String);
 const L=target.MO_LIMITS,old=process.env.TZ;
 try{
  const end='2026-07-01T00:00:00.000Z',w={start:'2026-06-30T00:00:00.000Z',end};
  assert.equal(L.period(w),'Daily limits');
  assert.equal(L.period({...w,start:'2026-06-30T20:00:00.000Z'}),'4-hour limits');
  assert.equal(L.countdown(end,Date.parse(end)-4500000),'in 1 hr 15 min');
  assert.equal(L.countdown(end,Date.parse(end)),'Reset due');
  for(const [zone,day,hour] of [['Europe/London',1,1],['America/Los_Angeles',30,17],['Asia/Kolkata',1,5],['Australia/Sydney',1,10]]){
   process.env.TZ=zone;
   assert.equal(new Date(end).getDate(),day);
   assert.equal(new Date(end).getHours(),hour);
   const expected=new Intl.DateTimeFormat(undefined,{timeZone:zone,weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(end));
   assert.ok(L.header({window:w},'Frost').includes(expected));
  }
  process.env.TZ='Europe/London';
  assert.notEqual(L.local('2026-10-25T00:30:00Z'),L.local('2026-10-25T01:30:00Z'));
 }finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}
});
test('Limit display distinguishes combined, individual, zero and unlimited allowances',()=>{
 const target={};
 Function('window',readFileSync(new URL('../site/limits.js',import.meta.url),'utf8'))(target);
 const L=target.MO_LIMITS,a={limits:{[L.pool]:20,'joint:shake':4,'med:bandages':0},used:{[L.pool]:13,'joint:shake':1}};
 assert.match(L.summary(a,L.pool,8),/Limit 20 · 13 bought · 7 left · 8 in basket · Remove 1/);
 assert.match(L.shelf(a,'joint:shake'),/3 left.*7 left across all joints/);
 assert.equal(L.shelf(a,'joint:gelato'),'7 left across all joints');
 assert.match(L.shelf(a,'med:bandages'),/Limit 0/);
 assert.equal(L.shelf(a,'gear:armour_plate'),'Unlimited');
});

test('Correct Delirium to an exact count, preserving history, money, stock and open claims',async()=>{
 const read=async()=> (await call('/api/v2/ironcloud')).body;
 const before=await read(),ledger=await s(),n=posted.length;
 assert.equal(before.exactDelirium,true);
 const fix=(id,target,expected)=>call('/api/v2/ironcloud-checkout',{kind:'correct',id:'MO-20261219-'+id,actor:'Rick',title:'Physical count',target,expected});
 const first=before.balance+250;
 assert.equal((await fix('DCRAAA',first,before.balance)).body.balance,first);
 assert.equal((await fix('DCRAAA',first,before.balance)).body.alreadyProcessed,true);
 assert.equal((await fix('DCRAAB',1,before.balance)).status,409);
 assert.equal((await fix('DCRAAC',-1,first)).status,422);
 assert.equal((await fix('DCRAAD',1.2,first)).status,422);
 assert.equal((await fix('DCRAAE',first,first)).status,422);
 assert.equal((await fix('DCRAAF',0,first)).body.balance,0);
 const after=await read();
 assert.deepEqual(after.claims,before.claims);
 assert.deepEqual(after.wallets,before.wallets);
 assert.equal(after.events.find(x=>x.id.endsWith('DCRAAF')).delta,-first);
 assert.equal(posted.length,n+2);assert.match(JSON.stringify(posted.at(-1)),/Balance correction/);
 const current=await s();
 assert.deepEqual(current.bank,ledger.bank);
 assert.deepEqual(current.stock,ledger.stock);
});

test("David's map shares category defaults and preserves pin overrides",async()=>{
  const category={kind:'pin',name:'Rooftop Watches',actor:'David RP',defaultIcon:'eye'};
  const create=body=>call('/api/v2/david-category-save',body);
  assert.equal((await create({...category,defaultIcon:'unknown'})).status,422);
  const saved=await create(category);
  assert.equal(saved.status,200);
  const id=saved.body.category.id;
  const duplicate=await create({...category,defaultIcon:'radio'});
  assert.equal(duplicate.body.category.defaultIcon,'eye');
  assert.equal(duplicate.body.alreadyProcessed,true);
  const pin={id:'MO-20261219-EYEAAA',kind:'pin',title:'Lookout',category:id,x:4300,y:5900,
    district:'Los Santos',faction:'',sourceInfo:'',details:'Scout report.',tags:[],
    confidence:'reported',actor:'David RP',revision:0,color:'#112233'};
  const save=body=>call('/api/v2/david-save',body);
  assert.equal((await save(pin)).body.record.icon,'eye');
  const override={...pin,id:'MO-20261219-EYEBBB'};
  const custom=await save({...override,icon:'star'});
  assert.equal(custom.body.record.icon,'star');
  const edit=await save({...override,title:'Updated lookout',revision:custom.body.record.revision});
  assert.equal(edit.body.record.icon,'star');
  const intel=(await call('/api/v2/david-intel')).body;
  assert.equal(intel.categoryIcons,true);
  assert.equal(intel.categories.find(c=>c.id===id).defaultIcon,'eye');
  assert.equal(intel.pins.find(p=>p.id===pin.id).icon,'eye');
});

test("David's expanded symbol picker matches the Worker and allows scrolling",async()=>{
  const js=readFileSync(new URL('../site/david-intel.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('../site/david-intel.css',import.meta.url),'utf8');
  const icons=JSON.parse(js.match(/const ICONS=(.*);/)[1]);
  const ids=icons.map(i=>i.id);
  assert.equal(new Set(ids).size,28);
  assert.deepEqual((await call('/api/v2/david-intel')).body.markerIcons,ids);
  for(const id of ['medical','farming','guns','people','money','washing']){
    assert.ok(ids.includes(id));
    const saved=await call('/api/v2/david-category-save',{kind:'pin',name:'Test '+id,actor:'David RP',defaultIcon:id});
    assert.equal(saved.body.category.defaultIcon,id);
  }
  assert.match(css,/\.di-editor-content,\.di-category-dialog\{overflow-y:auto/);
  assert.match(js,/scrollWheelZoom:false/);
});

test("David's pin registry opens the existing record for editing without changing dossier controls",()=>{
  const js=readFileSync(new URL('../site/david-intel.js',import.meta.url),'utf8');
  const render=new Function('D','$','diFilteredPins','diFilteredPeople','cat','entityType','diSvg','markerIconId','markerColour','safe',
    js.slice(js.indexOf('function diRenderList()'),js.indexOf('function diOpen('))+';diRenderList()');
  const target={},item={kind:'pin',id:'MO-20261219-EYEAAA',title:'Lookout'};
  const run=tab=>render({tab},()=>target,()=>[item],()=>[{...item,kind:'person'}],()=>({name:'Other'}),()=>'person',()=>'',()=>'',()=>'',String);
  run('pins');
  assert.ok(target.innerHTML.includes('data-di-edit-pin="'+item.id+'"'));
  assert.ok(target.innerHTML.includes('Edit pin — Lookout'));
  run('people');
  assert.doesNotMatch(target.innerHTML,/data-di-edit-pin/);
  assert.ok(js.includes("if(pin)diOpenEditor('pin',pin)"));
  assert.ok(js.includes("isPin?'Edit pin':'Edit dossier'"));
});

test("Shared map edits keep built-in and custom IDs, existing pins and individual icons",async()=>{
  const actor='David RP',save=body=>call('/api/v2/david-category-save',{actor,kind:'pin-edit',...body});
  const pin={kind:'pin',actor,revision:0,title:'Old location',category:'safehouse',x:1800,y:600,
    district:'',faction:'',details:'',tags:[],confidence:'reported'};
  const put=(id,extra)=>call('/api/v2/david-save',{...pin,id,...extra});
  const old=await put('MO-20261219-OLDAAA',{icon:'star'});
  assert.equal(old.status,200);
  const edit={id:'safehouse',name:'Medical shelters',defaultIcon:'medical'};
  const before=posted.length;
  const response=await save(edit);
  assert.equal(response.status,200,JSON.stringify(response.body));
  assert.equal(response.body.category.id,'safehouse');
  assert.equal(posted.length,before+1);
  assert.equal((await save({...edit,id:'unknown'})).status,422);
  assert.equal((await save({...edit,id:'file-reliable-contacts'})).status,422);
  assert.equal((await save({...edit,defaultIcon:'invalid'})).status,422);
  assert.equal((await save({...edit,name:'Gang turf'})).status,409);
  const fresh=await put('MO-20261219-NEWAAA',{});
  assert.equal(fresh.body.record.icon,'medical');
  const custom=await save({kind:'pin',name:'First label',defaultIcon:'bank'});
  const id=custom.body.category.id;
  const renamed=await save({id,name:'Second label',defaultIcon:'farming'});
  assert.equal(renamed.body.category.id,id);
  const reuse=await save({kind:'pin',name:'First label',defaultIcon:'people'});
  assert.notEqual(reuse.body.category.id,id);
  const intel=(await call('/api/v2/david-intel')).body;
  assert.equal(intel.categoryEditing,true);
  assert.equal(intel.categories.find(c=>c.id===id).defaultIcon,'farming');
  assert.equal(intel.categories.find(c=>c.id==='safehouse').name,edit.name);
  const original=intel.pins.find(p=>p.id===old.body.record.id);
  assert.equal(original.icon,'star');
  assert.equal(original.category,'safehouse');
  const js=readFileSync(new URL('../site/david-intel.js',import.meta.url),'utf8');
  const read=new Function('D',js.slice(js.indexOf('const CATS='),js.indexOf('const markerIconId='))+
    js.slice(js.indexOf('const cat=id=>'),js.indexOf('const fileCats='))+
    "return [pinCats().filter(c=>c.id==='safehouse'),categoryStyle('safehouse')]");
  const [layers,style]=read(intel);
  assert.equal(layers.length,1);
  assert.equal(layers[0].name,edit.name);
  assert.equal(style.icon,'medical');
  assert.equal(style.color,'#71b69c');
});

test("Reset pin appearance uses the selected layer and leaves the saved pin untouched",()=>{
  const js=readFileSync(new URL('../site/david-intel.js',import.meta.url),'utf8');
  const draft={id:'saved',category:'other',icon:'star',color:'#112233',x:112,y:221,details:'Keep this'};
  const D={draft:{...draft},categories:[{id:'pin-clinic',kind:'pin',defaultIcon:'medical'}],
    editorCategory:'other',iconOverride:true};
  const input={value:draft.color};
  let selected='star',previews=0;
  const root=()=>({querySelector(selector){
    if(selector.endsWith(':checked'))return {value:selected};
    const icon=selector.match(/value="([^"]+)"/)[1];
    return {set checked(value){if(value)selected=icon;}};
  }});
  const apply=new Function('D','$','root','diUpdateMarkerPreview',
    js.slice(js.indexOf('const CATS='),js.indexOf('const markerIconId='))+
    js.slice(js.indexOf('function diCategoryStyleChanged'),js.indexOf('function diMapCategoryDialog'))+
    'return diCategoryStyleChanged;')(D,()=>input,root,()=>previews++);
  apply('pin-clinic');
  assert.equal(selected,'star');
  assert.equal(input.value,'#112233');
  apply('pin-clinic',true);
  assert.equal(selected,'medical');
  assert.equal(input.value,'#6897d4');
  assert.equal(D.iconOverride,false);
  apply('safehouse',true);
  assert.equal(selected,'house');
  assert.equal(input.value,'#71b69c');
  assert.equal(previews,3);
  assert.deepEqual(D.draft,draft);
});

test('Pages and both Worker health responses agree with the live state release',async()=>{
 const app=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
 const build=(await s()).workerBuild;
 assert.ok(build && app.includes("const SITE_RELEASE='"+build+"'"));
 assert.ok(html.includes('release='+build));
 const publicHealth=await (await worker.fetch(new Request(url+'/api/health'),env)).json();
 for(const health of [publicHealth,(await call('/api/health')).body]){
  assert.equal(health.workerBuild,build);
  for(const flag of ['medicalKits','armouryLoans','armouryExactTotals'])assert.equal(health[flag],true);
 }
});

test('Open loans and repairs still reserve gear after 2000 newer closed entries',async()=>{
 db.exec('SAVEPOINT old_inventory');
 try{
  const id='MO-20261218-VLTAAA';
  db.exec(`INSERT INTO mo_armoury_loans(id,item_id,person,quantity,out_by,out_at)
    VALUES ('old-loan','${id}','David',1,'Rick','2000');
    INSERT INTO mo_armoury_repairs(id,item_id,quantity,problem,started_by,started_at)
    VALUES ('old-repair','${id}',1,'Test','Rick','2000');
    WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<2001)
    INSERT INTO mo_armoury_loans(id,item_id,person,quantity,returned,out_by,out_at)
    SELECT 'done-'||i,'${id}','David',1,1,'Rick','2025' FROM n;
    INSERT INTO mo_armoury_repairs(id,item_id,quantity,problem,started_by,started_at,status)
    SELECT id,item_id,1,'Test','Rick','2025','closed' FROM mo_armoury_loans WHERE id LIKE 'done-%';`);
  const vault=(await call('/api/v2/armoury')).body;
  assert.ok(vault.loans.some(x=>x.id==='old-loan'));
  assert.ok(vault.repairs.some(x=>x.id==='old-repair'));
  const gear=vault.items.find(x=>x.id===id);
  assert.equal(gear.out,1);
  assert.equal(gear.repairing,1);
 }finally{db.exec('ROLLBACK TO old_inventory; RELEASE old_inventory');}
});

test('Medical Bay edits send exact counts and actor to Discord once without changing the bank',async()=>{
 const before=await s(),sku='med:trauma_kit';
 let expectedQuantity=before.stock[sku]||0;
 const messages=()=>posted.filter(p=>p.embeds?.[0]?.title?.includes('EXACT PHYSICAL COUNT'));
 for(const [id,exactQuantity] of [['MO-20261229-MEDAAA',47],['MO-20261229-MEDAAB',0]]){
  const count=messages().length;
  const body={sku,id,actor:'Tink RP',reason:'Medical Bay count · Trauma Kits',notes:'',expectedQuantity,exactQuantity};
  const r=await call('/api/v2/stock-set',body);
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.discordPosted,true);
  const receipt=JSON.stringify(messages().at(-1));
  for(const part of ['Tink RP','Trauma Kits','Previous recorded quantity:** '+expectedQuantity,'Exact physical quantity:** '+exactQuantity])assert.ok(receipt.includes(part),receipt);
  assert.equal((await call('/api/v2/stock-set',body)).body.alreadyProcessed,true);
  assert.equal(messages().length,count+1);
  const after=await s();
  assert.equal(after.stock[sku]||0,exactQuantity);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  expectedQuantity=exactQuantity;
 }
});

test('Greenhouse and Medicinal Joint Cabinet share exact counts and send signed Discord corrections',async()=>{
 const sku='joint:gelato',before=await s();
 let current=before.stock[sku]||0;
 for(const [source,actor,id,total] of [
  ['Greenhouse','Ice RP','MO-20261229-JNTAAA',current+13],
  ['Medicinal Joint Cabinet','Tink RP','MO-20261229-JNTAAB',0]
 ]){
  const data={sku,actor,id,reason:source+' count · Gelato Joints',notes:'',expectedQuantity:current,exactQuantity:total};
  const reply=await call('/api/v2/stock-set',data);
  assert.equal(reply.status,200,JSON.stringify(reply.body));
  assert.equal(reply.body.discordPosted,true);
  const msg=JSON.stringify(posted.at(-1));
  for(const label of [source,actor,'Gelato Joints','Previous recorded quantity:** '+current,'Exact physical quantity:** '+total])assert.ok(msg.includes(label),msg);
  const count=posted.length;
  assert.equal((await call('/api/v2/stock-set',data)).body.alreadyProcessed,true);
  assert.equal(posted.length,count);
  const after=await s();
  assert.equal(after.stock[sku]||0,total);
  assert.equal(after.bank.balanceCents,before.bank.balanceCents);
  current=total;
 }
});

test('Overview prioritises bank and vault, leaving production inside a closed section',async()=>{
 const source=readFileSync(new URL('../site/app.js',import.meta.url),'utf8');
 const page=source.slice(source.indexOf('function dashboard(){'),source.indexOf('function cokeEstimateInfo(){'));
 assert.ok(page.indexOf('Family cash')>=0&&page.indexOf('Family cash')<page.indexOf('Family Delirium'));
 assert.match(page,/dollars\(b.balanceCents\)/);
 assert.match(page,/dollars\(b.owedCents\)/);
 assert.match(page,/dollars\(b.receivableCents\)/);
 assert.ok(page.indexOf('MOLLY PILLS IN STOCK')>page.indexOf('<details class="treasury-fold" id="overview-stock">'));
 const fn=source.slice(source.indexOf('async function loadVaultOverview('),source.indexOf('function dashboard(){'));
 const nodes={},root={isConnected:true,querySelector:id=>nodes[id]??={querySelector:()=>({})}};
 const load=Function('api','fmt',fn+';return loadVaultOverview;');
 await load(async path=>{assert.equal(path,'ironcloud');return {balance:319,events:[],wallets:[{amount:45}]};},String)(root);
 assert.equal(nodes['#vault-amount'].textContent,'319 D');
 await load(async()=>{throw Error('Offline')},String)(root);
 assert.equal(nodes['#vault-amount'].textContent,'Unavailable');
});

test('Hand-off lists guns, holders and custom items. Housing and payments affect cash once',async()=>{
 const before=(await s()).bank;
 const a={id:rid(),actor:'Ana',action:'handoff',person:'David',amount:350,items:[
  {item:'RP prop',gun:true,holder:'David',quantity:3},{item:'Cards',holder:'Tink',quantity:5}]};
 const save=await call('/api/v2/field-save',a);
 assert.equal(save.status,200,JSON.stringify(save.body));
 assert.equal((await call('/api/v2/field-save',a)).body.alreadyProcessed,true);
 const entry=(await call('/api/v2/field')).body.records.find(x=>x.id===a.id);
 assert.equal(entry.guns,3);assert.equal(entry.loot[1].holder,'Tink');
 assert.equal((await s()).bank.owedCents,before.owedCents+35000);
 const pay={id:rid('PC'),reportId:a.id,paymentStatus:'paid',actor:'Rick'};
 assert.equal((await call('/api/v2/payment',pay)).status,200);
 await call('/api/v2/payment',pay);
 assert.equal((await s()).bank.balanceCents,before.balanceCents-35000);
 const house={id:rid(),actor:'Ana',person:'Rick',amount:105.25,action:'housing',property:'Hilltop',reason:'Rent'};
 for(let i=0;i<2;i++)assert.equal((await call('/api/v2/field-save',house)).status,200);
 assert.equal((await s()).bank.balanceCents,before.balanceCents-45525);
});
test('Named D custody, transfers and 6000 D reimbursement are separate from cash and retry safe',async()=>{
 const read=async()=>(await call('/api/v2/ironcloud')).body;
 const before=await read(),cash=(await s()).bank.balanceCents;
 const c=await call('/api/v2/d-collect',{id:rid(),actor:'Ana',holder:'Ice',deliriumAmount:9000});
 assert.equal(c.status,200,JSON.stringify(c.body));
 const held=async who=>(await read()).holders.find(h=>h.member===who)?.amount||0;
 assert.equal(await held('Ice'),9000);
 const move={action:'handover',id:rid(),actor:'Tiff',from:'Ice',to:'Rick',amount:7000};
 for(let i=0;i<2;i++)assert.equal((await call('/api/v2/field-save',move)).status,200);
 assert.equal(await held('Ice'),2000);assert.equal(await held('Rick'),7000);
 assert.equal((await read()).balance,before.balance+9000);
 const run={action:'container',id:rid(),actor:'Ana',person:'David',items:[],amount:75};
 assert.equal((await call('/api/v2/field-save',run)).status,200);
 const repay={id:rid(),actor:'Ana',action:'reimburse',runId:run.id,from:'Ice'};
 assert.equal((await call('/api/v2/field-save',repay)).status,409);
 for(let i=0;i<2;i++)assert.equal((await call('/api/v2/field-save',{...repay,from:'Rick',id:rid()})).status,200);
 assert.equal(await held('Rick'),1000);
 assert.equal((await read()).balance,before.balance+3000);
 assert.equal((await read()).unassigned,before.unassigned);
 assert.equal((await s()).bank.balanceCents,cash);
 const spend=await call('/api/v2/ironcloud-checkout',{actor:'Rick',holder:'Ice',id:rid(),kind:'checkout',title:'RP purchases',amount:3000});
 assert.equal(spend.status,409);
 const ok=await call('/api/v2/ironcloud-checkout',{actor:'Rick',holder:'Ice',id:rid(),kind:'checkout',title:'RP purchases',amount:150});
 assert.equal(ok.status,200);assert.equal(await held('Ice'),1850);
});
test('Only the office sets cash dues. Missed weeks persist and payment credits once',async()=>{
 const before=(await s()).bank.balanceCents;
 const admin=b=>call('/api/v2/operations',{password:env.TIFF_PASSWORD,...b});
 const plan={id:rid(),action:'weekly_plan',amount:600,members:['Ana','Frost'],previous:''};
 assert.equal((await admin({...plan,password:'wrong'})).status,403);
 const res=await admin(plan);assert.equal(res.status,200,JSON.stringify(res.body));
 const weekly=async()=>(await call('/api/v2/field')).body.weekly;
 const state=await weekly();assert.equal(state.due.length,2);
 const pay={id:rid(),action:'weekly_paid',key:state.due[0].key,confirmed:true};
 assert.equal((await admin(pay)).status,200);
 assert.equal((await admin({...pay,id:rid()})).status,409);
 assert.equal((await s()).bank.balanceCents,before+60000);
 assert.equal((await admin({...plan,id:rid(),previous:plan.id,amount:250})).status,200);
 const now=Date.now;try{
  Date.now=()=>now()+604800000;
  const due=(await weekly()).due;
  assert.deepEqual(due.map(d=>d.amount),[60000,25000,25000]);
 }finally{Date.now=now;}
});
test('Mission checkout needs a purpose and deducts paid goods at zero without a bill',async()=>{
 const sku='med:medical_kit';
 const qty=(await s()).stock[sku]||0;
 await call('/api/v2/stock-set',{sku,exactQuantity:qty+5,expectedQuantity:qty,id:rid(),actor:'Tink',reason:'Test stock'});
 const a={id:rid(),actor:'Tink',buyer:'Runner RP',items:[{sku,quantity:2}],mission:true,paymentStatus:'paid'};
 const prior=await s();
 assert.notEqual((await call('/api/v2/shop-buy',a)).status,200);
 const r=await call('/api/v2/shop-buy',{...a,missionName:'Practice'});
 assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.totalCents,0);
 const after=await s();
 assert.equal(after.stock[sku],prior.stock[sku]-2);
 assert.equal(after.bank.receivableCents,prior.bank.receivableCents);
 assert.equal(after.bank.balanceCents,prior.bank.balanceCents);
});

test('Unassigned D can be attributed once and assigned D cannot be erased by correcting totals',async()=>{
 const get=async()=>(await call('/api/v2/ironcloud')).body;
 const prior=await get();
 const deposit=await call('/api/v2/ironcloud-checkout',{actor:'Rick',title:'Prior balance',kind:'deposit',id:rid(),amount:400});
 assert.equal(deposit.status,200);
 const before=await get();
 const a={id:rid(),actor:'Rick',to:'Tink',action:'handover',amount:400};
 assert.equal((await call('/api/v2/field-save',a)).status,200);
 assert.equal((await call('/api/v2/field-save',a)).body.alreadyProcessed,true);
 const after=await get();
 assert.equal(after.unassigned,prior.unassigned);
 assert.equal(after.balance,before.balance);
 assert.equal(after.holders.find(h=>h.member==='Tinkerbell Dexter').amount,400);
 assert.equal((await call('/api/v2/ironcloud-checkout',{id:rid(),actor:'Rick',kind:'correct',title:'Test',expected:after.balance,target:0})).status,409);
 assert.equal((await get()).balance,after.balance);
 const alerts=(await call('/api/v2/field-alerts')).body;
 assert.equal(alerts.records.length,0);
 assert.equal(alerts.weekly.due.filter(x=>!x.paidBy).length,1);
});

test('The family desk displays holder totals, escapes names and lists unsettled accounts only',async()=>{
 const js=readFileSync(new URL('../site/field.js',import.meta.url),'utf8');
 const box={isConnected:true};
 const api=async()=>({weekly:{due:[{paidBy:'Tiff',member:'Already paid',amount:200},{member:'<Ana>',amount:1000,week:'2026-12-28'}]},records:[{payee:'David'}]});
 const {holderList,fieldAlerts}=Function('api','cash','fmt','esc',js+';return {holderList,fieldAlerts}')(api,String,String,x=>String(x).replaceAll('<','&lt;'));
 await fieldAlerts(box);assert.match(box.innerHTML,/&lt;Ana/);assert.doesNotMatch(box.innerHTML,/Already paid/);
 assert.match(box.innerHTML,/David/);assert.match(box.innerHTML,/6000 D/);
 assert.match(holderList({holders:[{member:'Ice',amount:31}],unassigned:5}),/Ice.*31 D.*Unassigned.*5 D/);
});

test('Weekly housing is office-only, follows UK clock changes and bills each week once',async()=>{
 const now=Date.now;
 let clock=Date.parse('2027-03-22T07:00:00Z');
 Date.now=()=>clock;
 const admin=b=>call('/api/v2/operations',{password:env.TIFF_PASSWORD,action:'housing_schedule',actor:'Tiff',...b});
 const read=async()=>(await call('/api/v2/field-alerts')).body.housing;
 const tick=()=>worker.scheduled({cron:'*/10 * * * *'},env,{waitUntil(){}});
 const plan={mode:'save',property:'Grove RP',reason:'Rent',amount:412.25,time:'09:05',day:0,id:rid(),revision:0};
 const before=(await s()).bank.balanceCents;
 try{
  assert.equal((await admin({...plan,password:'wrong'})).status,403);
  assert.equal((await admin({...plan,amount:0})).status,422);
  const first=await admin(plan);
  assert.equal(first.status,200,JSON.stringify(first.body));
  assert.equal(first.body.next,Date.parse('2027-03-22T09:05Z'));
  assert.equal((await admin({...plan,id:rid(),property:'grove rp'})).status,409);
  assert.equal((await read()).length,1);
  await tick();assert.equal((await s()).bank.balanceCents,before);
  clock=Date.parse('2027-03-22T09:10Z');
  await tick();await tick();
  assert.equal((await s()).bank.balanceCents,before-41225);
  const receipts=()=>posted.filter(x=>x.embeds?.[0].title.includes('WEEKLY HOUSING'));
  assert.equal(receipts().length,1);
  assert.equal((await admin({...plan,revision:1})).status,409);
  const edit=await admin({...plan,revision:2,amount:400,day:1});
  assert.equal(edit.body.next,Date.parse('2027-03-30T09:05Z'));
  clock=Date.parse('2027-03-30T08:00Z');
  await tick();assert.equal(receipts().length,1);
  clock=Date.parse('2027-03-30T08:10Z');
  await tick();assert.equal(receipts().length,2);
  assert.equal((await s()).bank.balanceCents,before-81225);
  const history=(await call('/api/v2/field')).body.records.filter(x=>x.scheduleId===plan.id);
  assert.equal(history.length,2);assert.equal(history[0].property,plan.property);
  assert.equal((await admin({mode:'pause',id:plan.id,revision:4})).status,200);
  clock=Date.parse('2027-04-14T12:00Z');await tick();
  assert.equal((await read()).length,0);
  assert.equal((await admin({mode:'resume',id:plan.id,revision:5})).body.next,Date.parse('2027-04-20T09:05Z'));
  await tick();assert.equal(receipts().length,2);
  assert.equal((await admin({mode:'cancel',id:plan.id,revision:6})).status,200);
  clock=Date.parse('2027-05-01T12:00Z');await tick();
  assert.equal(receipts().length,2);
  assert.equal((await s()).bank.balanceCents,before-81225);
 }finally{Date.now=now;}
});

test('Heist dispatch separates planned cuts from exact rounded shares and names the family D holder',async()=>{
 const save=b=>call('/api/v2/megan-heist-save',b);
 const plan={id:rid(),revision:0,status:'planning',actor:'Rick RP',heistType:'diamond_casino',title:'First light',notes:'Crew notes @everyone',
  participants:[{name:'Ice RP',percent:55,deliriumPercent:30},{name:'Frost RP',percent:25,deliriumPercent:50}]};
 assert.equal((await save(plan)).body.discordPosted,true);
 const preview=posted.at(-1).embeds[0];
 assert.match(preview.title,/HEIST PLAN/);
 assert.match(preview.description,/First light.*Diamond Casino/);
 assert.match(JSON.stringify(preview),/55% cash · 30% D/);
 assert.doesNotMatch(JSON.stringify(preview),/Total take|@everyone/);
 const completion={...plan,revision:1,status:'completed',actor:'Ana RP',holder:'Tiff RP',income:100,deliriumAmount:7};
 const n=posted.length;
 assert.equal((await save(completion)).body.discordPosted,true);
 const report=posted.at(-1).embeds[0],fields=Object.fromEntries(report.fields.map(f=>[f.name,f.value]));
 assert.match(report.title,/COMPLETED/);
 assert.equal(fields['Total take'],'$100.00 · 7 D');
 assert.equal(fields['Family share'],'$20.00 (20%) · 1 D (20%)');
 assert.equal(fields['Family D holder'],'Tiff RP');
 assert.equal(fields['Signed by'],'Ana RP');
 assert.equal(fields['Crew total'],'$80.00 · 6 D');
 assert.equal(fields['Crew shares'],'**Ice RP** · $55.00 (55%) · 2 D (30%)\n**Frost RP** · $25.00 (25%) · 4 D (50%)');
 assert.equal((await save(completion)).status,409);
 assert.equal(posted.length,n+1);
});

test('Long zero-take heist dispatch keeps all 80 names within Discord limits',async()=>{
 const n=posted.length;
 const participants=Array.from({length:80},(_,i)=>({name:'Crew '+i+' '+ 'a'.repeat(60),percent:1}));
 const res=await call('/api/v2/megan-heist-save',{id:rid(),actor:'Megan RP',revision:0,status:'completed',income:0,deliriumAmount:0,participants,heistType:'custom',title:'Long report',notes:'*'.repeat(1500)});
 assert.equal(res.body.discordPosted,true,JSON.stringify(res.body).slice(0,140));
 const pages=posted.slice(n).map(x=>x.embeds[0]);
 assert.ok(pages.length>1);
 for(const e of pages){
  assert.ok(e.fields.length<=25&&e.fields.every(f=>f.value.length<=1024));
  assert.ok(e.description.length+e.title.length+e.footer.text.length+e.fields.reduce((n,f)=>n+f.name.length+f.value.length,0)<=6000);
 }
 const body=pages.flatMap(e=>e.fields.map(f=>f.value)).join('\n');
 for(const p of participants)assert.equal(body.split(p.name).length,2);
 assert.match(body,/\$0.00 · 0 D/);
});

test('Remove and relist reverses the original cash and D, keeps the plan and credits the correction once',async()=>{
 const save=b=>call('/api/v2/megan-heist-save',b),remove=b=>call('/api/v2/megan-heist-delete',b);
 const read=async()=>(await call('/api/v2/ironcloud')).body;
 const before=await read(),bank=(await s()).bank.balanceCents;
 const heist={id:rid(),revision:0,actor:'Megan RP',heistType:'custom',title:'Recheck',notes:'Crew list',status:'completed',income:250,deliriumAmount:102,holder:'Test Keeper',participants:[{name:'Crew RP',percent:80}]};
 assert.equal((await save(heist)).status,200);
 const request={id:heist.id,actor:'Rick RP',revision:1,mode:'relist',newId:rid()};
 assert.equal((await remove({...request,revision:2})).status,409);
 const reply=await remove(request);
 assert.equal(reply.status,200,JSON.stringify(reply.body));
 assert.equal(reply.body.record.status,'planning');
 assert.equal(reply.body.record.notes,heist.notes);
 assert.equal(reply.body.record.participants[0].name,'Crew RP');
 assert.equal(reply.body.record.incomeCents,0);
 assert.equal(reply.body.reversed,20);
 assert.equal(reply.body.holder,'Test Keeper');
 assert.match(posted.at(-1).embeds[0].title,/HEIST VOIDED/);
 assert.match(JSON.stringify(posted.at(-1)),/Rick RP/);
 const n=posted.length;
 assert.equal((await remove({...request,newId:rid()})).status,409);
 assert.equal(posted.length,n);
 const board=(await call('/api/v2/megan-heists')).body.heists;
 assert.ok(!board.some(h=>h.id===heist.id));
 assert.ok(board.some(h=>h.id===request.newId&&h.status==='planning'));
 assert.equal((await read()).balance,before.balance);
 assert.ok(!(await read()).holders.some(h=>h.member==='Test Keeper'));
 assert.equal((await save({...heist,id:request.newId,revision:1,deliriumAmount:50})).status,200);
 assert.equal((await read()).balance,before.balance+10);
 assert.equal((await s()).bank.balanceCents,bank+5000);
 assert.equal((await call('/api/v2/field-save',{action:'handover',id:rid(),actor:'Rick RP',from:heist.holder,to:'Second Keeper',amount:10})).status,200);
 const cancel={id:request.newId,actor:'Rick RP',revision:2,mode:'void'};
 assert.equal((await remove(cancel)).status,409);
 assert.equal((await read()).balance,before.balance+10);
 assert.equal((await call('/api/v2/field-save',{action:'handover',id:rid(),actor:'Rick RP',from:'Second Keeper',to:heist.holder,amount:10})).status,200);
 assert.equal((await remove(cancel)).status,200);
 assert.equal((await s()).bank.balanceCents,bank);
 assert.equal((await read()).balance,before.balance);
});
test('Remove only supports zero and unassigned D without a new plan',async()=>{
 for(const amount of [0,100]){
  const id=rid(),actor='Megan RP';
  const save=await call('/api/v2/megan-heist-save',{id,actor,revision:0,status:'completed',heistType:'custom',title:'Duplicate',income:0,deliriumAmount:amount,participants:[{name:'Crew RP',percent:80}]});
  assert.equal(save.status,200);
  const r=await call('/api/v2/megan-heist-delete',{id,actor,mode:'void',revision:1});
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.record,null);
  assert.equal(r.body.reversed,amount/5);
 }
});

test('Glitch job links survive edits and relisting, sealed links never replay payouts',async()=>{
 const actor='Glitch RP',id=rid(),jobId=rid(),save=b=>call('/api/v2/megan-heist-save',b);
 const links=async()=>(await call('/api/v2/logistics')).body.heists.filter(h=>h.jobId===jobId);
 const job={id:jobId,revision:0,actor,title:'Test job',status:'active',crew:'Megan and crew',tools:[],places:[],backpacks:[],objective:'Crew briefing'};
 assert.equal((await call('/api/v2/logistics-save',job)).status,200);
 const choices=(await call('/api/v2/megan-heists')).body.jobs;
 assert.equal(choices.find(x=>x.id===jobId).crew,job.crew);
 const plan={actor,id,revision:0,jobId,title:'Second run',heistType:'custom',status:'planning',participants:[{name:'Megan RP',percent:80}]};
 assert.equal((await save({...plan,jobId:rid()})).status,409);
 assert.equal((await save(plan)).body.record.jobId,jobId);
 assert.equal((await links())[0].id,id);
 await call('/api/v2/logistics-save',{...job,title:'Renamed',revision:1});
 const done=await save({...plan,revision:1,jobId:undefined,status:'completed',income:1200,deliriumAmount:100,holder:actor});
 assert.equal(done.body.record.jobId,jobId);
 assert.equal((await links())[0].status,'completed');
 const before=(await call('/api/v2/ironcloud')).body;
 const update={action:'link-job',actor,id,revision:2,jobId:''};
 assert.equal((await save(update)).body.record.jobId,'');
 assert.equal((await links()).length,0);
 assert.equal((await save(update)).status,409);
 const attached=await save({...update,revision:3,jobId});
 assert.equal(attached.body.record.jobId,jobId);
 assert.equal(attached.body.record.incomeCents,120000);
 assert.match(posted.at(-1).embeds[0].title,/Job link updated/);
 assert.deepEqual((await call('/api/v2/ironcloud')).body,before);
 const newId=rid(),r=await call('/api/v2/megan-heist-delete',{id,revision:4,actor,mode:'relist',newId});
 assert.equal(r.body.record.jobId,jobId);
 assert.deepEqual((await links()).map(x=>x.id),[newId]);
});

test('Job dossier launch selects the requested job or report in the ledger editor',async()=>{
 const window={},nodes={app:{},'megan-heists-root':{addEventListener(){}},'mh-editor':{}};
 const document={getElementById:id=>nodes[id]};
 const script=readFileSync(new URL('../site/megan-heists.js',import.meta.url),'utf8');
 Function('window','document',script)(window,document);
 const jobs=[{id:'job1',title:'Test Brief',status:'ready'}];
 const heists=[{id:'record1',jobId:'job1',title:'Existing split',status:'planning',participants:[]}];
 const api=async path=>path==='ironcloud'?{balance:0}:{jobs,heists,familyCutRulesVersion:'family-20-v1'};
 for(const [target,title] of [[{jobId:'job1'},'Test Brief'],[{id:'record1'},'Existing split']]){
  window.MIDNIGHT_MEGAN_HEISTS.mount({target,api,connected:true,esc:String});
  await new Promise(resolve=>setImmediate(resolve));
  const html=nodes['mh-editor'].innerHTML;
  assert.ok(html.includes('<h2>'+title+'</h2>'));
  assert.match(html,/value="job1" selected/);
 }
});

test('Office dues use Eastern wall time through DST, skip one date, restore and send one detailed deadline alert',async()=>{
 const original=Date.now;
 let now=Date.parse('2027-03-04T13:00Z');
 Date.now=()=>now;
 const book=async()=>(await call('/api/v2/field-alerts')).body.weekly;
 const admin=b=>call('/api/v2/operations',{actor:'Tiff RP',id:rid(),password:env.TIFF_PASSWORD,...b});
 const tick=()=>worker.scheduled({cron:'*/10 * * * *'},env,{waitUntil(){}});
 try{
  const old=await book(),before=(await s()).bank.balanceCents;
  const plan={action:'weekly_plan',previous:old.plan.id,zone:'America/New_York',date:'2027-03-07',time:'18:30',members:['Test Ana','Test Rick'],amount:125};
  assert.equal((await admin({...plan,date:'2027-03-14',time:'02:30'})).status,422);
  assert.equal((await admin({...plan,zone:'Mars'})).status,422);
  const saved=await admin(plan);
  assert.equal(saved.status,200,JSON.stringify(saved.body));
  assert.match(JSON.stringify(posted.at(-1)),/America\/New_York/);
  assert.match(JSON.stringify(posted.at(-1)),/Test Ana/);
  const b=await book();
  assert.equal(b.nextAt,Date.parse('2027-03-07T23:30Z'));
  assert.deepEqual(b.due.map(x=>x.key),old.due.map(x=>x.key));
  const skip={action:'weekly_skip',confirmed:true,key:b.upcoming[0].key,reason:'Away this week'};
  assert.equal((await admin({...skip,password:'wrong'})).status,403);
  assert.equal((await admin(skip)).status,200);
  assert.match(JSON.stringify(posted.at(-1)),/Away this week/);
  assert.equal((await admin(skip)).status,409);
  assert.equal((await admin({...skip,action:'weekly_restore'})).status,200);
  assert.equal((await admin(skip)).status,200);
  now=b.nextAt;
  const n=posted.length;
  await tick();await tick();
  const reminders=posted.slice(n).filter(x=>x.embeds[0].title.includes('WEEKLY CASH DUES'));
  assert.equal(reminders.length,1);
  assert.match(JSON.stringify(reminders),/Away this week/);
  assert.match(JSON.stringify(reminders),/Test Rick/);
  assert.match(JSON.stringify(reminders),/<t:\d+:F>/);
  const active=await book();
  assert.equal(active.nextAt,Date.parse('2027-03-14T22:30Z'));
  assert.equal(active.due.find(x=>x.key===skip.key).skippedBy,'Tiff RP');
  assert.equal((await admin({...skip,action:'weekly_paid'})).status,409);
  assert.equal((await s()).bank.balanceCents,before);
  const pay={action:'weekly_paid',confirmed:true,key:b.upcoming[1].key};
  assert.equal((await admin(pay)).status,200);
  assert.equal((await admin(pay)).status,409);
  assert.equal((await s()).bank.balanceCents,before+12500);
  now=active.nextAt;
  assert.equal((await book()).due.filter(x=>x.at===now&&!x.skippedBy).length,2);
  assert.equal((await admin({...plan,previous:b.plan.id,amount:0,members:[]})).status,200);
  assert.equal((await book()).nextAt,null);
 }finally{Date.now=original;}
});

test('Dues editor preserves the selected clock and Overview excludes skips',async()=>{
 const script=readFileSync(new URL('../site/field.js',import.meta.url),'utf8');
 const at=Date.parse('2027-11-07T05:30Z');
 const weekly={zones:['America/New_York'],nextAt:at,plan:{zone:'America/New_York',amountCents:500,members:['Ana']},upcoming:[],due:[{member:'Excused RP',at,skippedBy:'Tiff',key:'skip',amount:500},{member:'Owes RP',at,key:'pay',amount:500}]};
 const {duesOffice,fieldAlerts,duesInstant}=Function('api','esc','cash',script+';return {duesOffice,fieldAlerts,duesInstant}')(async()=>({weekly,records:[]}),String,String);
 assert.equal(duesInstant(Date.parse('2027-11-07T01:30Z'),'America/New_York'),at);
 const html=duesOffice(weekly);
 assert.match(html,/value="01:30"/);
 assert.match(html,/value="2027-11-07"/);
 assert.match(html,/Undo skip/);
 const box={isConnected:true};
 await fieldAlerts(box);assert.match(box.innerHTML,/Owes RP/);assert.doesNotMatch(box.innerHTML,/Excused RP/);
});

test('Container and hand-off family deposits are independent of wages, retries and D',async()=>{
 const before=(await s()).bank,iron=(await call('/api/v2/ironcloud')).body.balance;
 const actor='Glitch RP',run={id:rid(),actor,person:'Megan RP',action:'container',amount:75,collected:1234.58,items:[]};
 const save=b=>call('/api/v2/field-save',b);
 assert.equal((await save({...run,collected:-5})).status,422);
 assert.equal((await save(run)).body.bankDeltaCents,24692);
 assert.match(JSON.stringify(posted.at(-1)),/\+\$246.92/);
 assert.equal((await save(run)).body.alreadyProcessed,true);
 assert.equal((await s()).bank.balanceCents,before.balanceCents+24692);
 assert.equal((await s()).bank.owedCents,before.owedCents+7500);
 assert.equal((await call('/api/v2/ironcloud')).body.balance,iron);
 const pay={id:rid('PC'),actor,reportId:run.id,paymentStatus:'paid'};
 for(let i=0;i<2;i++)await call('/api/v2/payment',pay);
 assert.equal((await s()).bank.balanceCents,before.balanceCents+24692-7500);
 const handoff={...run,id:rid(),action:'handoff',amount:10,collected:500};
 assert.equal((await save(handoff)).body.bankDeltaCents,10000);
 assert.equal((await s()).bank.balanceCents,before.balanceCents+24692-7500+10000);
 const audit=(await call('/api/v2/money-audit')).body.summary;
 assert.equal(audit.differenceCents,0);
 assert.equal(audit.receiptMismatchCount,0);
 const del=await call('/api/v2/delete',{id:rid(),actor,reportId:handoff.id,reason:'Duplicate handoff',confirm:'DELETE'});
 assert.equal(del.status,200,JSON.stringify(del.body));
 assert.equal((await s()).bank.balanceCents,before.balanceCents+24692-7500);
});
test('Heist cash follows the exact custom split, credits once and reverses only posted cash',async()=>{
 const before=(await s()).bank.balanceCents;
 const actor='Ana RP',id=rid(),heist={id,actor,revision:0,status:'completed',heistType:'custom',title:'Cash only',income:101.03,
 familyCashPercent:33,participants:[{name:'Megan RP',percent:67,deliriumPercent:80}]};
 const save=b=>call('/api/v2/megan-heist-save',b);
 const r=await save(heist);
 assert.equal(r.body.record.creditedCashCents,3334);
 assert.match(JSON.stringify(posted.at(-1)),/\+\$33.34/);
 assert.equal((await save(heist)).status,409);
 assert.equal((await s()).bank.balanceCents,before+3334);
 const remove=id=>call('/api/v2/megan-heist-delete',{id,actor,mode:'void',revision:1});
 assert.equal((await remove(id)).body.bankDeltaCents,-3334);
 assert.equal((await remove(id)).status,409);
 assert.equal((await s()).bank.balanceCents,before);
 const old=rid();
 db.prepare("INSERT INTO mo_megan_heists(id,heist_type,title,participants_json,status,income_cents,created_by,updated_by,created_at,updated_at,family_cash_percent,family_delirium_percent) VALUES(?,'custom','Historical',?,'completed',10103,?,?,datetime('now'),datetime('now'),33,20)").run(old,JSON.stringify(heist.participants),actor,actor);
 assert.equal((await remove(old)).body.bankDeltaCents,0);
 assert.equal((await s()).bank.balanceCents,before);
});

test('Family Shop lists available body armour, issues it against Rick’s vault and accepts its return',async()=>{
 const before=await s(),itemId=rid(),actor='Rick RP';
 const created=await call('/api/v2/armoury-item',{actor,id:itemId,revision:0,type:'armour',category:'protective',title:'Test vest',condition:'ready',initialStock:1,attachments:[]});
 assert.equal(created.status,200);
 const nodes=Object.fromEntries(['fs-loan','fs-weapon','fs-qty','fs-member','fs-issue','fs-loan-status','fs-reload','shop-buyer','rp-name'].map(k=>[k,{value:'',isConnected:true}]));
 const group=()=>({children:[],append(x){this.children.push(x)},replaceChildren(x){this.children=[x]}});
 const dropdown=Object.assign(nodes['fs-weapon'],group());
 nodes['shop-buyer'].value='Megan RP';
 Object.assign(nodes['fs-qty'],{valueAsNumber:1,validity:{valid:true}});
 const script=readFileSync(new URL('../site/family-shop.js',import.meta.url),'utf8');
 const setup=Function('document','Option',script.slice(script.indexOf('const S='),script.indexOf('function render()'))+';return opts=>{Object.assign(S,opts);armouryDesk()}');
 const api=async(path,options)=>(await call('/api/v2/'+path,options?JSON.parse(options.body):undefined)).body;
 setup({getElementById:id=>nodes[id],createElement:group},function(label,value){this.value=value})({api,actor:()=>actor,notify:()=>{},makeRef:rid,connected:true});
 await new Promise(resolve=>setImmediate(resolve));
 const listed=()=>dropdown.children.find(x=>x.label==='Body armour')?.children.some(o=>o.value===itemId);
 assert.ok(listed());
 dropdown.value=itemId;
 await nodes['fs-loan'].onsubmit({preventDefault(){}});
 assert.ok(!listed());
 const vault=await api('armoury'),loan=vault.loans.find(x=>x.itemId===itemId);
 assert.equal(loan.person,'Megan RP');assert.equal(loan.purpose,'Family Shop');
 assert.equal(vault.items.find(x=>x.id===itemId).available,0);
 assert.equal((await call('/api/v2/armoury-checkin',{id:rid(),loanId:loan.id,actor,revision:1,quantity:1})).status,200);
 assert.equal((await api('armoury')).items.find(x=>x.id===itemId).available,1);
 assert.deepEqual((await s()).bank,before.bank);
});
test('Armoury plate count uses the shop ledger and rejects stale counts after a sale',async()=>{
 const actor='Rick RP',sku='gear:armour_plate',expectedQuantity=(await s()).stock[sku]||0;
 const count={actor,sku,expectedQuantity,exactQuantity:expectedQuantity+4,reason:'Iron Armoury · shared plate count'};
 assert.equal((await call('/api/v2/stock-set',{...count,id:rid()})).status,200);
 const purchase=await call('/api/v2/shop-buy',{id:rid(),actor,seller:actor,buyer:'Test RP',items:[{sku,quantity:1}],paymentStatus:'paid'});
 assert.equal(purchase.body.totalCents,90000);
 assert.equal((await call('/api/v2/stock-set',{...count,expectedQuantity:expectedQuantity+4,id:rid()})).status,409);
 assert.equal((await s()).stock[sku],expectedQuantity+3);
});

test('Rick and the Family Shop share $900 armour repair kits separately from plates and loans',async()=>{
 const sku='gear:armour_repair_kit',actor='Rick RP',before=await s();
 assert.equal(before.capabilities.armourRepairKits,true);
 assert.equal((await call('/api/v2/shop-catalog')).body.prices[sku],90000);
 const count={actor,sku,expectedQuantity:before.stock[sku]||0,exactQuantity:4,reason:'Iron Armoury · Armour Repair Kits count'};
 assert.equal((await call('/api/v2/stock-set',{...count,id:rid(),exactQuantity:1.5})).status,422);
 assert.equal((await call('/api/v2/stock-set',{...count,id:rid()})).status,200);
 assert.match(JSON.stringify(posted.at(-1)),/Armour Repair Kits/);
 const buy={id:rid(),buyer:'Megan RP',actor,paymentStatus:'paid',items:[{sku,quantity:2}]};
 const sale=await call('/api/v2/shop-buy',buy);
 assert.equal(sale.body.totalCents,180000);
 assert.match(JSON.stringify(posted.at(-1)),/Armour Repair Kits/);
 assert.equal((await call('/api/v2/shop-buy',buy)).body.alreadyProcessed,true);
 assert.equal((await call('/api/v2/stock-set',{...count,id:rid(),expectedQuantity:4,exactQuantity:5})).status,409);
 assert.equal((await call('/api/v2/shop-buy',{...buy,id:rid(),mission:true,missionName:'RP mission'})).body.totalCents,0);
 assert.equal((await call('/api/v2/shop-buy',{...buy,id:rid()})).status,409);
 const after=await s();
 assert.equal(after.stock[sku]||0,0);
 assert.equal(after.stock['gear:armour_plate'],before.stock['gear:armour_plate']);
 assert.equal(after.bank.balanceCents,before.bank.balanceCents+180000);
 const config=readFileSync(new URL('../site/config.js',import.meta.url),'utf8');
 const gear=Function('window',config+';return window.MIDNIGHT_CONFIG.shopEquipment;')({});
 const source=readFileSync(new URL('../site/iron-armoury.js',import.meta.url),'utf8');
 const buttons=Function('A','esc','num',source.slice(source.indexOf('const gearCount'),source.indexOf('async function countGear'))+';return gearButtons()')({ready:true,shopGear:gear,stock:()=>({[sku]:7}),hasRepairKits:()=>true},String,String);
 assert.ok(buttons.includes('id="ia-count-'+sku+'">7</strong>'));
 assert.ok(buttons.includes('Armour Repair Kits · $900 each'));
});

test('Quick gun intake reserves broken units immediately and supports direct counts and partial returns',async()=>{
 const itemId=rid(),actor='Rick RP',before=await s();
 const intake={id:itemId,revision:0,actor,title:'Range RP',type:'weapon',category:'sidearms',initialStock:5,initialRepair:3,quickVault:true,attachments:[]};
 assert.equal((await call('/api/v2/armoury-item',{...intake,initialRepair:6})).status,422);
 const created=await call('/api/v2/armoury-item',intake);
 assert.equal(created.status,200,JSON.stringify(created.body).slice(0,160));
 const item=v=>v.items.find(x=>x.id===itemId),read=async()=>item((await call('/api/v2/armoury')).body);
 const counts=x=>[x.available,x.repairing,x.out,x.total];
 assert.deepEqual(counts(item(created.body.vault)),[2,3,0,5]);
 assert.match(JSON.stringify(posted.at(-1)),/Ready 2 · Repair 3/);
 const issue=n=>call('/api/v2/armoury-checkout',{id:rid(),actor,itemId,person:'Test RP',purpose:'Family Shop',quantity:n});
 assert.equal((await issue(3)).status,409);
 const change=(x,ready,repairing)=>({id:rid(),actor,itemId,mode:'counts',quickVault:true,revision:x.revision,expectedRepair:x.repairing,expectedOut:x.out,ready,repairing});
 const submit=b=>call('/api/v2/armoury-stock',b);
 const stale=change(await read(),3,2);
 assert.equal((await issue(1)).status,200);
 assert.equal((await submit(stale)).status,409);
 const partial=change(await read(),2,2);
 const fixed=await submit(partial);
 assert.equal(fixed.status,200,JSON.stringify(fixed.body).slice(0,160));
 assert.deepEqual(counts(item(fixed.body.vault)),[2,2,1,5]);
 assert.equal((await submit(partial)).body.alreadyProcessed,true);
 assert.equal((await submit({...partial,id:rid()})).status,409);
 assert.equal((await submit(change(await read(),2,4))).status,200);
 assert.deepEqual(counts(await read()),[2,4,1,7]);
 assert.equal((await submit(change(await read(),1,5))).status,200);
 assert.equal((await submit(change(await read(),5,1))).status,200);
 assert.deepEqual(counts(await read()),[5,1,1,7]);
 assert.equal((await submit(change(await read(),6,0))).status,200);
 assert.deepEqual(counts(await read()),[6,0,1,7]);
 assert.equal((await submit(change(await read(),-1,0))).status,422);
 assert.equal((await submit(change(await read(),1.5,0))).status,422);
 assert.equal((await s()).bank.balanceCents,before.bank.balanceCents);
 assert.deepEqual((await s()).stock,before.stock);
});
test('All broken deliveries have no available equipment until returned, even with Discord pending',async()=>{
 const id=rid(),actor='Rick RP',jobs=[];
 const request=new Request(url+'/api/v2/armoury-item',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({id,actor,revision:0,title:'Damaged RP delivery',category:'sidearms',type:'weapon',condition:'damaged',initialStock:2,quickVault:true,attachments:[]})});
 const response=await worker.fetch(request,env,{waitUntil:p=>jobs.push(p)});
 const data=await response.json();
 assert.equal(response.status,200,JSON.stringify(data).slice(0,120));
 assert.equal(jobs.length,1);await Promise.all(jobs);
 const repair=data.vault.repairs.find(r=>r.itemId===id);
 assert.equal(repair.quantity,2);assert.equal(data.vault.items.find(x=>x.id===id).available,0);
 const finish=await call('/api/v2/armoury-repair-finish',{id:rid(),repairId:repair.id,revision:repair.revision,actor,quickVault:true});
 assert.equal(finish.body.vault.items.find(x=>x.id===id).available,2);
});

test('Vault quick actions render guns first and update the same row without a second request',async()=>{
 const src=readFileSync(new URL('../site/iron-armoury.js',import.meta.url),'utf8');
 const fakeRoot={querySelector:()=>null,addEventListener(){},setAttribute(){},removeAttribute(){}};
 const nodes={app:{},'iron-armoury-root':fakeRoot,'ia-results':{},'ia-found':{}};
 const document={getElementById:id=>nodes[id]};
 const ui=Function('document',src.slice(src.indexOf('const A='),src.indexOf('window.MIDNIGHT_IRON_ARMOURY='))+';return {A,render,quickAction,input}')(document);
 const item={title:'Test gun',type:'weapon',category:'sidearms',id:rid(),active:true,total:2,available:2,repairing:0,out:0,revision:1};
 const data={quickCounts:true,loans:[],repairs:[],categories:[],events:[],items:[{...item,title:'Armour',type:'armour',id:rid()},item]};
 let saves=0;
 Object.assign(ui.A,{ready:true,data,esc:String,actor:()=>who,notify(){},makeRef:rid,api:async(path,{body})=>{
  const b=JSON.parse(body);assert.equal(path,'armoury-stock');saves++;
  Object.assign(item,{revision:item.revision+1,available:b.ready,repairing:b.repairing,total:b.ready+b.repairing+item.out});
  return {vault:data};
 }});
 ui.render();
 const html=()=>nodes['ia-results'].innerHTML;
 assert.ok(html().indexOf('Test gun')<html().indexOf('Armour'));
 assert.match(html(),/Repair 1/);assert.match(html(),/Return 1/);
 const row={dataset:{row:item.id},querySelector:()=>({valueAsNumber:item.available})};
 const click=fast=>ui.quickAction({dataset:{fast},closest:()=>row});
 await click('broken');assert.deepEqual([item.available,item.repairing,item.total],[2,1,3]);
 await click('send');assert.deepEqual([item.available,item.repairing,item.total],[1,2,3]);
 await click('back');assert.deepEqual([item.available,item.repairing,item.total],[2,1,3]);
 assert.equal(saves,3);
 item.out=1;item.total++;
 await click('plus');assert.deepEqual([item.available,item.repairing,item.out,item.total],[3,1,1,5]);
 await click('minus');assert.deepEqual([item.available,item.repairing,item.out,item.total],[2,1,1,4]);
 await click('minus');await click('minus');await click('minus');
 assert.deepEqual([item.available,item.repairing,item.out,item.total],[0,1,1,2]);
 assert.match(html(),/data-fast="minus"[^>]*disabled/);
 assert.equal(saves,7);
 item.total=1000000;item.available=999998;
 await click('plus');assert.equal(saves,7);

 ui.input({target:{matches:()=>false,id:'ia-search',value:'test gun'}});
 assert.doesNotMatch(html(),/Armour/);assert.match(html(),/Test gun/);
});

test('Knife gifts are office-only, versioned and unique per member',async()=>{
 const save=b=>call('/api/v2/operations',{action:'blade',password:env.TIFF_PASSWORD,id:1,revision:0,title:'Bell',lore:'First line\nSecond line',recipient:'Robin',...b});
 const read=()=>call('/api/v2/blades');
 assert.deepEqual((await read()).body.blades,[]);
 assert.equal((await save({password:'wrong'})).status,403);
 assert.equal((await save({lore:'  '})).status,422);
 assert.equal((await save({id:13})).status,422);
 assert.equal((await save({})).status,200);
 assert.equal((await save({id:2,recipient:' robin '})).status,409);
 assert.equal((await save({title:'stale'})).status,409);
 assert.deepEqual((await read()).body.blades,[{id:1,title:'Bell',lore:'First line\nSecond line',recipient:'Robin',revision:1}]);
 assert.equal((await save({revision:1,recipient:'',title:'Midnight'})).status,200);
 assert.equal((await save({id:2})).status,200);
 assert.equal((await save({id:1,revision:2})).status,409);
 assert.equal((await read()).body.blades[0].title,'Midnight');
 for(const id of [11,12])assert.equal((await save({id,recipient:''})).status,200);
});
test('Every blade has its own illustration, inscription and lore',()=>{
 const src=readFileSync(new URL('../site/blades.js',import.meta.url),'utf8');
 const {collection,art,previous,story,oath}=Function(src.slice(src.indexOf('const pieces='),src.indexOf('function gallery'))+';return {collection,art,previous,story,oath}')();
 const list=collection([]);
 assert.equal(list.length,12);
 assert.match(oath,/Until the final midnight/);
 assert.equal(list[11].title,"The Donna's Decree");
 const [title,lore]=previous[0];
 const gift={id:1,title,lore,recipient:'Robin',revision:3};
 assert.deepEqual(collection([gift])[0],{...list[0],recipient:'Robin',revision:3});
 assert.equal(collection([{...gift,lore:'Personal story'}])[0].lore,'Personal story');
 for(const x of list){
  assert.match(story(x.lore,String),/<dt>Previous owner<.*<small>Inscription/s);
  assert.ok(x.lore.length<=1800);
 }
 for(const k of ['title','lore','path','tint'])assert.equal(new Set(list.map(x=>x[k])).size,12);
 for(const x of list){
  assert.match(art(x,'case'),/^<svg/);
  assert.ok(x.lore.length>200&&!x.recipient);
 }
});

