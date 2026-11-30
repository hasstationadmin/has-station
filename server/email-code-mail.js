import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const template=require('../migration-runtime/has/server/emailTemplate.js');

const INTRO='Enter this code on the HAS-Station sign-in page to finish signing in.';
const b64=value=>Buffer.from(value).toString('base64').match(/.{1,76}/g)?.join('\r\n')||'';

// Same branded layout as other HAS-STATION notifications. Deliberately no button or sign-in link:
// the person is already on the sign-in page, and mail-security isolation would rewrite any link.
export function renderEmailCode(code,origin='https://has-station.com'){
 const text=`Your HAS-Station sign-in code is: ${code}\n\nEnter this code on the sign-in page. It expires in 10 minutes and can be used once.\n\nIf you did not try to sign in, do not share this code. Change your password from ${origin}/cant-login and tell your administrator.\n\nTip: a passkey (Face ID, fingerprint or device PIN) is faster and more secure. Create one on your phone or your own computer when you can.\n\nHAS-Station`;
 const body='If you did not try to sign in, do not share this code. Change your password from '+origin+'/cant-login and tell your administrator.\n\nTip: a passkey (Face ID, fingerprint or device PIN) is faster and more secure. Create one on your phone or your own computer when you can.';
 let html=template.render({category:'HAS-STATION / SIGN-IN CODE',title:'Your HAS-Station sign-in code',intro:INTRO,text:body,url:'',footer:'This code was sent automatically by HAS-STATION because someone signed in with your email and password.'});
 const marker='<p style="color:#54749b;line-height:1.65">'+template.esc(INTRO)+'</p>';
 if(!html.includes(marker))throw Error('Email template layout changed.');
 const box='<table role="presentation" width="100%" cellspacing="0" style="margin:22px 0;border:1px solid #e0eaf7;border-radius:15px;background:#f5f8fc"><tr><td align="center" style="padding:20px 13px"><div style="color:#8a9db4;font-size:11px;font-weight:bold;letter-spacing:1px">SIGN-IN CODE</div><div style="margin-top:10px;color:#103660;font:bold 36px/1.2 \'Courier New\',Courier,monospace;letter-spacing:10px">'+template.esc(code)+'</div><div style="margin-top:8px;color:#8a9cb3;font-size:12px">Expires in 10 minutes · single use</div></td></tr></table>';
 html=html.replace(marker,marker+box);
 return {text,html};
}

export function createEmailCodeMailer({getClient=()=>require('../migration-runtime/has/server/hasPbbGmail.js').getClient(),origin='https://has-station.com'}={}){
 return async(email,code)=>{
  if(!/^\d{6}$/.test(String(code)))throw Error('Invalid code');
  const {gmail,userId,sender}=getClient();
  const {text,html}=renderEmailCode(String(code),origin),boundary='has_code_'+crypto.randomBytes(12).toString('hex');
  const raw=[`From: HAS-Station <${sender}>`,`To: ${email}`,`Subject: ${code} is your HAS-Station sign-in code`,'MIME-Version: 1.0',`Content-Type: multipart/alternative; boundary="${boundary}"`,'','--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',b64(text),'--'+boundary,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',b64(html),'--'+boundary+'--'].join('\r\n');
  const result=await gmail.users.messages.send({userId,requestBody:{raw:Buffer.from(raw).toString('base64url')}},{timeout:30000,retry:false});
  if(!result.data?.id)throw Error('Mail delivery was not acknowledged');
  return result.data.id;
 };
}
