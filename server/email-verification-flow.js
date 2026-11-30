const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
export function createEmailVerificationFlow({firebase,apiKey,authDomain,origin='https://has-station.com',request=fetch}){
 const expired='This link has expired or was already used to set a password. Open Can’t Login? to request a fresh password link, or sign in if you already set your password.';
 const verificationExpired='This verification link has expired. Open Can’t Login? and choose Resend verification email.';
 const code=value=>{if(typeof value!=='string'||!value||value.length>2048)fail('Invalid verification link. Open the link from your email again.');return value;};
 async function action(endpoint,body){
  const response=await request('https://identitytoolkit.googleapis.com/v1/accounts:'+endpoint+'?key='+encodeURIComponent(apiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  const data=await response.json();if(!response.ok)fail(expired);return data;
 }
 // Checking a code (resetPassword without newPassword) does not consume it.
 const inspect=async(oobCode,type)=>{try{const data=await action('resetPassword',{oobCode});return data.requestType===type&&data.email?data:null;}catch(error){if(error.status===400)return null;throw error;}};
 const setupUrl=passwordCode=>{const url=new URL('https://'+authDomain+'/__/auth/action');url.search=new URLSearchParams({apiKey,mode:'resetPassword',oobCode:passwordCode,continueUrl:origin+'/has-login.html',lang:'en'}).toString();return url.href;};
 return async body=>{
  const passwordCode=code(body.passwordCode),verificationCode=code(body.verificationCode);
  // The password link expires much sooner than the verification link, and most people open the
  // Welcome Email hours later. Either valid link identifies the account; neither depends on the other.
  const [password,verification]=await Promise.all([inspect(passwordCode,'PASSWORD_RESET'),inspect(verificationCode,'VERIFY_EMAIL')]);
  if(!password&&!verification)fail(expired);
  if(password&&verification&&password.email.toLowerCase()!==verification.email.toLowerCase())fail('The email verification and password links belong to different accounts. Open the latest Welcome Email.');
  const email=(verification||password).email;
  let user=await firebase.getUserByEmail(email);
  if(user.disabled)fail('This account needs administrator assistance.',409);
  if(!user.emailVerified){
   if(!verification)fail(verificationExpired);
   if(body.complete!==true)return {verified:false};
   try{await action('update',{oobCode:verificationCode});}
   catch(error){if(!(await firebase.getUserByEmail(email)).emailVerified)throw error;}
   user=await firebase.getUserByEmail(email);
   if(!user.emailVerified)return {verified:false};
  }
  // Someone who already signed in has a password (e.g. used Forgot password first): go to sign-in.
  if(user.metadata?.lastSignInTime)return {verified:true,signIn:true};
  if(password)return {verified:true,passwordSetupUrl:setupUrl(passwordCode)};
  // The emailed password link expired. A valid verification link proves the same mailbox access,
  // so issue a fresh password setup link for this never-signed-in account.
  if(!verification)fail(expired);
  const fresh=new URL(await firebase.generatePasswordResetLink(user.email,{url:origin+'/has-login.html'})).searchParams.get('oobCode');
  if(!fresh)fail('Unable to prepare password setup. Please retry, or use Can’t Login?',503);
  return {verified:true,passwordSetupUrl:setupUrl(fresh)};
 };
}
export function registerEmailVerificationFlow(app,{resolve,rateLimit,origin='https://has-station.com'}){
 app.post('/login-support-api/complete-verification',rateLimit({windowMs:15*60000,limit:30,standardHeaders:true,legacyHeaders:false}),async(req,res)=>{
  res.set('Cache-Control','no-store');
  if(req.get('Origin')!==origin||req.get('Sec-Fetch-Site')==='cross-site')return res.status(403).json({error:'Please open the link on HAS-Station.'});
  try{res.json(await resolve(req.body||{}));}catch(error){res.status(error.status||503).json({error:error.status?error.message:'Unable to check verification right now. Please retry.'});}
 });
}
