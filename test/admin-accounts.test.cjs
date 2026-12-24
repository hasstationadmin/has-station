const test=require('node:test'),assert=require('node:assert/strict'),Database=require('better-sqlite3'),express=require('express');
const {createAdminAccountDirectory,registerAdminAccounts:registerImpl}=require('../migration-runtime/has/server/adminAccounts');
const registered=[];function registerAdminAccounts(...args){const service=registerImpl(...args);registered.push(service);return service;}test.afterEach(()=>{for(const service of registered.splice(0))service.close();});
test('recovery account lookup returns one exact match and remains owner-only',async t=>{
 const f=fixture(t),app=express();registerAdminAccounts(app,{employees:f.employees,passkeys:{db:f.security},directory:f.directory,authenticate:async req=>({uid:'actor',email:req.get('Authorization')==='owner'?'lake@mu.com':'ordinary@example.test',...(req.get('X-Preview')?{previewEmployeeId:'p1'}:{})})});
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));t.after(()=>{server.closeAllConnections();server.close();});
 const url='http://127.0.0.1:'+server.address().port+'/admin-accounts-api/lookup',call=(query,headers={Authorization:'owner'})=>fetch(url+query,{headers});
 assert.equal((await call('?email=amparo@example.test',{Authorization:'viewer'})).status,403);
 assert.equal((await call('?employeeId=p1',{Authorization:'owner','X-Preview':'p1'})).status,403);
 let response=await call('?email=AMPARO%40example.test');assert.equal(response.status,200);let body=await response.json();assert.equal(body.account.uid,'u1');assert.equal(body.matchedBy,'email');
 body=await(await call('?employeeId=p1')).json();assert.equal(body.account.employeeId,'p1');assert.equal(body.matchedBy,'employee');
 assert.equal((await(await call('?email=unknown@example.test')).json()).account,null);
 assert.equal((await call('')).status,400);
});
test('first verified passkey registration is a HAS sign-in; password-only activity is not',async t=>{
 const f=fixture(t);f.security.prepare('DELETE FROM passkey_audit').run();f.security.prepare('UPDATE passkey_credentials SET last_used=NULL').run();
 let row=(await f.service.list()).accounts[0];assert(row.lastFirebaseSignIn);assert.equal(row.lastHasLogin,null);
 const first=1796065238689;f.security.prepare('INSERT INTO passkey_audit VALUES(?,?,?)').run('u1','passkey_registered',first);
 row=(await f.service.list()).accounts[0];assert.equal(row.lastHasLogin,new Date(first).toISOString());assert.equal(row.passkeyCount,1);
 f.security.prepare('INSERT INTO passkey_audit VALUES(?,?,?)').run('u1','passkey_login',first+10000);
 assert.equal((await f.service.detail('u1')).lastHasLogin,new Date(first+10000).toISOString());
});
function fixture(t){const db=new Database(':memory:'),security=new Database(':memory:');t.after(()=>{db.close();security.close();});db.exec('CREATE TABLE employee_accounts(uid TEXT,employee_id TEXT);CREATE TABLE employee_account_creation(operation_id TEXT,uid TEXT,email TEXT,actor TEXT,intent TEXT,status TEXT,employee_id TEXT,created_at TEXT,updated_at TEXT);CREATE TABLE new_access_requests(id TEXT,data TEXT);CREATE TABLE account_welcome_mail(operation_id TEXT,status TEXT,sent_at TEXT,payload TEXT);');security.exec('CREATE TABLE passkey_credentials(uid TEXT,created INTEGER,last_used INTEGER);CREATE TABLE passkey_audit(uid TEXT,action TEXT,at INTEGER);');const people=[{id:'p1',name:'Amparo Bahamonde',station:'SFO',account:'AM',loginId:'amparo@example.test',additionalAccounts:[{station:'LAX',account:'MU'}]}],employees={db,getAll:()=>({employees:people})},users=[{uid:'u1',email:'amparo@example.test',createdAt:'2026-11-27T18:00:00Z',emailVerified:true,lastSignInTime:'2026-11-27T20:00:00Z',disabled:false}],directory={list:async()=>users,get:async uid=>users.find(u=>u.uid===uid)||null};db.prepare('INSERT INTO employee_accounts VALUES(?,?)').run('u1','p1');db.prepare('INSERT INTO employee_account_creation VALUES(?,?,?,?,?,?,?,?,?)').run('op1','u1',users[0].email,'system:new-access',JSON.stringify({name:people[0].name,station:'SFO',account:'AM',requestId:'r1',position:'Agent'}),'complete','p1','2026-11-27T17:59:00Z','2026-11-27T18:00:00Z');db.prepare('INSERT INTO new_access_requests VALUES(?,?)').run('r1',JSON.stringify({id:'r1',submittedAt:'2026-11-27T17:58:00Z',employee:{id:'requester',name:'Requesting Manager'},fields:{email:users[0].email}}));db.prepare('INSERT INTO account_welcome_mail VALUES(?,?,?,?)').run('op1','sent','2026-11-27T18:00:00Z','SECRET_ENCRYPTED_PAYLOAD');security.prepare('INSERT INTO passkey_credentials VALUES(?,?,?)').run('u1',1795800000000,1795802000000);security.prepare('INSERT INTO passkey_audit VALUES(?,?,?)').run('u1','passkey_login',1795802100000);const service=createAdminAccountDirectory({employees,directory,passkeys:{db:security}});t.after(()=>service.close());return {db,security,employees,directory,users,people,service};}
test('Account combines current identities, employee memberships, verification, passkeys, separate login timestamps and creation/request history without credentials',async t=>{const f=fixture(t),result=await f.service.list(),r=result.accounts[0];assert.equal(r.employeeId,'p1');assert.equal(r.station,'SFO');assert.equal(r.additionalAccounts[0].account,'MU');assert.equal(r.emailVerified,true);assert.equal(r.passkeyCount,1);assert.equal(r.hasLoggedIn,true);assert.equal(r.lastHasLogin,new Date(1795802100000).toISOString());assert.equal(r.requestedAt,'2026-11-27T17:58:00Z');assert.equal(r.createdAt,'2026-11-27T18:00:00Z');assert.equal(r.records[0].welcomeStatus,'sent');assert(!JSON.stringify(result).includes('SECRET_ENCRYPTED_PAYLOAD'));});
test('Account detail refreshes actual Firebase state rather than relying on the cached directory',async t=>{const f=fixture(t);await f.service.list();f.directory.get=async()=>({...f.users[0],emailVerified:false,lastSignInTime:null,disabled:true});const r=await f.service.detail('u1');assert.equal(r.emailVerified,false);assert.equal(r.disabled,true);assert.equal(r.lastFirebaseSignIn,null);assert.equal(r.hasLoggedIn,true);});
test('removed creations are hidden from the list while their audit detail is retained',async t=>{const f=fixture(t);f.users.length=0;const result=await f.service.list();assert.equal(result.accounts.length,0);assert.equal((await f.service.detail('u1')).missingAccount,true);});
test('directory requests share a short-lived cache and concurrent refreshes are coalesced',async t=>{const f=fixture(t);let calls=0;f.directory.list=async()=>{calls++;await new Promise(r=>setTimeout(r,10));return f.users;};await Promise.all([f.service.list(),f.service.list()]);assert.equal(calls,1);await f.service.list();assert.equal(calls,1);await f.service.list(true);assert.equal(calls,2);});
test('all-account data is owner-only and employee previews cannot access it',async t=>{const f=fixture(t),app=express();registerAdminAccounts(app,{employees:f.employees,passkeys:{db:f.security},directory:f.directory,authenticate:async req=>{if(req.get('Authorization')==='none')throw Error('missing');return {uid:'actor',email:req.get('Authorization')==='owner'?'lake@mu.com':'ordinary@example.test',...(req.get('X-Preview')?{previewEmployeeId:'p1'}:{})};}});const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.closeAllConnections();server.close();});const url='http://127.0.0.1:'+server.address().port+'/admin-accounts-api';for(const [who,status]of [['none',401],['viewer',403],['owner',200]])assert.equal((await fetch(url,{headers:{Authorization:who}})).status,status);assert.equal((await fetch(url,{headers:{Authorization:'owner','X-Preview':'p1'}})).status,403);});

