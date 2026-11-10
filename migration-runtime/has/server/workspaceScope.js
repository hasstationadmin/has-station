const groups=require('../public/employee-account-groups');
const roleAccounts=require('./roleAccountAccess');

function isWorkspaceAdmin(user, employee){
  const emails=require('./employees').ADMIN_EMAILS;
  const email=String(user?.email||'').trim().toLowerCase();
  const login=String(employee?.loginId||'').trim().toLowerCase();
  return Boolean(employee?.isServerOwner||require('./serverOwners').isOwner(user)||require('./serverOwners').isOwner(login)||emails.has(email)||emails.has(login));
}

function parseWorkspaceAccount(value){
  if(value==null||value==='')return null;
  let scope;
  try{scope=typeof value==='string'?JSON.parse(value):value;}catch{throw Object.assign(Error('Invalid workspace account.'),{status:400});}
  if(!scope||typeof scope.station!=='string'||typeof scope.account!=='string'||!String(scope.station).trim()||!String(scope.account).trim())throw Object.assign(Error('Invalid workspace account.'),{status:400});
  return groups.scope(scope);
}

function scopeEmployee(employee,value){
  if(!employee||!value)return employee;
  const scope=parseWorkspaceAccount(value);
  if(!employee.isServerOwner&&!require('./serverOwners').isOwner(employee.loginId)&&!groups.belongs(employee,scope))throw Object.assign(Error('This account is not assigned to you.'),{status:403});
  return {...employee,...scope};
}

// These shared MU tools accept MU in any assigned account slot.
function scopeOperationsEmployee(employee,value){
  const selected=scopeEmployee(employee,value);
  return employee&&(employee.isServerOwner||require('./serverOwners').isOwner(employee.loginId)||groups.belongs(employee,{station:'LAX',account:'MU'}))?{...employee,station:'LAX',account:'MU'}:selected;
}

function knownReportAccounts(employees){
  const rows=employees?.get?.().accounts;
  const source=Array.isArray(rows)&&rows.length?rows:groups.catalog;
  const seen=new Set(),accounts=[];
  for(const row of source){
    const scope=groups.scope(row),id=groups.key(scope);
    if(seen.has(id))continue;
    seen.add(id);accounts.push(scope);
  }
  return accounts;
}

// Reports follow the header the user selected. The directory check is server-side:
// a normal user may only open an account they are assigned to, and an administrator
// may open any real account. A missing header keeps the employee's main account.
function workspaceAccounts(employee,user,known){
 return roleAccounts.accounts(employee,known,{admin:isWorkspaceAdmin(user,employee)});
}
function scopeReportEmployee(employee,user,value,known){
 if(!employee)return null;
 const directory=Array.isArray(known)?known:[],available=workspaceAccounts(employee,user,directory);
 const selected=parseWorkspaceAccount(value)||available.find(scope=>groups.same(scope,employee))||available[0];
 if(!selected)throw Object.assign(Error('No Station / Account access is configured for your Role.'),{status:403});
 if(!available.some(scope=>groups.same(scope,selected)))throw Object.assign(Error('This account is not assigned or permitted for your Role.'),{status:403});
 if(directory.length&&!directory.some(scope=>groups.same(scope,selected))&&!groups.belongs(employee,selected))throw Object.assign(Error('Unknown account.'),{status:403});
 return {...employee,...selected,reportAdmin:isWorkspaceAdmin(user,employee)};
}

function attachWorkspace(req, user){
  return {...(user||{}),workspaceScope:req?.get?.('X-Workspace-Account')||null};
}

function reportActor(employees, profiles, user){
  const row=profiles?.linked?.(user);
  if(!row)return null;
  return scopeReportEmployee(row, user, user?.workspaceScope, knownReportAccounts(employees));
}

module.exports={workspaceAccounts,scopeEmployee,scopeOperationsEmployee,scopeReportEmployee,isWorkspaceAdmin,parseWorkspaceAccount,knownReportAccounts,attachWorkspace,reportActor};
