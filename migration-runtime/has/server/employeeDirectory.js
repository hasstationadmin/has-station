const positions=require('../public/employee-positions'),model=require('../public/organization-model'),personal=require('./personalAccess'),owners=require('./serverOwners');
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const profileFields=['name','nickname','companyEmail'],pbbFields=['pbbId','pbbExpiry','pbbMscId','pbbMscExpiry'];
function registerEmployeeDirectory(app,{employees,profiles,authenticate,onChange=()=>{}}){
 const db=employees.db,people=()=>((employees.getAll||employees.get).call(employees).employees||[]).filter(row=>!row.mergedInto&&row.name);
 db.exec('CREATE TABLE IF NOT EXISTS employee_directory_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,employee_id TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL,changes TEXT NOT NULL)');
 const actor=user=>profiles?.linked(user)||(user.email?people().find(row=>String(row.loginId||'').toLowerCase()===String(user.email).toLowerCase()):null);
 const enabled=(user,me)=>Boolean(me&&!me.accountDisabled&&(owners.isOwner(user)||personal.scopes(me,'employee.access')?.length));
 const lower=(me,row)=>{if(!me||!row||positions.same(me.position,row.position))return false;const a=model.rank(me.position),b=model.rank(row.position);if(a>=0&&b>=0)return a<b;return model.descendants(me.id,require('./employeeOrganization').organizationRows(employees)).has(row.id);};
 const visible=(me,row)=>row.id===me.id||lower(me,row);
 const editable=(user,me,row)=>!user.previewEmployeeId&&row.id!==me.id&&lower(me,row)&&!owners.isOwner(row.loginId)&&!require('./employees').ADMIN_EMAILS.has(String(row.loginId||'').toLowerCase());
 const avatar=id=>db.prepare("SELECT 1 FROM sqlite_master WHERE name='employee_avatars'").get()?db.prepare('SELECT data FROM employee_avatars WHERE employee_id=?').get(id)?.data||'':'';
 const summary=(row,user,me)=>({id:row.id,name:row.name,nickname:row.nickname||'',position:positions.normalize(row.position),station:row.station,account:row.account,avatar:avatar(row.id),self:row.id===me.id,canEdit:editable(user,me,row)});
 const details=(row,user,me)=>({...summary(row,user,me),companyEmail:row.companyEmail||'',additionalAccounts:row.additionalAccounts||[],...Object.fromEntries(pbbFields.map(key=>[key,row[key]||'']))});
 async function context(req){const user=req.loginUser||await authenticate(req),me=actor(user);if(!enabled(user,me))fail('Employee access is not granted.',403);return {user,me};}
 const handle=fn=>async(req,res)=>{res.set('Cache-Control','private, no-store');try{await fn(req,res);}catch(error){res.status(error.status||400).json({error:error.message});}};
 app.get('/employee-api/access',handle(async(req,res)=>{const user=req.loginUser||await authenticate(req);res.json({canAccess:enabled(user,actor(user))});}));
 app.get('/employee-api/people',handle(async(req,res)=>{const {user,me}=await context(req),query=String(req.query.q||'').trim().toLowerCase();if(query.length>100)fail('Search must be 100 characters or fewer.');res.json({people:people().filter(row=>visible(me,row)&&[row.name,row.nickname].some(value=>String(value||'').toLowerCase().includes(query))).sort((a,b)=>a.name.localeCompare(b.name)).map(row=>summary(row,user,me))});}));
 app.get('/employee-api/people/:id',handle(async(req,res)=>{const {user,me}=await context(req),row=people().find(row=>row.id===req.params.id);if(!row||!visible(me,row))fail('Employee not found.',404);res.json({revision:employees.get().revision,employee:details(row,user,me)});}));
 app.post('/employee-api/people/:id',handle(async(req,res)=>{const {user}=await context(req);if(user.previewEmployeeId)fail('Employee view is read-only.',403);
  const result=db.transaction(()=>{const current=employees.get(),me=actor(user),row=current.employees.find(row=>row.id===req.params.id&&!row.mergedInto);if(!enabled(user,me)||!row||!editable(user,me,row))fail('Only lower-ranked employee profiles can be edited here.',403);if(req.body.revision!==current.revision)fail('Employee information changed. Reload before saving.',409);
   const changes=req.body.changes,fields=req.body.section==='pbb'?pbbFields:req.body.section==='profile'?profileFields:null;if(!fields||!changes||Array.isArray(changes)||Object.keys(changes).some(key=>!fields.includes(key)))fail('Invalid profile changes.');
   for(const value of Object.values(changes))if(typeof value!=='string')fail('Profile fields must be text.');if('name' in changes&&!changes.name.trim())fail('Enter the employee name.');
   const next={...row,...Object.fromEntries(Object.entries(changes).map(([key,value])=>[key,value.trim()]))};
   employees.save({revision:current.revision,employees:current.employees.map(person=>person.id===row.id?next:person)},user);
   db.prepare('INSERT INTO employee_directory_audit(employee_id,actor,at,changes) VALUES(?,?,?,?)').run(row.id,user.email||user.uid,new Date().toISOString(),JSON.stringify(Object.fromEntries(Object.keys(changes).filter(key=>row[key]!==next[key]).map(key=>[key,{before:row[key]||'',after:next[key]}]))));
   return {revision:employees.get().revision,employee:details(employees.get().employees.find(person=>person.id===row.id),user,me)};
  })();onChange();res.json(result);
 }));
 return {lower,visible};
}
module.exports={registerEmployeeDirectory};