test('Excel export preserves selected order and columns, denies unauthorized users and rejects stale selections',async t=>{
 const f=fixture(t);f.users.push({uid:'u2',email:'=2+2@example.test',displayName:'Second',createdAt:null});const app=express();app.use(express.json());registerAdminAccounts(app,{employees:f.employees,passkeys:{db:f.security},directory:f.directory,authenticate:async req=>{if(req.get('Authorization')==='none')throw Error('missing');return {uid:'actor',email:req.get('Authorization')==='owner'?'lake@mu.com':'ordinary@example.test',...(req.get('X-Preview')?{previewEmployeeId:'p1'}:{})};}});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.closeAllConnections();server.close();});const url='http://127.0.0.1:'+server.address().port+'/admin-accounts-api/export';const request=(who,uids,extra={})=>fetch(url,{method:'POST',headers:{Authorization:who,'Content-Type':'application/json',...extra},body:JSON.stringify({uids})});
 assert.equal((await request('none',['u1'])).status,401);assert.equal((await request('viewer',['u1'])).status,403);assert.equal((await request('owner',['u1'],{'X-Preview':'p1'})).status,403);
 assert.equal((await request('owner',['missing'])).status,409);assert.equal((await request('owner',[])).status,400);assert.equal((await request('owner',['u1','u1'])).status,400);
 const response=await request('owner',['u2','u1']);assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/spreadsheetml/);assert.match(response.headers.get('content-disposition'),/xlsx/);assert.match(response.headers.get('cache-control'),/no-store/);
 const Excel=require('exceljs'),book=new Excel.Workbook();await book.xlsx.load(Buffer.from(await response.arrayBuffer()));const sheet=book.worksheets[0];assert.equal(sheet.rowCount,3);assert.equal(sheet.columnCount,14);assert.equal(sheet.getCell('A2').value,'Second');assert.equal(sheet.getCell('A3').value,'Amparo Bahamonde');assert.equal(sheet.getCell('B2').value,'=2+2@example.test');assert.equal(sheet.getCell('B2').type,Excel.ValueType.String);assert.equal(sheet.getCell('I3').value,'Yes');assert.match(sheet.getCell('K3').value,/PT$/);assert.equal(sheet.getCell('H3').value,'Verified');assert.equal(sheet.getCell('G2').value,'No');
 const subset=await request('owner',['u1']);await book.xlsx.load(Buffer.from(await subset.arrayBuffer()));assert.equal(book.worksheets[0].rowCount,2);
});

