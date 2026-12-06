import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);

export function createVerificationMailer({firebase,origin='https://has-station.com',getClient=()=>require('../migration-runtime/has/server/hasPbbGmail.js').getClient()}){
  return async (email,{reminder=false}={})=>{
    const user=await firebase.getUserByEmail(email);
    if(user.disabled)throw Error('Account unavailable');
    if(user.emailVerified)return;
    const codes=require('../migration-runtime/has/server/accountSetupCode.js');
    if(codes.usesSetupCode(user.email)){
      // Hallmark mailboxes cannot open emailed links on phones: send a fresh setup code instead.
      const {text,html}=codes.codeEmail({email:user.email,name:user.displayName,accountCreated:user.metadata?.creationTime,title:reminder?'Finish setting up your account':'Verify your HAS-Station email',category:'HAS-STATION / ACCOUNT SETUP',intro:reminder?'You have not finished setting up your HAS-Station account yet.':'Use the setup code below to verify your email and set your password.',lead:reminder?'Reminder: you have not finished setting up your HAS-Station account yet.':'Here is your setup code to verify your HAS-Station email.'});
      const {gmail,userId,sender}=getClient(),boundary='has_setup_'+Date.now().toString(36)+Math.random().toString(36).slice(2);
      const raw=['From: HAS-Station <'+sender+'>','To: '+user.email,'Subject: '+(reminder?'Reminder: complete your HAS-Station account setup':'Verify your HAS-Station email'),'MIME-Version: 1.0','Content-Type: multipart/alternative; boundary="'+boundary+'"','','--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(text).toString('base64'),'--'+boundary,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(html).toString('base64'),'--'+boundary+'--'].join('\r\n');
      const result=await gmail.users.messages.send({userId,requestBody:{raw:Buffer.from(raw).toString('base64url')}},{timeout:30000,retry:false});
      if(!result.data?.id)throw Error('No mail delivery acknowledgement');
      return;
    }
    const passwordSetupLink=await firebase.generatePasswordResetLink(user.email,{url:origin+'/has-login.html'});
    const nativeLink=await firebase.generateEmailVerificationLink(user.email,{url:origin+'/verify-email.html'});
    const link=require('../migration-runtime/has/server/accountSetupLink').accountSetupLink(nativeLink,passwordSetupLink,origin);
    const {gmail,userId,sender}=getClient();
    const text=reminder?`Reminder: you have not finished setting up your HAS-Station account yet.\n\nUse this link to verify your email and set your password:\n${link}\n\nThen sign in at ${origin}/has-login.html and create your passkey when prompted.\n\nIf this link expires, open Can't Login? on the sign-in page and choose Resend verification email: ${origin}/cant-login\n\nIf you did not expect this email, ignore it.`:`Verify your HAS-Station email address:\n${link}\n\nAfter verification, select Complete verification to set your password, then sign in at ${origin}/has-login.html using your password and passkey. First time? Follow the prompts to create your passkey.\n\nIf you did not request this email, ignore it.`;
    const raw=['From: HAS-Station <'+sender+'>','To: '+user.email,'Subject: '+(reminder?'Reminder: complete your HAS-Station account setup':'Verify your HAS-Station email'),'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(text).toString('base64')].join('\r\n');
    const result=await gmail.users.messages.send({userId,requestBody:{raw:Buffer.from(raw).toString('base64url')}},{timeout:30000,retry:false});
    if(!result.data?.id)throw Error('No mail delivery acknowledgement');
  };
}

export function registerVerificationResend(app,{send,rateLimit,origin='https://has-station.com',now=Date.now}){
  const attempts=new Map();
  app.post('/login-support-api/verification',rateLimit({windowMs:15*60000,limit:20,standardHeaders:true,legacyHeaders:false}),async(req,res)=>{
    res.set('Cache-Control','no-store');
    if(req.get('Origin')!==origin||req.get('Sec-Fetch-Site')==='cross-site')return res.status(403).json({error:'Please use the HAS-Station login help page.'});
    const email=String(req.body?.email||'').trim().toLowerCase();
    if(email.length>254||!/^[^\s<>@\r\n]+@[^\s<>@\r\n]+\.[^\s<>@\r\n]+$/.test(email))return res.status(400).json({error:'Enter a valid email address.'});
    for(const [key,state]of attempts)if(!state.pending&&state.until<=now())attempts.delete(key);
    const previous=attempts.get(email);
    if(previous?.pending)return res.status(429).json({error:'Your email request is being processed. Please wait a moment.'});
    if(previous?.until>now())return res.json({sent:true});
    if(attempts.size>=10000)return res.status(429).json({error:'Please try again later.'});
    attempts.set(email,{pending:true,until:now()+60000});
    try{await send(email);attempts.set(email,{pending:false,until:now()+60000});res.json({sent:true});}
    catch(error){
      if(error.code==='auth/user-not-found'){attempts.set(email,{pending:false,until:now()+60000});return res.json({sent:true});}
      attempts.delete(email);res.status(503).json({error:'Unable to send verification email. Please retry, or request account recovery below.'});
    }
  });
}
