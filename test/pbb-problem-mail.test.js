import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
const require=createRequire(import.meta.url);
const {createProblemMailer,mime}=require('../migration-runtime/has/server/hasPbbProblemMail.js');
test('NO reports route to the matching Business Manager and dynamically CC the Safety Advocate without duplicate retries',async()=>{
 const before=process.env.HAS_PBB_PROBLEM_EMAIL;process.env.HAS_PBB_PROBLEM_EMAIL='enabled';
 const db=new Database(':memory:'),messages=[];
 const rows=[{position:'Business Manager',station:'LAX',account:'MU',companyEmail:'manager@example.com'},{position:'Business Manager',station:'LAX',account:'CI',companyEmail:'other@example.com'}];
 const mail=createProblemMailer({db,employees:{get:()=>({employees:rows})},sendEmail:async message=>{messages.push(message);return 'sent-'+messages.length;}});
 const record={id:'record',station:'LAX',account:'MU',type:'arrival',evidence:{spotter:{chocks:{reportId:'first',reason:'Missing chocks',photo:'data:image/jpeg;base64,YQ==',name:'Employee'}}}};
 try{
 mail.enqueue(record,'spotter','chocks');await mail.tick();assert.equal(messages.length,1);assert.equal(messages[0].to,'manager@example.com');assert.deepEqual(messages[0].cc,[]);
 rows.push({position:'Safety Advocate',station:'HQ',account:'HQ',companyEmail:'safety@example.com'});
 record.evidence.spotter.chocks.reportId='second';mail.enqueue(record,'spotter','chocks');await mail.tick();await mail.tick();assert.equal(messages.length,2);assert.deepEqual(messages[1].cc,['safety@example.com']);assert.match(mime(messages[1],'key','me'),/From: HAS Jet Bridge <hasstationadmin@gmail.com>/);assert.match(mime(messages[1],'key','me'),/Cc: safety@example.com/);
 }finally{mail.close();db.close();if(before===undefined)delete process.env.HAS_PBB_PROBLEM_EMAIL;else process.env.HAS_PBB_PROBLEM_EMAIL=before;}
});
