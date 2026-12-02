const groups=require('../public/employee-account-groups'),positions=require('../public/employee-positions'),owners=require('./serverOwners'),personal=require('./personalAccess');
function accountAccess({employees,profiles},user){
 const people=(employees.getAll?.()||employees.get()).employees.filter(row=>!row.mergedInto),normal=v=>String(v||'').trim().toLowerCase();
 const linked=profiles?.linked(user),links=employees.db.prepare("SELECT name FROM sqlite_master WHERE name='employee_accounts'").get()?employees.db.prepare('SELECT employee_id FROM employee_accounts WHERE uid=?').get(user.uid):null;
 const me=linked||people.find(row=>row.id===(employees.resolveId?.(links?.employee_id)||links?.employee_id))||people.find(row=>normal(row.loginId)===normal(user.email));
 const owner=owners.isOwner(user)&&!user.previewEmployeeId;if(owner)return {owner:true,me,all:true,scopes:(employees.get?.()||employees.getAll()).accounts||[],canView:()=>true,canScope:()=>true,feature:()=>true};
 if(!me||me.accountDisabled||me.accountStatusPending)return {owner:false,me,all:false,scopes:[],canView:()=>false,canScope:()=>false,feature:()=>false};
 const safety=require('./stationPbbAccess');if(safety.enabled(me)){const scopes=((employees.get?.()||employees.getAll()).accounts||[]).filter(scope=>safety.sameStation(me,scope)&&!groups.isHeadquarter(scope));const canScope=scope=>scopes.some(value=>groups.same(value,scope));return {owner:false,me,all:false,pbbOnly:true,scopes,canScope,canView:row=>safety.visible(me,row),feature:(key,scope)=>key==='admin.access'&&canScope(scope)};}
 const general=['General Manager','Interim General Manager'].includes(positions.normalize(me.position)),db=employees.db,custom=db.prepare("SELECT name FROM sqlite_master WHERE name='personal_access_settings'").get()&&db.prepare('SELECT 1 FROM personal_access_settings WHERE employee_id=?').get(me.id);
 const known=(employees.get?.()||employees.getAll()).accounts||[],own=groups.memberships(me),stationManaged=me.stationOnly&&['Regional Manager','General Manager','Interim General Manager'].includes(positions.normalize(me.position)),managed=stationManaged?require('./roleAccountAccess').stationAccounts(me,known)||[]:[];
 function feature(key,scope){if(stationManaged)return managed.some(value=>groups.same(value,scope))&&personal.permitted(me,key,personal.roleDefault(me,key),scope);if(!general&&!own.some(value=>groups.same(value,scope)))return false;if(general&&!custom)return personal.roleDefault(me,key);return personal.permitted(me,key,personal.roleDefault(me,key),scope);}
 const canScope=scope=>feature('admin.access',scope),scopes=known.filter(canScope),canView=row=>!!row&&groups.memberships(row).some(canScope)||(general&&!!row&&feature('admin.access',groups.scope(row)));
 return {owner:false,me,all:general,scopes,canView,canScope,feature};
}
module.exports={accountAccess};