test('Requested by is the request submitter, independently of the account creator, in list, detail and Excel',async t=>{const f=fixture(t),list=await f.service.list(),row=list.accounts[0];assert.equal(row.requestedBy,'Requesting Manager');assert.equal(row.records[0].requestedBy,'Requesting Manager');assert.equal(row.records[0].actor,'system:new-access');assert.equal((await f.service.detail('u1')).requestedBy,'Requesting Manager');const Excel=require('exceljs'),book=new Excel.Workbook();await book.xlsx.load(await require('../migration-runtime/has/server/adminAccountExport').workbook([row]));const sheet=book.worksheets[0];assert.equal(sheet.getCell('J1').value,'Requested by');assert.equal(sheet.getCell('J2').value,'Requesting Manager');assert.equal(sheet.autoFilter,'A1:N2');});
test('Explicit creation request takes precedence over later requests using the same email',async t=>{const f=fixture(t);f.db.prepare('INSERT INTO new_access_requests VALUES(?,?)').run('later',JSON.stringify({id:'later',submittedAt:'2026-11-28T17:00:00Z',employee:{id:'another',name:'Another Requester'},fields:{email:f.users[0].email}}));const row=(await f.service.list()).accounts[0];assert.equal(row.requestedBy,'Requesting Manager');assert.equal(row.requestId,'r1');});
test('Legacy request history resolves the submitter; direct creation never invents a requester from the creator',async t=>{const f=fixture(t),request={id:'r1',fields:{email:f.users[0].email},history:[{action:'submit',employeeId:'old',name:'Historical Requester'}]};f.db.prepare('UPDATE new_access_requests SET data=? WHERE id=?').run(JSON.stringify(request),'r1');assert.equal((await f.service.detail('u1')).requestedBy,'Historical Requester');delete request.history;request.employee={id:'p1'};f.db.prepare('UPDATE new_access_requests SET data=? WHERE id=?').run(JSON.stringify(request),'r1');assert.equal((await f.service.detail('u1')).requestedBy,'Amparo Bahamonde');f.db.prepare('DELETE FROM new_access_requests').run();f.db.prepare('UPDATE employee_account_creation SET actor=?').run('different-creator@example.test');const row=await f.service.detail('u1');assert.equal(row.requestedBy,null);assert.equal(row.records[0].requestedBy,null);assert.equal(row.records[0].actor,'different-creator@example.test');});


test('Excel uses PW SET Yes/No and preserves full Pacific timestamps',async t=>{const f=fixture(t),row=(await f.service.list()).accounts[0],Excel=require('exceljs'),book=new Excel.Workbook();await book.xlsx.load(await require('../migration-runtime/has/server/adminAccountExport').workbook([row]));assert.equal(book.worksheets[0].getCell('G1').value,'PW SET');assert.equal(book.worksheets[0].getCell('G2').value,'No');assert.match(book.worksheets[0].getCell('L2').value,/2026.*PT$/);});

