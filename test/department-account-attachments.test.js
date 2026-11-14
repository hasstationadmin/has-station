import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import Database from 'better-sqlite3';import express from 'express';import {Readable} from 'node:stream';
const require=createRequire(import.meta.url),recharge=require('../migration-runtime/has/server/hasRecharge'),{createAttachments,submissionAccount}=require('../migration-runtime/has/server/muReportAttachments');
test('RH and private per-account attachments publish together without crossing department or account boundaries',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'department-files-')),previous=process.env.HAS_REPORT_ATTACHMENTS_DIR;process.env.HAS_REPORT_ATTACHMENTS_DIR=root;
 const db=new Database(':memory:');db.exec('CREATE TABLE has_reports(scope TEXT,kind TEXT,month TEXT,data TEXT,PRIMARY KEY(scope,kind,month))');const accounts=['CBS','OPS','MU','EK'].map(account=>({station:'LAX',account})),key=scope=>JSON.stringify([scope.station,scope.account]),read=(scope,kind,month)=>JSON.parse(db.prepare('SELECT data FROM has_reports WHERE scope=? AND kind=? AND month=?').get(key(scope),kind,month)?.data||'{"revision":0,"values":{}}');
 const app=express();app.use(express.json());app.use((req,res,next)=>{req.reportUser={email:'test@example.com',scope:{station:'LAX',account:req.get('x-account')||'CBS'}};next();});
 recharge.register(app,{context:user=>({scope:user.scope,employee:{reportAdmin:true,name:'Tester'}}),database:()=>db,read,key,handler:fn=>async(req,res)=>{try{await fn(req,res);}catch(error){res.status(error.status||500).json({error:error.message});}},template:require('../migration-runtime/has/server/hasReports').template,live:{publish(){}},accounts:()=>accounts});
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 const call=(suffix,target,options={},source='CBS')=>fetch(`http://127.0.0.1:${server.address().port}/has-report-api/rechargeable/2026-11${suffix}${target?'?targetAccount='+target:''}`,{...options,headers:{'x-account':source,...options.headers}});
 const post=(suffix,target,body,source)=>call(suffix,target,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)},source);
 const upload=(target,content,source='CBS')=>call('/attachments/1',target,{method:'PUT',headers:{'Content-Type':'application/octet-stream','X-Attachment-Name':encodeURIComponent(source+' '+target+'.txt')},body:Buffer.from(content)},source);
 try{
  const mu=createAttachments({db,account:'MU'});await mu.upload('2026-11',1,'existing.txt',Readable.from(['keep']));
  assert.equal((await upload('MU','CBS-MU')).status,200);assert.equal(mu.list('2026-11').files.length,1,'private upload is not yet visible in Finance');
  assert.equal((await(await call('/attachments','EK')).json()).files.length,0);assert.equal((await(await call('/attachments','MU',{},'OPS')).json()).files.length,0);
  assert.equal((await upload('UNKNOWN','bad')).status,403);assert.equal((await upload('MU','bad','EK')).status,403);assert.equal((await call('/attachments/6','MU')).status,400);
  const entry={day:2,lines:[{row:23,name:'Agent',role:'Agent',category:'ST',hours:2}]};assert.equal((await post('','MU',{revision:0,entry})).status,200);
  let dashboard=await(await call('/accounts')).json(),row=dashboard.accounts.find(row=>row.account==='MU');assert.equal(row.attachments,1);assert.equal(row.total,2);
  assert.equal((await post('/submit','MU',{revision:row.revision,attachmentToken:row.attachmentToken})).status,200);
  assert.equal(await fs.readFile(mu.get('2026-11',8).path,'utf8'),'CBS-MU');assert.equal(await fs.readFile(mu.get('2026-11',1).path,'utf8'),'keep');assert(mu.get('2026-11',6).name.includes('CBS'));
  assert.equal((await upload('MU','OPS-MU','OPS')).status,200);assert.equal((await post('/submit','MU',{revision:0},'OPS')).status,200);assert.equal(await fs.readFile(mu.get('2026-11',13).path,'utf8'),'OPS-MU');assert.equal(await fs.readFile(mu.get('2026-11',8).path,'utf8'),'CBS-MU');
  const previousId=mu.get('2026-11',6).id;assert.equal((await upload('MU','CBS-MU-updated')).status,200);assert.equal((await post('/submit','MU',{revision:row.revision,attachmentToken:row.attachmentToken})).status,409);assert.equal(mu.get('2026-11',6).id,previousId);
  assert.equal((await(await call('/accounts')).json()).accounts.find(row=>row.account==='MU').submission.status,'changed');
  assert.equal((await call('/attachments/1','MU',{method:'DELETE'})).status,200);assert.equal((await post('/submit','MU',{revision:1})).status,200);assert.throws(()=>mu.get('2026-11',8),/unavailable/);assert.equal(await fs.readFile(mu.get('2026-11',13).path,'utf8'),'OPS-MU');
  assert.equal((await upload('EK','CBS-EK-only')).status,200);assert.equal((await post('/submit','EK',{revision:0})).status,200);const ek=createAttachments({db,account:submissionAccount({station:'LAX',account:'EK'})});assert.equal(await fs.readFile(ek.get('2026-11',8).path,'utf8'),'CBS-EK-only');assert.equal(ek.list('2026-11').files.length,1);
  const before=mu.list('2026-11').files.map(file=>file.id),dir=path.dirname(mu.get('2026-11',6).path),names=await fs.readdir(dir);
  await assert.rejects(mu.replaceManaged('2026-11',[6,8],[{slot:6,name:'failed.txt',content:Buffer.from('bad')}],{commit(){throw Error('rollback');}}),/rollback/);
  assert.deepEqual(mu.list('2026-11').files.map(file=>file.id),before);assert.deepEqual((await fs.readdir(dir)).sort(),names.sort());
 }finally{await new Promise(resolve=>server.close(resolve));db.close();if(previous===undefined)delete process.env.HAS_REPORT_ATTACHMENTS_DIR;else process.env.HAS_REPORT_ATTACHMENTS_DIR=previous;await fs.rm(root,{recursive:true,force:true});}
});
