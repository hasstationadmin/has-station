const groups=require('../public/employee-account-groups');
// PBB operational selection for OPS is separate from personal account memberships.
function createOpsPbbAccess({employees}){
 const OPS={station:'LAX',account:'OPS'},isOps=row=>groups.same(row,OPS);
 // LAX/OPS as Main, 2nd or 3rd account lets a person sign for the LAX airlines. Managing (config, PBB IDs) stays with Main OPS.
 const member=row=>{const person=original(row);return !!person&&!person.accountDisabled&&!person.accountStatusPending&&groups.belongs(person,OPS);};
 const original=row=>employees.get().employees.find(person=>person.id===row?.id);
 const airline=scope=>groups.normalize(scope?.station)==='LAX'&&!!groups.normalize(scope?.account)&&!groups.isHeadquarter(scope)&&!['OPS','CBS'].includes(groups.normalize(scope.account));
 function denied(row,scope,feature='pbb.access'){
  if(!employees.db.prepare("SELECT 1 FROM sqlite_master WHERE name='personal_access_settings'").get())return false;
  const saved=employees.db.prepare('SELECT data FROM personal_access_settings WHERE employee_id=?').get(row.id);
  if(!saved)return false;
  return (JSON.parse(saved.data).rules||[]).some(rule=>rule.feature===feature&&rule.effect==='deny'&&(groups.same(rule,OPS)||groups.same(rule,scope)));
 }
 function allows(row,scope=row){const person=original(row);return member(person)&&airline(scope)&&!denied(person,scope);}
 const manager=row=>{const person=original(row),titles=require('../public/employee-positions').groups[0].positions,index=titles.indexOf(require('../public/employee-positions').normalize(person?.position));return !!person&&isOps(person)&&!person.accountDisabled&&!person.accountStatusPending&&index>=0&&index<=titles.indexOf('Supervisor');};
 const canConfigure=(row,scope)=>manager(row)&&airline(scope)&&!denied(original(row),scope,'pbb.configure');
 const canEditPbb=(row,target)=>manager(row)&&isOps(target)&&!target.accountDisabled&&!target.accountStatusPending&&!target.mergedInto&&!require('./serverOwners').isOwner(target.loginId)&&!require('./employees').ADMIN_EMAILS.has(String(target.loginId||'').toLowerCase());
 return {denied,original,member,allows,manager,canConfigure,canEditPbb,configAccounts:row=>employees.get().accounts.filter(scope=>canConfigure(row,scope)),accounts:row=>employees.get().accounts.filter(scope=>allows(row,scope))};
}
module.exports={createOpsPbbAccess};
