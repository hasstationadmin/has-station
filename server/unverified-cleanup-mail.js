import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const template=require('../migration-runtime/has/server/emailTemplate.js');

const b64=value=>Buffer.from(value).toString('base64').match(/.{1,76}/g)?.join('\r\n')||'';
const day=(date,timeZone='America/Los_Angeles')=>new Intl.DateTimeFormat('en-US',{timeZone,weekday:'long',month:'long',day:'numeric',year:'numeric'}).format(date);
const header=value=>String(value||'').replace(/[\r\n"<>]/g,' ').trim();

export function renderWarning({name='',link,removeOn,origin='https://has-station.com'}){
 const when=day(removeOn);
 const text=`Your HAS-Station account was created for you, but the email address has not been verified yet.\n\nIf it is not verified by ${when}, the login account will be removed automatically.\n\nUse the button below to verify your email and set your password. Then sign in at ${origin}/has-login.html and create your passkey when prompted.\n\nIf the link has expired, open Can't Login? on the sign-in page and choose Resend verification email: ${origin}/cant-login`;
 return {
  subject:'Action required: verify your HAS-Station account by '+when,
  text:(name?'Hi '+name+',\n\n':'')+text+'\n\nVerify email and set password:\n'+link+'\n\nHAS-Station',
  html:template.render({category:'HAS-STATION / ACCOUNT SETUP',title:'Verify your account to keep it',greeting:name?'Hi '+name+',':'',intro:'Your account will be removed on '+when+' if your email is not verified.',text,url:link,button:'Verify email & set password',footer:'This reminder was sent automatically by HAS-STATION because your account has not been verified.'})
 };
}

export function renderRemoved({name='',email,created,requester=null}){
 const text=`The HAS-Station login account for ${email} was created on ${day(created)} but the email address was never verified, so the login account has been removed.\n\nYour employee record has not been changed.\n\nIf you still need access, ask ${requester?.name||'your supervisor'} or your administrator to create the account again. You will receive a new Welcome Email; verify your email within 14 days.`;
 return {
  subject:'Your HAS-Station login account was removed (email not verified)',
  text:(name?'Hi '+name+',\n\n':'')+text+'\n\nHAS-Station',
  html:template.render({category:'HAS-STATION / ACCOUNT REMOVED',title:'Login account removed',greeting:name?'Hi '+name+',':'',intro:'The email address was not verified within 14 days.',text,url:'',footer:'This notice was sent automatically by HAS-STATION.'+(requester?' A copy was sent to '+requester.email+'.':'')})
 };
}

const getGmail=()=>require('../migration-runtime/has/server/hasPbbGmail.js').getClient();
async function deliver(getClient,{to,cc,subject,text,html}){
 const {gmail,userId,sender}=getClient(),boundary='has_cleanup_'+crypto.randomBytes(12).toString('hex');
 const raw=[`From: HAS-Station <${sender}>`,`To: ${header(to)}`,...(cc?[`Cc: ${header(cc)}`]:[]),`Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`,'MIME-Version: 1.0',`Content-Type: multipart/alternative; boundary="${boundary}"`,'','--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',b64(text),'--'+boundary,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',b64(html),'--'+boundary+'--'].join('\r\n');
 const result=await gmail.users.messages.send({userId,requestBody:{raw:Buffer.from(raw).toString('base64url')}},{timeout:30000,retry:false});
 if(!result.data?.id)throw Error('Mail delivery was not acknowledged');
 return result.data.id;
}

export function createCleanupMailers({firebase,origin='https://has-station.com',getClient=getGmail}){
 return {
  async sendWarning(email,{name,removeOn}){
   const user=await firebase.getUserByEmail(email);
   if(user.disabled||user.emailVerified)throw Error('Account no longer needs a warning');
   const codes=require('../migration-runtime/has/server/accountSetupCode.js');
   if(codes.usesSetupCode(user.email)){
    const when=day(removeOn),warning=renderWarning({name,link:'',removeOn,origin});
    const {text,html}=codes.codeEmail({email:user.email,name,accountCreated:user.metadata?.creationTime,title:'Verify your account to keep it',category:'HAS-STATION / ACCOUNT SETUP',intro:'Your account will be removed on '+when+' if it is not set up.',lead:'Your HAS-Station account was created for you, but it has not been set up yet. If it is not set up by '+when+', the login account will be removed automatically.',footer:'This reminder was sent automatically by HAS-STATION because your account has not been verified.'});
    return deliver(getClient,{to:user.email,subject:warning.subject,text,html});
   }
   const setup=await firebase.generatePasswordResetLink(user.email,{url:origin+'/has-login.html'});
   const verify=await firebase.generateEmailVerificationLink(user.email,{url:origin+'/verify-email.html'});
   const link=require('../migration-runtime/has/server/accountSetupLink').accountSetupLink(verify,setup,origin);
   return deliver(getClient,{to:user.email,...renderWarning({name,link,removeOn,origin})});
  },
  async sendRemoved(email,{name,created,requester}){
   return deliver(getClient,{to:email,cc:requester?.email,...renderRemoved({name,email,created,requester})});
  }
 };
}
