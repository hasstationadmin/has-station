const groups=require('../public/employee-account-groups'),model=require('../public/organization-model'),roles=require('./roleAccountAccess');
const systemAdmin=user=>!user?.previewEmployeeId&&require('./employees').ADMIN_EMAILS.has(String(user?.email||'').trim().toLowerCase());
function createDelegation({employees:store,profiles}){
 const {sameRunEmployees,sameRunLookup}=require('./employeeSnapshot');
 const employees=sameRunEmployees(store);
 const all=()=>((employees.getAll||employees.get).call(employees).employees||[]).filter(row=>!row.mergedInto);
 const lookupActor=user=>user.previewEmployeeId?all().find(row=>row.id===user.previewEmployeeId):profiles?.linked(user)||all().find(row=>String(row.loginId||'').toLowerCase()===String(user.email||'').toLowerCase());
 const actor=employees.sameRunVersion?sameRunLookup(lookupActor,user=>[user?.uid,user?.email,user?.previewEmployeeId,employees.sameRunVersion()].join('\u0000')):lookupActor;
 const accounts=user=>{const row=actor(user);return row?roles.accounts(row,employees.get().accounts||[],{admin:systemAdmin(user)}):[];};
 function scopes(user,target){
  if(systemAdmin(user))return employees.get().accounts||[];
  const me=actor(user);if(!me||!target||me.id===target.id||me.accountDisabled||me.accountStatusPending||target.accountDisabled||target.accountStatusPending||systemAdmin({email:target.loginId}))return [];
  const upper=model.rank(me.position),lower=model.rank(target.position);
  let higher=upper>=0&&lower>=0&&upper<lower;
  if(upper<0||lower<0){const rows=require('./employeeOrganization').organizationRows(employees);higher=model.descendants(me.id,rows).has(target.id)&&me.position!==target.position;}
  if(!higher)return [];
  return accounts(user).filter(scope=>groups.memberships(target).some(value=>groups.same(scope,value)));
 }
 return {actor,accounts,scopes,isAdmin:systemAdmin,canManage:(user,target)=>scopes(user,target).length>0};
}
module.exports={createDelegation,systemAdmin};
