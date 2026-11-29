/* Shared role permissions. Individual grants never override a role. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./employee-positions'));else root.employeePermissions=factory(root.employeePositions);})(typeof globalThis==='object'?globalThis:this,function(positions){
 const station=positions.groups[0].positions,above=title=>station.slice(0,station.indexOf(title)+1);
 const catalog=[
  {key:'home.pbb',label:'Home: Jet Bridge',description:'Show the Jet Bridge button on the mobile home screen',roles:positions.selectablePositions,scope:'Home quick access'},
  {key:'home.approvals',label:'Home: Approvals',description:'Show the Approvals button on the mobile home screen',roles:positions.selectablePositions,scope:'Home quick access'},
  {key:'home.reports',label:'Home: Reports',description:'Show the Reports button on the mobile home screen',roles:positions.selectablePositions,scope:'Home quick access'},
  {key:'briefing.edit',label:'Briefing editing',description:'Assignments, reference information, contacts and reports',roles:above('Lead'),scope:'LAX / MU'},
  {key:'briefing.config',label:'Briefing configuration',description:'Cabin configuration settings',roles:above('Duty Manager'),scope:'LAX / MU'},
  {key:'schedule.edit',label:'Schedule editing',description:'Edit schedules and schedule settings',roles:above('Supervisor'),scope:'LAX / MU'},
  {key:'report.da',label:'Daily Flight Activity',description:'Edit DA reports',roles:above('Lead'),scope:'Selected account'},
  {key:'report.wwh',label:'Weekly Worked Hours',description:'Edit WWH reports',roles:['Regional Manager','General Manager','Supervisor','Business Manager','Duty Manager'],scope:'Selected account'},
  {key:'report.dashboard',label:'Account reports & dashboard',description:'Dashboard, Expense and Terrific Ten reports',roles:above('Supervisor'),scope:'Selected account'},
  {key:'report.recharge',label:'Rechargeable hours',description:'Edit rechargeable hours reports',roles:above('Supervisor'),scope:'Selected account'},
  {key:'report.hrSafety',label:'Safety & HR reports',description:'Incident Investigation, COS, PAF and Record of Discussion',roles:above('Supervisor'),scope:'Selected account'},
  {key:'checklist.supervisor',label:'Checklist: View & Edit',description:'View the three Safety checklists and edit Emergency Procedure Notification',roles:above('Supervisor'),scope:'Main Account'},
  {key:'readSign.publish',label:'Read & Sign publishing',description:'Publish and manage acknowledgments for permitted recipients',roles:positions.readSignPublishers,scope:'Authorized recipient accounts'},
  {key:'request.newAccess',label:'Request New Access',description:'Submit a new access request for System Admin approval',roles:['Business Manager'],scope:'Main Account'}
 ];
 const isOwner=row=>row?.isServerOwner===true||['lax@mu.com','nextweek1216@gmail.com','lake@mu.com','lake.xia@hallmark-aviation.com'].includes(String(row?.loginId||'').trim().toLowerCase());
 let roleOverrides={},personalDecision=()=>undefined;
 function configurePersonal(resolve){personalDecision=resolve||(()=>undefined);}
 function configureRoles(values){roleOverrides=values||{};}
 function baseAllowed(row,key){const item=catalog.find(item=>item.key===key);return !!item&&(isOwner(row)||item.roles.includes(positions.permissionRole(row?.position)));}
 function defaultAllowed(row,key){if(isOwner(row))return baseAllowed(row,key);const role=positions.permissionRole(row?.position);if(['Agent','Lead','Supervisor'].includes(role)&&key.startsWith('report.'))return false;if(role==='Agent'&&key==='home.updates')return false;const values=roleOverrides[role]||globalThis.HAS_ROLE_PERMISSIONS?.[role]||{};return typeof values[key]==='boolean'?values[key]:baseAllowed(row,key);}
 function allowed(row,key,fallback){if(row?.accountDisabled)return false;const personal=personalDecision(row,key);if(typeof personal==='boolean')return personal;return catalog.some(item=>item.key===key)?defaultAllowed(row,key):!!fallback;}
 return {catalog,allowed,defaultAllowed,baseAllowed,configureRoles,configurePersonal};
});