test('Export shows Passkey Yes or No and omits First passkey',async t=>{const f=fixture(t),row=(await f.service.list()).accounts[0],Excel=require('exceljs'),book=new Excel.Workbook();await book.xlsx.load(await require('../migration-runtime/has/server/adminAccountExport').workbook([row,{...row,passkeyCount:0}]));const sheet=book.worksheets[0];assert.equal(sheet.getCell('I1').value,'Passkey');assert.equal(sheet.getCell('I2').value,'Yes');assert.equal(sheet.getCell('I3').value,'No');assert(!sheet.getRow(1).values.includes('First passkey'));assert.equal(sheet.columnCount,14);});

test('saved identity snapshot survives service recreation without waiting for Firebase',async t=>{
 const f=fixture(t);await f.service.list();let calls=0;const service=createAdminAccountDirectory({employees:f.employees,passkeys:{db:f.security},directory:{list:async()=>{calls++;throw Error('Offline');}}});t.after(()=>service.close());
 const result=await service.list();assert.equal(calls,0);assert.equal(result.accounts[0].uid,'u1');
 f.people[0].name='Updated employee';f.security.prepare('DELETE FROM passkey_credentials').run();const current=await service.list();assert.equal(current.accounts[0].name,'Updated employee');assert.equal(current.accounts[0].passkeyCount,0);
 const stored=f.db.prepare('SELECT data FROM admin_directory_snapshot').get().data;assert(!stored.includes('SECRET_ENCRYPTED_PAYLOAD'));assert(!stored.includes('passkey_credentials'));
});
test('stale saved list returns immediately while a single background sync updates the database',async t=>{
 const f=fixture(t);await f.service.list();f.db.prepare('UPDATE admin_directory_snapshot SET synced_at=1').run();let resolve,calls=0;
 const service=createAdminAccountDirectory({employees:f.employees,passkeys:{db:f.security},directory:{list:()=>{calls++;return new Promise(r=>resolve=r);}}});t.after(()=>service.close());
 const result=await service.list();assert.equal(result.accounts.length,1);await service.list();assert.equal(calls,1);
 resolve([{...f.users[0],emailVerified:false}]);await service.sync();assert.equal((await service.list()).accounts[0].emailVerified,false);assert.equal(JSON.parse(f.db.prepare('SELECT data FROM admin_directory_snapshot').get().data)[0].emailVerified,false);
});
test('fresh account detail updates the persisted list',async t=>{
 const f=fixture(t);await f.service.list();f.directory.get=async()=>({...f.users[0],emailVerified:false});await f.service.detail('u1');assert.equal((await f.service.list()).accounts[0].emailVerified,false);
});
test('station Excel export splits account tabs and keeps memberships in the matching station',async t=>{
 const f=fixture(t),row=(await f.service.list()).accounts[0],Excel=require('exceljs'),book=new Excel.Workbook();
 const second={...row,uid:'u2',name:'Second',station:'LAX',account:'VS',additionalAccounts:[{station:'SFO',account:'NH'},{station:'LAX',account:'MU'}]};
 await book.xlsx.load(await require('../migration-runtime/has/server/adminAccountExport').workbook([row,second],{station:'LAX'}));
 assert.deepEqual(book.worksheets.map(s=>s.name),['MU','VS']);assert.equal(book.getWorksheet('MU').rowCount,3);assert.equal(book.getWorksheet('VS').rowCount,2);
 for(const sheet of book.worksheets)for(let i=2;i<=sheet.rowCount;i++){assert.equal(sheet.getCell('D'+i).value,'LAX');assert.equal(sheet.getCell('E'+i).value,sheet.name);}
 await book.xlsx.load(await require('../migration-runtime/has/server/adminAccountExport').workbook([row,second],{station:'SFO'}));assert.deepEqual(book.worksheets.map(s=>s.name),['AM','NH']);
});
test('sheet labels are safe and unique for unusual account names',async()=>{
 const Excel=require('exceljs'),book=new Excel.Workbook(),rows=['A/B','A?B','history','a'.repeat(40),'A'.repeat(40)].map((account,i)=>({uid:String(i),station:'LAX',account}));
 await book.xlsx.load(await require('../migration-runtime/has/server/adminAccountExport').workbook(rows,{station:'LAX'}));assert.equal(book.worksheets.length,5);assert.equal(new Set(book.worksheets.map(s=>s.name.toLowerCase())).size,5);for(const s of book.worksheets){assert(s.name.length<=31);assert(!/[\\/*?:\[\]]/.test(s.name));}
});
test('Firebase create, email change, disable and remove update the saved list immediately',async t=>{
 const f=fixture(t);await f.service.list();const Module=require('node:module'),original=Module._load;
 const fake={uid:'u2',email:'new@example.test',displayName:'New',metadata:{},providerData:[],disabled:false};
 const sdk={createUser:async()=>fake,updateUser:async(uid,fields)=>({...fake,...fields}),deleteUser:async()=>{},revokeRefreshTokens:async()=>{}};
 Module._load=function(id,...args){return id==='firebase-admin/auth'?{getAuth:()=>sdk}:original.call(this,id,...args);};
 try{
  const directory=require('../migration-runtime/has/server/firebaseDirectory').createFirebaseDirectory();
  await directory.create({email:fake.email});assert((await f.service.list()).accounts.some(u=>u.uid==='u2'));
  await directory.setEmail('u2','updated@example.test');assert.equal((await f.service.list()).accounts.find(u=>u.uid==='u2').email,'updated@example.test');
  await directory.setDisabled('u2',true);assert.equal((await f.service.list()).accounts.find(u=>u.uid==='u2').disabled,true);
  await directory.remove('u2');assert(!(await f.service.list()).accounts.some(u=>u.uid==='u2'));
 }finally{Module._load=original;}
});

test('avatar lookup uses saved identities and loads only one linked employee image',async t=>{
 const f=fixture(t);f.db.exec('CREATE TABLE employee_avatars(employee_id TEXT PRIMARY KEY,data TEXT)');f.db.prepare('INSERT INTO employee_avatars VALUES(?,?)').run('p1','data:image/png;base64,fixture');await f.service.list();let calls=0;f.directory.get=async()=>{calls++;throw Error('Should not request remote details');};
 assert.equal(await f.service.avatar('u1'),'data:image/png;base64,fixture');assert.equal(calls,0);const summary=await f.service.list(false,{includeAvatars:false});assert.equal(summary.accounts[0].avatar,'');await assert.rejects(f.service.avatar('missing'),{status:404});
});
test('quick access and avatar routes preserve owner and preview restrictions',async t=>{
 const f=fixture(t),app=express();f.db.exec('CREATE TABLE employee_avatars(employee_id TEXT PRIMARY KEY,data TEXT)');f.db.prepare('INSERT INTO employee_avatars VALUES(?,?)').run('p1','data:image/png;base64,fixture');
 registerAdminAccounts(app,{employees:f.employees,passkeys:{db:f.security},directory:f.directory,authenticate:async req=>{if(req.get('Authorization')==='none')throw Error('missing');return {uid:'actor',email:req.get('Authorization')==='owner'?'lake@mu.com':'ordinary@example.test',...(req.get('X-Preview')?{previewEmployeeId:'p1'}:{})};}});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.closeAllConnections();server.close();});const url='http://127.0.0.1:'+server.address().port+'/admin-accounts-api';
 const get=(path,who='owner',extra={})=>fetch(url+path,{headers:{Authorization:who,...extra}});
 const access=await get('/access');assert.equal(access.status,200);assert.deepEqual((await access.json()).access,{canViewAccount:true,isServerOwner:true});
 const avatar=await get('/u1/avatar');assert.equal((await avatar.json()).avatar,'data:image/png;base64,fixture');assert.equal((await get('/missing/avatar')).status,404);
 for(const path of ['/access','/u1/avatar']){assert.equal((await get(path,'none')).status,401);assert.equal((await get(path,'viewer')).status,403);assert.equal((await get(path,'owner',{'X-Preview':'p1'})).status,403);}
 const list=await (await get('?summary=1')).json();assert.equal(list.accounts[0].avatar,'');
});

 test('PW SET counts existing passwords set at creation or later independently of sign-in',async t=>{
 const {passwordWasSet}=require('../migration-runtime/has/server/firebaseDirectory');
 const initial={createdAt:'1000',passwordUpdatedAt:1000,providerUserInfo:[{providerId:'password'}],lastLoginAt:'2000'};
 assert.equal(passwordWasSet(initial),true);assert.equal(passwordWasSet({...initial,passwordUpdatedAt:0}),false);assert.equal(passwordWasSet({...initial,passwordUpdatedAt:undefined}),false);assert.equal(passwordWasSet({...initial,passwordUpdatedAt:1001}),true);assert.equal(passwordWasSet({...initial,passwordUpdatedAt:2000,providerUserInfo:[]}),false);
 const f=fixture(t);f.directory.passwordStates=async()=>new Map([['u1',false]]);let row=(await f.service.list(true)).accounts[0];assert.equal(row.hasLoggedIn,true);assert.equal(row.passwordSet,false);
 f.directory.passwordStates=async()=>new Map([['u1',true]]);row=await f.service.detail('u1');assert.equal(row.passwordSet,true);assert.equal((await f.service.list()).accounts[0].passwordSet,true);
 const Excel=require('exceljs'),book=new Excel.Workbook();await book.xlsx.load(await require('../migration-runtime/has/server/adminAccountExport').workbook([row]));assert.equal(book.worksheets[0].getCell('G2').value,'Yes');
 });

test('managed accounts report pending self-setup for creation passwords and complete only after a later password update',async t=>{const f=fixture(t);let complete=false;f.directory.passwordStateDetails=async()=>new Map([['u1',{passwordSet:true,passwordSetupComplete:complete}]]);let row=(await f.service.list(true)).accounts[0];assert.equal(row.passwordSet,false);complete=true;row=await f.service.detail('u1');assert.equal(row.passwordSet,true);complete=false;f.db.prepare('DELETE FROM employee_account_creation').run();row=(await f.service.list(true)).accounts[0];assert.equal(row.passwordSet,true);});
test('password setup classification separates a generated creation password from a later user-selected password',()=>{const {passwordWasSet,passwordSetupComplete}=require('../migration-runtime/has/server/firebaseDirectory'),initial={createdAt:'1000',passwordUpdatedAt:1000,providerUserInfo:[{providerId:'password'}]};assert.equal(passwordWasSet(initial),true);assert.equal(passwordSetupComplete(initial),false);assert.equal(passwordSetupComplete({...initial,passwordUpdatedAt:1001}),true);assert.equal(passwordSetupComplete({...initial,passwordUpdatedAt:0,providerUserInfo:[]}),false);});
test('only tracked linked email-only accounts qualify as pending employee password accounts',t=>{const f=fixture(t),{isEmployeePasswordAccount}=require('../migration-runtime/has/server/employeePasswordAccount');assert.equal(isEmployeePasswordAccount({uid:'u1',providers:[]},f.db),true);assert.equal(isEmployeePasswordAccount({uid:'untracked',providers:[]},f.db),false);assert.equal(isEmployeePasswordAccount({uid:'u1',providers:['google.com']},f.db),false);});

test('owner list includes profiles without a login account, as managers see them, outside the login account list',async t=>{
 const f=fixture(t),app=express();f.people.push({id:'p2',name:'No Login',station:'LAX',account:'OPS',position:'Supervisor',loginId:'nologin@example.test',email:'nologin@example.test'},{id:'p3',name:'Merged',station:'LAX',account:'OPS',mergedInto:'p2'},{id:'p4',name:'Chart only',station:'LAX',account:'OPS',createdForOrganization:true});
 registerAdminAccounts(app,{employees:f.employees,passkeys:{db:f.security},directory:f.directory,authenticate:async()=>({uid:'actor',email:'lake@mu.com'})});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>{server.closeAllConnections();server.close();});const url='http://127.0.0.1:'+server.address().port+'/admin-accounts-api',get=async path=>{const response=await fetch(url+path);return {status:response.status,body:await response.json()};};
 let {body}=await get('?summary=1');assert.deepEqual(body.accounts.map(row=>row.uid),['u1']);assert.deepEqual(body.withoutLogin.map(row=>row.uid),['employee:p2']);
 const [row]=body.withoutLogin;assert.equal(row.noLoginAccount,true);assert.equal(row.showAudit,true);assert.equal(row.station,'LAX');assert.equal(row.position,'Supervisor');
 const detail=await get('/employee%3Ap2');assert.equal(detail.status,200);assert.equal(detail.body.noLoginAccount,true);assert.equal((await get('/employee%3Ap2/avatar')).status,200);
 for(const path of ['/employee%3Ap3','/employee%3Amissing'])assert.equal((await get(path)).status,404);
 f.users.push({uid:'u2',email:'nologin@example.test',createdAt:null});body=(await get('?refresh=1&summary=1')).body;assert.equal(body.accounts.length,2);assert.deepEqual(body.withoutLogin,[]);
});
