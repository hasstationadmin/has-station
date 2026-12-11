const {createEmployeeProcessor}=require('./employeeProcessing');
const groups=require('../public/employee-account-groups');
function createAutoAccessProvisioning({employees,store,accountWelcome,directory}){
 const processor=createEmployeeProcessor({store:employees,welcome:accountWelcome,directory});
 const actor={uid:'system:new-access',email:[...require('./serverOwners').emails][0]};
 return async function provision(user,record){
  if(!store.beginProvisioning(record.id))return store.read(user,record.id);
  let outcome;
  try{
   const fields=record.fields,email=String(fields.email||'').trim().toLowerCase();
   // A Safety Advocate requests access for accounts across their station, so a different
   // account is expected and does not need manual review.
   const requester=(employees.getAll?.()||employees.get()).employees.find(e=>e.id===record.employee?.id);
   const crossAccount=!groups.same(fields,record.employee),safetyAdvocate=require('../public/employee-positions').normalize(requester?.position)==='Safety Advocate';
   if(crossAccount&&!safetyAdvocate)throw Error('The requested account differs from the requester account. Review it in Processing.');
   if(!accountWelcome)throw Error('Welcome email service is unavailable. Use Processing.');
   if(!email.includes('@'))throw Error('A complete login email is required. Use Processing.');
   const nameKey=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/).sort().join(' ');
   const matches=(employees.getAll?.()||employees.get()).employees.filter(e=>!e.mergedInto&&([e.email,e.companyEmail,e.loginId,e.username].some(v=>String(v||'').trim().toLowerCase()===email)||nameKey(e.name)===nameKey(fields.name)));
   if(matches.length)throw Error('An employee profile already matches this name or email. Review the existing profile in Processing.');
   const body={...fields,email,revision:employees.get().revision,operationId:record.id,requestId:record.id};
   const options=processor.managerOptions(body);let reportsTo=processor.defaultManager(body);
   // When no single default manager exists, the person who submitted the request becomes the
   // manager, provided they hold a higher title in this account.
   // A Safety Advocate outside the requested account never becomes the fallback manager.
   if(!reportsTo||!options.some(row=>row.id===reportsTo))reportsTo=crossAccount?'':options.find(row=>row.id===record.employee?.id)?.id||'';
   const manager=options.find(row=>row.id===reportsTo);
   if(!reportsTo||!manager)throw Error('No clear reporting manager was found for this title and account. Choose Reports to in Processing.');

   body.reportsTo=reportsTo;
   const result=await processor.createAccount({body,employeeAdmin:actor});
   outcome={status:'created',employeeId:result.employeeId,email,reportsTo,managerName:manager.name,managerTitle:manager.position,at:new Date().toISOString()};
  }catch(error){outcome={status:'manual',reason:error.status||String(error.code||'').startsWith('auth/')?error.message:'Automatic account creation could not finish. Open Processing to review and retry.',at:new Date().toISOString()};if(!error.status&&!error.code&&error.message?.includes('Processing'))outcome.reason=error.message;}
  store.finishProvisioning(record.id,outcome);
  return store.read(user,record.id);
 };
}
module.exports={createAutoAccessProvisioning};
