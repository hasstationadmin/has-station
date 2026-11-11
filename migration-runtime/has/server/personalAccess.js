// Central registry and decisions for individual employee / feature / account grants.
// New features must register a stable key, a legacy default and server-side resource checks.
const groups=require('../public/employee-account-groups');
const positions=require('../public/employee-positions');
const rolePolicy=require('../public/employee-permissions');
const roleAccounts=require('./roleAccountAccess');
const crypto=require('node:crypto');
const VERSION='20261111-personal-v1';
const feature=(key,label,group,legacyKey,description='View and edit in the selected account')=>({key,label,group,legacyKey,description});
const registry=[
 feature('report.da','DA','Report','report.da'),
 feature('report.wwh','WWH','Report','report.wwh'),
 feature('report.recharge','Rechargeable Hours','Report','report.recharge'),
 feature('report.dashboard','Report dashboard','Report','report.dashboard'),
 feature('report.expense','Expense','Report','report.dashboard','View, create and edit permitted expense reports; approval rules still apply'),
 feature('report.terrific','Terrific Ten','Report','report.dashboard'),
 feature('report.incident','Incident workflow','Report','report.hrSafety','Existing incident requests; ownership and assigned approval steps still apply'),
 feature('report.investigation','Incident Report form','Report','report.hrSafety'),
 feature('report.cos','COS','Report','report.hrSafety'),
 feature('report.paf','PAF','Report','report.hrSafety'),
 feature('report.discussion','Record of Discussion','Report','report.hrSafety'),
 feature('report.attachments','Supporting attachments','Report',null,'View and upload the shared supporting files for this account’s submissions'),
 feature('request.newAccess','New Access Request','Request','request.newAccess','Submit access requests; does not grant permission to create login accounts directly'),
 feature('request.review','Assigned approvals','Request',null,'Review assigned approval steps only; existing approver and workflow restrictions still apply'),
 feature('qa.access','QA dashboard','QA',null,'View QA records and download PDFs in the selected account'),
 feature('finance.access','Finance reports','Finance',null,'View submissions, download attachments and mark review status in the selected account'),
 {...feature('finance.configure','Finance requirements','Finance',null,'Change required report rules in the selected account'),requires:['finance.access']},
 feature('pbb.access','PBB checklist','PBB / Operations',null,'Use checklists; valid driver qualification is still required'),
 feature('pbb.dashboard','PBB dashboard','PBB / Operations',null,'View checklist records and PDFs in the selected account'),
 feature('pbb.configure','PBB flight configuration','PBB / Operations',null,'Change flight configuration only within the selected account'),
 feature('checklist.supervisor','Emergency procedure','PBB / Operations','checklist.supervisor'),
 feature('admin.access','Employee management','Admin',null,'Manage employees within existing reporting-line and title restrictions; cannot manage permissions or own title')
];
const byKey=new Map(registry.map(item=>[item.key,item]));
if(byKey.size!==registry.length)throw Error('Duplicate personal permission key');
for(const feature of registry){const visit=(key,seen=new Set())=>{if(seen.has(key)||!byKey.has(key))throw Error('Invalid personal permission dependency: '+key);for(const next of byKey.get(key).requires||[])visit(next,new Set([...seen,key]));};visit(feature.key);}
const financeRoles=new Set(['General Manager','Interim General Manager','Regional Manager','President','CFO','Senior Vice President Commercial','Vice President of Operations','Senior Vice President Human Resources']);
const scopeKey=scope=>groups.key(groups.scope(scope));
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const admin=row=>require('./employees').ADMIN_EMAILS.has(String(row?.loginId||'').trim().toLowerCase());
function legacyDefault(row,key){
 const definition=byKey.get(key);if(!definition)return false;
 if(definition.legacyKey)return rolePolicy.defaultAllowed(row,definition.legacyKey);
 if(key==='report.attachments')return ['report.da','report.wwh','report.recharge'].some(key=>rolePolicy.defaultAllowed(row,key));
 const role=positions.normalize(row?.position),demo=String(row?.loginId||'').toLowerCase()==='demo@hm.com';
 return key==='pbb.access'||key==='request.review'?true:key==='pbb.dashboard'?role==='Business Manager'||demo:key==='pbb.configure'?['Supervisor','Business Manager'].includes(role):key==='qa.access'?role==='Quality Assurance Manager & Project Coordinator'||demo:key==='finance.access'?financeRoles.has(role):key==='admin.access'?['Business Manager','Supervisor'].includes(role):false;
}
let active=null;
function createPersonalAccess({employees,now=()=>new Date()}){
 const db=employees.db;
 db.exec('CREATE TABLE IF NOT EXISTS personal_access_settings(employee_id TEXT PRIMARY KEY,revision INTEGER NOT NULL,data TEXT NOT NULL,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL);CREATE TABLE IF NOT EXISTS personal_access_audit(id INTEGER PRIMARY KEY,employee_id TEXT NOT NULL,revision INTEGER NOT NULL,actor_uid TEXT NOT NULL,actor_email TEXT NOT NULL,before_data TEXT NOT NULL,after_data TEXT NOT NULL,at TEXT NOT NULL)');
 const people=()=>((employees.getAll||employees.get).call(employees).employees||[]).filter(row=>!row.mergedInto);
 const directory=()=>employees.get().accounts.map(groups.scope);
 const read=id=>{const value=db.prepare('SELECT revision,data,updated_by,updated_at FROM personal_access_settings WHERE employee_id=?').get(id);return value?{revision:value.revision,...JSON.parse(value.data),updatedBy:value.updated_by,updatedAt:value.updated_at}:null;};
 const find=id=>people().find(row=>row.id===id);
 const fingerprint=row=>crypto.createHash('sha256').update(JSON.stringify([row.id,row.position,row.station,row.account,row.additionalAccounts||[],!!row.accountDisabled,!!row.accountStatusPending,!!admin(row)])).digest('hex');
 function decision(employee,key,scope=employee){
  if(!byKey.has(key))return false;
  if(!employee?.id)return undefined;
  const saved=read(employee.id);if(!saved)return undefined;
  const original=find(employee.id);if(!original||original.accountDisabled||original.accountStatusPending)return false;
  if(admin(original))return undefined;
  if(saved.employeeVersion!==fingerprint(original))return false;
  if(!saved.featureKeys.includes(key))return false;
  if((byKey.get(key).requires||[]).some(required=>decision(original,required,scope)!==true))return false;
  const target=groups.scope(scope),known=directory();
  if(!saved.accounts.some(account=>groups.same(account,target))||!known.some(account=>groups.same(account,target)))return false;
  const rules=saved.rules.filter(rule=>rule.feature===key&&groups.same(rule,target));
  if(rules.some(rule=>rule.effect==='deny'))return false;
  if(rules.some(rule=>rule.effect==='allow'))return true;
  return groups.memberships(original).some(account=>groups.same(account,target))&&legacyDefault(original,key);
 }
 const permitted=(employee,key,fallback,scope=employee)=>{if(!byKey.has(key)||employee?.accountDisabled)return false;const value=decision(employee,key,scope);return value===undefined?!!fallback:value;};
 const hasConfiguration=employee=>!!employee?.id&&!!read(employee.id);
 const scopes=(employee,key,known=directory())=>{const saved=read(employee?.id);return saved?known.filter(scope=>permitted(employee,key,legacyDefault(employee,key),scope)):null;};
 function state(id){
  const row=find(id);if(!row)fail('Employee not found.',404);
  const saved=read(id),known=directory(),defaults=groups.memberships(row).filter(scope=>known.some(account=>groups.same(account,scope)));
  const accounts=saved?.accounts||defaults;
  const featureKeys=saved?.featureKeys||registry.map(feature=>feature.key);
  return {id:row.id,name:row.name||row.nickname||'Employee',position:row.position,main:groups.scope(row),employeeVersion:fingerprint(row),needsReview:!!saved&&saved.employeeVersion!==fingerprint(row),protected:!!admin(row),disabled:!!row.accountDisabled||!!row.accountStatusPending,revision:saved?.revision||0,configured:!!saved,accounts,currentAccounts:saved?.accounts||roleAccounts.accounts(row,known,{admin:admin(row)}),rules:saved?.rules||[],featureKeys,inheritedAccounts:defaults,roleDefaults:Object.fromEntries(registry.map(feature=>[feature.key,featureKeys.includes(feature.key)&&legacyDefault(row,feature.key)])),updatedBy:saved?.updatedBy||'',updatedAt:saved?.updatedAt||''};
 }
 function view(){return {registryVersion:VERSION,features:registry,accounts:directory(),employees:people().map(row=>({id:row.id,name:row.name||row.nickname||'',position:row.position,station:row.station,account:row.account,protected:!!admin(row),disabled:!!row.accountDisabled||!!row.accountStatusPending}))};}
 const save=db.transaction((body,actor)=>{
  if(!body||typeof body!=='object'||Array.isArray(body))fail('Choose a valid employee permission configuration.');
  if(body.registryVersion!==VERSION)fail('Available permissions changed. Reload before saving.',409);
  const row=find(body.id);if(!row)fail('Employee not found.',404);
  if(admin(row))fail('Administrator access is protected. Personal grants cannot change administrator access.',403);
  if(row.accountDisabled||row.accountStatusPending)fail('Enable this employee account before assigning permissions.',409);
  if(body.employeeVersion!==fingerprint(row))fail('Employee role or affiliation changed. Reload before saving.',409);
  const before=read(row.id),revision=before?.revision||0;
  if(!Number.isSafeInteger(body.revision)||body.revision!==revision)fail('Permissions changed. Reload before saving.',409);
  if(!Array.isArray(body.accounts)||body.accounts.length>2000||!Array.isArray(body.rules)||body.rules.length>20000)fail('Choose valid accounts and permission rules.');
  const known=directory(),seen=new Set(),accounts=[];
  for(const input of body.accounts){if(!input||typeof input.station!=='string'||typeof input.account!=='string')fail('Choose existing Station / Account pairs.');const scope=groups.scope(input),key=scopeKey(scope);if(!known.some(value=>groups.same(value,scope)))fail('Choose existing Station / Account pairs.');if(!seen.has(key)){seen.add(key);accounts.push(scope);}}
  const rules=[],ruleKeys=new Set();
  for(const input of body.rules){if(!input||!byKey.has(input.feature)||!['allow','deny'].includes(input.effect)||typeof input.station!=='string'||typeof input.account!=='string')fail('Choose registered permissions and a valid allow or deny setting.');const scope=groups.scope(input);if(!seen.has(scopeKey(scope)))fail('Permission rules must use an account in this employee’s access list.');const key=JSON.stringify([input.feature,scope.station,scope.account]);if(ruleKeys.has(key))fail('Choose one permission setting per feature and account.');ruleKeys.add(key);rules.push({...scope,feature:input.feature,effect:input.effect});}
  const inputAllowed=(key,scope)=>{const rule=rules.find(rule=>rule.feature===key&&groups.same(rule,scope));return rule?rule.effect==='allow':groups.memberships(row).some(account=>groups.same(account,scope))&&legacyDefault(row,key);};
  for(const rule of rules)if(rule.effect==='allow')for(const dependency of byKey.get(rule.feature).requires||[])if(!inputAllowed(dependency,rule))fail(byKey.get(rule.feature).label+' also requires '+byKey.get(dependency).label+' in the same account.');
  accounts.sort((a,b)=>scopeKey(a).localeCompare(scopeKey(b)));rules.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const data={schemaVersion:1,employeeVersion:fingerprint(row),featureKeys:[...new Set([...(before?.featureKeys||registry.map(feature=>feature.key)),...rules.map(rule=>rule.feature)])],accounts,rules},stamp=now().toISOString(),actorEmail=String(actor.email||''),text=JSON.stringify(data);
  db.prepare('INSERT INTO personal_access_settings VALUES(?,?,?,?,?) ON CONFLICT(employee_id) DO UPDATE SET revision=excluded.revision,data=excluded.data,updated_by=excluded.updated_by,updated_at=excluded.updated_at').run(row.id,revision+1,text,actorEmail,stamp);
  db.prepare('INSERT INTO personal_access_audit(employee_id,revision,actor_uid,actor_email,before_data,after_data,at) VALUES(?,?,?,?,?,?,?)').run(row.id,revision+1,String(actor.uid||''),actorEmail,JSON.stringify(before?{accounts:before.accounts,rules:before.rules}:null),text,stamp);
  return state(row.id);
 });
 const audit=id=>db.prepare('SELECT revision,actor_email AS actor,at,before_data,after_data FROM personal_access_audit WHERE employee_id=? ORDER BY id DESC LIMIT 50').all(id).map(row=>({revision:row.revision,actor:row.actor,at:row.at,before:JSON.parse(row.before_data),after:JSON.parse(row.after_data)}));
 const service={decision,permitted,hasConfiguration,scopes,read,state,view,save,audit};
 return service;
}
function permitted(employee,key,fallback,scope=employee){return byKey.has(key)&&(active?active.permitted(employee,key,fallback,scope):!!fallback);}
function decision(employee,key,scope=employee){return byKey.has(key)?active?.decision(employee,key,scope):false;}
function configured(employee){return !!active?.hasConfiguration(employee);}
function scopes(employee,key,known){return active?.scopes(employee,key,known)||null;}
function recordAllowed(employee,key,record){return permitted(employee,key,true,record?.employee||record);}
function moduleAllowed(employee,module,fallback){
 if(!configured(employee))return !!fallback;
 const keys=module==='reports'?registry.filter(feature=>feature.group==='Report').map(feature=>feature.key):module==='pbb'?['pbb.access']:module==='approvals'?['request.review']:null;
 return keys?keys.some(key=>scopes(employee,key)?.length>0):!!fallback;
}
function registerPersonalAccess(app,{employees,profiles,authenticate}){
 const service=createPersonalAccess({employees});active=service;
 rolePolicy.configurePersonal((employee,key)=>byKey.has(key)?service.decision(employee,key):undefined);
 roleAccounts.configurePersonal(id=>service.read(id));
 app.use('/personal-access-api',async(req,res,next)=>{res.set('Cache-Control','private, no-store');try{const user=req.loginUser||await authenticate(req);if(user.previewEmployeeId||!require('./employees').ADMIN_EMAILS.has(String(user.email||'').toLowerCase()))return res.status(403).json({error:'Only system administrators can manage personal permissions.'});req.personalAccessActor=user;next();}catch{return res.status(401).json({error:'Sign in required.'});}});
 const handle=fn=>(req,res)=>{try{res.json(fn(req));}catch(error){if(!error.status)console.error('Personal access:',error.message);res.status(error.status||500).json({error:error.status?error.message:'Personal permissions are temporarily unavailable.'});}};
 app.get('/personal-access-api',handle(()=>service.view()));
 app.get('/personal-access-api/employee/:id',handle(req=>service.state(req.params.id)));
 app.get('/personal-access-api/employee/:id/audit',handle(req=>({events:service.audit(req.params.id)})));
 app.post('/personal-access-api',handle(req=>service.save(req.body,req.personalAccessActor)));
 service.close=()=>{if(active===service){active=null;rolePolicy.configurePersonal(null);roleAccounts.configurePersonal(null);}};
 return service;
}
module.exports={VERSION,registry,legacyDefault,createPersonalAccess,registerPersonalAccess,permitted,decision,configured,scopes,recordAllowed,moduleAllowed};
