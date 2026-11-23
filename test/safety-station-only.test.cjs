const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {createRequire}=require('node:module');
const root=process.env.SAFETY_TEST_ROOT||path.resolve(__dirname,'..');
const load=createRequire(root+'/package.json'),base=root+'/migration-runtime/has';
const Database=load('better-sqlite3'),express=load('express');
const {createEmployeeStore}=require(base+'/server/employees');
test('Safety Advocate saves as station-only without account slots and keeps station QA without other report grants',async t=>{
 const db=new Database(':memory:');t.after(()=>db.close());
 const store=createEmployeeStore(db,{importCatalog:false,seed:[{id:'safety',name:'Safety',position:'Safety Advocate',station:'SFO',account:'AM',attach:false,detach:false,spotter:false}]});
 for(const scope of [['SFO','MU'],['LAX','QR']])db.prepare('INSERT OR IGNORE INTO employee_account_groups VALUES(?,?)').run(...scope);
 const access={mode:'admin',isServerOwner:true,employeeId:'owner'};
 const app=express();app.use(express.json());app.use((req,res,next)=>{req.employeeAdmin={email:'lake@mu.com'};req.employeeAccess=access;next();});
 require(base+'/server/employeeOrganization').registerOrganization(app,{store,accessFor:()=>access,scopedView:data=>data,onChange(){},firebaseDirectory:{}});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const res=await fetch('http://127.0.0.1:'+server.address().port+'/employee-admin-api/organization',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:'safety',revision:store.get().revision,changes:{station:'SFO',account:'',stationOnly:true,additionalAccounts:[],workspaceStations:['SFO'],reportsTo:''}})});
 assert.equal(res.status,200,JSON.stringify(await res.json()));
 const row=store.get().employees[0];assert.equal(row.account,'');assert.equal(row.stationOnly,true);assert.deepEqual(row.additionalAccounts,[]);
 const groups=require(base+'/public/employee-account-groups');assert.equal(groups.isHeadquarter(row),false);assert.deepEqual(groups.memberships(row),[]);assert(!store.get().accounts.some(s=>s.account===''));
 const personal=require(base+'/server/personalAccess').createPersonalAccess({employees:store});
 for(const scope of store.get().accounts){assert.equal(personal.decision(row,'qa.access',scope),scope.station==='SFO');for(const key of ['report.da','report.wwh','report.recharge','report.investigation','pbb.dashboard','admin.access','finance.access'])assert.notEqual(personal.decision(row,key,scope),true,key);}
 const data=store.get();store.save({...data,employees:data.employees.map(p=>({...p,account:'AM',stationOnly:false,additionalAccounts:[{station:'LAX',account:'QR'}]}))},{email:'lake@mu.com'});
 assert.equal(store.get().employees[0].account,'');assert.equal(store.get().employees[0].stationOnly,true);assert.deepEqual(store.get().employees[0].additionalAccounts,[]);
});
test('Safety Advocate assignment UI hides account fields, selects a station and blocks account drops',()=>{
 const {parseHTML}=require('linkedom');
 const {window,document}=parseHTML('<dialog><form><select name="position"><option selected value="Safety Advocate">Safety Advocate</option></select><label>Reporting account<select name="reportingScope"></select></label><label>Main<select name="scope"><option selected value="SFO|AM">AM</option></select></label><label>Second<select name="secondScope"></select></label><label>Third<select name="thirdScope"></select></label></form></dialog>');
 Object.defineProperty(window.HTMLElement.prototype,'elements',{configurable:true,get(){return Object.fromEntries([...this.querySelectorAll('[name]')].map(el=>[el.getAttribute('name'),el]));}});
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this.querySelector('option[selected]')?.getAttribute('value')||'';},set(v){for(const o of this.querySelectorAll('option')){if(o.getAttribute('value')===v)o.setAttribute('selected','');else o.removeAttribute('selected');}}});
 vm.runInNewContext(fs.readFileSync(base+'/public/employee-assignment-panel.js','utf8'),{window,document});
 const form=document.querySelector('form'),dialog=document.querySelector('dialog');let changes=0;
 const panel=window.createEmployeeAssignmentPanel({form,dialog,onChange:()=>changes++,status(){}});
 panel.load({station:'SFO',account:'AM'},[{station:'SFO',account:'AM'},{station:'LAX',account:'QR'}],true);
 assert.equal(panel.isStationOnly(),true);assert.equal(panel.homeStation(),'SFO');assert.equal(form.elements.scope.value,'');
 for(const name of ['scope','secondScope','thirdScope','reportingScope'])assert.equal(form.elements[name].closest('label').hidden,true);
 assert(![...dialog.querySelectorAll('button')].some(b=>b.title==='SFO / AM'));
 const drop=(el,data)=>{const e=new window.Event('drop',{bubbles:true,cancelable:true});e.dataTransfer={getData:()=>JSON.stringify(data)};el.dispatchEvent(e);};
 drop(form.elements.scope.closest('label'),{kind:'account',station:'SFO',account:'AM'});assert.equal(form.elements.scope.value,'');
 drop(dialog.querySelector('.hr-station-drop'),{kind:'station',station:'LAX'});assert.equal(panel.homeStation(),'LAX');assert.deepEqual([...panel.stations()],['LAX']);assert.equal(changes,1);
 panel.load({station:'LAX',account:'',stationOnly:true},[{station:'LAX',account:'QR'}],false);assert.equal(panel.isStationOnly(),true);
});

