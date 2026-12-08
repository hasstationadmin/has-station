const normalize=value=>String(value||'').trim().toLowerCase();
let active=null;
function createRestrictedQaAccess({employees}){
 const db=employees.db;
 db.exec(`CREATE TABLE IF NOT EXISTS account_login_exceptions(uid TEXT PRIMARY KEY,employee_id TEXT NOT NULL,email TEXT NOT NULL,password_only INTEGER NOT NULL DEFAULT 0,qa_only INTEGER NOT NULL DEFAULT 0,updated_by TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS account_login_exception_audit(id INTEGER PRIMARY KEY,uid TEXT NOT NULL,before_data TEXT,after_data TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL)`);
 const rows=()=>((employees.getAll||employees.get).call(employees).employees||[]);
 function setting(user){
  if(!user?.uid)return null;
  const saved=db.prepare('SELECT * FROM account_login_exceptions WHERE uid=?').get(user.uid);
  if(!saved||normalize(saved.email)!==normalize(user.email))return null;
  const linked=db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(user.uid);
  const row=rows().find(row=>row.id===saved.employee_id&&!row.mergedInto);
  return row&&linked?.employee_id===row.id&&!row.accountDisabled&&!row.accountStatusPending&&normalize(row.loginId)===normalize(saved.email)?saved:null;
 }
 const qaOnly=user=>setting(user)?.qa_only===1;
 const qaEmployee=row=>!!row&&!row.accountDisabled&&!row.accountStatusPending&&!!db.prepare('SELECT 1 FROM account_login_exceptions WHERE employee_id=? AND email=? AND qa_only=1').get(row.id,normalize(row.loginId));
 const passwordOnly=user=>user?.provider==='password'&&user.emailVerified===true&&setting(user)?.password_only===1;
 const save=db.transaction((body,actor)=>{
  const before=db.prepare('SELECT * FROM account_login_exceptions WHERE uid=?').get(body.uid)||null,at=new Date().toISOString();
  db.prepare('INSERT INTO account_login_exceptions VALUES(?,?,?,?,?,?,?) ON CONFLICT(uid) DO UPDATE SET employee_id=excluded.employee_id,email=excluded.email,password_only=excluded.password_only,qa_only=excluded.qa_only,updated_by=excluded.updated_by,updated_at=excluded.updated_at').run(body.uid,body.employeeId,normalize(body.email),body.passwordOnly?1:0,body.qaOnly?1:0,actor,at);
  if(!setting(body))throw Error('Account exception must match an active linked employee and login email.');
  const after=db.prepare('SELECT * FROM account_login_exceptions WHERE uid=?').get(body.uid);
  db.prepare('INSERT INTO account_login_exception_audit(uid,before_data,after_data,actor,at) VALUES(?,?,?,?,?)').run(body.uid,JSON.stringify(before),JSON.stringify(after),actor,at);
  return after;
 });
 const service={setting,qaOnly,qaEmployee,passwordOnly,save};active=service;return service;
}
function readAllowed(req){
 if(!['GET','HEAD'].includes(req.method))return false;
 const path=req.path.replace(/\/$/,'');
 if(['/profile-api','/profile-api/workspace','/account-mode-api','/has-pbb-api/dashboard/qa-access','/navigation-api/access'].includes(path))return true;
 if(/^\/has-pbb-api\/dashboard\/(?:qa|home)-flight-schedule(?:\/events)?$/.test(path))return true;
 return (path==='/has-pbb-api/dashboard'||/^\/has-pbb-api\/dashboard\/records\/[^/]+\/pdf$/.test(path))&&req.query.qa==='1';
}
module.exports={createRestrictedQaAccess,readAllowed,exceptions:()=>active,qaEmployee:row=>active?.qaEmployee(row)||false};
