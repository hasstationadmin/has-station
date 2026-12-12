const groups=require('../public/employee-account-groups'),positions=require('../public/employee-positions');
function allowed(actor,row){if(!actor||!row||actor.accountDisabled||actor.accountStatusPending)return false;if(require('./serverOwners').isOwner(actor.loginId))return true;return groups.memberships(row).some(scope=>require('./personalAccess').permitted(actor,'admin.profileEdit',groups.memberships(actor).some(value=>groups.same(value,scope))&&['Business Manager','Duty Manager','Supervisor'].includes(positions.permissionRole(actor.position)),scope));}
module.exports={allowed};
