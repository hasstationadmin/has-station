const positions=require('../public/employee-positions');
const {isOwner}=require('./serverOwners');
const canManage=user=>require('./employees').ADMIN_EMAILS.has(String(user?.email||'').trim().toLowerCase());
function pagePermissions(db,page,directory){
 db.exec("CREATE TABLE IF NOT EXISTS page_view_permissions(page TEXT PRIMARY KEY,revision INTEGER NOT NULL,roles TEXT NOT NULL,members TEXT NOT NULL,accounts TEXT NOT NULL DEFAULT '[]')");
 if(!db.prepare('PRAGMA table_info(page_view_permissions)').all().some(c=>c.name==='accounts'))db.exec("ALTER TABLE page_view_permissions ADD COLUMN accounts TEXT NOT NULL DEFAULT '[]'");
 const read=()=>{const row=db.prepare('SELECT revision,roles FROM page_view_permissions WHERE page=?').get(page);return row?{restricted:row.roles!=='null',revision:row.revision,roles:JSON.parse(row.roles)||[],members:[],accounts:[]}:{restricted:false,revision:0,roles:[],members:[],accounts:[]};};
 return {
  restricted:()=>read().restricted,
  allows(user,employee,defaultAccess){if(isOwner(user))return defaultAccess;const personal=require('./personalAccess'),features={'has-report':['report.da','report.wwh','report.recharge','report.dashboard','report.expense','report.terrific','report.incident','report.investigation','report.cos','report.paf','report.discussion'],'has-form':['request.newAccess','request.review'],hr:['admin.access'],admin:['admin.access'],'has-pbb-dashboard':['pbb.dashboard'],qa:['qa.access','qa.flightSchedule'],'qa-flight-schedule':['qa.flightSchedule']}[page];if(features&&personal.configured(employee))return features.some(key=>personal.scopes(employee,key)?.length>0);const policy=read();if(!policy.restricted)return defaultAccess;return Boolean(employee&&!employee.accountDisabled&&policy.roles.includes(positions.normalize(employee.position)));},
  register(app,path,authenticatedUser){
   const handle=(req,res)=>{if(!canManage(authenticatedUser(req)))return res.status(403).json({error:'Administrator access required.'});try{
    if(req.method==='POST'){
     const body=req.body||{},current=read();
     if(typeof body.restricted!=='boolean'||!Array.isArray(body.roles)||body.roles.some(role=>!positions.selectablePositions.includes(role))||(body.members?.length||body.accounts?.length))return res.status(400).json({error:'Page access can be assigned only by role.'});
     if(body.revision!==current.revision)return res.status(409).json({error:'Permissions changed. Reopen the dialog.'});
     const change=db.prepare("INSERT INTO page_view_permissions VALUES(?,?,?,'[]','[]') ON CONFLICT(page) DO UPDATE SET revision=excluded.revision,roles=excluded.roles,members='[]',accounts='[]' WHERE page_view_permissions.revision=?").run(page,body.revision+1,JSON.stringify(body.restricted?[...new Set(body.roles)]:null),body.revision);
     if(!change.changes)return res.status(409).json({error:'Permissions changed. Reopen the dialog.'});
    }
    res.json({...read(),roleOptions:positions.selectablePositions,accountOptions:[],memberOptions:[]});
   }catch{res.status(500).json({error:'Page permissions are unavailable.'});}};
   app.get(path,handle);app.post(path,handle);
  }
 };
}
module.exports={pagePermissions};
