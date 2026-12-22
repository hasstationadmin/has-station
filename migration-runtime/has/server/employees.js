// Whole-company employee directory (about 5000 expected). 500 was reached in Nov 2026; keep headroom.
const MAX_EMPLOYEES=20000;
const employeeAccounts=require('../public/employee-account-groups');
const employeePositions=require('../public/employee-positions');
const {StandardFontEmbedder,StandardFonts}=require('../../vendor/pdf-lib/pdf-lib');
const employeeFont=StandardFontEmbedder.for(StandardFonts.Helvetica);
const formatEmployeePhone=require('../public/employee-phone');
const LOGIN_ID_ADMIN_EMAILS=require('./serverOwners').emails;
const ADMIN_EMAILS=new Set([...LOGIN_ID_ADMIN_EMAILS,'tamsun10@gmail.com']);
const normalizeLoginId=value=>String(value??'').trim().toLowerCase();
const hasPbbLicense=(row,date=new Date().toISOString().slice(0,10))=>Boolean(row?.pbbId&&row?.pbbExpiry&&row.pbbExpiry>=date);
function loginIdForbidden(){throw Object.assign(new Error('Only authorized Lake administrators can change Original Login IDs.'),{status:403});}
function createEmployeeStore(db,{seed,importCatalog=seed===undefined}={}){
 seed=seed??require('./employeeSeed')();
 db.exec('CREATE TABLE IF NOT EXISTS pbb_employees (singleton INTEGER PRIMARY KEY CHECK(singleton=1), data TEXT NOT NULL)');
 db.prepare('INSERT OR IGNORE INTO pbb_employees(singleton,data) VALUES (1,?)').run(JSON.stringify({revision:1,employees:seed.map(({eid,...row})=>({...row,station:row.station??'LAX',account:row.account??'MU'}))}));
 const initial=JSON.parse(db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data);
 if(initial.employees.some(row=>row.station===undefined||row.account===undefined)){
  initial.employees=initial.employees.map(row=>({...row,station:row.station??'LAX',account:row.account??'MU'}));initial.revision++;
  db.prepare('UPDATE pbb_employees SET data=? WHERE singleton=1').run(JSON.stringify(initial));
 }
 db.exec('CREATE TABLE IF NOT EXISTS employee_account_groups(station TEXT NOT NULL,account TEXT NOT NULL,PRIMARY KEY(station,account))');
 const syncAccounts=rows=>{for(const row of rows){for(const scope of employeeAccounts.memberships(row))db.prepare('INSERT OR IGNORE INTO employee_account_groups VALUES(?,?)').run(scope.station,scope.account);}};
 syncAccounts(initial.employees);
 // One-time account-only import; deleted empty accounts stay deleted after restart.
 if(importCatalog)db.transaction(()=>{
  db.exec('CREATE TABLE IF NOT EXISTS employee_catalog_migrations(id TEXT PRIMARY KEY)');
  const id='profit-centers-2026-sep-v1';if(db.prepare('SELECT 1 FROM employee_catalog_migrations WHERE id=?').get(id))return;
  const insert=db.prepare('INSERT OR IGNORE INTO employee_account_groups VALUES(?,?)');let added=0;
  for(const row of employeeAccounts.catalog)added+=insert.run(row.station,row.account).changes;
  if(added){const current=JSON.parse(db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data);current.revision++;db.prepare('UPDATE pbb_employees SET data=? WHERE singleton=1').run(JSON.stringify(current));}
  db.prepare('INSERT INTO employee_catalog_migrations VALUES(?)').run(id);
 })();
 // Retire EID from persisted employee records and retained merge snapshots.
 db.transaction(()=>{
  const current=JSON.parse(db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data);
  if(current.employees.some(row=>Object.hasOwn(row,'eid'))){current.employees=current.employees.map(({eid,...row})=>row);current.revision++;db.prepare('UPDATE pbb_employees SET data=? WHERE singleton=1').run(JSON.stringify(current));}
 })();
 const accounts=()=>db.prepare('SELECT station,account FROM employee_account_groups ORDER BY station,account').all();
 const permissions=row=>({attach:row.attach===undefined?row.driver:row.attach,detach:row.detach===undefined?row.driver:row.detach});
 db.exec('CREATE TABLE IF NOT EXISTS employee_permission_overrides(employee_id TEXT PRIMARY KEY,data TEXT NOT NULL)');
 db.exec('CREATE TABLE IF NOT EXISTS employee_profile_merges(source_employee_id TEXT PRIMARY KEY,target_employee_id TEXT NOT NULL,source_snapshot TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL)');
 for(const row of db.prepare('SELECT source_employee_id,source_snapshot FROM employee_profile_merges').all()){
  const snapshot=JSON.parse(row.source_snapshot);if(Object.hasOwn(snapshot,'eid')){delete snapshot.eid;db.prepare('UPDATE employee_profile_merges SET source_snapshot=? WHERE source_employee_id=?').run(JSON.stringify(snapshot),row.source_employee_id);}
 }
 const mergeMap=()=>new Map(db.prepare('SELECT source_employee_id,target_employee_id FROM employee_profile_merges').all().map(row=>[row.source_employee_id,row.target_employee_id]));
 const resolve=(id,map)=>{const seen=new Set();while(map.has(id)){if(seen.has(id))throw Error('Invalid employee merge chain.');seen.add(id);id=map.get(id);}return id;};
 const resolveId=id=>resolve(id,mergeMap());
 const buildAll=()=>{const data=JSON.parse(db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data);data.employees=data.employees.map(({driver,...row})=>({...row,...permissions({...row,driver})}));data.accounts=accounts();const overrides=new Map(db.prepare('SELECT employee_id,data FROM employee_permission_overrides').all().map(row=>[row.employee_id,JSON.parse(row.data)]));data.employees=data.employees.map(row=>({...row,permissionOverrides:overrides.get(row.id)||{}}));const aliases=mergeMap();data.employees=data.employees.map(row=>aliases.has(row.id)?{...row,mergedInto:resolve(row.id,aliases)}:row);return data;};
 // The list is rebuilt only after a database change (a write on this connection or a commit from another one);
 // every caller still receives its own copy, so changing a result never affects another caller.
 const copy=value=>{if(Array.isArray(value))return value.map(copy);if(value&&typeof value==='object'){const out={};for(const key in value)out[key]=copy(value[key]);return out;}return value;};
 const active=data=>{const disabled=new Set(data.employees.filter(row=>row.accountDisabled).map(row=>row.id));return {...data,employees:data.employees.filter(row=>!disabled.has(row.id)&&!disabled.has(row.mergedInto))};};
 const totalChanges=db.prepare('SELECT total_changes() n');let cached=null;
 const current=()=>{if(db.inTransaction)return null;const key=db.pragma('data_version',{simple:true})+':'+totalChanges.get().n;if(cached?.key!==key){const all=buildAll();cached={key,all,active:active(all)};}return cached;};
 const getAll=()=>{const entry=current();return entry?copy(entry.all):buildAll();};
 const get=()=>{const entry=current();return entry?copy(entry.active):active(buildAll());};
 const save=db.transaction((body,user,options={})=>{
  const current=getAll();if(body.revision!==current.revision){const e=new Error('Employee list changed. Reload before saving.');e.status=409;throw e;}
  if(!Array.isArray(body.employees)||body.employees.length>MAX_EMPLOYEES)throw new Error('Invalid employee list');
  const canEditLoginId=LOGIN_ID_ADMIN_EMAILS.has(normalizeLoginId(user?.email));
  const inputRows=body.employees.map(row=>current.employees.find(old=>old.id===row.id&&old.mergedInto)||row);for(const old of current.employees.filter(row=>row.mergedInto||row.accountDisabled))if(!inputRows.some(row=>row.id===old.id))inputRows.push(old);if(inputRows.length>MAX_EMPLOYEES)throw Error('Invalid employee list');if(current.employees.some(row=>row.mergedInto&&!inputRows.some(person=>person.id===row.mergedInto)))throw Object.assign(Error('This employee has retained merged profiles. Keep the master profile for its history.'),{status:409});
  if(!canEditLoginId&&current.employees.some(old=>normalizeLoginId(old.loginId)&&!inputRows.some(row=>row.id===old.id)))loginIdForbidden();
  const ids=new Set(),discordIds=new Set(),loginIds=new Set();
  const employees=inputRows.map(input=>{
   const row={...input,...permissions(input)},old=current.employees.find(old=>old.id===row.id);
   const safety=employeePositions.normalize(row.position??old?.position)==='Safety Advocate',stationOnly=safety||(row.stationOnly===undefined?old?.stationOnly===true:row.stationOnly===true);
   if(row.stationOnly!==undefined&&typeof row.stationOnly!=='boolean')throw Error('Choose a valid station assignment.');
   const station=String(row.station??old?.station??'LAX').trim().toUpperCase(),account=safety?'':String(row.account??old?.account??'MU').trim().toUpperCase();
   const pbbId=String(row.pbbId??old?.pbbId??'').trim(),pbbExpiry=String(row.pbbExpiry??old?.pbbExpiry??'');
   if(!/^[A-Z0-9-]{2,20}$/.test(station)||!(stationOnly?account==='':/^[A-Z0-9-]{1,20}$/.test(account)))throw new Error('Valid station and account are required');
   if(pbbId.length>80||/[^\x20-\x7e]/.test(pbbId)||Boolean(pbbId)!==Boolean(pbbExpiry)||pbbExpiry&&(!/^\d{4}-\d{2}-\d{2}$/.test(pbbExpiry)||Number.isNaN(Date.parse(pbbExpiry))||new Date(pbbExpiry).toISOString().slice(0,10)!==pbbExpiry))throw new Error('Enter a PBB ID and valid expiry date together');
   const pbbMscId=String(row.pbbMscId??old?.pbbMscId??'').trim(),pbbMscExpiry=String(row.pbbMscExpiry??old?.pbbMscExpiry??'');
   if(pbbMscId.length>80||/[^\x20-\x7e]/.test(pbbMscId)||Boolean(pbbMscId)!==Boolean(pbbMscExpiry)||pbbMscExpiry&&(!/^\d{4}-\d{2}-\d{2}$/.test(pbbMscExpiry)||Number.isNaN(Date.parse(pbbMscExpiry))||new Date(pbbMscExpiry).toISOString().slice(0,10)!==pbbMscExpiry))throw new Error('Enter an MSC PBB ID and valid expiry date together');
   const position=row.position??old?.position??'Agent';if(old&&normalizeLoginId(user?.email)&&normalizeLoginId(old.loginId)===normalizeLoginId(user?.email)&&!LOGIN_ID_ADMIN_EMAILS.has(normalizeLoginId(user?.email))&&employeePositions.normalize(position)!==employeePositions.normalize(old.position??'Agent'))throw Object.assign(Error('Only the owner can change their own title.'),{status:403});if(!employeePositions.valid(position))throw new Error('Select a valid employee position');
   if(stationOnly&&!employeeAccounts.stationOnlyAllowed({position}))throw Error('Station-only assignment requires a station management title.');
   const nickname=String(row.nickname??'').trim();if(nickname.length>60||/[\x00-\x1f\x7f]/.test(nickname))throw new Error('Check employee nicknames (maximum 60 characters)');
   const companyEmail=String(row.companyEmail??old?.companyEmail??'').trim();if(companyEmail&&(companyEmail.length>254||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(companyEmail)))throw new Error('HAS email must be a valid email address');
   const code=String(row.code??old?.code??'').trim(),phone=formatEmployeePhone(row.phone),email=String(row.email??'').trim();
   const previousLoginId=normalizeLoginId(old?.loginId),loginId=normalizeLoginId(row.loginId??previousLoginId);if(!canEditLoginId&&loginId!==previousLoginId&&!options.editableLoginIds?.has(row.id))loginIdForbidden();
   if(loginId&&(loginId.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginId)||loginIds.has(loginId)))throw new Error('Original Login IDs must be valid, unique sign-in email addresses');
   if(code.length>40||phone.length>40||email.length>254||(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))throw new Error('Check employee codes, phone numbers and email addresses');
   const id=String(row.id||''),name=String(row.name||'').trim(),discordId=String(row.discordId||'').trim();
   if(!/^[a-zA-Z0-9-]{1,80}$/.test(id)||ids.has(id)||name.length>100||(discordId&&!/^\d{17,20}$/.test(discordId))||(discordId&&discordIds.has(discordId))||(typeof row.attach!=='boolean'||typeof row.detach!=='boolean')||typeof row.spotter!=='boolean'||((row.attach||row.detach||row.spotter)&&!name))throw new Error('Check employee names and unique Discord IDs');
   try{employeeFont.encodeText(name);}catch{throw new Error('Use employee names in English spelling for the original PDF');}
   ids.add(id);if(discordId)discordIds.add(discordId);if(loginId)loginIds.add(loginId);
   const additionalAccounts=safety?[]:row.additionalAccounts===undefined?(old?.additionalAccounts||[]):row.additionalAccounts;
   if(stationOnly&&Array.isArray(additionalAccounts)&&additionalAccounts.length)throw Error('Station-only managers cannot have account slots.');
   if(!Array.isArray(additionalAccounts)||additionalAccounts.length>2)throw Error('Choose at most two additional accounts.');
   if(additionalAccounts.some(a=>!a||typeof a.station!=='string'||typeof a.account!=='string'||!a.station.trim()||!a.account.trim()))throw Error('Choose existing additional accounts.');const normalizedAccounts=additionalAccounts.map(employeeAccounts.scope),memberships=[...(stationOnly||employeeAccounts.isHeadquarter({position,station,account})?[]:[{station,account}]),...normalizedAccounts];
   if(new Set(memberships.map(employeeAccounts.key)).size!==memberships.length||normalizedAccounts.some(s=>!accounts().some(a=>employeeAccounts.same(a,s))||employeeAccounts.isHeadquarter(s)))throw Error('Choose distinct existing additional accounts.');
   return {...(old?.accountDisabled?{accountDisabled:true}:{}),...(old?.accountStatusPending?{accountStatusPending:true}:{}),...(old?.accountAuthAfter?{accountAuthAfter:old.accountAuthAfter}:{}),username:normalizeLoginId(row.username??old?.username??(loginId.endsWith('@hm.com')?loginId:'')),additionalAccounts:normalizedAccounts,id,code,position,name,nickname,phone,email,companyEmail,discordId,loginId,station,account,...(stationOnly?{stationOnly:true}:{}),pbbId,pbbExpiry,pbbMscId,pbbMscExpiry,attach:row.attach,detach:row.detach,spotter:row.spotter};
  });
  const aliases=new Set();
  for(const row of employees){const value=row.username;if(!value)continue;if(value.length>254||! /^[a-z0-9][a-z0-9._+@-]*$/.test(value)||aliases.has(value)||employees.some(other=>other.id!==row.id&&[normalizeLoginId(other.loginId),normalizeLoginId(other.email),normalizeLoginId(other.companyEmail)].includes(value)))throw Error('Choose a unique username using letters, numbers, dots, @, +, - or underscores.');aliases.add(value);const old=current.employees.find(other=>other.id===row.id);if(value!==normalizeLoginId(old?.username??(old?.loginId?.endsWith('@hm.com')?old.loginId:''))&&!canEditLoginId)loginIdForbidden();}
  const next={revision:current.revision+1,employees,updatedAt:new Date().toISOString(),updatedBy:user.email};db.prepare('UPDATE pbb_employees SET data=? WHERE singleton=1').run(JSON.stringify(next));require('./personalAccess').updatePositions(current.employees,employees,user);syncAccounts(employees);return {...next,accounts:accounts()};
 });
 const changeAccount=db.transaction((body,user,remove=false)=>{
  const current=getAll();if(body.revision!==current.revision)throw Object.assign(Error('Employee list changed. Reload before changing accounts.'),{status:409});
  const {station,account}=employeeAccounts.scope(body);
  if(!body.station||!body.account||!/^[A-Z0-9-]{2,20}$/.test(station)||!/^[A-Z0-9-]{1,20}$/.test(account)||employeeAccounts.isHeadquarter({station,account}))throw Error('Enter a valid station and account. HeadQuarter is a separate permanent group.');
  const existing=db.prepare('SELECT station FROM employee_account_groups WHERE station=? AND account=?').get(station,account);
  if(remove){
   if(!existing)throw Object.assign(Error('Account not found.'),{status:404});
   // Main-account employees must be moved first. 2nd/3rd account memberships are removed with the account.
   const target={station,account},mains=current.employees.filter(row=>!row.stationOnly&&!employeeAccounts.isHeadquarter(row)&&employeeAccounts.same(employeeAccounts.scope(row),target));
   if(mains.length)throw Object.assign(Error('Move these Main account employees to another account before deleting it: '+mains.map(row=>(row.name||'Vacant '+(row.position||'position'))+(row.mergedInto?' (merged record)':'')).join(', ')+'.'),{status:409});
   current.employees=current.employees.map(row=>{const additional=(row.additionalAccounts||[]).filter(scope=>!employeeAccounts.same(employeeAccounts.scope(scope),target));if(additional.length===(row.additionalAccounts||[]).length)return row;return {...row,additionalAccounts:additional,membershipReporting:(row.membershipReporting||[]).filter(scope=>!employeeAccounts.same(employeeAccounts.scope(scope),target))};});
   db.prepare('DELETE FROM employee_account_groups WHERE station=? AND account=?').run(station,account);
  }else{if(existing)throw Object.assign(Error('This station/account already exists.'),{status:409});db.prepare('INSERT INTO employee_account_groups VALUES(?,?)').run(station,account);}
  const {accounts:ignored,...data}=current;data.revision++;data.updatedAt=new Date().toISOString();data.updatedBy=user.email;db.prepare('UPDATE pbb_employees SET data=? WHERE singleton=1').run(JSON.stringify(data));return get();
 });
 return {db,get,getAll,save,changeAccount,resolveId,eligible(role,id,type){const permission=role==='spotter'?'spotter':role==='driver'?(type==='arrival'?'attach':type==='departure'?'detach':null):null;return permission&&get().employees.find(e=>e.id===id&&!e.mergedInto&&e.name&&e[permission]);},options(){return get().employees.filter(e=>!e.mergedInto&&e.name&&(e.attach||e.detach||e.spotter)).map(({id,name,attach,detach,spotter})=>({id,name,attach,detach,spotter}));}};
}
function registerEmployees(app,{store,authenticate,profiles,onChange=()=>{},firebaseDirectory,accountWelcome,deleteLoginCredentials}){
 store={...store,get:store.getAll||store.get};
 const accessFor=user=>{
  const email=normalizeLoginId(user?.email);if(require('./serverOwners').isOwner(user))return {mode:'admin',canViewAccount:true,accountAudit:true,isServerOwner:require('./serverOwners').isOwner(user),employeeId:profiles?.linked(user)?.id||store.get().employees.find(row=>normalizeLoginId(row.loginId)===email)?.id,canManagePending:LOGIN_ID_ADMIN_EMAILS.has(email),canEditOwnTitle:LOGIN_ID_ADMIN_EMAILS.has(email)};
  const linked=profiles?.linked(user);
  const safety=require('./stationPbbAccess');if(safety.enabled(linked)){const people=store.get().employees,scopes=store.get().accounts.filter(scope=>safety.sameStation(linked,scope)&&!employeeAccounts.isHeadquarter(scope));return {mode:'safety-pbb',pbbOnly:true,canViewMsc:require('./stationPbbAccess').mscAllowed(linked),canViewAccount:true,canOperate:false,canEditEmployeeInfo:false,canAssignAccounts:false,canManagePending:false,employeeId:linked.id,station:linked.station,account:'',scopes,accountDirectory:true,editableEmployeeIds:[],profileEditableEmployeeIds:[],deletableEmployeeIds:[],visibleEmployeeIds:people.filter(row=>safety.visible(linked,row)).map(row=>row.id),editablePositions:[],pbbPositions:[],readOnly:!!user.previewEmployeeId};}
  const people=store.get().employees,matches=email?people.filter(row=>normalizeLoginId(row.loginId)===email).map(row=>people.find(person=>person.id===(row.mergedInto||row.id))):[];
  const me=linked||(matches.length===1?matches[0]:null);
  if(!me)return null;const titleIndex=employeePositions.groups[0].positions.indexOf(employeePositions.normalize(me.position));if(titleIndex<0||titleIndex>employeePositions.groups[0].positions.indexOf('Supervisor'))return null;const personal=require('./personalAccess'),policy=require('./accountAccess').accountAccess({employees:store,profiles},user);if(!policy.scopes.length)return null;
  const operationScopes=policy.scopes.filter(scope=>policy.feature('admin.operate',scope)),canOperate=operationScopes.length>0;
  return {visibleEmployeeIds:people.filter(policy.canView).map(row=>row.id),accountDirectory:true,canViewAccount:true,accountAudit:false,canOperate,readOnly:!canOperate,operationScopes,mode:'business-manager',employeeId:me.id,canEditEmployeeInfo:canOperate,canAddEmployee:canOperate&&employeePositions.normalize(me.position)==='Supervisor',canAssignAccounts:canOperate&&employeePositions.normalize(me.position)==='Supervisor',editablePositions:employeePositions.groups[0].positions.indexOf(employeePositions.normalize(me.position))>=0&&employeePositions.groups[0].positions.indexOf(employeePositions.normalize(me.position))<=employeePositions.groups[0].positions.indexOf('Duty Manager')?employeePositions.groups[0].positions.slice(employeePositions.groups[0].positions.indexOf(employeePositions.normalize(me.position))+1):['Lead','Agent'],pbbPositions:employeePositions.permissionRole(me.position)==='Supervisor'?['Lead','Agent']:['Agent'],...employeeAccounts.scope(me),scopes:policy.scopes};
 };
 const pbbIds=require('./pbbIdAccess').createPbbIdAccess({employees:store});
 const pbbAccessFor=user=>{const base=accessFor(user),actor=profiles?.linked(user)||store.get().employees.find(row=>normalizeLoginId(row.loginId)===normalizeLoginId(user.email));if(base?.mode==='admin'||base?.pbbOnly)return base;if(!actor||actor.accountDisabled||actor.accountStatusPending)return null;const scopes=[...new Map([...(base?.scopes||[]),...pbbIds.scopes(actor)].map(scope=>[employeeAccounts.key(scope),scope])).values()];if(!scopes.length)return null;return {...base,accountDirectory:true,scopes,visibleEmployeeIds:store.get().employees.filter(row=>employeeAccounts.memberships(row).some(scope=>scopes.some(value=>employeeAccounts.same(scope,value)))).map(row=>row.id)};};
 const legacyEditableBy=(row,access)=>(row.id===access.employeeId||access.canEditEmployeeInfo&&!employeeAccounts.isHeadquarter(row)&&(access.editablePositions||['Lead','Agent']).includes(employeePositions.normalize(row.position))&&!ADMIN_EMAILS.has(normalizeLoginId(row.loginId))&&(access.scopes||[access]).some(scope=>employeeAccounts.belongs(row,scope)));
 // One checker per access and moment: the actor, organization tree and workspace views are built
 // at most once, however many employees it is asked about (scopedView asks about every employee).
 const editChecker=access=>{
  let actor,actorLoaded=false,rows=null;const workspaces=new Map(),model=require('../public/organization-model');
  const me=()=>{if(!actorLoaded){actor=store.get().employees.find(person=>person.id===access.employeeId);actorLoaded=true;}return actor;};
  const workspace=scope=>{const key=scope.station+' '+scope.account;if(!workspaces.has(key)){rows||=require('./employeeOrganization').organizationRows(store);const scoped=model.forWorkspace(rows,scope);workspaces.set(key,{scoped,byId:new Map(scoped.map(person=>[person.id,person]).reverse())});}return workspaces.get(key);};
  return row=>{
   if(access.readOnly||!legacyEditableBy(row,access))return false;
   if(!require('./employeeProfilePermission').allowed(me(),row))return false;
   if(!require('./personalAccess').configured(me()))return true;
   return (access.scopes||[access]).some(scope=>{const {scoped,byId}=workspace(scope);return model.canEdit(byId.get(row.id),{...access,...scope},scoped);});
  };
 };
 const editableBy=(row,access)=>editChecker(access)(row);
 const scopedView=(data,access)=>{if(access.pbbOnly){const safety=require('./stationPbbAccess'),actor=data.employees.find(row=>row.id===access.employeeId),visible=data.employees.filter(row=>safety.visible(actor,row)),ids=new Set(visible.map(row=>row.id));return {...data,accounts:data.accounts.filter(scope=>safety.sameStation(actor,scope)&&!employeeAccounts.isHeadquarter(scope)),accountChoices:access.scopes,access:{...access,editableEmployeeIds:[],profileEditableEmployeeIds:[],deletableEmployeeIds:[],pbbEditableEmployeeIds:visible.filter(row=>safety.editable(actor,row)&&!access.readOnly).map(row=>row.id)},employees:visible.map(row=>{const value=safety.project(actor,row);return {...value,reportsTo:ids.has(value.reportsTo)?value.reportsTo:'',membershipReporting:(value.membershipReporting||[]).map(link=>({...link,reportsTo:ids.has(link.reportsTo)?link.reportsTo:''}))};})};}if(access.accountDirectory)return {...data,accounts:data.accounts.filter(scope=>access.scopes.some(value=>employeeAccounts.same(value,scope))),accountChoices:access.scopes,access:{...access,editableEmployeeIds:data.employees.filter(editChecker(access)).map(row=>row.id)},employees:data.employees.filter(row=>!row.mergedInto&&access.visibleEmployeeIds.includes(row.id))};const hidden=new Set(store.db?store.db.prepare('SELECT source_employee_id FROM employee_profile_merges').all().map(row=>row.source_employee_id):[]);data={...data,employees:data.employees.filter(row=>!hidden.has(row.id))};return access.mode==='admin'?{...data,access}:{...data,access:{...access,editableEmployeeIds:data.employees.filter(editChecker(access)).map(row=>row.id)},accountChoices:access.canAssignAccounts?data.accounts||[]:[employeeAccounts.scope(access)],accounts:(data.accounts||[]).filter(row=>(access.scopes||[access]).some(scope=>employeeAccounts.belongs(row,scope))),employees:data.employees.filter(row=>(access.scopes||[access]).some(scope=>employeeAccounts.belongs(row,scope)))};};
 app.use('/employee-admin-api',async(req,res,next)=>{res.set('Cache-Control','private, no-store');try{req.employeeAdmin=await authenticate(req);if(require('./employeeAccountStatus').blocked(store.db,req.employeeAdmin))throw Error('Account disabled');req.employeeAccess=req.path==='/pbb'?pbbAccessFor(req.employeeAdmin):accessFor(req.employeeAdmin);if(!req.employeeAccess)return res.status(403).json({error:'Employee administrator access required'});if(req.employeeAccess.pbbOnly&&!require('./stationPbbAccess').employeeApi(req.employeeAdmin,store.get().employees.find(row=>row.id===req.employeeAccess.employeeId),req))return res.status(403).json({error:'Safety Advocates can edit only PBB settings in their station.'});if(!['GET','HEAD','OPTIONS'].includes(req.method)&&req.employeeAccess.readOnly&&req.path!=='/pbb')return res.status(403).json({error:'Admin Operate permission is required.'});next();}catch{res.status(401).json({error:'Sign in required'});}});
 app.get('/employee-admin-api',(req,res)=>res.json(scopedView(store.get(),req.employeeAccess)));
 const pbbView=req=>{
  const data=store.get(),access=req.employeeAccess,scope=req.query.station&&req.query.account?employeeAccounts.scope(req.query):null;
  const scoped=scopedView(data,access);if(access.pbbOnly)access.pbbEditableEmployeeIds=scoped.access.pbbEditableEmployeeIds;const visible=scoped.employees.filter(row=>!row.accountDisabled&&(!scope||employeeAccounts.belongs(row,scope)));
  const avatarQuery=store.db?.prepare("SELECT 1 FROM sqlite_master WHERE name='employee_avatars'").get()?store.db.prepare('SELECT data FROM employee_avatars WHERE employee_id=?'):null;
  const actor=profiles?.linked(req.employeeAdmin)||data.employees.find(person=>person.id===access.employeeId),preview=!!req.employeeAdmin.previewEmployeeId;
  // Report the employee's real capabilities separately; preview write authorization is unchanged.
  const capabilityUser=preview?{uid:req.employeeAdmin.uid,email:actor?.loginId||''}:req.employeeAdmin;
  return {revision:data.revision,canViewMsc:require('./stationPbbAccess').mscAllowed(actor),readOnlyPreview:preview,...(preview?{previewEmployeeName:actor?.name||'This employee'}:{}),employees:visible.map(row=>({id:row.id,avatar:avatarQuery?.get(row.id)?.data||'',name:row.name,position:row.position,station:row.station,account:row.account,canEdit:pbbIds.allows(req.employeeAdmin,actor,row,scope),...(preview?{canEditWhenSignedIn:pbbIds.allows(capabilityUser,actor,row,scope)}:{}),...Object.fromEntries(require('./stationPbbAccess').certificateFields(actor).map(key=>[key,row[key]||'']))}))};
 };
 app.get('/employee-admin-api/pbb',(req,res)=>res.json(pbbView(req)));
 app.post('/employee-admin-api/pbb',(req,res)=>{try{
  const view=pbbView(req),input=req.body;
  if(req.employeeAccess.pbbOnly&&(!input||Array.isArray(input)||Object.keys(input).some(key=>!['id','revision',...require('./stationPbbAccess').fields].includes(key))))throw Object.assign(Error('Only PBB certificate fields can be changed.'),{status:403});
  
  if(!view.employees.some(row=>row.id===input.id&&row.canEdit))throw Object.assign(Error('You cannot edit this employee’s PBB settings.'),{status:403});
  const data=store.get(),row=data.employees.find(row=>row.id===input.id);
  const actor=store.get().employees.find(person=>person.id===req.employeeAccess.employeeId),safety=require('./stationPbbAccess');if(!safety.mscAllowed(actor)&&['pbbMscId','pbbMscExpiry'].some(key=>Object.hasOwn(input,key)&&input[key]!==row[key]))throw Object.assign(Error('MSC PBB settings are restricted to LAX.'),{status:403});
  // TBIT fields are always sent; MSC fields are optional (hidden outside LAX) and keep their saved value when omitted.
  for(const key of safety.certificateFields(actor)){const optional=key.startsWith('pbbMsc');if(optional&&!Object.hasOwn(input,key))continue;if(typeof input[key]!=='string')throw Error(optional?'Enter a valid MSC PBB ID and valid-through date.':'Enter the PBB ID and valid-through date.');row[key]=input[key];}
  store.save(data,req.employeeAdmin);onChange();res.json(pbbView(req));
 }catch(error){res.status(error.status||400).json({error:error.message});}});
 app.get('/employee-admin-api/access',(req,res)=>res.json({canAccess:true,canView:true,canOperate:req.employeeAccess.mode==='admin'||req.employeeAccess.canOperate===true}));
 if(store.db)require('./employeeOrganization').registerOrganization(app,{store,accessFor,scopedView,onChange,firebaseDirectory,deleteLoginCredentials,authenticate,profiles});
 if(store.db)require('./employeePending').registerEmployeePending(app,{store:{...store,get:()=>{const data=store.get();return {...data,employees:data.employees.filter(row=>!row.accountDisabled)};}},onChange,directory:firebaseDirectory,welcome:accountWelcome});
 for(const [path,remove] of [['/accounts',false],['/accounts/delete',true]])app.post('/employee-admin-api'+path,(req,res)=>{try{if(req.employeeAccess.mode!=='admin')return res.status(403).json({error:'Only an employee administrator can add or delete accounts.'});const saved=store.changeAccount(req.body,req.employeeAdmin,remove);res.json({...saved,access:req.employeeAccess});onChange();}catch(e){res.status(e.status||400).json({error:e.message});}});
 const employeeTarget=(req,body)=>{if(req.employeeAccess.mode!=='admin'&&!req.employeeAccess.canAddEmployee)throw Object.assign(Error('Business Managers can only manage existing employees in their Main Account.'),{status:403});if(!body||typeof body.station!=='string'||typeof body.account!=='string'||!body.station.trim()||!body.account.trim())throw Error('Choose an account.');const scope=employeeAccounts.scope(body);if(!store.get().accounts.some(a=>employeeAccounts.same(a,scope)))throw Error('Account not found.');if(req.employeeAccess.mode!=='admin'&&!(req.employeeAccess.operationScopes||req.employeeAccess.scopes||[req.employeeAccess]).some(a=>employeeAccounts.same(a,scope)))throw Object.assign(Error('Choose one of your own accounts.'),{status:403});return scope;};
 app.post('/employee-admin-api/employee-check',(req,res)=>{try{employeeTarget(req,req.body);res.status(410).json({error:'Employee ID lookup has been retired. Select an employee from the directory.'});}catch(error){res.status(error.status||400).json({error:error.message});}});
 app.post('/employee-admin-api/add-employee',(req,res)=>{try{const scope=employeeTarget(req,req.body),data=store.get();if(data.revision!==req.body.revision)throw Object.assign(Error('Employee list changed. Reload the employee list.'),{status:409});const existing=req.body.existingId?data.employees.find(row=>row.id===req.body.existingId&&!row.mergedInto):null;let id;
  if(existing){if(employeePositions.normalize(existing.position)!=='Agent')throw Object.assign(Error('Ask an administrator to manage this employee record.'),{status:403});if(!employeeAccounts.belongs(existing,scope)){if((existing.additionalAccounts||[]).length>=2)throw Object.assign(Error('This employee already has three accounts. Ask an administrator to update them.'),{status:409});existing.additionalAccounts=[...(existing.additionalAccounts||[]),scope];}id=existing.id;
  }else{if(req.body.existingId)throw Object.assign(Error('Employee record changed. Reload the employee list.'),{status:409});const name=String(req.body.name||'').trim();if(!name)throw Error('Enter the full employee name.');id=require('node:crypto').randomUUID();data.employees.push({id,name,phone:String(req.body.phone||''),position:'Agent',...scope,additionalAccounts:[],attach:false,detach:false,spotter:false});}
  const saved=store.save(data,req.employeeAdmin);res.json({...scopedView(saved,req.employeeAccess),employeeAddedId:id});onChange();
 }catch(e){res.status(e.status||400).json({error:e.message});}});
 app.post('/employee-admin-api',(req,res)=>{try{
  if(req.employeeAccess.mode==='admin'){const body=req.body;const saved=store.save(body,req.employeeAdmin);res.json({...saved,access:req.employeeAccess});onChange();return;}
  const current=store.get();if(req.body.revision!==current.revision){const e=new Error('Employee list changed. Reload before saving.');e.status=409;throw e;}
  if(!Array.isArray(req.body.employees))throw new Error('Invalid employee list');
  const updates=new Map(req.body.employees.map(row=>[String(row.id||''),row]));
  for(const [id] of updates){const target=current.employees.find(row=>row.id===id);if(!target||!editableBy(target,req.employeeAccess)&&(req.employeeAccess.canEditEmployeeInfo||employeeAccounts.isHeadquarter(target)||!req.employeeAccess.pbbPositions.includes(employeePositions.normalize(target.position))||!(req.employeeAccess.scopes||[req.employeeAccess]).some(scope=>employeeAccounts.belongs(target,scope)))){const e=new Error('You can only edit PBB information for permitted titles in your own station and account.');e.status=403;throw e;}}
  const editableLoginIds=new Set();
  const employees=current.employees.map(row=>{const update=updates.get(row.id);if(!update)return row;if(require('./pbbIdAccess').changed(row,update)&&!pbbIds.allows(req.employeeAdmin,current.employees.find(person=>person.id===req.employeeAccess.employeeId),row))throw Object.assign(Error('PBB ID permission is required in this account.'),{status:403});
   if(editableBy(row,req.employeeAccess)){
    const deny=message=>{throw Object.assign(Error(message),{status:403});};
    if(!editableBy(row,req.employeeAccess))deny('You can only edit lower-level employees in your own accounts.');
    if(row.id===req.employeeAccess.employeeId&&(employeePositions.normalize(update.position??row.position)!==employeePositions.normalize(row.position)||normalizeLoginId(update.loginId??row.loginId)!==normalizeLoginId(row.loginId)))deny('Your own title and original sign-in must remain unchanged.');
    if(row.id!==req.employeeAccess.employeeId&&!req.employeeAccess.editablePositions.includes(employeePositions.normalize(update.position??row.position)))deny('Choose a permitted lower-level title.');
    if(ADMIN_EMAILS.has(normalizeLoginId(update.loginId??row.loginId)))deny('An administrator sign-in cannot be assigned to this employee.');
    if(!req.employeeAccess.canAssignAccounts&&(!employeeAccounts.same(row,{...row,...update})||JSON.stringify(update.additionalAccounts??row.additionalAccounts??[])!==JSON.stringify(row.additionalAccounts||[])))deny('Only an administrator can change your account assignments.');
    const destination=employeeAccounts.scope({...row,...update});if(!employeeAccounts.isHeadquarter(destination)&&!current.accounts.some(a=>employeeAccounts.same(a,destination)))deny('Choose an existing main account.');
    editableLoginIds.add(row.id);return {...row,...update,id:row.id};
   }
   return {...row,pbbId:update.pbbId,pbbExpiry:update.pbbExpiry,pbbMscId:update.pbbMscId,pbbMscExpiry:update.pbbMscExpiry};
  });
  const saved=store.save({revision:current.revision,employees},req.employeeAdmin,{editableLoginIds});res.json(scopedView(saved,accessFor(req.employeeAdmin)));onChange();
 }catch(e){res.status(e.status||400).json({error:e.message});}});
}
module.exports={ADMIN_EMAILS,LOGIN_ID_ADMIN_EMAILS,createEmployeeStore,registerEmployees,hasPbbLicense};
