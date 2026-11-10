import test from 'node:test';
import assert from 'node:assert/strict';
import { registerFinanceAccess } from '../server/finance-access.js';
function setup(email, method='GET', path='/finance-api/access') {
  let middleware, next=false;
  registerFinanceAccess({use: fn=>middleware=fn}, {authenticate: async()=>{if(!email)throw Error('signed out');return {email};}, isOwner: u=>u.email==='owner@example.test'});
  const req={method,path,url:path,get:()=>''};
  const res={code:200,set(){return this;},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
  return {req,res,run:async()=>{await middleware(req,res,()=>{next=true;});return next;}};
}
test('signed out and business managers cannot access Finance routes',async()=>{for(const email of [null,'manager@example.test'])for(const path of ['/finance-api/access','/finance-api/accounts','/finance-api/reports/da/2026-11','/finance-api/overview/2026-11']){const x=setup(email,'GET',path);assert.equal(await x.run(),false);assert.equal(x.res.code,email?403:401);}});
test('owner access and report aliases preserve request scope',async()=>{const x=setup('owner@example.test');assert.equal(await x.run(),false);assert.equal(x.res.body.canAccess,true);for(const [from,to]of [['accounts','/profile-api/workspace'],['context','/has-report-api/context'],['reports/wwh/2026-11','/has-report-api/wwh/2026-11']]){const r=setup('owner@example.test','GET','/finance-api/'+from);r.req.headers={'X-Workspace-Account':'LAX/MU'};assert.equal(await r.run(),true);assert.equal(r.req.url,to);assert.equal(r.req.headers['X-Workspace-Account'],'LAX/MU');}});
test('Finance is read only, unknown routes fail closed and ordinary reports stay unchanged',async()=>{for(const [method,path,code]of [['POST','/finance-api/reports/da/2026-11',405],['GET','/finance-api/reports/da/2026-13',404]]){const r=setup('owner@example.test',method,path);assert.equal(await r.run(),false);assert.equal(r.res.code,code);}const r=setup('manager@example.test','GET','/has-report-api/da/2026-11');assert.equal(await r.run(),true);assert.equal(r.req.url,r.req.path);});
