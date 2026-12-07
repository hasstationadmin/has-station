const groups=require('../public/employee-account-groups'),positions=require('../public/employee-positions'),model=require('../public/organization-model');
function createOrganizationView({store,profiles,accessFor,rows}){
 function context(user){
  const all=rows(),normal=v=>String(v||'').trim().toLowerCase();
  const linked=user.previewEmployeeId?all.find(row=>row.id===user.previewEmployeeId):profiles?.linked(user);
  const matches=all.filter(row=>normal(row.loginId)&&normal(row.loginId)===normal(user.email));
  const me=linked&&all.find(row=>row.id===linked.id)||(matches.length===1?matches[0]:null);
  if(!me||me.accountDisabled||me.accountStatusPending)return null;
  const editor=accessFor(user),administrator=editor?.mode==='admin'&&!editor.readOnly;
  const known=store.get().accounts||[],scopes=administrator?known:groups.memberships(me).filter(scope=>known.some(value=>groups.same(value,scope)));
  if(!scopes.length)return null;
  const rank=positions.groups[0].positions.indexOf(positions.normalize(me.position)),senior=rank>=0&&rank<=positions.groups[0].positions.indexOf('Supervisor');
  const canOpenPersonnel=Boolean(administrator||senior&&editor&&!editor.readOnly&&editor.canOperate);
  return {all,me,scopes,canOpenPersonnel,administrator};
 }
 function view(user){
  const ctx=context(user);if(!ctx)throw Object.assign(Error('An active employee account assignment is required.'),{status:403});
  const {all,me,scopes,canOpenPersonnel,administrator}=ctx,inside=scope=>scopes.some(value=>groups.same(value,scope));
  const visible=all.filter(row=>administrator||row.stationOnly&&scopes.some(scope=>scope.station===row.station)||groups.memberships(row).some(inside)),ids=new Set(visible.map(row=>row.id));
  const visibleLine=id=>ids.has(id)||model.isGroup(id)&&visible.some(person=>model.teamTitles.includes(positions.normalize(person.position))&&groups.memberships(person).some(scope=>model.teamKey(scope,positions.normalize(person.position))===id));
  const db=store.db,avatars=new Map(db?.prepare("SELECT 1 FROM sqlite_master WHERE name='employee_avatars'").get()?db.prepare('SELECT employee_id,data FROM employee_avatars').all().map(row=>[row.employee_id,row.data]):[]);
  const employees=visible.map(row=>{
   const memberships=groups.memberships(row).filter(inside),main=memberships[0]||{station:row.station,account:row.account};
   return {id:row.id,avatar:avatars.get(row.id)||'',name:row.name,nickname:row.nickname||'',position:row.position,stationOnly:!!row.stationOnly,station:main.station,account:main.account,additionalAccounts:memberships.slice(1),workspaceStations:[...new Set(memberships.map(value=>value.station))],membershipReporting:(row.membershipReporting||[]).filter(inside).map(value=>({...value,reportsTo:visibleLine(value.reportsTo)?value.reportsTo:''})),reportsTo:visibleLine(row.reportsTo)?row.reportsTo:'',isInserted:row.isInserted,createdForOrganization:row.createdForOrganization,unassigned:row.unassigned};
  });
  return {revision:store.get().revision,accounts:scopes.map(scope=>({...scope,employeeCount:employees.filter(row=>groups.memberships(row).some(value=>groups.same(value,scope))).length})),employees,access:{mode:'organization-viewer',employeeId:me.id,canViewOrganization:true,canViewAccount:false,canOpenPersonnel,canManageAccounts:administrator,readOnly:true,scopes,editableEmployeeIds:[],profileEditableEmployeeIds:[],deletableEmployeeIds:[]}};
 }
 return {canAccess:user=>Boolean(context(user)),view};
}
module.exports={createOrganizationView};



