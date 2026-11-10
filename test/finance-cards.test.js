import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {parseHTML} from 'linkedom';
import Database from 'better-sqlite3';
import {financeOverview} from '../server/finance-overview.js';
const require=createRequire(import.meta.url),D=require('../migration-runtime/has/public/finance-report-data');
test('overview distinguishes saved drafts from submitted reports and rejects invalid months',()=>{
 const db=new Database(':memory:');db.exec('CREATE TABLE has_reports(scope TEXT,kind TEXT,month TEXT,data TEXT)');db.prepare('INSERT INTO has_reports VALUES(?,?,?,?)').run('["LAX","MU"]','da','2026-11',JSON.stringify({revision:7,updatedAt:'2026-11-09T12:00:00Z',values:{C6:'MU586'}}));
 const data=financeOverview(db,'2026-11');assert.equal(data.reports[0].revision,7);assert.equal(data.reports[0].submission,null);assert.equal(data.submissionTracking,false);assert(!('values' in data.reports[0]));assert.throws(()=>financeOverview(db,'2026-99'));db.close();
});
test('Report slides to stations, station changes clear the previous account, and cards open full reports',async()=>{
 const {document}=parseHTML(fs.readFileSync('migration-runtime/has/public/finance.html','utf8'));let authCallback;const calls=[];
 const user={uid:'owner',getIdToken:async()=> 'test-token'},da={revision:1,days:[{day:1,start:6,end:6}],cells:{C6:{value:'MU586'},L6:{value:1},M6:{value:0}},calculated:{}},wwh={revision:1,cells:{B5:{value:'1-5 NOV'}},calculated:{}};
 const window={financeReportData:D,firebase:{auth:()=>({onAuthStateChanged:fn=>authCallback=fn})}};
 vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/finance-page.js','utf8'),{document,window,Intl,Date,URL,URLSearchParams,AbortController,location:{search:'?month=2026-11',href:'https://has-station.com/finance?month=2026-11'},history:{replaceState(){}},sessionStorage:{setItem(){}},setInterval(){},fetch:async path=>{calls.push(path);const data=path==='/finance-api/access'?{canAccess:true}:path==='/finance-api/accounts'?{accounts:[{station:'LAX',account:'MU'},{station:'LAX',account:'QF'},{station:'SFO',account:'CZ'}]}:path.includes('/overview/')?{reports:[{scope:['LAX','MU'],kind:'da',revision:1,submission:null}]}:path.endsWith('/context')?{permissions:{da:true,wwh:true,rechargeable:true}}:path.includes('/wwh/')?wwh:path.includes('/rechargeable/')?{revision:0,entries:[]}:da;return {ok:true,json:async()=>data};}});
 await authCallback(user);assert(!document.querySelector('.fa-sidebar').classList.contains('stations-open'));assert.equal(document.querySelectorAll('.fa-account-card').length,0);
 document.querySelector('[data-open-report]').click();assert(document.querySelector('.fa-sidebar').classList.contains('stations-open'));assert.equal(document.querySelector('[data-report-pane]').inert,true);
 document.querySelector('[data-station="LAX"]').click();assert.equal(document.querySelectorAll('.fa-account-card').length,2);assert.equal(document.querySelectorAll('.fa-account-state').length,4);assert.equal(document.querySelectorAll('.fa-account-grid .fa-state-submitted').length,0);
 document.querySelector('[data-account="LAX/MU"]').click();await new Promise(r=>setImmediate(r));assert.equal(document.querySelectorAll('.fa-report').length,2);assert.match(document.querySelector('[data-title]').textContent,/LAX\/MU/);
 document.querySelector('[data-station="SFO"]').click();assert.equal(document.querySelectorAll('.fa-account-card').length,1);assert.equal(document.querySelectorAll('.fa-report').length,0);assert(!document.querySelector('[data-report-panel]').textContent.includes('MU586'));
 document.querySelector('[data-back]').click();assert(!document.querySelector('.fa-sidebar').classList.contains('stations-open'));assert.equal(document.querySelector('[data-station-pane]').inert,true);
 document.querySelector('[data-mode="monthly"]').click();assert.equal(document.querySelectorAll('.fa-account-state').length,3);assert(calls.every(path=>path.startsWith('/finance-api/')));
 const css=fs.readFileSync('migration-runtime/has/public/finance-account-cards.css','utf8');assert(css.includes('prefers-reduced-motion'));assert(css.includes('translateX(-100%)'));assert(!/[\u4e00-\u9fff]/.test(document.querySelector('[data-report-panel]').textContent));
});
