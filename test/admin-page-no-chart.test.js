import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root=new URL('../migration-runtime/has/public/',import.meta.url),read=name=>fs.readFileSync(new URL(name,root),'utf8');
test('Admin no longer carries the organization chart; Organization still does',()=>{
 const admin=read('hr.html'),organization=read('organization.html');
 for(const id of ['org-chart-panel','org-tree','org-scope','org-accounts-panel','people-count']){assert(!admin.includes('id="'+id+'"'),id);assert(organization.includes('id="'+id+'"'),id);}
 // Shared scripts still need these on Admin.
 for(const id of ['hr-admin-content','hr-status','hr-retry','hr-pending-link','add-hr-account','hr-account-status','person-dialog','admin-account-panel'])assert(admin.includes('id="'+id+'"'),id);
});
