const positions=require('../public/employee-positions'),model=require('../public/organization-model'),personal=require('./personalAccess'),owners=require('./serverOwners');


const groups=require('../public/employee-account-groups'),organization=require('./employeeOrganization');


const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};


const profileFields=['name','nickname','companyEmail'],pbbFields=['pbbId','pbbExpiry','pbbMscId','pbbMscExpiry'];


function canViewEmployeeDirectory(user,me){if(!me||me.accountDisabled||me.accountStatusPending)return false;if(owners.isOwner(user))return true;if(require('./stationPbbAccess').enabled(me))return true;const role=positions.normalize(me.position),stationRoles=positions.groups[0].positions,index=stationRoles.indexOf(role);if(index<0||index>stationRoles.indexOf('Supervisor'))return false;const scopes=personal.scopes(me,'employee.access');return scopes===null?personal.roleDefault(me,'employee.access'):scopes.length>0;}


function registerEmployeeDirectory(app,{employees,profiles,authenticate,onChange=()=>{}}){


 const db=employees.db,people=()=>((employees.getAll||employees.get).call(employees).employees||[]).filter(row=>!row.mergedInto&&row.name);


 db.exec('CREATE TABLE IF NOT EXISTS employee_directory_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,employee_id TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL,changes TEXT NOT NULL)');


 const {choices}=require('./newAccessExistingAccounts').createExistingAccountAssignments({employees,profiles});


 const actor=user=>profiles?.linked(user)||(user.email?people().find(row=>String(row.loginId||'').toLowerCase()===String(user.email).toLowerCase()):null);


 const opsPbb=require('./pbbOpsAccess').createOpsPbbAccess({employees});


 const enabled=(user,me)=>canViewEmployeeDirectory(user,me)||!user.previewEmployeeId&&opsPbb.manager(me);


 const lower=(me,row)=>{if(!me||!row||positions.same(me.position,row.position))return false;const a=model.rank(me.position),b=model.rank(row.position);if(a>=0&&b>=0)return a<b;return model.descendants(me.id,require('./employeeOrganization').organizationRows(employees)).has(row.id);};


 const visible=(me,row,user)=>require('./stationPbbAccess').enabled(me)?require('./stationPbbAccess').visible(me,row):!user?.previewEmployeeId&&owners.isOwner(user)||row.id===me.id||lower(me,row)||opsPbb.canEditPbb(me,row);


 // A Safety Advocate assigns account slots only for employees whose Main account is in their own station.
 const stationAssign=(user,me,row)=>{const safety=require('./stationPbbAccess');return safety.enabled(me)&&!!row&&row.id!==me.id&&!row.stationOnly&&positions.normalize(row.position)!=='Safety Advocate'&&safety.sameStation(me,row)&&safety.editable(me,row,user);};


 const assignedStations=row=>{const saved=db.prepare("SELECT 1 FROM sqlite_master WHERE name='employee_workspace_access'").get()?db.prepare('SELECT data FROM employee_workspace_access WHERE employee_id=?').get(row.id):null;return [...new Set([...(saved?JSON.parse(saved.data).stations||[]:[]),row.station,...(row.additionalAccounts||[]).map(scope=>scope.station)])];};


 const editable=(user,me,row)=>!require('./stationPbbAccess').enabled(me)&&!user.previewEmployeeId&&(!opsPbb.manager(me)||groups.same(row,{station:'LAX',account:'OPS'}))&&row.id!==me.id&&lower(me,row)&&!owners.isOwner(row.loginId)&&!require('./employees').ADMIN_EMAILS.has(String(row.loginId||'').toLowerCase());


 const pbbIds=require('./pbbIdAccess').createPbbIdAccess({employees});
 const editablePbb=(user,me,row)=>pbbIds.allows(user,me,row);


 const avatar=id=>db.prepare("SELECT 1 FROM sqlite_master WHERE name='employee_avatars'").get()?db.prepare('SELECT data FROM employee_avatars WHERE employee_id=?').get(id)?.data||'':'';


 const summary=(row,user,me)=>{if(require('./stationPbbAccess').enabled(me))row=require('./stationPbbAccess').project(me,row);return ({id:row.id,name:row.name,nickname:row.nickname||'',position:positions.normalize(row.position),station:row.station,account:row.account,avatar:avatar(row.id),self:row.id===me.id,canEdit:editable(user,me,row),canEditPbb:editablePbb(user,me,row),canViewProfile:!user.previewEmployeeId&&owners.isOwner(user)&&!row.accountDisabled});};


 const details=(row,user,me)=>({...summary(row,user,me),companyEmail:row.companyEmail||'',additionalAccounts:(require('./stationPbbAccess').enabled(me)?require('./stationPbbAccess').project(me,row):row).additionalAccounts||[],...Object.fromEntries(require('./stationPbbAccess').certificateFields(me).map(key=>[key,row[key]||'']))});


 function assignmentInfo(row,user,me){
  if(require('./stationPbbAccess').enabled(me)){const allowed=stationAssign(user,me,row);return {stations:[groups.normalize(me.station)],available:allowed?employees.get().accounts.filter(scope=>require('./stationPbbAccess').sameStation(me,scope)&&!groups.isHeadquarter(scope)&&!(scope.station==='LAX'&&scope.account==='CBS')):[],canChangeMain:allowed,canChangeStations:false};}
  // Describe the employee’s normal assignment controls during a read-only preview.
  if(user.previewEmployeeId)user={...user,previewEmployeeId:undefined};


  const stations=db.prepare("SELECT 1 FROM sqlite_master WHERE name='employee_workspace_access'").get()


   ?db.prepare('SELECT data FROM employee_workspace_access WHERE employee_id=?').get(row.id):null;


  const assigned=[...new Set([...(stations?JSON.parse(stations.data).stations||[]:[]),row.station,...(row.additionalAccounts||[]).map(scope=>scope.station)])];


  const allowed=editable(user,me,row)&&!me.accountStatusPending&&!row.accountDisabled&&!row.accountStatusPending;


  const administrator=allowed&&require('./employees').ADMIN_EMAILS.has(String(user.email||'').trim().toLowerCase());


  const assignmentStations=allowed&&!administrator?new Set(choices(user,row).map(scope=>scope.station)):new Set();


  const available=allowed?employees.get().accounts.filter(scope=>!(scope.station==='HQ'&&scope.account==='HQ')&&!(scope.station==='LAX'&&scope.account==='CBS')&&(administrator||assigned.includes(scope.station)&&assignmentStations.has(scope.station))):[];


  return {stations:assigned,available,canChangeMain:administrator,canChangeStations:administrator};


 }


 function detailResponse(row,user,me){return {revision:employees.get().revision,employee:details(row,user,me),assignment:assignmentInfo(row,user,me)};}


 async function context(req){const user=req.loginUser||await authenticate(req),me=actor(user);if(!enabled(user,me))fail('Employee access is not granted.',403);return {user,me};}


 const handle=fn=>async(req,res)=>{res.set('Cache-Control','private, no-store');try{await fn(req,res);}catch(error){res.status(error.status||400).json({error:error.message});}};


 app.get('/employee-api/access',handle(async(req,res)=>{const user=req.loginUser||await authenticate(req);res.json({canAccess:enabled(user,actor(user))});}));


 app.get('/employee-api/people',handle(async(req,res)=>{const {user,me}=await context(req),query=String(req.query.q||'').trim().toLowerCase();if(query.length>254)fail('Search must be 254 characters or fewer.');res.json({people:people().filter(row=>visible(me,row,user)&&[row.name,row.nickname,row.loginId,row.email,row.companyEmail].some(value=>String(value||'').toLowerCase().includes(query))).sort((a,b)=>a.name.localeCompare(b.name)).map(row=>summary(row,user,me))});}));


 app.get('/employee-api/people/:id',handle(async(req,res)=>{const {user,me}=await context(req),row=people().find(row=>row.id===req.params.id);if(!row||!visible(me,row,user))fail('Employee not found.',404);res.json(detailResponse(row,user,me));}));


 app.post('/employee-api/people/:id',handle(async(req,res)=>{const {user}=await context(req);if(user.previewEmployeeId)fail('Employee view is read-only.',403);


  const result=db.transaction(()=>{const current=employees.get(),me=actor(user),row=current.employees.find(row=>row.id===req.params.id&&!row.mergedInto);if(!enabled(user,me)||!row||!(req.body.section==='pbb'?editablePbb(user,me,row):editable(user,me,row)))fail('Only lower-ranked employee profiles can be edited here.',403);if(req.body.revision!==current.revision)fail('Employee information changed. Reload before saving.',409);


   const changes=req.body.changes,fields=req.body.section==='pbb'?pbbFields:req.body.section==='profile'?profileFields:null;if(!fields||!changes||Array.isArray(changes)||Object.keys(changes).some(key=>!fields.includes(key)))fail('Invalid profile changes.');


   for(const value of Object.values(changes))if(typeof value!=='string')fail('Profile fields must be text.');if('name' in changes&&!changes.name.trim())fail('Enter the employee name.');


   if(!require('./stationPbbAccess').mscAllowed(me)&&Object.keys(changes).some(key=>['pbbMscId','pbbMscExpiry'].includes(key)))fail('MSC PBB settings are restricted to LAX.',403);
   const next={...row,...Object.fromEntries(Object.entries(changes).map(([key,value])=>[key,value.trim()]))};


   employees.save({revision:current.revision,employees:current.employees.map(person=>person.id===row.id?next:person)},user);


   db.prepare('INSERT INTO employee_directory_audit(employee_id,actor,at,changes) VALUES(?,?,?,?)').run(row.id,user.email||user.uid,new Date().toISOString(),JSON.stringify(Object.fromEntries(Object.keys(changes).filter(key=>row[key]!==next[key]).map(key=>[key,{before:row[key]||'',after:next[key]}]))));


   return detailResponse(employees.get().employees.find(person=>person.id===row.id),user,me);


  })();onChange();res.json(result);


 }));


 app.post('/employee-api/people/:id/accounts',handle(async(req,res)=>{
  if(req.loginUser?.previewEmployeeId)fail('Employee view is read-only.',403);


  const {user}=await context(req);


  const result=db.transaction(()=>{


   const current=employees.get(),me=actor(user),row=current.employees.find(person=>person.id===req.params.id&&!person.mergedInto);


   const local=require('./stationPbbAccess').enabled(me);


   if(!enabled(user,me)||!row||!(local?stationAssign(user,me,row):req.body.section==='pbb'?editablePbb(user,me,row):editable(user,me,row)))fail('Employee account assignment access is required.',403);


   const settings=assignmentInfo(row,user,me);


   if(!settings.available.length)fail('Employee account assignment access is required.',403);


   const {revision,accounts,stations}=req.body||{};


   if(revision!==current.revision)fail('Employee information changed. Reopen the profile before saving.',409);


   if(!Array.isArray(accounts)||accounts.length<1||accounts.length>3||accounts.some(scope=>!scope||typeof scope.station!=='string'||typeof scope.account!=='string'||!scope.station.trim()||!scope.account.trim()))fail('Choose a Main account and up to two additional accounts.');


   // A Safety Advocate sees only accounts in their station; accounts in other stations stay as they are.
   const foreign=local?(row.additionalAccounts||[]).filter(scope=>!require('./stationPbbAccess').sameStation(me,scope)).map(groups.scope):[];


   const old=[groups.scope(row),...(row.additionalAccounts||[])],nextAccounts=[...accounts.map(groups.scope),...foreign];


   if(nextAccounts.length>3)fail('This employee already has '+foreign.length+' account'+(foreign.length===1?'':'s')+' in another station. Choose at most '+(3-foreign.length)+' in your station.');


   if(local&&nextAccounts.slice(0,accounts.length).some(scope=>!settings.available.some(option=>groups.same(option,scope))))fail('Choose accounts in your station.',403);


   if(new Set(nextAccounts.map(groups.key)).size!==nextAccounts.length)fail('Choose a different account for each slot.');


   const mainChanged=!groups.same(old[0],nextAccounts[0]);


   if(mainChanged&&groups.same(nextAccounts[0],{station:'LAX',account:'OPS'}))fail('LAX / OPS can only be the 2nd or 3rd account.');


   if(mainChanged&&!settings.canChangeMain)fail('Only an administrator can change the Main account.',403);


   const added=nextAccounts.filter(scope=>!old.some(before=>groups.same(before,scope)));


   const removed=old.filter(scope=>!nextAccounts.some(after=>groups.same(after,scope)));


   const changed=[...added,...removed];if(mainChanged)changed.push(nextAccounts[0]);


   if((local||!settings.canChangeMain)&&changed.some(scope=>!settings.available.some(option=>groups.same(option,scope))))fail('An account is outside your assignment access.',403);


   if(added.some(scope=>!settings.available.some(option=>groups.same(option,scope))))fail('Choose an available account.',403);


   if(!local&&(!Array.isArray(stations)||stations.length>200||stations.some(station=>typeof station!=='string')))fail('Choose existing stations.');


   const baseStations=local?assignedStations(row):settings.stations,requestedStations=local?baseStations:[...new Set(stations.map(groups.normalize))];


   if(requestedStations.some(station=>!current.accounts.some(scope=>scope.station===station)))fail('Choose existing stations.');


   const stationsChanged=requestedStations.length!==baseStations.length||requestedStations.some(station=>!baseStations.includes(station));


   if(stationsChanged&&!settings.canChangeStations)fail('Only an administrator can assign stations.',403);


   if(nextAccounts.some(scope=>!requestedStations.includes(scope.station)))fail('Assign the station for each account first.');


   const next={...row,...nextAccounts[0],additionalAccounts:nextAccounts.slice(1)};


   if(mainChanged){


    const all=organization.organizationRows(employees),original=all.find(person=>person.id===row.id);


    const membershipReporting=[...(original.membershipReporting||[])];


    if(next.additionalAccounts.some(scope=>groups.same(scope,old[0]))){


     membershipReporting.push({...old[0],reportsTo:original.reportsTo||'',unassigned:original.unassigned});


    }


    organization.saveMainAccountMove({store:employees,current,original,next:{...next,workspaceStations:requestedStations,reportsTo:'',membershipReporting},access:{mode:'admin',employeeId:me.id},all,user});


   }else{


    employees.save({revision:current.revision,employees:current.employees.map(person=>person.id===row.id?next:person)},user);


    for(const scope of removed)db.prepare('DELETE FROM employee_membership_reporting WHERE employee_id=? AND station=? AND account=?').run(row.id,scope.station,scope.account);


   }


   if(settings.canChangeStations){


    const previous=db.prepare('SELECT revision,data FROM employee_workspace_access WHERE employee_id=?').get(row.id);


    const data={...(previous?JSON.parse(previous.data):{}),stations:requestedStations,accounts:nextAccounts};


    db.prepare('INSERT OR REPLACE INTO employee_workspace_access VALUES(?,?,?)').run(row.id,(previous?.revision||0)+1,JSON.stringify(data));


   }


   const updated=employees.get().employees.find(person=>person.id===row.id);


   personal.updateMembershipScopes(row,updated,added,removed,user);


   db.prepare('INSERT INTO employee_directory_audit(employee_id,actor,at,changes) VALUES(?,?,?,?)').run(row.id,user.email||user.uid,new Date().toISOString(),JSON.stringify({accounts:{before:old,after:nextAccounts},stations:{before:settings.stations,after:requestedStations}}));


   return detailResponse(updated,user,me);


  })();


  onChange();res.json(result);


 }));


 return {lower,visible};


}


module.exports={registerEmployeeDirectory,canViewEmployeeDirectory};


