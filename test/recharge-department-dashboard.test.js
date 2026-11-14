import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import {parseHTML} from 'linkedom';
test('department sidebar lists and sends each nonzero account independently and cleans up on exit',async()=>{
 const {document,window}=parseHTML('<html><body><main class="report-shell"><div id="report-editor"></div><div id="report-instructions"></div><div id="report-export"></div><div id="report-status"></div></main></body></html>');
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._value||'';},set(v){this._value=v;}});window.innerWidth=1400;
 const sent=[],rows=[{account:'MU',revision:1,total:3,totals:[3],submission:null}];
 window.hasReportRequest=async(path,body)=>{const target=new URL('https://example.test'+path).searchParams.get('targetAccount');
  if(path.endsWith('/accounts'))return {accounts:rows};
  if(path.includes('/submit')){sent.push({target,revision:body.revision});rows[0].submission={status:'sent',revision:1,at:'2026-11-13T20:00:00Z'};return {departmentSubmission:rows[0].submission,message:'Sent '+target};}
  return {month:'2026-11',scope:{station:'LAX',account:'CBS',rechargeAccount:target},departmentAccounts:['CI','MU'],departmentSubmission:null,entries:[],totals:{},revision:1,summaryFormats:{}};
 };
 window.hasReportGrid={attach:()=>({destroy(){}})};window.hasReportAlignment={paint(){}};window.muSubmissionPilot={hide(){},attach(){assert.fail('Uses department dashboard');}};
 const sandbox={window,document,structuredClone,setInterval:()=>1,clearInterval(){}};
 for(const name of ['has-recharge-account-dashboard.js','has-recharge.js'])vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/'+name,'utf8'),sandbox);
 await window.hasRecharge.open('2026-11');await new Promise(resolve=>setImmediate(resolve));
 assert.equal(document.querySelector('[aria-label="Recharge account"]').value,'CI');assert(!document.body.textContent.includes('Previous combined report'));
 const panel=document.querySelector('.recharge-account-dashboard');assert(panel);assert.equal(panel.querySelectorAll('.recharge-account-send').length,1);assert.equal(panel.querySelector('.recharge-account-link').textContent,'MU');
 await panel.querySelector('.recharge-account-send').onclick();assert.deepEqual(sent,[{target:'MU',revision:1}]);assert.match(panel.textContent,/Sent/);assert.equal(document.querySelector('[aria-label="Recharge account"]').value,'CI');
 rows.length=0;await window.hasRechargeAccountDashboard.attach({scope:{station:'LAX',account:'CBS'},month:'2026-11',selected:'CI',onSend(){assert.fail();},onSelect(){}}).refresh();
 assert.equal(document.querySelectorAll('.recharge-account-send').length,0);assert.match(document.querySelector('.recharge-account-dashboard').textContent,/No accounts have Recharge hours/);
 window.hasRecharge.hide();assert.equal(document.querySelector('.recharge-account-dashboard'),null);assert(!document.body.classList.contains('mu-pilot-side'));
});
