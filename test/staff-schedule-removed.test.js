import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs';
import {rejectStaffSchedule} from '../server/unavailable-modules.js';

test('removed staff schedule rejects pages, assets and every API operation before static serving', async t => {
 const app=express();app.use(rejectStaffSchedule);
 app.use('/has',express.static('migration-runtime/has/public',{extensions:['html']}));
 app.use(express.static('migration-runtime/has/public',{extensions:['html']}));
 app.use((req,res)=>res.json({available:true}));
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port;
 for(const route of ['/schedule','/schedule.html','/has/schedule','/has/schedule.html','/schedule.js','/has/schedule-grid-layout.css','/staff-schedule-api','/staff-schedule-api/requests','/staff-schedule-api/requests/settings','/staff-schedule-api/stream','/staff-schedule-api/months','/has/staff-schedule-api/requests']) {
  for(const method of ['GET','POST','DELETE']) {
   const response=await fetch(base+route,{method});assert.equal(response.status,404,method+' '+route);assert.match((await response.json()).error,/not available/);assert.equal(response.headers.get('cache-control'),'no-store');
  }
 }
 for(const route of ['/has-form','/uniform-api','/new-access-api','/has-report-api','/attendance-api/requests'])assert.equal((await fetch(base+route)).status,200,route);
});

test('HAS Station starts no staff schedule service and exposes no roster entry or polling',()=>{
 const read=file=>fs.readFileSync(file,'utf8'),pub='migration-runtime/has/public/';
 const server=read('server/station.js');assert.doesNotMatch(server,/registerStaffSchedule/);assert(server.indexOf('app.use(rejectStaffSchedule)')<server.indexOf("express.static(publicRoot"));
 for(const file of ['home.html','workspace-shell.js','home-mobile.js'])assert.doesNotMatch(read(pub+file),/(?:<a\b[^>]*href=["']\/schedule|\['\/schedule'|id:'schedule',label:'Schedule')/);
 const inbox=read(pub+'request-inbox.js');assert.doesNotMatch(inbox,/staff-schedule-api|schedule-requests-updated/);assert.match(inbox,/new-access/);assert.match(inbox,/uniform/);
 for(const file of fs.readdirSync(pub).filter(name=>/^schedule.*\.(?:html|js|css)$/.test(name)))assert.equal(file,'schedule-summary.js');
 const catalog=read('migration-runtime/has/server/notificationCenter.js');assert.doesNotMatch(catalog,/key:'schedule_(?:approval|announcement)'/);
});
