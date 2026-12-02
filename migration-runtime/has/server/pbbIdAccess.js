const groups=require('../public/employee-account-groups'),positions=require('../public/employee-positions'),model=require('../public/organization-model'),personal=require('./personalAccess'),owners=require('./serverOwners');
const fields=['pbbId','pbbExpiry','pbbMscId','pbbMscExpiry'];
const changed=(before,changes)=>fields.some(key=>Object.hasOwn(changes,key)&&String(changes[key]??'')!==String(before[key]??''));
function createPbbIdAccess({employees}){
 const ops=require('./pbbOpsAccess').createOpsPbbAccess({employees});let revision,all;
 const organization=()=>{const data=employees.get();if(!all||revision!==data.revision){revision=data.revision;all=require('./employeeOrganization').organizationRows(employees);}return all;};
 const scopes=actor=>require('./stationPbbAccess').enabled(actor)?employees.get().accounts.filter(scope=>require('./stationPbbAccess').sameStation(actor,scope)&&!groups.isHeadquarter(scope)):personal.scopes(actor,'pbb.id')||groups.memberships(actor).filter(scope=>personal.permitted(actor,'pbb.id',personal.roleDefault(actor,'pbb.id'),scope));
 function allows(user,actor,target,selected){
  if(user?.previewEmployeeId||!actor||!target||actor.accountDisabled||actor.accountStatusPending||target.accountDisabled||target.accountStatusPending||target.mergedInto)return false;
  if(owners.isOwner(user))return true;
  if(owners.isOwner(target.loginId)||require('./employees').ADMIN_EMAILS.has(String(target.loginId||'').toLowerCase()))return false;
  if(require('./stationPbbAccess').enabled(actor))return require('./stationPbbAccess').editable(actor,target,user)&&(!selected||require('./stationPbbAccess').sameStation(actor,selected)&&groups.belongs(target,selected));
  return scopes(actor).some(scope=>(!selected||groups.same(scope,selected))&&groups.belongs(target,scope)&&(
   ops.canEditPbb(actor,target)||actor.id===target.id||(()=>{const titles=positions.groups[0].positions,index=titles.indexOf(positions.normalize(actor.position));if(index<0)return false;const rows=model.forWorkspace(organization(),scope),row=rows.find(item=>item.id===target.id);return model.canEdit(row,{mode:'business-manager',employeeId:actor.id,station:scope.station,account:scope.account,editablePositions:titles.slice(index+1),operationScopes:[scope]},rows);})()
  ));
 }
 return {scopes,allows};
}
module.exports={createPbbIdAccess,fields,changed};
