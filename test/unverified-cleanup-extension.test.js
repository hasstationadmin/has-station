import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
import {createUnverifiedCleanup} from '../server/unverified-cleanup.js';
const require=createRequire(import.meta.url),codes=require('../migration-runtime/has/server/accountSetupCode.js');
const DAY=86400000;

test('an extension restarts the 14-day removal window for warnings, removal and setup codes',async t=>{
 const db=new Database(':memory:'),now=Date.parse('2026-12-04T18:00:00Z'),created=new Date(now-13*DAY).toISOString();
 db.exec("CREATE TABLE employee_account_creation(uid TEXT,status TEXT);INSERT INTO employee_account_creation VALUES('old','complete'),('kept','complete')");
 const users={old:{uid:'old',email:'old@hallmark-aviation.com'},kept:{uid:'kept',email:'kept@hallmark-aviation.com'}};
 for(const u of Object.values(users))Object.assign(u,{emailVerified:false,disabled:false,providerData:[{providerId:'password'}],metadata:{creationTime:created}});
 const warned=[];
 const cleanup=createUnverifiedCleanup({db,now:()=>now,hours:[0,24],intervalMs:3600000,log:{error(){}},
  firebase:{getUsers:async ids=>({users:ids.map(({uid})=>users[uid])})},
  sendWarning:async email=>{warned.push(email);},sendRemoved:async()=>{},removeLogin:async()=>{}});
 t.after(()=>cleanup.close());
 db.prepare('INSERT INTO account_cleanup_extensions(uid,email,start,reason,created_at) VALUES(?,?,?,?,?)').run('kept','kept@hallmark-aviation.com',now,'test',new Date(now).toISOString());
 await cleanup.run();
 assert.deepEqual(warned,['old@hallmark-aviation.com']);
 codes.use(db);
 codes.issue('kept@hallmark-aviation.com',{now,accountCreated:created});assert.equal(codes.expiresAt('kept@hallmark-aviation.com'),now+14*DAY);
 codes.issue('old@hallmark-aviation.com',{now,accountCreated:created});assert.equal(codes.expiresAt('old@hallmark-aviation.com'),now+2*DAY);
});
