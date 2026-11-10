import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import Database from 'better-sqlite3';
const require=createRequire(import.meta.url);
const {createEmployeeStore}=require('../migration-runtime/has/server/employees.js');
test('username edits retain identity, reject duplicates and require owner permission',()=>{
 const db=new Database(':memory:');
 const seed=['one','two'].map(id=>({id,name:id,position:'Agent',station:'LAX',account:'MU',loginId:id+'@hm.com',attach:false,detach:false,spotter:false}));
 const store=createEmployeeStore(db,{seed,importCatalog:false});
 const owner={email:'lake@mu.com'};
 let data=store.get();data.employees[0].username='new.name';store.save(data,owner);
 data=store.get();assert.equal(data.employees[0].username,'new.name');assert.equal(data.employees[0].loginId,'one@hm.com');assert.equal(data.employees[0].id,'one');
 data.employees[1].username='new.name';assert.throws(()=>store.save(data,owner),/unique username/);
 data=store.get();data.employees[0].username='another';assert.throws(()=>store.save(data,{email:'tamsun10@gmail.com'}),/authorized/);
 data=store.get();data.employees[0].username='two@hm.com';assert.throws(()=>store.save(data,owner),/unique username/);
 db.close();
});