test('station-only Safety Advocate can open station QA and download only station PDFs',async t=>{
 const db=new Database(':memory:');t.after(()=>db.close());
 const store=createEmployeeStore(db,{importCatalog:false,seed:[{id:'safety',name:'Safety',position:'Safety Advocate',station:'SFO',account:'',stationOnly:true,additionalAccounts:[],attach:false,detach:false,spotter:false}]});
 for(const scope of [['SFO','AM'],['SFO','MU'],['LAX','QR']])db.prepare('INSERT OR IGNORE INTO employee_account_groups VALUES(?,?)').run(...scope);
 const app=express();app.use(express.json());const profiles={status(){},linked:()=>store.get().employees[0]},authenticate=async()=>({email:'safety@example.test'});
 require(base+'/server/roleAccountAccess').configureIndividuals(()=>null);
 const personal=require(base+'/server/personalAccess').registerPersonalAccess(app,{employees:store,profiles,authenticate});t.after(()=>personal.close());
 const service=require(base+'/server/hasPbb').registerHasPbb(app,{store:{db,now:()=>new Date('2026-11-23T20:00:00Z')},employees:store,profiles,authenticate,sendProblemEmail:async()=>{},buildPdf:async()=>Buffer.from('pdf')});t.after(()=>service.close());
 for(const [id,station,account] of [['own','SFO','AM'],['foreign','LAX','QR']]){
  const r={id,station,account,date:'2026-11-23',flightNo:'MU586',bridge:'L3',type:'departure',revision:1,createdAt:'2026-11-23T19:00:00Z',answers:{},signatures:{spotter:{name:'Test',at:'2026-11-23T19:00:00Z',strokes:[]}},delivery:{status:'pending'}};
  db.prepare('INSERT INTO has_pbb_records(id,station,account,date,flight,bridge,data) VALUES(?,?,?,?,?,?,?)').run(id,station,account,r.date,r.flightNo,r.bridge,JSON.stringify(r));
 }
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const url='http://127.0.0.1:'+server.address().port+'/has-pbb-api/dashboard';
 let res=await fetch(url+'/qa-access'),body=await res.json();assert.equal(body.canView,true,JSON.stringify(body));assert.equal(body.canOperate,false);
 res=await fetch(url+'?qa=1');assert.equal(res.status,200);body=await res.json();assert.equal(body.scopes.length,2);assert(body.scopes.every(s=>s.station==='SFO'));
 assert.equal((await fetch(url+'/records/own/pdf?qa=1')).status,200);
 assert.equal((await fetch(url+'/records/foreign/pdf?qa=1')).status,403);
 assert.equal((await fetch(url+'?qa=1&station=LAX&account=QR')).status,403);
});
