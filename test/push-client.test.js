import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
function fixture({ios=false,standalone=true}={}){
 const {document}=parseHTML('<html><head></head><body><div class="login-menu"><button id="enable-notifications"></button></div></body></html>');
 const storage=new Map(),calls=[],subscription={endpoint:'https://web.push.apple.com/fixture',toJSON:()=>({endpoint:'https://web.push.apple.com/fixture',keys:{}}),unsubscribe:async()=>{calls.push('unsubscribe');return true;}};
 const registration={update:async()=>{},pushManager:{getSubscription:async()=>subscription,subscribe:async()=>subscription}};
 const auth={currentUser:{uid:'employee',getIdToken:async()=> 'signed-in'},onAuthStateChanged:fn=>fn(auth.currentUser)};
 const Notification={permission:'default',requestPermission:async()=>{calls.push('permission');Notification.permission='granted';return 'granted';}};
 const window={firebase:{apps:[{}]},MU_API_BASE:'https://has-station.com',isSecureContext:true,Notification,PushManager:class{},addEventListener(){}};
 const firebase={auth:()=>auth};
 vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/push-notifications.js','utf8'),{document,window,firebase,navigator:{userAgent:ios?'iPhone':'Android',serviceWorker:{register:async path=>{calls.push(path);return registration;},ready:Promise.resolve(registration),getRegistration:async()=>registration}},Notification,matchMedia:()=>({matches:standalone}),localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},crypto:{randomUUID:()=> '11111111-1111-4111-8111-111111111111'},Uint8Array,atob:()=> 'key',fetch:async(url,options)=>{calls.push({url,body:options.body&&JSON.parse(options.body)});return {ok:true,json:async()=>url.endsWith('/config')?{configured:true,transport:'web-push',vapidKey:'a2V5'}:{registered:false,ok:true}};}});
 return {document,window,calls,button:document.querySelector('button'),storage};
}
test('phone switch requests permission on click, saves subscription and disconnects on disable',async()=>{
 const f=fixture();await f.button.onclick();assert.equal(f.calls[0],'permission');assert(f.calls.includes('/has-notifications-sw.js'));assert.equal(f.button.getAttribute('aria-checked'),'true');assert(f.calls.some(c=>c.body?.subscription));await f.button.onclick();assert.equal(f.button.getAttribute('aria-checked'),'false');assert(f.calls.includes('unsubscribe'));assert(f.calls.some(c=>c.body?.enabled===false));
});
test('iPhone browser explains Home Screen setup without requesting permission or registering a device',async()=>{
 const f=fixture({ios:true,standalone:false});await f.button.onclick();assert.match(f.document.querySelector('[role="status"]').textContent,/Add to Home Screen/);assert.equal(f.calls.length,0);
});
