const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
export function createEmailVerificationFlow({firebase,apiKey,authDomain,origin='https://has-station.com',request=fetch}){
 const expired='This link has expired or was already used to set a password. Open Can’t Login? to request a fresh password link, or sign in if you already set your password.';
 const code=value=>{if(typeof value!=='string'||!value||value.length>2048)fail('Invalid verification link. Open the link from your email again.');return value;};
 async function action(endpoint,body){
  const response=await request('https://identitytoolkit.googleapis.com/v1/accounts:'+endpoint+'?key='+encodeURIComponent(apiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  const data=await response.json();if(!response.ok)fail(expired);return data;
 }
 return async body=>{
  const passwordCode=code(body.passwordCode),checked=await action('resetPassword',{oobCode:passwordCode});
  if(checked.requestType!=='PASSWORD_RESET'||!checked.email)fail(expired);
  let user=await firebase.getUserByEmail(checked.email);
  if(user.disabled)fail('This account needs administrator assistance.',409);
  if(!user.emailVerified&&body.complete===true){
   try{
    const verificationCode=code(body.verificationCode),verification=await action('resetPassword',{oobCode:verificationCode});
    if(verification.requestType!=='VERIFY_EMAIL'||verification.email.toLowerCase()!==checked.email.toLowerCase())fail('The email verification and password links belong to different accounts. Open the latest Welcome Email.');
    await action('update',{oobCode:verificationCode});
   }catch(error){if(!(await firebase.getUserByEmail(checked.email)).emailVerified)throw error;}
   user=await firebase.getUserByEmail(checked.email);
  }
  if(!user.emailVerified)return {verified:false};
  const url=new URL('https://'+authDomain+'/__/auth/action');
  url.search=new URLSearchParams({apiKey,mode:'resetPassword',oobCode:passwordCode,continueUrl:origin+'/has-login.html',lang:'en'}).toString();
  return {verified:true,passwordSetupUrl:url.href};
 };
}
export function registerEmailVerificationFlow(app,{resolve,rateLimit,origin='https://has-station.com'}){
 app.post('/login-support-api/complete-verification',rateLimit({windowMs:15*60000,limit:30,standardHeaders:true,legacyHeaders:false}),async(req,res)=>{
  res.set('Cache-Control','no-store');
  if(req.get('Origin')!==origin||req.get('Sec-Fetch-Site')==='cross-site')return res.status(403).json({error:'Please open the link on HAS-Station.'});
  try{res.json(await resolve(req.body||{}));}catch(error){res.status(error.status||503).json({error:error.status?error.message:'Unable to check verification right now. Please retry.'});}
 });
}
