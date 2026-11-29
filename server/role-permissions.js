import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const scopePolicy=require('../migration-runtime/has/server/roleAccountAccess.js');

export function createRolePermissions({ db, policy, positions, isAdmin, accounts=()=>[] }) {
  db.exec("CREATE TABLE IF NOT EXISTS station_role_permissions(id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL,data TEXT NOT NULL);INSERT OR IGNORE INTO station_role_permissions VALUES(1,0,'{}');CREATE TABLE IF NOT EXISTS station_role_account_access(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL);INSERT OR IGNORE INTO station_role_account_access VALUES(1,'{}')");
  let saved=db.prepare('SELECT revision,data FROM station_role_permissions WHERE id=1').get(),overrides=JSON.parse(saved.data);
  let accountAccess=JSON.parse(db.prepare('SELECT data FROM station_role_account_access WHERE id=1').get().data);
  policy.configureRoles(overrides);scopePolicy.configure(accountAccess,accounts);
  const catalog=policy.catalog.filter(item=>!/^(briefing|schedule|readSign)\./.test(item.key)),keys=new Set(catalog.map(item=>item.key));
  const choices=()=>[...new Map(accounts().map(row=>{const scope={station:String(row.station).trim().toUpperCase(),account:String(row.account).trim().toUpperCase()};return [JSON.stringify(scope),scope];})).values()].sort((a,b)=>a.station.localeCompare(b.station)||a.account.localeCompare(b.account));
  const snapshot=()=>({revision:saved.revision,overrides,accountAccess});
  const view=()=>({...snapshot(),catalog,accounts:choices(),roles:positions.selectablePositions.map(role=>({role,canViewForm:policy.defaultAllowed({position:role},'schedule.edit')||policy.defaultAllowed({position:role},'request.newAccess')||positions.normalize(role)==='Lead',permissions:Object.fromEntries(catalog.map(item=>[item.key,require('../migration-runtime/has/server/personalAccess').roleDefault({position:role},item.key)])),accountAccess:accountAccess[positions.permissionRole(role)]||{mode:'assigned',accounts:[]}}))});
  const invalid=message=>Object.assign(Error(message),{status:400});
  const save=db.transaction(body=>{
    if(body.revision!==saved.revision)throw Object.assign(Error('Role permissions changed. Reload before saving.'),{status:409});
    if(!positions.selectablePositions.includes(body.role)||!body.permissions||Array.isArray(body.permissions)||typeof body.permissions!=='object'||Object.entries(body.permissions).some(([key,value])=>!keys.has(key)||typeof value!=='boolean'))throw invalid('Choose a valid role and permissions.');
    const role=positions.permissionRole(body.role),next={...overrides,[role]:{...overrides[role],...body.permissions}};let nextAccess=accountAccess;
    if(body.accountAccess!==undefined){
      const access=body.accountAccess;if(!access||!['assigned','selected','all'].includes(access.mode)||!Array.isArray(access.accounts)||access.accounts.length>2000)throw invalid('Choose a valid Station / Account access setting.');
      const known=choices(),selected=[];
      if(access.mode==='selected')for(const row of access.accounts){if(!row||typeof row.station!=='string'||typeof row.account!=='string')throw invalid('Choose existing Station / Account pairs.');const scope={station:row.station.trim().toUpperCase(),account:row.account.trim().toUpperCase()};if(!known.some(item=>item.station===scope.station&&item.account===scope.account))throw invalid('Choose existing Station / Account pairs.');if(!selected.some(item=>item.station===scope.station&&item.account===scope.account))selected.push(scope);}
      nextAccess={...accountAccess,[role]:{mode:access.mode,accounts:selected}};
    }
    const changed=db.prepare('UPDATE station_role_permissions SET revision=revision+1,data=? WHERE id=1 AND revision=?').run(JSON.stringify(next),body.revision);
    if(!changed.changes)throw Object.assign(Error('Role permissions changed. Reload before saving.'),{status:409});
    db.prepare('UPDATE station_role_account_access SET data=? WHERE id=1').run(JSON.stringify(nextAccess));
    saved={revision:saved.revision+1};overrides=next;accountAccess=nextAccess;policy.configureRoles(next);scopePolicy.configure(nextAccess,accounts);return view();
  });
  return {snapshot,save,view,register(app,authenticate){
    app.use('/role-permissions-api',async(req,res,next)=>{res.set('Cache-Control','private, no-store');try{const user=await authenticate(req);if(!isAdmin(user))return res.status(403).json({error:'Administrator access is required to configure roles.'});next();}catch{res.status(401).json({error:'Sign in required.'});}});
    app.get('/role-permissions-api',(_req,res)=>res.json(view()));
    app.post('/role-permissions-api',(req,res)=>{try{if(require('../migration-runtime/has/server/personalAccess').roleConfigured(req.body.role))return res.status(409).json({error:'This role uses Role defaults. Open Employee permissions → Role defaults to update it.'});res.json(save(req.body));}catch(error){res.status(error.status||500).json({error:error.status?error.message:'Unable to save role permissions.'});}});
  }};
}
