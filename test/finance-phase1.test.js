import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import express from 'express';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
const require=createRequire(import.meta.url),D=require('../migration-runtime/has/public/finance-demo-data'),{registerFinanceDemo,catalogFrom}=require('../migration-runtime/has/server/financeDemo');
const scope={station:'LAX',account:'MU'},month='2026-11';
test('Finance catalogue reads configured stations and preserves account identity across stations',()=>{
 const catalog=catalogFrom({get:()=>({accounts:[scope,{station:'SFO',account:'MU'},{station:'LAX',account:'EK'},{station:'HQ',account:'HQ'},scope]})});assert.equal(catalog.length,2);assert.deepEqual(catalog.map(s=>s.code),['LAX','SFO']);assert.equal(catalog[0].accounts.length,2);assert.equal(catalog[1].accounts[0].code,'MU');assert.notEqual(D.key(scope,month,'wwh'),D.key({station:'SFO',account:'MU'},month,'wwh'));
});
test('RH missing before its monthly deadline is pending, after the deadline it is incomplete',()=>{
 const before=D.createStore({now:()=>new Date('2026-11-10T20:00:00Z')}),after=D.createStore({now:()=>new Date('2026-12-10T20:00:00Z')});const missingBefore=before.get(scope,month,'rechargeable');missingBefore.required=true;missingBefore.versions=[];assert.equal(before.status(missingBefore),'not-due');for(const t of ['wwh','da']){const r=before.get(scope,month,t);r.required=true;if(!r.versions.length)before.addVersion(r);before.review(r,before.latest(r).id,'reviewed','Demo');}assert.equal(before.overall(scope,month),'pending');const missingAfter=after.get(scope,month,'rechargeable');missingAfter.required=true;missingAfter.versions=[];assert.equal(after.status(missingAfter),'missing');assert.equal(after.overall(scope,month),'incomplete');missingAfter.required=false;assert.equal(after.status(missingAfter),'not-applicable');
});
test('Review is per version and new submissions reset only the latest review while retaining history',()=>{
 const store=D.createStore({now:()=>new Date('2026-11-10T20:00:00Z')});for(const type of D.types){const r=store.get(scope,month,type);r.required=true;if(!r.versions.length)store.addVersion(r);store.review(r,store.latest(r).id,'reviewed','All checked — demo');}assert.equal(store.overall(scope,month),'reviewed');const report=store.get(scope,month,'da'),old=store.latest(report),history=structuredClone(old.history),next=store.addVersion(report);assert.equal(next.status,'pending');assert.equal(old.status,'reviewed');assert.deepEqual(old.history,history);assert.equal(store.overall(scope,month),'pending');assert.throws(()=>store.review(report,next.id,'revision-requested',''),/note/);store.review(report,next.id,'revision-requested','Check the demo totals');assert.equal(old.status,'reviewed');assert.equal(next.status,'revision-requested');
});
test('Attachments belong to their submission version and are explicit demo text files',()=>{
 const store=D.createStore(),r=store.get(scope,month,'rechargeable');r.required=true;const a=store.addVersion(r),b=store.addVersion(r);assert.notEqual(a.attachments[0].id,b.attachments[0].id);assert.match(a.attachments[0].name,/\.DEMO\.txt$/);assert.match(a.attachments[0].text,/NOT A BUSINESS RECORD/);
});
test('Finance metadata endpoints allow the existing owner only and reject writes without touching reports',async()=>{
 let reads=0;const app=express();registerFinanceDemo(app,{employees:{get:()=>{reads++;return {accounts:[scope,{station:'SFO',account:'MU'}]};}},authenticate:async req=>{const email=req.get('X-Test-User');if(!email)throw Error('No login');return {email};}});const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));}),base='http://127.0.0.1:'+server.address().port;
 try{assert.equal((await fetch(base+'/finance-demo-api/catalog')).status,401);let response=await fetch(base+'/finance-demo-api/access',{headers:{'X-Test-User':'staff@example.test'}});assert.equal((await response.json()).canAccess,false);assert.equal((await fetch(base+'/finance-demo-api/catalog',{headers:{'X-Test-User':'tamsun10@gmail.com'}})).status,403);assert.equal(reads,0);response=await fetch(base+'/finance-demo-api/catalog',{headers:{'X-Test-User':'lake@mu.com'}});assert.equal(response.status,200);const body=await response.json();assert.equal(body.mode,'demo');assert.equal(body.stations.length,2);assert.equal(reads,1);assert.equal((await fetch(base+'/finance-demo-api/reviews',{method:'POST',headers:{'X-Test-User':'lake@mu.com'}})).status,405);assert.equal(reads,1);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
// The Finance management portal was retired; station.js no longer registers its routes.
test('the retired Finance portal is not registered in production',()=>{
 const source=fs.readFileSync('server/station.js','utf8');assert.ok(!source.includes('registerFinance('));assert.match(source,/Finance management portal is retired/);
});
test('Department navigation keeps the retired Finance link hidden even when HR access is granted',async()=>{
 const {window,document}=parseHTML('<html><body><nav class="top-nav"><a data-department="hr" data-department-href="/admin"></a><a data-department="qa"></a><a data-finance-nav hidden href="/finance">Finance</a></nav></body></html>');let onAuth,canFinance=false;const auth={currentUser:{getIdToken:async()=> 'TEST'},onAuthStateChanged:callback=>{onAuth=callback;}};window.firebase={apps:[{}],auth:()=>auth};
 const context=vm.createContext({window,document,firebase:window.firebase,AbortSignal,setTimeout,clearTimeout,setInterval:()=>0,clearInterval(){},URL,location:{pathname:'/home',origin:'https://has-station.com',href:'https://has-station.com/home'},CustomEvent:window.CustomEvent,Event:window.Event,MutationObserver:class{observe(){}disconnect(){}},/* navigation reads one combined access answer */fetch:async url=>({ok:true,status:200,json:async()=>url.includes('/navigation-api/access')?{hr:{status:200,body:{access:{canViewAccount:true}}}}:{canAccess:url.endsWith('/finance-demo-api/access')?canFinance:true}})});vm.runInContext(fs.readFileSync('migration-runtime/has/public/department-access.js','utf8'),context);const settle=()=>new Promise(resolve=>setTimeout(resolve,20));/* access loads in the background after sign-in */window.dispatchEvent(new window.Event('load'));await onAuth();await settle();assert.equal(document.querySelector('[data-finance-nav]').hidden,true);canFinance=true;await onAuth();await settle();/* the retired Finance portal stays hidden for everyone */assert.equal(document.querySelector('[data-finance-nav]').hidden,true);
});
