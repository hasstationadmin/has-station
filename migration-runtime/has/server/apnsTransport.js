'use strict';
// Sends notifications to the HAS-Station iPhone app straight through Apple (APNs).
// Needs one file on the server: AuthKey_<Key ID>.p8, an Apple "APNs" key, in /etc/has-station.
// It is looked up when a message is sent, so adding or replacing it needs no restart.
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),http2=require('node:http2');
const PREFIX='apns:',TOPIC='com.has-station.app',TEAM_ID='5WY9HNTV8L';
const validToken=value=>typeof value==='string'&&/^[a-f0-9]{64,200}$/i.test(value);
function createApnsTransport({env=process.env,host='https://api.push.apple.com',now=Date.now,connect=http2.connect}={}){
 const folder=env.HAS_APNS_KEY_DIR||'/etc/has-station';let signed=null;
 const keyFile=()=>{try{return fs.readdirSync(folder).find(name=>/^AuthKey_[A-Z0-9]{10}\.p8$/.test(name))||null;}catch{return null;}};
 // Apple accepts one signed token for up to an hour and refuses a new one more than every 20 minutes.
 function authorization(){
  const file=keyFile();if(!file)throw Error('iPhone notifications are not configured.');
  if(signed?.file===file&&now()-signed.at<45*60000)return signed.value;
  const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url'),head=encode({alg:'ES256',kid:file.slice(8,18)})+'.'+encode({iss:TEAM_ID,iat:Math.floor(now()/1000)});
  const signature=crypto.sign('sha256',Buffer.from(head),{key:fs.readFileSync(path.join(folder,file)),dsaEncoding:'ieee-p1363'}).toString('base64url');
  signed={file,at:now(),value:'bearer '+head+'.'+signature};return signed.value;
 }
 const message=payload=>JSON.stringify({aps:{alert:{title:String(payload.title||'HAS-Station').slice(0,200),body:String(payload.body||'').slice(0,1000)},sound:'default'},url:payload.url||'/home',source:payload.source||'',requestId:payload.requestId||''});
 function send(token,payload){
  const device=token.slice(PREFIX.length);if(!validToken(device))return Promise.reject(Error('Invalid notification device.'));
  let bearer;try{bearer=authorization();}catch(error){return Promise.reject(error);}
  return new Promise((resolve,reject)=>{
   const client=connect(host);let done=false;
   const finish=(error)=>{if(done)return;done=true;clearTimeout(timer);client.close();error?reject(error):resolve();};
   const timer=setTimeout(()=>{finish(Error('Apple did not answer.'));client.destroy();},15000);
   client.on('error',finish);
   const request=client.request({':method':'POST',':path':'/3/device/'+device,authorization:bearer,'apns-topic':TOPIC,'apns-push-type':'alert','apns-priority':'10','apns-expiration':String(Math.floor(now()/1000)+86400)});
   let status=0,reply='';request.setEncoding('utf8');
   request.on('response',headers=>{status=headers[':status'];});request.on('data',part=>{reply+=part;});request.on('error',finish);
   request.on('end',()=>{
    if(status===200)return finish();
    let reason='';try{reason=JSON.parse(reply).reason||'';}catch{}
    // A phone that removed the app, or a token that is not ours, is turned off like an expired web subscription (410).
    finish(Object.assign(Error(reason||'Apple refused the notification.'),{statusCode:['Unregistered','BadDeviceToken','DeviceTokenNotForTopic'].includes(reason)?410:status}));
   });
   request.end(message(payload));
  });
 }
 return {configured:()=>Boolean(keyFile()),send};
}
module.exports={createApnsTransport,validToken,PREFIX};
