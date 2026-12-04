// has-station.com/setup: a Welcome Email setup code verifies the email and opens password setup.
export function registerSetupCode(app,{firebase,codes,rateLimit,origin='https://has-station.com'}){
 const wrong='The email or setup code is incorrect or has expired. Check your latest Welcome Email, or open Can’t Login? to request a new one.';
 app.post('/login-support-api/setup-code',rateLimit({windowMs:15*60000,limit:20,standardHeaders:true,legacyHeaders:false}),async(req,res)=>{
  res.set('Cache-Control','no-store');
  if(req.get('Origin')!==origin||req.get('Sec-Fetch-Site')==='cross-site')return res.status(403).json({error:'Please open has-station.com/setup.'});
  const email=String(req.body?.email||'').trim().toLowerCase(),code=String(req.body?.code||'');
  try{
   if(!email||email.length>320||code.length>40||!codes.check(email,code))return res.status(400).json({error:wrong});
   let user;try{user=await firebase.getUserByEmail(email);}catch{return res.status(400).json({error:wrong});}
   if(user.disabled)return res.status(409).json({error:'This account needs administrator assistance.'});
   // Someone who already signed in has a password: send them to sign-in (Can’t Login? resets it).
   if(user.metadata?.lastSignInTime)return res.json({signIn:true});
   if(!user.emailVerified)await firebase.updateUser(user.uid,{emailVerified:true});
   const fresh=new URL(await firebase.generatePasswordResetLink(user.email,{url:origin+'/has-login.html'})).searchParams.get('oobCode');
   if(!fresh)throw Error('No password setup code');
   res.json({passwordSetupUrl:origin+'/reset-password.html#'+new URLSearchParams({oobCode:fresh}).toString()});
  }catch{res.status(503).json({error:'Unable to continue right now. Please retry.'});}
 });
}
