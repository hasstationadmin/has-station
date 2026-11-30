import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
export function createPasswordResetMailer({firebase,getClient=()=>require('../migration-runtime/has/server/hasPbbGmail.js').getClient(),origin='https://has-station.com'}){
 return async email=>{
  const user=await firebase.getUserByEmail(email);
  if(user.disabled)throw Error('Account unavailable');
  const link=require('../migration-runtime/has/server/passwordSetupLink').passwordSetupLink(await firebase.generatePasswordResetLink(user.email,{url:origin+'/has-login.html'}),origin);
  const {gmail,userId,sender}=getClient();
  const text=`A password reset was requested for your HAS-Station account.\n\nUse this link to choose a new password:\n${link}\n\nIf you did not request this, ignore this email. Your password has not changed.\n\nHAS-Station`;
  const raw=[`From: HAS-Station <${sender}>`,`To: ${user.email}`,'Subject: Reset your HAS-Station password','MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(text).toString('base64')].join('\r\n');
  const result=await gmail.users.messages.send({userId,requestBody:{raw:Buffer.from(raw).toString('base64url')}},{timeout:30000,retry:false});
  if(!result.data?.id)throw Error('Mail delivery was not acknowledged');
  return result.data.id;
 };
}
export function registerPasswordReset(app,{send,rateLimit,origin='https://has-station.com',now=Date.now}){
 const cooldown=new Map();
 // Per network address. Coworkers at a station share one public IP; each email still has its own 60s cooldown.
 app.post('/auth-api/password-reset',rateLimit({windowMs:15*60000,limit:30,standardHeaders:true,legacyHeaders:false}),async(req,res)=>{
  res.set('Cache-Control','no-store');
  if(req.get('Origin')&&req.get('Origin')!==origin)return res.status(403).json({error:'Cross-site request rejected.'});
  const email=String(req.body?.email||'').trim().toLowerCase();
  if(email.length>254||!/^[^\s<>@\r\n]+@[^\s<>@\r\n]+\.[^\s<>@\r\n]+$/.test(email))return res.status(400).json({error:'Enter a valid email address.'});
  for(const [key,state]of cooldown)if(!state.pending&&state.until<=now())cooldown.delete(key);
  let state=cooldown.get(email);
  if(!state){
   if(cooldown.size>=10000)return res.status(429).json({error:'Please try again later.'});
   state={until:0,pending:null};cooldown.set(email,state);
   state.pending=Promise.resolve().then(async()=>{
    try{await send(email);}
    catch(error){
     if(error.code!=='auth/user-not-found'){
      console.error('Password reset mail failed',{code:error.code||'MAIL_FAILED'});
      cooldown.delete(email);return false;
     }
    }
    state.until=now()+60000;state.pending=null;return true;
   });
  }
  if(state.pending&&!await state.pending)return res.status(503).json({error:'Unable to send the password change email right now. Please try again, or request administrator assistance.'});
  res.json({sent:true});
 });
}
