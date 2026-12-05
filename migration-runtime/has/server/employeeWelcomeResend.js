const crypto=require('node:crypto');
async function sendWelcome({directory,email,name,requested=false}){
 const guard=require('./welcomeDeliveryGuard.cjs').openWelcomeDeliveryGuard();
 try{
 const user=await directory.getByEmail(email);
 guard.claim(user,{requested});
 const origin='https://has-station.com',settings={url:origin+'/has-login.html'};
 const reset=require('./passwordSetupLink').passwordSetupLink(await require('firebase-admin/auth').getAuth().generatePasswordResetLink(email,settings),origin);
 const nativeVerification=await directory.verificationLink(email,{url:origin+'/verify-email.html'});
 const verification=require('./accountSetupLink').accountSetupLink(nativeVerification,reset,origin);
 const codes=require('./accountSetupCode'),coded=codes.usesSetupCode(email)&&codes.codeEmail({name,email,accountCreated:(await directory.getByEmail(email))?.createdAt,title:'Welcome to HAS-Station'});
 const body=`Welcome to HAS-Station.\n\nLogin email: ${email}\n\n1. Verify your email using the Verify email button. Complete verification to open password setup directly.\n2. Set your password using this link: ${reset}\n3. Open ${origin}/has-login.html and sign in with your new password.\n4. On your first sign-in, create a passkey using Face ID, fingerprint, Windows Hello, device PIN, or a security key on a device you control.\n5. Complete passkey verification to enter HAS-Station. If you already have a passkey, use it to continue. Resetting your password does not replace passkey verification.\n\nCan't Login ? ${origin}/cant-login`;
 const text=coded?coded.text:`Hi ${name||'there'},\n\n${body}\n\nVerify email: ${verification}`;
 const html=coded?coded.html:require('./emailTemplate').render({category:'HAS-STATION / WELCOME',title:'Welcome to HAS-Station',greeting:'Hi '+(name||'there')+',',intro:'Your account is ready. Please verify your email to sign in.',text:body,url:verification,button:'Verify email'}).replace(require('./emailTemplate').esc(reset),'<a href="'+require('./emailTemplate').esc(reset)+'">Set your password</a>').replace(require('./emailTemplate').esc("Can't Login ? "+origin+'/cant-login'),'<a href="'+origin+'/cant-login">Can&#39;t Login ?</a>').replace('<br>Do not reply to this email.','');
 const {gmail,userId,sender}=require('./hasPbbGmail').getClient(),boundary='welcome_'+crypto.randomUUID();
 const raw=[`From: HAS-STATION <${sender}>`,`To: ${email}`,'Subject: Welcome to HAS-Station','MIME-Version: 1.0',`Content-Type: multipart/alternative; boundary="${boundary}"`,'','--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(text).toString('base64'),'--'+boundary,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(html).toString('base64'),'--'+boundary+'--'].join('\r\n');
 const result=await gmail.users.messages.send({userId,requestBody:{raw:Buffer.from(raw).toString('base64url')}},{timeout:30000,retry:false});if(!result.data.id)throw Error('No delivery acknowledgement');guard.sent(user.uid,result.data.id);return result.data.id;
 }finally{guard.close();}
}
module.exports={sendWelcome};
