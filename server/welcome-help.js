const normal=value=>String(value||'').trim().toLowerCase();
export function registerWelcomeHelp(app,{employees,passkeys,firebase,send,rateLimit,origin='https://has-station.com',now=Date.now}){
  const db=employees.db;
  db.exec('CREATE TABLE IF NOT EXISTS account_welcome_self_service(uid TEXT PRIMARY KEY,last_attempt INTEGER NOT NULL,status TEXT NOT NULL)');
  app.post('/login-support-api/welcome',rateLimit({windowMs:15*60000,limit:20,standardHeaders:true,legacyHeaders:false,message:{error:'Too many requests. Please wait 15 minutes before trying again.'}}),async(req,res)=>{
    res.set('Cache-Control','no-store');
    if(req.get('Origin')!==origin||req.get('Sec-Fetch-Site')==='cross-site')return res.status(403).json({error:'Please use the HAS-Station login help page.'});
    const email=normal(req.body?.email);
    if(email.length>254||!/^[^\s<>@\r\n]+@[^\s<>@\r\n]+\.[^\s<>@\r\n]+$/.test(email))return res.status(400).json({error:'Enter a valid email address.'});
    try{
      let remote;try{remote=await firebase.getUserByEmail(email);}catch(error){if(error.code==='auth/user-not-found')return res.status(404).json({error:'No account was found with this email. Check the address, or submit a manual request.',code:'ACCOUNT_NOT_FOUND'});throw error;}
      const used=passkeys.db.prepare('SELECT 1 FROM passkey_credentials WHERE uid=?').get(remote.uid)||passkeys.db.prepare("SELECT 1 FROM passkey_audit WHERE uid=? AND action IN ('passkey_registered','passkey_login','passkey_verified','totp_verified','recovery_code_used','recovery_completed') LIMIT 1").get(remote.uid);
      if(used)return res.status(409).json({code:'ACCOUNT_ALREADY_USED',error:'This account has already completed security setup. Choose Forgot password or submit a manual request.'});
      const allLinks=db.prepare('SELECT uid,employee_id FROM employee_accounts').all(),links=allLinks.filter(link=>link.uid===remote.uid),id=links[0]&&(employees.resolveId?.(links[0].employee_id)||links[0].employee_id),row=(employees.getAll?.()||employees.get()).employees.find(row=>row.id===id&&!row.mergedInto);
      if(remote.disabled||links.length!==1||!row||row.accountDisabled||row.accountStatusPending||normal(row.loginId)!==email||allLinks.some(link=>link.uid!==remote.uid&&(employees.resolveId?.(link.employee_id)||link.employee_id)===row.id))return res.status(409).json({code:'MANUAL_REVIEW_REQUIRED',error:'This account needs administrator assistance. Please submit a manual request.'});
      const previous=db.prepare('SELECT * FROM account_welcome_self_service WHERE uid=?').get(remote.uid);
      if(previous?.last_attempt>now()-60000){if(previous.status==='sent')return res.json({sent:true});return res.status(429).json({error:'Your request is being processed. Wait a minute before trying again.'});}
      db.prepare("INSERT INTO account_welcome_self_service VALUES(?,?,'sending') ON CONFLICT(uid) DO UPDATE SET last_attempt=excluded.last_attempt,status='sending'").run(remote.uid,now());
      try{
        // Recheck immediately before generating any account-specific email links.
        const latest=await firebase.getUser(remote.uid);
        if(latest.disabled||normal(latest.email)!==email||passkeys.db.prepare('SELECT 1 FROM passkey_credentials WHERE uid=?').get(remote.uid)||passkeys.db.prepare("SELECT 1 FROM passkey_audit WHERE uid=? AND action IN ('passkey_registered','passkey_login','passkey_verified','totp_verified','recovery_code_used','recovery_completed') LIMIT 1").get(remote.uid)){
          db.prepare("UPDATE account_welcome_self_service SET status='blocked' WHERE uid=?").run(remote.uid);
          return res.status(409).json({code:'ACCOUNT_ALREADY_USED',error:'This account has already completed security setup. Choose Forgot password or submit a manual request.'});
        }
        await send({email,name:row.name,uid:remote.uid});
        db.prepare("UPDATE account_welcome_self_service SET status='sent' WHERE uid=?").run(remote.uid);res.json({sent:true});
      }catch{
        db.prepare("UPDATE account_welcome_self_service SET status='failed',last_attempt=0 WHERE uid=?").run(remote.uid);
        res.status(503).json({error:'Unable to send the Welcome Email right now. Please try again, or submit a manual request.'});
      }
    }catch{res.status(503).json({error:'Unable to check your account right now. Please try again, or submit a manual request.'});}
  });
}
