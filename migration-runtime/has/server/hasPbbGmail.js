const fs=require('node:fs');
const path=require('node:path');
const {google}=require('googleapis');
const sender='admin@has-station.com';

// Every HAS-Station job shares this one mailbox, and Gmail meters it per user in quota units per minute.
// All calls pass through one token bucket so bursts from different jobs are spread out instead of
// tripping "Quota exceeded", and a call Gmail rejects for rate/quota is retried after a backoff.
// Quota units: https://developers.google.com/gmail/api/reference/quota
const COSTS={'users.messages.send':100,'users.drafts.send':100,'users.messages.import':25,'users.messages.insert':25,'users.messages.batchModify':50,'users.messages.batchDelete':50,'users.threads.get':10,'users.threads.list':10,'users.threads.modify':10,'users.history.list':2,'users.getProfile':1,'users.labels.list':1,'users.labels.get':1};
const costOf=method=>COSTS[method]??5;
// Gmail also limits a mailbox to 250 units per second, so the default rate (100 units/s) plus the burst
// allowance (100 units) keeps any one second under that even when requests arrive together.
function createLimiter({unitsPerMinute=Number(process.env.HAS_GMAIL_UNITS_PER_MINUTE)||6000,burstSeconds=1,now=Date.now,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)).then(()=>{}),log=console.log,retries=4}={}){
 const rate=unitsPerMinute/60000,capacity=Math.max(100,Math.round(unitsPerMinute/60*burstSeconds));
 let tokens=capacity,last=now(),queue=Promise.resolve();
 let window=Math.floor(now()/60000),usage=new Map(),waitedMs=0,rejected=0;
 const refill=()=>{const at=now();tokens=Math.min(capacity,tokens+(at-last)*rate);last=at;};
 function report(){
  const current=Math.floor(now()/60000);if(current===window)return;
  const total=[...usage.values()].reduce((sum,value)=>sum+value,0);
  if(total>=unitsPerMinute/3||waitedMs>=5000||rejected)log('Gmail quota usage:',JSON.stringify({minute:new Date(window*60000).toISOString().slice(0,16),units:total,limit:unitsPerMinute,throttledMs:Math.round(waitedMs),quotaRetries:rejected,byJob:Object.fromEntries([...usage].sort((a,b)=>b[1]-a[1]).slice(0,8))}));
  window=current;usage=new Map();waitedMs=0;rejected=0;
 }
 // FIFO: a large request waits its turn rather than being starved by small ones.
 function acquire(cost,job){
  const need=Math.min(cost,capacity),turn=queue.then(async()=>{refill();while(tokens<need){const wait=Math.ceil((need-tokens)/rate);waitedMs+=wait;await sleep(wait);refill();}tokens-=need;});
  queue=turn.catch(()=>{});
  return turn.then(()=>{report();usage.set(job,(usage.get(job)||0)+cost);});
 }
 const quotaError=error=>{const status=Number(error?.code||error?.status||error?.response?.status),reasons=[...(error?.errors||[]),...(error?.response?.data?.error?.errors||[])].map(e=>e?.reason).join(' ');return status===429||status===403&&/rateLimitExceeded|userRateLimitExceeded|quotaExceeded|dailyLimitExceeded/i.test(reasons+' '+(error?.message||''))&&!/dailyLimitExceeded/i.test(reasons);};
 const retryAfter=error=>{const value=error?.response?.headers?.['retry-after'];const seconds=Number(value);return Number.isFinite(seconds)&&seconds>0?seconds*1000:Date.parse(value)-now()||0;};
 // Gmail does not carry out a request it rejects for rate or quota, so repeating it (sends included) cannot duplicate mail.
 async function run(method,job,call){
  for(let attempt=0;;attempt++){
   await acquire(costOf(method),job);
   try{return await call();}
   catch(error){
    if(!quotaError(error)||attempt>=retries)throw error;
    rejected++;refill();tokens=Math.min(tokens,0);
    const delay=Math.min(65000,Math.max(retryAfter(error),5000*2**attempt))+Math.floor(Math.random()*1000);
    waitedMs+=delay;await sleep(delay);
   }
  }
 }
 return {run,costOf,quotaError,stats:()=>({tokens,capacity,unitsPerMinute})};
}
const limiter=createLimiter();
// The module that made the call, for the usage log.
function jobName(){
 for(const line of String(new Error().stack).split('\n').slice(1)){
  const file=line.match(/\(?((?:file:\/\/)?\/[^():]+|[A-Za-z]:\\[^():]+):\d+:\d+\)?$/)?.[1];
  if(file&&!file.includes('node_modules')&&!file.endsWith('hasPbbGmail.js')&&!file.startsWith('node:'))return path.basename(file);
 }
 return 'unknown';
}
function throttled(target,prefix,limit=limiter){
 return new Proxy(target,{get(object,key){
  const value=Reflect.get(object,key);if(typeof key!=='string')return value;
  const method=prefix+'.'+key;
  if(typeof value==='function')return function(...args){
   if(typeof args.at(-1)==='function')return value.apply(object,args);
   const job=jobName();return limit.run(method,job,()=>value.apply(object,args));
  };
  return value&&typeof value==='object'&&!Array.isArray(value)&&/^[a-z]/.test(key)&&key!=='context'?throttled(value,method,limit):value;
 }});
}
function getClient(){
 const file=process.env.HAS_PBB_GMAIL_CONFIG||'/etc/has-station/pbb-gmail-oauth.json';
 if(!fs.existsSync(file))throw Error('PBB Gmail authorization is not configured.');
 const config=JSON.parse(fs.readFileSync(file,'utf8'));
 if(!config.clientId||!config.clientSecret||!config.refreshToken)throw Error('PBB Gmail authorization is incomplete.');
 const auth=new google.auth.OAuth2(config.clientId,config.clientSecret,config.redirectUri);
 auth.setCredentials({refresh_token:config.refreshToken});
 const gmail=google.gmail({version:'v1',auth});
 // googleapis defines `users` read-only and non-configurable, so callers get a separate client object
 // (they only use gmail.users).
 return {gmail:{users:throttled(gmail.users,'users'),context:gmail.context},userId:'me',sender};
}
module.exports={getClient,sender,createLimiter,throttled,jobName};
