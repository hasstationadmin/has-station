'use strict';
const fs=require('node:fs');
function validateSubscription(value){
 if(!value||typeof value!=='object'||typeof value.endpoint!=='string'||value.endpoint.length>2048)throw Error('Invalid push subscription.');
 const url=new URL(value.endpoint);
 // Browser-created endpoints only: never allow the notification API to reach arbitrary URLs.
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash||!(/^(?:fcm\.googleapis\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com)$/.test(url.hostname)))throw Error('Invalid push service.');
 const keys=value.keys;
 if(!keys||typeof keys.p256dh!=='string'||typeof keys.auth!=='string'||!/^[A-Za-z0-9_-]{87}=?$/.test(keys.p256dh)||!/^[A-Za-z0-9_-]{22}={0,2}$/.test(keys.auth))throw Error('Invalid push subscription keys.');
 const publicKey=Buffer.from(keys.p256dh,'base64url');
 if(publicKey.length!==65||publicKey[0]!==4||Buffer.from(keys.auth,'base64url').length!==16)throw Error('Invalid push subscription keys.');
 return {endpoint:url.href,expirationTime:null,keys:{p256dh:keys.p256dh,auth:keys.auth}};
}
function createWebPushTransport({env=process.env,sendNotification}={}){
 let keys=null;
 if(env.HAS_WEB_PUSH_KEY_PATH)keys=JSON.parse(fs.readFileSync(env.HAS_WEB_PUSH_KEY_PATH,'utf8'));
 const configured=()=>Boolean(keys?.publicKey&&keys?.privateKey);
 return {configured,publicKey:keys?.publicKey||'',async send(token,payload){
  if(!configured())throw Error('Web Push is not configured.');
  const subscription=validateSubscription(JSON.parse(token.slice('webpush:'.length)));
  const send=sendNotification||require('web-push').sendNotification;
  return send(subscription,JSON.stringify(payload),{vapidDetails:{subject:env.PUBLIC_ORIGIN||'https://has-station.com',publicKey:keys.publicKey,privateKey:keys.privateKey},TTL:86400,urgency:'high',timeout:15000});
 }};
}
module.exports={createWebPushTransport,validateSubscription};
