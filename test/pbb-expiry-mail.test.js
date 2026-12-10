import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
const require=createRequire(import.meta.url);
const {createExpiryMailer,reminders,addMonths,createSender,message}=require('../migration-runtime/has/server/hasPbbExpiryMail');
const now=()=>new Date('2026-11-16T20:00:00Z');
const bm=(account,email)=>({id:'bm-'+account,position:'Business Manager',station:'LAX',account,companyEmail:email});
const person={id:'staff',name:'Test employee',position:'Agent',station:'LAX',account:'NH',pbbId:'PBB1',pbbExpiry:'2027-02-15'};
test('calendar three-month cutoff, Pacific date and month-end handling are exact',()=>{
 assert.equal(addMonths('2026-11-30',3),'2027-02-28');assert.equal(addMonths('2027-11-30',3),'2028-02-29');
 const manager=bm('NH','manager@example.com');
 for(const [expiry,count] of [['2027-02-15',1],['2027-02-16',0],['2026-11-16',1],['2026-11-15',0],['2027-02-30',0]])assert.equal(reminders([{...person,pbbExpiry:expiry},manager],now()).length,count,expiry);
 assert.equal(reminders([{...person,pbbExpiry:'2027-02-16'},manager],new Date('2026-11-17T07:00:00Z')).length,0);
});
test('both qualifications route only to active main-account Business Managers for employee memberships',()=>{
 const rows=[{...person,pbbMscId:'MSC1',pbbMscExpiry:'2027-01-01',additionalAccounts:[{station:'LAX',account:'CI'}]},bm('NH','nh@example.com'),bm('CI','ci@example.com'),bm('MU','mu@example.com'),{...bm('NH','disabled@example.com'),accountDisabled:true},{...bm('NH','pending@example.com'),accountStatusPending:true},bm('NH','not-an-email')];
 const planned=reminders(rows,now());assert.equal(planned.length,4);assert.deepEqual([...new Set(planned.map(r=>r.to))].sort(),['ci@example.com','nh@example.com']);
 assert.equal(reminders([{...person,mergedInto:'someone'},rows[1]],now()).length,0);
 assert.equal(reminders([{...person,accountDisabled:true},rows[1]],now()).length,0);
});
test('sent reminders survive service restart, while renewed expiry dates are eligible again',async()=>{
 const db=new Database(':memory:'),rows=[{...person},bm('NH','nh@example.com')],messages=[];
 const options={db,employees:{get:()=>({employees:rows})},now,startDelayMs:1e8,sendEmail:async item=>{messages.push(item);return 'ack-'+messages.length}};
 let mail=createExpiryMailer(options);
 try{
  await mail.tick();await mail.tick();assert.equal(messages.length,1);assert.match(messages[0].text,/Test employee/);assert.match(messages[0].text,/2027-02-15/);
  mail.close();mail=createExpiryMailer(options);await mail.tick();assert.equal(messages.length,1);
  rows[0].pbbExpiry='2027-02-14';await mail.tick();assert.equal(messages.length,2);
 }finally{mail.close();db.close();}
});
test('failures retry after an hour and renewed certificates cancel unsent reminders',async()=>{
 const db=new Database(':memory:'),rows=[{...person},bm('NH','nh@example.com')];let time=now(),attempts=0;
 const mail=createExpiryMailer({db,employees:{get:()=>({employees:rows})},now:()=>time,startDelayMs:1e8,sendEmail:async()=>{if(++attempts===1)throw Error('Network');return 'ack'}});
 try{
  await mail.tick();await mail.tick();assert.equal(attempts,1);
  time=new Date(time.getTime()+3600000);rows[0].pbbExpiry='2028-01-01';await mail.tick();assert.equal(attempts,1);
  rows[0].pbbExpiry=person.pbbExpiry;await mail.tick();assert.equal(attempts,2);
  assert.equal(db.prepare('SELECT sent_at FROM has_pbb_expiry_mail').get().sent_at,time.toISOString());
 }finally{mail.close();db.close();}
});
test('Gmail sent-mail reconciliation prevents duplicate delivery after a lost acknowledgement',async()=>{
 const item=reminders([person,bm('NH','nh@example.com')],now())[0],email=message(item);let sends=0;
 // A sent reminder is recognised by the notification id it carries, not by its subject alone.
 const sender=headers=>createSender(()=>({userId:'me',gmail:{users:{getProfile:async()=>({data:{emailAddress:'admin@has-station.com'}}),messages:{
  list:async()=>({data:{messages:[{id:'already-delivered'}]}}),
  get:async()=>({data:{payload:{headers}}}),
  send:async()=>{sends++;return {data:{id:'new'}}},
 }}}}));
 assert.equal(await sender([{name:'Subject',value:email.subject},{name:'To',value:email.to},{name:'Message-ID',value:'<has-pbb-expiry-'+item.id+'@has-station.com>'},{name:'X-HAS-Notification-ID',value:item.id}])(email,item.id),'already-delivered');assert.equal(sends,0);
 assert.equal(await sender([{name:'Subject',value:email.subject},{name:'To',value:email.to}])(email,item.id),'new');assert.equal(sends,1);
});
