const groups=require('../public/employee-account-groups'),personal=require('./personalAccess'),owners=require('./serverOwners');
const fields=['pbbId','pbbExpiry','pbbMscId','pbbMscExpiry'];
const changed=(before,changes)=>fields.some(key=>Object.hasOwn(changes,key)&&String(changes[key]??'')!==String(before[key]??''));
// An editor with pbb.id at their own Main Account may edit the PBB IDs of everyone in that account, whatever
// their position or reporting line (server owners and administrators stay protected).
function createPbbIdAccess({employees}){
 const ops=require('./pbbOpsAccess').createOpsPbbAccess({employees});
 const scopes=actor=>require('./stationPbbAccess').enabled(actor)?employees.get().accounts.filter(scope=>require('./stationPbbAccess').sameStation(actor,scope)&&!groups.isHeadquarter(scope)):personal.scopes(actor,'pbb.id')||groups.memberships(actor).filter(scope=>personal.permitted(actor,'pbb.id',personal.roleDefault(actor,'pbb.id'),scope));
 function allows(user,actor,target,selected){
  if(user?.previewEmployeeId||!actor||!target||actor.accountDisabled||actor.accountStatusPending||target.accountDisabled||target.accountStatusPending||target.mergedInto)return false;
  if(owners.isOwner(user))return true;
  if(actor.id===target.id&&require('../public/employee-positions').canEditOwnPbb(actor.position))return true;
  if(owners.isOwner(target.loginId)||require('./employees').ADMIN_EMAILS.has(String(target.loginId||'').toLowerCase()))return false;
  if(require('./stationPbbAccess').enabled(actor))return require('./stationPbbAccess').editable(actor,target,user)&&(!selected||require('./stationPbbAccess').sameStation(actor,selected)&&groups.belongs(target,selected));
  return scopes(actor).some(scope=>(!selected||groups.same(scope,selected))&&groups.belongs(target,scope)&&(
   ops.canEditPbb(actor,target)||actor.id===target.id||groups.same(scope,actor)
  ));
 }
 return {scopes,allows};
}
module.exports={createPbbIdAccess,fields,changed};
