// Central registry and decisions for individual employee / feature / account grants.
// New features must register a stable key, a legacy default and server-side resource checks.
const groups=require('../public/employee-account-groups');
const positions=require('../public/employee-positions');
const rolePolicy=require('../public/employee-permissions');
const roleAccounts=require('./roleAccountAccess');
const crypto=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const VERSION='20261225-modify-flights';
const feature=(key,label,group,legacyKey,description='View and edit in the selected account')=>({key,label,group,legacyKey,description});
const registry=[
 {...feature('account.audit','Login status & history','Account',null,'System owner only: login, verification, passkeys, creation history and Login support'),ownerOnly:true},
 feature('employee.access','Employee','Employee',null,'Supervisor and above: view your own profile and lower-ranked employees; existing profile editing and assignment restrictions remain.'),
 {...feature('admin.profileEdit','Edit profile','Account',null,'Edit profiles within existing title and reporting-line restrictions'),requires:['admin.access','admin.operate']},
 {...feature('security.resetPassword','Reset password','Security',null,'Send a Firebase password reset email for a lower-ranked employee in the authorized account'),requires:['admin.access']},
 {...feature('security.resetPasskey','Reset passkey','Security',null,'System owner only; cannot be delegated through roles or personal grants'),ownerOnly:true},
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
 feature('qa.flightSchedule','Flight Schedule','QA',null,'View configured flights by station and account'),
 feature('qa.access','View','QA',null,'View QA records and download PDFs in the selected account'),
 {...feature('qa.operate','Operate','QA',null,'Manage QA account visibility within the authorized accounts'),requires:['qa.access']},
 {...feature('finance.access','View','Finance',null,'System owner only; other employees cannot access Finance'),ownerOnly:true},
 {...feature('finance.operate','Operate','Finance',null,'Mark review status and manage report requirements in the selected account'),requires:['finance.access'],ownerOnly:true},
 feature('pbb.access','PBB checklist','PBB / Operations',null,'Use checklists; valid driver qualification is still required'),
 feature('pbb.dashboard','PBB dashboard','PBB / Operations',null,'View checklist records and PDFs in the selected account'),
 feature('pbb.id','PBB ID','PBB / Operations',null,'Edit your own TBIT / other-station and MSC PBB IDs and expiry dates, plus permitted employees in the authorized account; title and reporting-line restrictions still apply to other employees'),
 feature('pbb.configure','PBB flight configuration','PBB / Operations',null,'Change flight configuration only within the selected account'),
 feature('pbb.modifyFlights','Modify Flights','PBB / Operations',null,'Cancel, add or change the aircraft of a flight on one day, only within the selected account'),
 feature('checklist.supervisor','View & Edit','Checklist','checklist.supervisor','View Bomb Threat Checklist, Emergency Notification Procedure and Incident / Occurrence Report Package; edit emergency contacts'),
 feature('admin.access','Account view','Account',null,'Show the Admin / Account entry and view employee profiles in assigned accounts. General Managers can view everyone. Login status, verification, creation history and Login support remain owner-only.'),
 {...feature('admin.operate','Operate','Account',null,'Manage employees within existing reporting-line and title restrictions; permission delegation requires a higher title and is limited to permissions the manager holds'),requires:['admin.access']}
];
const byKey=new Map(registry.map(item=>[item.key,item]));
if(byKey.size!==registry.length)throw Error('Duplicate personal permission key');
for(const feature of registry){const visit=(key,seen=new Set())=>{if(seen.has(key)||!byKey.has(key))throw Error('Invalid personal permission dependency: '+key);for(const next of byKey.get(key).requires||[])visit(next,new Set([...seen,key]));};visit(feature.key);}
const financeRoles=new Set(['General Manager','Interim General Manager','Regional Manager','President','CFO','Senior Vice President Commercial','Vice President of Operations','Senior Vice President Human Resources']);
const scopeKey=scope=>groups.key(groups.scope(scope));
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const admin=row=>require('./employees').ADMIN_EMAILS.has(String(row?.loginId||'').trim().toLowerCase());
function legacyDefault(row,key){
 row={...row,position:positions.permissionRole(row?.position)};
 if(key==='qa.flightSchedule')return legacyDefault(row,'qa.access');
 const definition=byKey.get(key);if(!definition)return false;
 if(definition.ownerOnly)return false;
 if(key==='qa.access'&&positions.normalize(row?.position)==='Safety Advocate')return true;
 if(key==='employee.access'){const role=positions.normalize(row?.position),stationRoles=positions.groups[0].positions;return stationRoles.indexOf(role)>=0&&stationRoles.indexOf(role)<=stationRoles.indexOf('Supervisor');}
 if(key==='admin.access'){const titles=positions.groups[0].positions,index=titles.indexOf(positions.normalize(row?.position));return index>=0&&index<=titles.indexOf('Supervisor');}
 if(key==='pbb.id'){const titles=positions.groups[0].positions,index=titles.indexOf(positions.normalize(row?.position));return index>=0&&index<=titles.indexOf('Lead');}
 if(key==='pbb.modifyFlights'){const titles=positions.groups[0].positions,index=titles.indexOf(positions.normalize(row?.position));return index>=0&&index<=titles.indexOf('Supervisor');}
 if(key==='admin.profileEdit')return ['Business Manager','Duty Manager','Supervisor'].includes(positions.normalize(row?.position));
 if(key==='security.resetPassword')return positions.normalize(row?.position)==='Business Manager';
 if(key==='security.resetPasskey')return false;
 if(definition.legacyKey)return rolePolicy.defaultAllowed(row,definition.legacyKey);
 if(key==='report.attachments')return ['report.da','report.wwh','report.recharge'].some(key=>rolePolicy.defaultAllowed(row,key));
 const role=positions.normalize(row?.position),demo=String(row?.loginId||'').toLowerCase()==='demo@hm.com';
 return key==='pbb.access'||key==='request.review'?true:key==='pbb.dashboard'?role==='Business Manager'||demo:key==='pbb.configure'?['Supervisor','Business Manager'].includes(role):key==='qa.access'?role==='Quality Assurance Manager & Project Coordinator'||demo:key==='finance.access'?financeRoles.has(role):['admin.access','admin.operate'].includes(key)?['Regional Manager','General Manager','Interim General Manager','Airport Manager','Airport Operations Manager','Business Manager','Duty Manager','Supervisor'].includes(role):false;
}
const stationReadFeatures=new Set([...registry.filter(item=>item.group==='Report').map(item=>item.key),'employee.access','pbb.access','pbb.dashboard','qa.access','qa.flightSchedule','checklist.supervisor','request.newAccess','request.review']);
let active=null;
function createPersonalAccess({employees,now=()=>new Date()}){
 const db=employees.db;
 db.exec('CREATE TABLE IF NOT EXISTS personal_access_settings(employee_id TEXT PRIMARY KEY,revision INTEGER NOT NULL,data TEXT NOT NULL,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL);CREATE TABLE IF NOT EXISTS personal_access_audit(id INTEGER PRIMARY KEY,employee_id TEXT NOT NULL,revision INTEGER NOT NULL,actor_uid TEXT NOT NULL,actor_email TEXT NOT NULL,before_data TEXT NOT NULL,after_data TEXT NOT NULL,at TEXT NOT NULL)');
 db.exec('CREATE TABLE IF NOT EXISTS personal_role_defaults(role TEXT PRIMARY KEY,revision INTEGER NOT NULL,data TEXT NOT NULL,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL);CREATE TABLE IF NOT EXISTS personal_role_audit(id INTEGER PRIMARY KEY,role TEXT NOT NULL,revision INTEGER NOT NULL,actor_uid TEXT NOT NULL,actor_email TEXT NOT NULL,before_data TEXT NOT NULL,after_data TEXT NOT NULL,at TEXT NOT NULL)');
 const readRole=role=>{const row=db.prepare('SELECT revision,data,updated_by,updated_at FROM personal_role_defaults WHERE role=?').get(positions.permissionRole(role));if(!row)return null;const data=JSON.parse(row.data);if(!Object.hasOwn(data.permissions,'qa.flightSchedule'))data.permissions['qa.flightSchedule']=data.permissions['qa.access']===true;if(!Object.hasOwn(data.permissions,'pbb.id'))data.permissions['pbb.id']=legacyDefault({position:role},'pbb.id');if(!Object.hasOwn(data.permissions,'pbb.modifyFlights'))data.permissions['pbb.modifyFlights']=legacyDefault({position:role},'pbb.modifyFlights');if(!Object.hasOwn(data.permissions,'admin.profileEdit'))data.permissions['admin.profileEdit']=['Business Manager','Duty Manager','Supervisor'].includes(positions.normalize(role));if(!Object.hasOwn(data.permissions,'security.resetPassword'))data.permissions['security.resetPassword']=positions.normalize(role)==='Business Manager';return {revision:row.revision,...data,updatedBy:row.updated_by,updatedAt:row.updated_at};};
 const roleDefault=(employee,key)=>{if(!byKey.has(key))return rolePolicy.defaultAllowed(employee,key);const row=readRole(employee?.position);return row?row.permissions[key]===true:legacyDefault(employee,key);};
 const people=()=>((employees.getAll||employees.get).call(employees).employees||[]).filter(row=>!row.mergedInto);
 const directory=()=>employees.get().accounts.map(groups.scope);
 const read=id=>{
  const value=db.prepare('SELECT revision,data,updated_by,updated_at FROM personal_access_settings WHERE employee_id=?').get(id);if(!value)return null;
  let saved=JSON.parse(value.data);saved.featureKeys=[...new Set([...(saved.featureKeys||[]),'security.resetPassword','admin.profileEdit','pbb.id','pbb.modifyFlights'])];
  if(saved.schemaVersion===1){
   const employee=people().find(row=>row.id===id),old=saved;
   const oldAllowed=(key,scope)=>{if(!old.featureKeys.includes(key))return false;const rule=old.rules.find(rule=>rule.feature===key&&groups.same(rule,scope));return rule?rule.effect==='allow':!!employee&&groups.memberships(employee).some(value=>groups.same(value,scope))&&legacyDefault(employee,key);};
   const rules=old.rules.filter(rule=>rule.feature!=='finance.configure');
   let reviewFinance=false;
   for(const scope of old.accounts){
    if(old.rules.some(rule=>rule.feature==='admin.access'&&rule.effect==='allow'&&groups.same(rule,scope)))rules.push({...scope,feature:'admin.operate',effect:'allow'});
    if(oldAllowed('finance.access',scope)&&oldAllowed('finance.configure',scope))rules.push({...scope,feature:'finance.operate',effect:'allow'});
    else if(oldAllowed('finance.access',scope))reviewFinance=true;
   }
   saved={...old,schemaVersion:2,rules,featureKeys:[...old.featureKeys.filter(key=>key!=='finance.configure'),'qa.operate','admin.operate','finance.operate'],migrationNotice:reviewFinance?'Finance View access is retained. Assign Operate explicitly to enable Finance changes.':''};
  }
  if(!saved.featureKeys.includes('qa.flightSchedule')){saved={...saved,featureKeys:[...saved.featureKeys,'qa.flightSchedule'],rules:[...saved.rules,...saved.rules.filter(rule=>rule.feature==='qa.access').map(rule=>({...rule,feature:'qa.flightSchedule'}))]};}
  return {revision:value.revision,...saved,updatedBy:value.updated_by,updatedAt:value.updated_at};
 };
 const find=id=>people().find(row=>row.id===id);
 const fingerprint=row=>crypto.createHash('sha256').update(JSON.stringify([row.id,row.position,row.station,row.account,row.additionalAccounts||[],!!row.accountDisabled,!!row.accountStatusPending,!!admin(row)])).digest('hex');
 function snapshotFor(employee){
  const original=employee?.id&&find(employee.id);return {original,saved:employee?.id?read(employee.id):null,defaults:original?readRole(original.position):null};
 }
 const stationScopes=row=>row?.stationOnly&&groups.stationOnlyAllowed(row)?roleAccounts.stationAccounts(row,directory())||[]:null;
 function decision(employee,key,scope=employee,snapshot){
  if(!byKey.has(key))return false;if(byKey.get(key).ownerOnly)return require('./serverOwners').isOwner(employee?.loginId)?undefined:false;if(!employee?.id)return undefined;
  const state=snapshot||snapshotFor(employee),{original,saved,defaults}=state;
  const inherited=stationScopes(original);
  if(inherited!==null&&key==='admin.access'&&['Regional Manager','General Manager','Interim General Manager'].includes(positions.normalize(original.position))&&!saved)return roleDefault(original,key)&&!original.accountDisabled&&!original.accountStatusPending&&inherited.some(value=>groups.same(value,scope));
  if(inherited!==null&&stationReadFeatures.has(key))return (positions.normalize(original.position)!=='Safety Advocate'||roleDefault(original,key))&&!original.accountDisabled&&!original.accountStatusPending&&inherited.some(value=>groups.same(value,scope)||!scope?.account&&groups.normalize(value.station)===groups.normalize(scope?.station));
  if(!saved&&!defaults)return undefined;
  if(!original||original.accountDisabled||original.accountStatusPending)return false;
  if(admin(original))return undefined;
  const target=groups.scope(scope),member=groups.memberships(original).some(account=>groups.same(account,target))||['pbb.id','pbb.modifyFlights'].includes(key)&&!!inherited?.some(account=>groups.same(account,target));
  if(!saved){if(!member||defaults.permissions[key]!==true)return false;return (byKey.get(key).requires||[]).every(required=>decision(original,required,target,state)===true);}
  if(saved.employeeVersion!==fingerprint(original))return false;
  if(!saved.featureKeys.includes(key)&&defaults?.permissions[key]!==true)return false;
  if(!saved.accounts.some(account=>groups.same(account,target))||!directory().some(account=>groups.same(account,target)))return false;
  if((byKey.get(key).requires||[]).some(required=>decision(original,required,target,state)!==true))return false;
  const rules=saved.rules.filter(rule=>rule.feature===key&&groups.same(rule,target));
  if(rules.some(rule=>rule.effect==='deny'))return false;
  if(rules.some(rule=>rule.effect==='allow'))return true;
  return member&&(defaults?defaults.permissions[key]===true:legacyDefault(original,key));
 }

 const permitted=(employee,key,fallback,scope=employee)=>{if(!byKey.has(key)||employee?.accountDisabled)return false;const value=decision(employee,key,scope);return value===undefined?!!fallback:value;};
 const hasConfiguration=employee=>!!employee?.id&&!admin(employee)&&(stationScopes(find(employee.id))!==null||!!read(employee.id)||!!readRole(employee.position));
 const scopes=(employee,key,known=directory())=>{if(!employee?.id||admin(employee))return null;const state=snapshotFor(employee);return state.saved||state.defaults||stationScopes(state.original)!==null?known.filter(scope=>decision(employee,key,scope,state)===true):null;};
 const accountSettings=id=>{const row=find(id);if(row&&admin(row))return null;const inherited=stationScopes(row);if(inherited!==null)return {accounts:inherited};const saved=read(id);if(saved)return saved;return row&&readRole(row.position)?{accounts:groups.memberships(row)}:null;};
 function state(id){
  const row=find(id);if(!row)fail('Employee not found.',404);
  const saved=read(id),known=directory(),defaults=(stationScopes(row)||groups.memberships(row)).filter(scope=>known.some(account=>groups.same(account,scope)));
  const accounts=saved?.accounts||defaults;
  const featureKeys=saved?.featureKeys||registry.map(feature=>feature.key);
  return {id:row.id,name:row.name||row.nickname||'Employee',position:row.position,main:groups.scope(row),roleRevision:readRole(row.position)?.revision||0,employeeVersion:fingerprint(row),needsReview:!!saved&&saved.employeeVersion!==fingerprint(row),protected:!!admin(row),disabled:!!row.accountDisabled||!!row.accountStatusPending,revision:saved?.revision||0,configured:!!saved,accounts,migrationNotice:saved?.migrationNotice||'',currentAccounts:stationScopes(row)||saved?.accounts||roleAccounts.accounts(row,known,{admin:admin(row)}),rules:saved?.rules||[],featureKeys,inheritedAccounts:defaults,roleDefaults:Object.fromEntries(registry.map(feature=>[feature.key,featureKeys.includes(feature.key)&&roleDefault(row,feature.key)])),updatedBy:saved?.updatedBy||'',updatedAt:saved?.updatedAt||''};
 }
 function view(){return {registryVersion:VERSION,features:registry,roles:positions.selectablePositions,accounts:directory(),employees:people().map(row=>({id:row.id,name:row.name||row.nickname||'',position:row.position,station:row.station,account:row.account,protected:!!admin(row),disabled:!!row.accountDisabled||!!row.accountStatusPending}))};}
 const save=db.transaction((body,actor)=>{
  if(!body||typeof body!=='object'||Array.isArray(body))fail('Choose a valid employee permission configuration.');
  if(body.registryVersion!==VERSION)fail('Available permissions changed. Reload before saving.',409);
  const row=find(body.id);if(!row)fail('Employee not found.',404);
  if(admin(row))fail('Administrator access is protected. Personal grants cannot change administrator access.',403);
  if(row.accountDisabled||row.accountStatusPending)fail('Enable this employee account before assigning permissions.',409);
  if(body.employeeVersion!==fingerprint(row))fail('Employee role or affiliation changed. Reload before saving.',409);
  if(body.roleRevision!==undefined&&body.roleRevision!==(readRole(row.position)?.revision||0))fail('Role defaults changed. Reload before saving personal permissions.',409);
  const before=read(row.id),revision=before?.revision||0;
  if(!Number.isSafeInteger(body.revision)||body.revision!==revision)fail('Permissions changed. Reload before saving.',409);
  if(!Array.isArray(body.accounts)||body.accounts.length>2000||!Array.isArray(body.rules)||body.rules.length>20000)fail('Choose valid accounts and permission rules.');
  const known=directory(),seen=new Set(),accounts=[];
  for(const input of body.accounts){if(!input||typeof input.station!=='string'||typeof input.account!=='string')fail('Choose existing Station / Account pairs.');const scope=groups.scope(input),key=scopeKey(scope);if(!known.some(value=>groups.same(value,scope)))fail('Choose existing Station / Account pairs.');if(!seen.has(key)){seen.add(key);accounts.push(scope);}}
  const ownerRule=body.rules.find(rule=>byKey.get(rule.feature)?.ownerOnly&&rule.effect==='allow');if(ownerRule){const feature=byKey.get(ownerRule.feature);fail(feature.group+' '+feature.label+' is reserved to the system owner and cannot be delegated.',403);}
  const rules=[],ruleKeys=new Set();
  for(const input of body.rules){if(!input||!byKey.has(input.feature)||!['allow','deny'].includes(input.effect)||typeof input.station!=='string'||typeof input.account!=='string')fail('Choose registered permissions and a valid allow or deny setting.');const scope=groups.scope(input);if(!seen.has(scopeKey(scope)))fail('Permission rules must use an account in this employee’s access list.');const key=JSON.stringify([input.feature,scope.station,scope.account]);if(ruleKeys.has(key))fail('Choose one permission setting per feature and account.');ruleKeys.add(key);rules.push({...scope,feature:input.feature,effect:input.effect});}
  const inputAllowed=(key,scope)=>{const rule=rules.find(rule=>rule.feature===key&&groups.same(rule,scope));return rule?rule.effect==='allow':groups.memberships(row).some(account=>groups.same(account,scope))&&roleDefault(row,key);};
  for(const rule of rules)if(rule.effect==='allow')for(const dependency of byKey.get(rule.feature).requires||[])if(!inputAllowed(dependency,rule))fail(byKey.get(rule.feature).label+' also requires '+byKey.get(dependency).label+' in the same account.');
  accounts.sort((a,b)=>scopeKey(a).localeCompare(scopeKey(b)));rules.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const data={schemaVersion:2,employeeVersion:fingerprint(row),featureKeys:[...new Set([...(before?.featureKeys||registry.map(feature=>feature.key)),...rules.map(rule=>rule.feature)])],accounts,rules},stamp=now().toISOString(),actorEmail=String(actor.email||''),text=JSON.stringify(data);
  db.prepare('INSERT INTO personal_access_settings VALUES(?,?,?,?,?) ON CONFLICT(employee_id) DO UPDATE SET revision=excluded.revision,data=excluded.data,updated_by=excluded.updated_by,updated_at=excluded.updated_at').run(row.id,revision+1,text,actorEmail,stamp);
  db.prepare('INSERT INTO personal_access_audit(employee_id,revision,actor_uid,actor_email,before_data,after_data,at) VALUES(?,?,?,?,?,?,?)').run(row.id,revision+1,String(actor.uid||''),actorEmail,JSON.stringify(before?{accounts:before.accounts,rules:before.rules}:null),text,stamp);
  return state(row.id);
 });
 const audit=id=>db.prepare('SELECT revision,actor_email AS actor,at,before_data,after_data FROM personal_access_audit WHERE employee_id=? ORDER BY id DESC LIMIT 50').all(id).map(row=>({revision:row.revision,actor:row.actor,at:row.at,before:JSON.parse(row.before_data),after:JSON.parse(row.after_data)}));
 function roleState(role){
  role=positions.normalize(role);if(!positions.selectablePositions.includes(role))fail('Choose a valid role.',404);
  const saved=readRole(role),scope={station:'Assigned',account:'accounts'},row={position:role};
  return {kind:'role',role,...(positions.permissionRole(role)==='Business Manager'?{sharedRoles:['Business Manager','Senior Supervisor']}:{}),id:role,name:role,position:role,revision:saved?.revision||0,configured:!!saved,main:scope,accounts:[scope],currentAccounts:[scope],inheritedAccounts:[scope],rules:saved?registry.map(feature=>({...scope,feature:feature.key,effect:saved.permissions[feature.key]===true?'allow':'deny'})):[],roleDefaults:Object.fromEntries(registry.map(feature=>[feature.key,saved?saved.permissions[feature.key]===true:legacyDefault(row,feature.key)])),featureKeys:registry.map(feature=>feature.key),protected:false,disabled:false};
 }
 const saveRole=db.transaction((body,actor)=>{
  if(body?.registryVersion!==VERSION)fail('Available permissions changed. Reload before saving.',409);
  const role=positions.permissionRole(body.role);if(!positions.selectablePositions.includes(role))fail('Choose a valid role.');
  const before=readRole(role);if(!Number.isSafeInteger(body.revision)||body.revision!==(before?.revision||0))fail('Role defaults changed. Reload before saving.',409);
  if(!body.permissions||Array.isArray(body.permissions)||typeof body.permissions!=='object'||Object.entries(body.permissions).some(([key,value])=>!byKey.has(key)||typeof value!=='boolean'))fail('Choose registered role permissions.');
  for(const feature of registry)if(feature.ownerOnly&&body.permissions[feature.key]===true)fail(feature.group+' '+feature.label+' cannot be assigned to a role.',403);
  const permissions=Object.fromEntries(registry.map(feature=>[feature.key,Object.hasOwn(body.permissions,feature.key)?body.permissions[feature.key]:before?before.permissions[feature.key]===true:legacyDefault({position:role},feature.key)]));
  for(const feature of registry)if(permissions[feature.key])/* Retain unchanged legacy settings when saving an independent feature. */
  for(const dependency of feature.requires||[])if(!permissions[dependency]&&(!before?.permissions[feature.key]||before.permissions[dependency]===true)){/* Name the missing permission, e.g. Account Edit profile also requires Operate. */const needed=byKey.get(dependency);fail(feature.group+' '+feature.label+' also requires '+(needed?(needed.group===feature.group||needed.label.startsWith(needed.group)?'':needed.group+' ')+needed.label:dependency)+'.');}
  const data={schemaVersion:1,permissions},revision=(before?.revision||0)+1,stamp=now().toISOString(),text=JSON.stringify(data);
  db.prepare('INSERT INTO personal_role_defaults VALUES(?,?,?,?,?) ON CONFLICT(role) DO UPDATE SET revision=excluded.revision,data=excluded.data,updated_by=excluded.updated_by,updated_at=excluded.updated_at').run(role,revision,text,String(actor.email||''),stamp);
  db.prepare('INSERT INTO personal_role_audit(role,revision,actor_uid,actor_email,before_data,after_data,at) VALUES(?,?,?,?,?,?,?)').run(role,revision,String(actor.uid||''),String(actor.email||''),JSON.stringify(before?.permissions||null),text,stamp);
  return roleState(body.role);
 });
 function storeFollowed(id,saved,data,actor){
  const revision=saved.revision+1,stamp=now().toISOString(),email=String(actor.email||'');
  db.prepare('UPDATE personal_access_settings SET revision=?,data=?,updated_by=?,updated_at=? WHERE employee_id=?').run(revision,JSON.stringify(data),email,stamp,id);
  db.prepare('INSERT INTO personal_access_audit(employee_id,revision,actor_uid,actor_email,before_data,after_data,at) VALUES(?,?,?,?,?,?,?)').run(id,revision,String(actor.uid||''),email,JSON.stringify({accounts:saved.accounts,rules:saved.rules}),JSON.stringify(data),stamp);
 }
 // Preserve the employee’s permission choices when an authorized assignment adds a membership.
 function updateMembershipScopes(before,after,added,removed,actor){
  const saved=read(before.id);if(!saved||saved.employeeVersion!==fingerprint(before)||saved.employeeVersion===fingerprint(after))return;
  const accounts=[...new Map([...saved.accounts,...added].filter(scope=>!removed.some(item=>groups.same(item,scope))).map(scope=>[groups.key(scope),groups.scope(scope)])).values()];
  const data={schemaVersion:2,employeeVersion:fingerprint(after),featureKeys:saved.featureKeys,accounts,rules:saved.rules.filter(rule=>!removed.some(scope=>groups.same(scope,rule)))};
  storeFollowed(before.id,saved,data,actor);
 }
 // A new title keeps the employee’s personal settings active. A move to a title that is not at least as
 // senior drops the extra personal grants and keeps blocks, so the new role’s defaults apply.
 function updatePositions(before,after,actor){
  const next=new Map(after.map(row=>[row.id,row])),titles=positions.groups[0].positions,rank=row=>titles.indexOf(positions.normalize(row.position)),affiliation=row=>JSON.stringify([row.station,row.account,row.additionalAccounts||[]]);
  for(const row of before){
   const changed=next.get(row.id);if(!changed||changed.position===row.position||row.mergedInto||affiliation(changed)!==affiliation(row))continue;const position=changed.position;
   const saved=read(row.id);if(!saved||saved.employeeVersion!==fingerprint(row))continue;
   const updated={...row,position},same=positions.normalize(position)===positions.normalize(row.position),keepGrants=same||rank(updated)>=0&&rank(row)>=0&&rank(updated)<=rank(row);
   storeFollowed(row.id,saved,{schemaVersion:2,employeeVersion:fingerprint(updated),featureKeys:saved.featureKeys,accounts:saved.accounts,rules:keepGrants?saved.rules:saved.rules.filter(rule=>rule.effect!=='allow')},actor);
  }
 }
 const roleAudit=role=>db.prepare('SELECT revision,actor_email AS actor,at FROM personal_role_audit WHERE role=? ORDER BY id DESC LIMIT 50').all(positions.permissionRole(role));
 const service={decision,permitted,hasConfiguration,scopes,read,state,view,save,audit,readRole,roleDefault,roleState,saveRole,roleAudit,accountSettings,updateMembershipScopes,updatePositions};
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
function registerPersonalAccess(app,{employees:store,profiles,authenticate}){
 // One employee read per synchronous run instead of one per employee checked (see employeeSnapshot).
 const employees=require('./employeeSnapshot').sameRunEmployees(store);
 const service=createPersonalAccess({employees});active=service;
 const delegation=require('./permissionDelegation').createDelegation({employees,profiles});
 const find=id=>((employees.getAll||employees.get).call(employees).employees||[]).find(row=>row.id===id&&!row.mergedInto);
 const allowedScopes=(user,id)=>delegation.scopes(user,find(id));
 const canFeature=(user,key,scope)=>{const me=delegation.actor(user);return !!me&&service.permitted(me,key,service.roleDefault(me,key),scope);};
 function employeeState(user,id){const state=service.state(id);if(delegation.isAdmin(user))return state;const scopes=allowedScopes(user,id);if(!scopes.length)fail('Only a higher-level employee within the authorized accounts may manage these permissions.',403);const inside=scope=>scopes.some(value=>groups.same(value,scope));const readOnlyReason=state.needsReview?'A system administrator must review the employee’s changed role or affiliation first.':!state.configured&&state.currentAccounts.some(scope=>!state.accounts.some(value=>groups.same(value,scope)))?'A system administrator must review existing station-wide account access before personal permissions are activated.':'';return {...state,delegated:true,readOnlyReason,accounts:state.accounts.filter(inside),currentAccounts:state.currentAccounts.filter(inside),inheritedAccounts:state.inheritedAccounts.filter(inside),rules:state.rules.filter(inside),grantable:Object.fromEntries(scopes.map(scope=>[JSON.stringify([scope.station,scope.account]),registry.filter(feature=>canFeature(user,feature.key,scope)).map(feature=>feature.key)]))};}
 const delegatedSave=employees.db.transaction((body,user)=>{if(delegation.isAdmin(user))return service.save(body,user);const before=service.state(body?.id),visible=employeeState(user,body?.id),inside=scope=>visible.accounts.some(value=>groups.same(value,scope));if(visible.readOnlyReason)fail(visible.readOnlyReason,403);if(!Array.isArray(body.accounts)||body.accounts.length!==visible.accounts.length||body.accounts.some(scope=>!inside(scope))||new Set(body.accounts.map(scope=>JSON.stringify([scope.station,scope.account]))).size!==visible.accounts.length)fail('Only system administrators may add or remove account access.',403);if(!Array.isArray(body.rules)||body.rules.some(rule=>!inside(rule)))fail('Permission changes must remain within your authorized accounts.',403);for(const scope of visible.accounts)for(const feature of registry){const old=visible.rules.find(rule=>rule.feature===feature.key&&groups.same(rule,scope)),next=body.rules.find(rule=>rule.feature===feature.key&&groups.same(rule,scope));if(old?.effect!==next?.effect&&!canFeature(user,feature.key,scope))fail('You cannot change a permission you do not hold in this account.',403);}const merged={...body,accounts:before.accounts,rules:[...before.rules.filter(rule=>!inside(rule)),...body.rules]};service.save(merged,user);return employeeState(user,body.id);});
 rolePolicy.configurePersonal((employee,key)=>byKey.has(key)?service.decision(employee,key):undefined);
 roleAccounts.configurePersonal(id=>service.accountSettings(id));
 app.use('/personal-access-api',async(req,res,next)=>{res.set('Cache-Control','private, no-store');try{const user=req.loginUser||await authenticate(req);if(user.previewEmployeeId&&!['GET','HEAD','OPTIONS'].includes(req.method))return res.status(403).json({error:'Employee preview is read-only. Exit preview to save permissions.'});if(!delegation.isAdmin(user)&&!service.view().employees.some(row=>delegation.canManage(user,find(row.id))))return res.status(403).json({error:'A higher-level employee within the authorized accounts is required to manage permissions.'});if(!['GET','HEAD','OPTIONS'].includes(req.method)&&fs.existsSync(path.join(process.env.HAS_DATA_DIR||path.resolve(__dirname,'../../../data'),'permission-release.lock')))return res.status(503).json({error:'A permission update is being published. Please retry saving in a moment.'});req.personalAccessActor=user;next();}catch{return res.status(401).json({error:'Sign in required.'});}});
 const handle=fn=>(req,res)=>{try{res.json(fn(req));}catch(error){if(!error.status)console.error('Personal access:',error.message);res.status(error.status||500).json({error:error.status?error.message:'Personal permissions are temporarily unavailable.'});}};
 app.get('/personal-access-api',handle(req=>{const view=service.view(),user=req.personalAccessActor;return delegation.isAdmin(user)?{...view,canManageRoles:true}:{...view,canManageRoles:false,roles:[],accounts:delegation.accounts(user),employees:view.employees.filter(row=>delegation.canManage(user,find(row.id)))};}));
 app.get('/personal-access-api/employee/:id',handle(req=>employeeState(req.personalAccessActor,req.params.id)));
 app.get('/personal-access-api/employee/:id/audit',handle(req=>{employeeState(req.personalAccessActor,req.params.id);return {events:delegation.isAdmin(req.personalAccessActor)?service.audit(req.params.id):[]};}));
 app.get('/personal-access-api/role/:role',handle(req=>{if(!delegation.isAdmin(req.personalAccessActor))fail('Only system administrators may change Role defaults.',403);return service.roleState(req.params.role);}));
 app.get('/personal-access-api/role/:role/audit',handle(req=>{if(!delegation.isAdmin(req.personalAccessActor))fail('Only system administrators may change Role defaults.',403);return ({events:service.roleAudit(req.params.role)});}));
 app.post('/personal-access-api/roles',handle(req=>{if(!delegation.isAdmin(req.personalAccessActor))fail('Only system administrators may change Role defaults.',403);return service.saveRole(req.body,req.personalAccessActor);}));
 app.post('/personal-access-api',handle(req=>delegatedSave(req.body,req.personalAccessActor)));
 service.close=()=>{if(active===service){active=null;rolePolicy.configurePersonal(null);roleAccounts.configurePersonal(null);}};
 return service;
}
function roleDefault(employee,key){return active?active.roleDefault(employee,key):byKey.has(key)?legacyDefault(employee,key):rolePolicy.defaultAllowed(employee,key);}
function roleConfigured(role){return !!active?.readRole(role);}
module.exports={addMembershipScopes:(before,after,added,actor)=>active?.updateMembershipScopes(before,after,added,[],actor),updateMembershipScopes:(...args)=>active?.updateMembershipScopes(...args),updatePositions:(...args)=>active?.updatePositions(...args),roleDefault,roleConfigured,VERSION,registry,legacyDefault,createPersonalAccess,registerPersonalAccess,permitted,decision,configured,scopes,recordAllowed,moduleAllowed};
