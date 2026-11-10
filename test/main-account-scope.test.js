import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const model=require('../migration-runtime/has/public/organization-model.js');
test('main account move keeps destination team with manager and leaves original team in original account',()=>{
 const rows=[{id:'gm',name:'GM',position:'General Manager',station:'HQ',account:'HQ'},
 {id:'manager',name:'Manager',position:'Business Manager',station:'LAX',account:'OPS',reportsTo:'gm'},
 {id:'ops',name:'OPS Supervisor',position:'Supervisor',station:'LAX',account:'OPS',reportsTo:'manager'},
 {id:'mu',name:'MU Supervisor',position:'Supervisor',station:'LAX',account:'MU',reportsTo:'manager'},
 {id:'agent',name:'MU Agent',position:'Agent',station:'LAX',account:'MU',reportsTo:'mu'}];
 const result=model.mainAccountPlan('manager',{station:'LAX',account:'MU',additionalAccounts:[]},{mode:'admin',isServerOwner:true,employeeId:'manager'},rows,'vacancy');
 assert.equal(result.employees.find(r=>r.id==='ops').reportsTo,'vacancy');
 assert.equal(result.employees.find(r=>r.id==='mu').reportsTo,'manager');
 assert.equal(result.employees.find(r=>r.id==='agent').reportsTo,'mu');
 assert.equal(result.employees.find(r=>r.id==='vacancy').account,'OPS');
});
