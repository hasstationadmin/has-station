const crypto=require('node:crypto');
async function sendWelcome({directory,email,name}){
 const origin='https://has-station.com',settings={url:origin+'/has-login.html'};
 const verification=await directory.verificationLink(email,settings);
 const reset=await require('firebase-admin/auth').getAuth().generatePasswordResetLink(email,settings);
 const body=`Welcome to HAS-Station.\n\nLogin email: ${email}\n\n1. Verify your email using the Verify email button.\n2. Sign in with your existing password. If you need to set a password, use this link: ${reset}\n3. Open ${origin} to sign in.\n\nIf you have any login issues, please reply with a screenshot.`;
 const text=`Hi ${name||'there'},\n\n${body}\n\nVerify email: ${verification}`;
 const html=require('./emailTemplate').render({category:'HAS-STATION / WELCOME',title:'Welcome to HAS-Station',greeting:'Hi '+(name||'there')+',',intro:'Your account is ready. Please verify your email to sign in.',text:body,url:verification,button:'Verify email'}).replace('<br>Do not reply to this email.','');
 const {gmail,userId,sender}=require('./hasPbbGmail').getClient(),boundary='welcome_'+crypto.randomUUID();
 const raw=[`From: HAS-STATION <${sender}>`,`To: ${email}`,'Subject: Welcome to HAS-Station','MIME-Version: 1.0',`Content-Type: multipart/alternative; boundary="${boundary}"`,'','--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(text).toString('base64'),'--'+boundary,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(html).toString('base64'),'--'+boundary+'--'].join('\r\n');
 const result=await gmail.users.messages.send({userId,requestBody:{raw:Buffer.from(raw).toString('base64url')}},{timeout:30000,retry:false});if(!result.data.id)throw Error('No delivery acknowledgement');return result.data.id;
}
module.exports={sendWelcome};
