// Use the current Firebase identity and its completed provisioning record, never
// a failed creation attempt or a prior account that reused the same email.
function read(db,user,requestId){
 if(!user)return {createdAt:null,createdForRequest:false,requestedBy:null};
 const valid=value=>value&&Number.isFinite(Date.parse(value))?new Date(value).toISOString():null;
 const hasRecords=!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='employee_account_creation'").get();
 const records=hasRecords?db.prepare("SELECT intent,created_at,updated_at FROM employee_account_creation WHERE uid=? AND status='complete' ORDER BY created_at DESC").all(user.uid):[];
 let requestedBy=null;
 if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='new_access_requests'").get())for(const record of records){const id=JSON.parse(record.intent).requestId;if(!id)continue;const saved=db.prepare('SELECT data FROM new_access_requests WHERE id=?').get(id);if(!saved)continue;const request=JSON.parse(saved.data),submitted=request.history?.find(event=>event.action==='submit');requestedBy=String(request.employee?.name||submitted?.name||'').trim()||null;if(!requestedBy&&db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='pbb_employees'").get()){const data=db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get(),people=data?JSON.parse(data.data).employees:[],person=people.find(person=>person.id===(request.employee?.id||submitted?.employeeId));requestedBy=(person?.mergedInto?people.find(row=>row.id===person.mergedInto):person)?.name||null;}if(requestedBy)break;}
 const linked=typeof requestId==='string'&&records.find(record=>JSON.parse(record.intent).requestId===requestId);
 return {createdAt:valid(user.createdAt)||valid(records[0]?.updated_at)||valid(records[0]?.created_at),createdForRequest:!!linked,requestedBy};
}
module.exports={read};
