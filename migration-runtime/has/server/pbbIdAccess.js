const groups=require('../public/employee-account-groups'),positions=require('../public/employee-positions'),personal=require('./personalAccess'),owners=require('./serverOwners');
const fields=['pbbId','pbbExpiry','pbbMscId','pbbMscExpiry'];
const changed=(before,changes)=>fields.some(key=>Object.hasOwn(changes,key)&&String(changes[key]??'')!==String(before[key]??''));
// PBB ID access is account-wide: an editor with pbb.id at an account may edit everyone in that account whose
// position ranks below their own, whatever the reporting line.
function createPbbIdAccess({employees}){
 const ops=require('./pbbOpsAccess').createOpsPbbAccess({employees});
 const scopes=actor=>require('./stationPbbAccess').enabled(actor)?employees.get().accounts.filter(scope=>require('./stationPbbAccess').sameStation(actor,scope)&&!groups.isHeadquarter(scope)):personal.scopes(actor,'pbb.id')||groups.memberships(actor).filter(scope=>personal.permitted(actor,'pbb.id',personal.roleDefault(actor,'pbb.id'),scope));
 function allows(user,actor,target,selected){
  if(user?.previewEmployeeId||!actor||!target||actor.accountDisabled||actor.accountStatusPending||target.accountDisabled||target.accountStatusPending||target.mergedInto)return false;
  if(owners.isOwner(user))return true;
  if(owners.isOwner(target.loginId)||require('./employees').ADMIN_EMAILS.has(String(target.loginId||'').toLowerCase()))return false;
  if(require('./stationPbbAccess').enabled(actor))return require('./stationPbbAccess').editable(actor,target,user)&&(!selected||require('./stationPbbAccess').sameStation(actor,selected)&&groups.belongs(target,selected));
  return scopes(actor).some(scope=>(!selected||groups.same(scope,selected))&&groups.belongs(target,scope)&&(
   ops.canEditPbb(actor,target)||actor.id===target.id||(()=>{const titles=positions.groups[0].positions,index=titles.indexOf(positions.normalize(actor.position)),level=titles.indexOf(positions.normalize(target.position));return index>=0&&level>index;})()
  ));
 }
 return {scopes,allows};
}
module.exports={createPbbIdAccess,fields,changed};
