const groups=require('../public/employee-account-groups');
// Notification management is private to the system owner until public release.
function accessFor(user,employee){
 return require('./serverOwners').isOwner(user)?{level:'company'}:null;
}
function canManage(access,scope){return !!access&&(access.level==='company'||access.level==='station'&&scope.type!=='company'&&scope.station===access.station||access.level==='account'&&scope.type==='account'&&scope.station===access.station&&scope.account===access.account);}
function matches(employee,scope){if(!employee||employee.mergedInto)return false;return scope.type==='company'||[groups.scope(employee),...groups.memberships(employee)].some(s=>s.station===scope.station&&(scope.type==='station'||s.account===scope.account));}
module.exports={accessFor,canManage,matches};
