const test=require('node:test'),assert=require('node:assert/strict');
const positions=require('../migration-runtime/has/public/employee-positions');
const {createPbbIdAccess}=require('../migration-runtime/has/server/pbbIdAccess');
test('Lead and higher station titles may edit their own PBB; Agents may not',()=>{
 for(const title of ['Lead','Supervisor','Senior Supervisor','Duty Manager','Business Manager','General Manager'])assert.equal(positions.canEditOwnPbb(title),true,title);
 for(const title of ['Agent','','HR Manager'])assert.equal(positions.canEditOwnPbb(title),false,title);
 const people=[{id:'bm',position:'Business Manager',station:'LAX',account:'MS',loginId:'bm@example.test'},{id:'ag',position:'Agent',station:'LAX',account:'MS',loginId:'ag@example.test'}];
 const access=createPbbIdAccess({employees:{get:()=>({employees:people,accounts:[{station:'LAX',account:'MS'}]})}});
 assert.equal(access.allows({email:'bm@example.test'},people[0],people[0]),true);
 assert.equal(access.allows({email:'bm@example.test',previewEmployeeId:'bm'},people[0],people[0]),false);
});
