const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const Database=require('better-sqlite3');
const {createEmployeeStore}=require('../migration-runtime/has/server/employees');
const {blocked}=require('../migration-runtime/has/server/employeeAccountStatus');

function setup(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'employee-cache-')),file=path.join(dir,'EP.DB');
 const db=new Database(file),store=createEmployeeStore(db,{seed:[]});
 const write=(conn,employees)=>{const data=JSON.parse(conn.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data);data.employees=employees;data.revision++;conn.prepare('UPDATE pbb_employees SET data=? WHERE singleton=1').run(JSON.stringify(data));};
 return {dir,file,db,store,write};
}
const names=data=>data.employees.map(row=>row.name);

test('employee list is rebuilt only after a database change, from any connection', t=>{
 const {dir,file,db,store,write}=setup();t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true});});
 write(db,[{id:'a',name:'Ann'},{id:'b',name:'Bob',accountDisabled:true}]);
 const first=store.getAll(),second=store.getAll();
 assert.deepEqual(names(first),['Ann','Bob']);assert.deepEqual(names(store.get()),['Ann']);
 assert.notEqual(first.employees,second.employees,'each caller gets its own list');
 assert.notEqual(first.employees[0],second.employees[0],'and its own rows');
 first.employees.push({id:'x'});first.employees.sort((a,b)=>b.name.localeCompare(a.name));
 first.employees[1].name='Changed';first.employees[1].permissionOverrides.attach=true;first.accounts.push({station:'X',account:'Y'});
 const third=store.getAll();
 assert.deepEqual(names(third),['Ann','Bob'],'changing a returned result does not affect others');
 assert.deepEqual(third.employees[0].permissionOverrides,{});assert.equal(third.accounts.length,second.accounts.length);
 const active=store.get();active.employees[0].name='Changed';assert.deepEqual(names(store.get()),['Ann']);
 write(db,[{id:'a',name:'Ann 2'}]);
 assert.deepEqual(names(store.getAll()),['Ann 2'],'a write on this connection is seen');
 const other=new Database(file);write(other,[{id:'c',name:'Cy'}]);other.close();
 assert.deepEqual(names(store.getAll()),['Cy'],'a write from another connection is seen');
 db.prepare('INSERT INTO employee_permission_overrides VALUES(?,?)').run('c',JSON.stringify({attach:true}));
 assert.deepEqual(store.getAll().employees[0].permissionOverrides,{attach:true});
 assert.throws(()=>db.transaction(()=>{write(db,[{id:'z',name:'Rolled back'}]);assert.deepEqual(names(store.getAll()),['Rolled back']);throw Error('rollback');})(),/rollback/);
 assert.deepEqual(names(store.getAll()),['Cy'],'a rolled-back change is not kept');
});

test('account block check follows employee changes', t=>{
 const {dir,db,write}=setup();t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true});});
 const user={uid:'u1',email:'Ann@Example.com'};
 write(db,[{id:'a',name:'Ann',email:'ann@example.com'}]);
 assert.equal(blocked(db,user),false);assert.equal(blocked(db,user),false);
 write(db,[{id:'a',name:'Ann',email:'ann@example.com',accountDisabled:true}]);
 assert.equal(blocked(db,user),true);
});
