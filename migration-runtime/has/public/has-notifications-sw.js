// No fetch interception or offline cache: this worker handles notifications only.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let payload;try{const data=event.data.json();payload=data.data||data;}catch{return;}
 if(!payload||!['approval_required','read_sign_required','schedule_notification','schedule_announcement','hr_reminder'].includes(payload.type))return;
 const path=['/has-form','/my-approvals','/profile','/home'].includes(payload.url)?payload.url:'/home';
 event.waitUntil(self.registration.showNotification(payload.title||'HAS Station',{
  body:payload.body||'',icon:'/assets/station-icons/has-station-fullbleed-v3-192.png',
  tag:[payload.type,payload.source,payload.requestId,payload.approvalStage].join(':'),
  data:{url:path}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const target=new URL(event.notification.data?.url||'/home',self.location.origin);
 if(target.origin!==self.location.origin)return;
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async windows=>{
  const existing=windows.find(client=>new URL(client.url).origin===self.location.origin);
  if(existing){await existing.navigate(target.href);return existing.focus();}
  return self.clients.openWindow(target.href);
 }));
});
