import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {retiredModuleRoutes} from '../server/retired-modules.js';
test('retired Finance, Schedule and Attendance URLs return 404 before authentication and static fallbacks',async()=>{
 const app=express();app.use(retiredModuleRoutes);app.use((req,res)=>res.status(200).json({active:true}));
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));const base='http://127.0.0.1:'+server.address().port;
 try{
 const retired=['/finance','/finance.html','/finance/','/finance/report-center','/finance-report-center.html','/has/finance','/has/finance.html','/has/finance-report-center','/finance-api/catalog','/finance-demo-api/access','/attendance','/attendance.html','/attendance-request','/has/attendance-request.html','/attendance-api/history','/attendance-api/requests','/schedule','/has/schedule.html','/staff-schedule-api','/staff-schedule-api/requests','/staff-schedule-api/requests/123','/%66inance.html','/has%2Fattendance.html','/has//finance.html'];
 for(const path of retired){const response=await fetch(base+path);assert.equal(response.status,404,path);assert.equal(response.headers.get('cache-control'),'no-store');}
 for(const path of ['/finance-api/requirements','/staff-schedule-api/requests','/attendance-api/requests'])assert.equal((await fetch(base+path,{method:'POST'})).status,404,path);
 for(const path of ['/home','/has-report','/has-report-api/context','/has-report-api/rechargeable/2026-11','/has-pbb','/has-pbb-api','/has-form','/admin','/employee','/QA','/notification-admin-api/context'])assert.equal((await fetch(base+path)).status,200,path);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
