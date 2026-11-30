import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);

// Backup sign-in code. The code is in the subject so it shows in mail notifications; there is no link
// to click, so mail-security isolation browsers are not involved.
export function createEmailCodeMailer({getClient=()=>require('../migration-runtime/has/server/hasPbbGmail.js').getClient(),origin='https://has-station.com'}={}){
 return async(email,code)=>{
  if(!/^\d{6}$/.test(String(code)))throw Error('Invalid code');
  const {gmail,userId,sender}=getClient();
  const text=`Your HAS-Station sign-in code is: ${code}\n\nEnter this code on the sign-in page. It expires in 10 minutes and can be used once.\n\nIf you did not try to sign in, do not share this code. Change your password from ${origin}/cant-login and tell your administrator.\n\nTip: a passkey (Face ID, fingerprint or device PIN) is faster and more secure. Create one on your phone or your own computer when you can.\n\nHAS-Station`;
  const raw=[`From: HAS-Station <${sender}>`,`To: ${email}`,`Subject: ${code} is your HAS-Station sign-in code`,'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(text).toString('base64')].join('\r\n');
  const result=await gmail.users.messages.send({userId,requestBody:{raw:Buffer.from(raw).toString('base64url')}},{timeout:30000,retry:false});
  if(!result.data?.id)throw Error('Mail delivery was not acknowledged');
  return result.data.id;
 };
}
