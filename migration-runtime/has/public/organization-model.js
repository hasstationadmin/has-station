/* Shared reporting policy and defaults for the editor and API. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./employee-positions'));else root.organizationModel=factory(root.employeePositions);})(typeof globalThis==='object'?globalThis:this,function(positions){
  const stationTitles=positions.groups[0].positions;
  const normalize=positions.normalize;
  const rank=title=>stationTitles.indexOf(normalize(title)==='Agent'?'Lead':normalize(title));
  // A team is everyone with one title in one account. Agents and Leads report to the Supervisor
  // team; Supervisors report to the Duty Manager team.
  const teamTitles=['Supervisor','Senior Supervisor','Duty Manager'];
  const teamKey=(scope,title)=>'team:'+scope.station+':'+scope.account+':'+title;
  const managerTitles=(row,rows)=>{
    const title=normalize(row?.position),has=title=>rows.some(manager=>manager.id!==row.id&&!manager.accountDisabled&&sameScope(manager,row)&&normalize(manager.position)===title);
    if(['Agent','Lead'].includes(title))return has('Supervisor')||has('Senior Supervisor')?['Supervisor','Senior Supervisor']:['Business Manager'];
    if(['Supervisor','Senior Supervisor'].includes(title))return has('Duty Manager')?['Duty Manager']:has('Business Manager')?['Business Manager']:title==='Supervisor'?['Senior Supervisor']:[];
    if(title==='Duty Manager')return ['Business Manager'];
    return null;
  };
  const teamTitleFor=row=>['Agent','Lead'].includes(normalize(row?.position))?'Supervisor':['Supervisor','Senior Supervisor'].includes(normalize(row?.position))?'Duty Manager':'';
  const reportingTeam=row=>teamTitleFor(row)?teamKey(row,teamTitleFor(row)):'';
  const memberTeam=row=>teamTitles.includes(normalize(row?.position))?teamKey(row,normalize(row.position)):'';
  const supervisorGroup=row=>teamKey(row,'Supervisor');
  const isGroup=id=>typeof id==='string'&&id.startsWith('team:');
  const sameScope=(a,b)=>String(a?.station||'').toUpperCase()===String(b?.station||'').toUpperCase()&&String(a?.account||'').toUpperCase()===String(b?.account||'').toUpperCase();
  // True when someone belongs to this account through any slot: Main, 2nd or 3rd.
  const belongsTo=(person,scope)=>sameScope(person,scope)||!person?.stationOnly&&(person?.additionalAccounts||[]).some(value=>sameScope(value,scope));
  const membershipIndex=(row,scope)=>row.stationOnly&&(row.workspaceStations||[row.station]).includes(scope?.station)?0:[row,...(row.additionalAccounts||[])].findIndex(value=>sameScope(value,scope));
  function membershipView(row,rows,scope){
    if(!scope)return row;const slot=membershipIndex(row,scope);
    if(row.stationOnly&&slot===0)return {...row,mainScope:{station:row.station,account:row.account},station:scope.station,account:''};
    if(slot<=0)return row;
    const saved=(row.membershipReporting||[]).find(value=>sameScope(value,scope));
    return {...row,mainScope:{station:row.station,account:row.account},station:scope.station,account:scope.account,membershipSlot:slot,reportsTo:saved?.reportsTo||'',unassigned:saved?.unassigned??false,isInserted:false};
  }
  const forWorkspace=(rows,scope)=>applyDefaultReporting(rows.map(row=>membershipView(row,rows,scope)));
  function applyDefaultReporting(rows){
    let next=rows.map(row=>({...row}));
    // Resolve managers before their reports. Explicitly unassigned positions remain editable.
    for(const title of ['Business Manager','Duty Manager','Senior Supervisor','Supervisor','Lead','Agent']){
    // `next` does not change while one pass runs, so its reporting tree is built once per pass.
    let index=null;const tree=()=>index||(index=childIndex(next));
    next=next.map(row=>{
      if(normalize(row.position)!==title||row.unassigned||row.accountDisabled)return row;
      if(row.reportsTo){try{validateLine(row,row.reportsTo,next,tree());return row;}catch{}}
      const allowed=managerTitles(row,next);
      if(allowed){
        for(const managerTitle of allowed){
          const candidates=next.filter(manager=>manager.id!==row.id&&!manager.accountDisabled&&sameScope(manager,row)&&normalize(manager.position)===managerTitle);
          const id=teamTitles.includes(managerTitle)&&candidates.length&&(candidates.length>1||managerTitle!=='Senior Supervisor')?teamKey(row,managerTitle):candidates.length===1?candidates[0].id:'';
          if(id){try{validateLine(row,id,next,tree());return {...row,reportsTo:id};}catch{}}
        }
        return {...row,reportsTo:''};
      }
      const eligible=next.filter(manager=>manager.id!==row.id&&!manager.unassigned&&!manager.accountDisabled&&normalize(manager.position)==='General Manager'&&(manager.station===row.station||['HQ','HEADQUARTER','HEADQUARTERS'].includes(manager.station))&&!descendantsIn(tree(),row.id).has(manager.id));
      const local=eligible.filter(manager=>manager.station===row.station),managers=local.length?local:eligible;return managers.length===1?{...row,reportsTo:managers[0].id}:{...row,reportsTo:''};
    });
    }
    return next;
  }

  function reportingManagers(row,rows){return isGroup(row.reportsTo)?rows.filter(manager=>!manager.accountDisabled&&memberTeam(manager)===row.reportsTo):rows.filter(manager=>manager.id===row.reportsTo);}
  // Manager id -> direct report ids. Reporting to a team counts as reporting to each active team member.
  function childIndex(rows){
    const children=new Map(),teams=new Map();
    for(const row of rows)if(!row.accountDisabled&&memberTeam(row)){const key=memberTeam(row);if(!teams.has(key))teams.set(key,[]);teams.get(key).push(row.id);}
    for(const row of rows){const managers=isGroup(row.reportsTo)?teams.get(row.reportsTo)||[]:[row.reportsTo];for(const manager of managers){if(!manager)continue;if(!children.has(manager))children.set(manager,[]);children.get(manager).push(row.id);}}
    return children;
  }
  function descendantsIn(children,id){const found=new Set(),queue=[id];for(let i=0;i<queue.length;i++)for(const child of children.get(queue[i])||[])if(child!==id&&!found.has(child)){found.add(child);queue.push(child);}return found;}
  function descendants(id,rows){return descendantsIn(childIndex(rows),id);}
  function canEdit(row,access,rows){
    if(!row||!access||access.readOnly||access.operationScopes&&!access.operationScopes.some(scope=>scope.station===row.station&&scope.account===row.account)||row.id===access.employeeId&&!access.isServerOwner||access.mode!=='admin'&&row.isAdministrator)return false;
    if(access.mode==='admin')return true;
    const me=rows.find(r=>r.id===access.employeeId);
    const unattachedSecondary=row.membershipSlot>0&&!row.reportsTo&&positions.permissionRole(me?.position)==='Business Manager'&&sameScope(me,row);
    return !!me&&(unattachedSecondary||descendants(me.id,rows).has(row.id))&&(access.editablePositions||[]).includes(normalize(row.position))&&row.station===access.station&&row.account===access.account;
  }
  function canDelete(row,access,rows){
    if(!row||!access||row.isServerOwner||row.id===access.employeeId||!canEdit(row,access,rows))return false;
    if(access.isServerOwner&&access.mode==='admin')return true;
    if(row.membershipSlot>0||!sameScope(row.mainScope||row,access))return false;
    const actor=rows.find(person=>person.id===access.employeeId),level=rank(actor?.position);
    return !actor?.accountDisabled&&level>=0&&(level<=rank('Business Manager')||positions.permissionRole(actor?.position)==='Business Manager')&&!row.isAdministrator&&rank(row.position)>level;
  }
  function titlesFor(row,access,rows){
    if(!canEdit(row,access,rows))return [normalize(row.position)];
    const candidates=access.mode==='admin'?(row.station==='HQ'||row.account==='HQ'?positions.selectablePositions:[...stationTitles,'Safety Advocate']):access.editablePositions||[];
    // Every permitted title is offered; the reporting line is checked when the change is saved.
    return candidates;
  }
  // `index` is an optional childIndex(rows) the caller already built for these same rows.
  function validateLine(row,managerId,rows,index){
    try{return checkLine(row,managerId,rows,index);}catch(error){
      // The manager may lead this account through a 2nd or 3rd account. Check again with that
      // account's people in place, as the account's own chart shows them.
      const manager=!isGroup(managerId)&&rows.find(person=>person.id===managerId);
      if(!manager||sameScope(manager,row)||!belongsTo(manager,row))throw error;
      const members=rows.map(person=>person.id!==row.id&&!sameScope(person,row)&&belongsTo(person,row)?{...person,station:row.station,account:row.account}:person);
      checkLine(row,managerId,members,index||childIndex(rows));
      return checkLine(row,managerId,members);
    }
  }
  function checkLine(row,managerId,rows,index){
    if(!managerId)return '';
    let below=null;const isBelow=id=>(below||(below=descendantsIn(index||childIndex(rows),row.id))).has(id);
    if(isGroup(managerId)){
      const allowed=managerTitles(row,rows),managers=reportingManagers({...row,reportsTo:managerId},rows);
      if(!allowed||!managers.length||managers.some(manager=>!sameScope(manager,row)||!allowed.includes(normalize(manager.position))))throw Error('Choose an available reporting team in this employee’s account.');
      if(managers.some(manager=>manager.id===row.id||isBelow(manager.id)))throw Error('A reporting line cannot create a cycle.');
      return managerId;
    }
    if(managerId===row.id||isBelow(managerId))throw Error('A person cannot report to themselves or someone below them.');
    const manager=rows.find(r=>r.id===managerId);if(!manager||manager.accountDisabled)throw Error('Choose an existing manager.');
    const allowed=managerTitles(row,rows);
    // An account head with no higher account title in the account (e.g. a Senior Supervisor running it) may report to station management.
    const stationHead=allowed&&rank(manager.position)>=0&&rank(manager.position)<rank('Business Manager')&&[row.station,'HQ','HEADQUARTER','HEADQUARTERS'].includes(String(manager.station||'').toUpperCase())&&!rows.some(other=>other.id!==row.id&&!other.accountDisabled&&sameScope(other,row)&&allowed.includes(normalize(other.position)));
    if(allowed&&!stationHead&&(!sameScope(row,manager)||!allowed.includes(normalize(manager.position))))throw Error('Choose the reporting manager required by this account’s reporting order.');
    if(rank(manager.position)>=0&&rank(row.position)>=0&&rank(manager.position)>=rank(row.position))throw Error('The reporting manager must hold a higher title.');
    return managerId;
  }
  function managersFor(row,access,rows){const managers=rows.filter(manager=>{if(manager.accountDisabled)return false;if(access.mode!=='admin'&&(!belongsTo(manager,row)||manager.id!==access.employeeId&&!canEdit(manager,access,rows)))return false;try{validateLine(row,manager.id,rows);return true;}catch{return false;}});
    for(const title of managerTitles(row,rows)||[]){if(!teamTitles.includes(title))continue;const id=teamKey(row,title);try{validateLine(row,id,rows);const members=reportingManagers({...row,reportsTo:id},rows);if(access.mode==='admin'||members.some(manager=>manager.id===access.employeeId||canEdit(manager,access,rows)))managers.unshift({id,name:'All '+title+'s · '+members.map(member=>member.name).join(', '),position:title+' team',station:row.station,account:row.account});}catch{}}

    return managers;
  }
  function insertionPlan(targetId,position,name,access,rows){
    const targets=isGroup(targetId)?rows.filter(row=>memberTeam(row)===targetId):rows.filter(row=>row.id===targetId);
    if(!targets.length||targets.some(row=>!canEdit(row,access,rows)))throw Error('Choose people below you in your reporting line.');
    const first=targets[0];if(targets.some(row=>row.reportsTo!==first.reportsTo))throw Error('This team has different managers. Align its reporting line before inserting a level.');
    if(first.station!=='HQ'&&first.account!=='HQ'&&rank(position)<0)throw Error('Choose a station operations title for this account.');
    if(!first.reportsTo)throw Error('Assign a reporting manager before inserting a level.');
    const managers=reportingManagers(first,rows);if(!managers.length)throw Error('The reporting manager is outside this view.');
    if(!positions.valid(position)||(access.mode!=='admin'&&!(access.editablePositions||[]).includes(normalize(position))))throw Error('Choose a permitted title below your own.');
    if(managers.some(manager=>rank(manager.position)>=0&&rank(position)>=0&&rank(manager.position)>=rank(position))||targets.some(target=>rank(target.position)>=0&&rank(position)>=0&&rank(position)>=rank(target.position)))throw Error('Choose a title between the reporting manager and this team.');
    if(!String(name||'').trim())throw Error('Enter the new employee’s name.');
    return {targets:targets.map(row=>row.id),employee:{name:String(name).trim(),position,station:first.station,account:first.account,reportsTo:first.reportsTo,nickname:'',companyEmail:''}};
  }
  function assignable(row,access,rows){return canEdit(row,access,rows)||!!row?.unassigned&&row.id!==access?.employeeId&&(access?.mode==='admin'||!row.isAdministrator&&(access?.editablePositions||[]).includes(normalize(row.position))&&row.station===access.station&&row.account===access.account);}
  function mainAccountPlan(id,changes,access,rows,vacancyId){
    const original=rows.find(row=>row.id===id);
    if(!original||access?.mode!=='admin'||!canEdit(original,access,rows))throw Error('Only an administrator can change main accounts.');
    const moved={...original,...changes,additionalAccounts:(changes.additionalAccounts||original.additionalAccounts||[]).filter(scope=>!sameScope(scope,changes))};
    if(sameScope(original,moved))throw Error('Choose a different Main Account.');
    if(original.station!==moved.station&&!changes.workspaceStations?.includes(moved.station))throw Error('Assign the destination station before moving the Main account.');
    if(!vacancyId||rows.some(row=>row.id===vacancyId))throw Error('Choose a unique vacant position.');
    const target=rows.find(row=>row.id!==id&&row.createdForOrganization&&!String(row.name||'').trim()&&sameScope(row,moved)&&normalize(row.position)===normalize(moved.position)&&!row.loginId);
    // A vacancy holds only the position and its reporting line, never personal or login data.
    const vacancy={id:vacancyId,name:'',nickname:'',email:'',companyEmail:'',phone:'',code:'',discordId:'',loginId:'',pbbId:'',pbbExpiry:'',pbbMscId:'',pbbMscExpiry:'',attach:false,detach:false,spotter:false,position:original.position,station:original.station,account:original.account,additionalAccounts:[],membershipReporting:[],reportsTo:original.reportsTo||'',createdForOrganization:true,isInserted:!!original.isInserted,unassigned:!!original.unassigned};
    const secondary=(original.membershipReporting||[]).find(scope=>sameScope(scope,moved));
    moved.reportsTo=target?target.reportsTo:secondary?secondary.reportsTo:moved.reportsTo;
    if(isGroup(moved.reportsTo))moved.reportsTo=reportingTeam(moved);
    moved.createdForOrganization=false;moved.isInserted=!!target?.isInserted;moved.unassigned=false;
    moved.membershipReporting=(moved.membershipReporting||[]).filter(scope=>(moved.additionalAccounts||[]).some(value=>sameScope(scope,value)));
    const employees=rows.filter(row=>row.id!==target?.id).map(row=>{
      if(row.id===id)return moved;
      return {...row,reportsTo:row.reportsTo===id&&sameScope(row,original)?vacancyId:target&&row.reportsTo===target.id?id:row.reportsTo,membershipReporting:(row.membershipReporting||[]).map(scope=>({...scope,reportsTo:scope.reportsTo===id&&sameScope(scope,original)?vacancyId:target&&scope.reportsTo===target.id?id:scope.reportsTo}))};
    });
    employees.push(vacancy);
    // Empty destination accounts can await a manager without blocking the move.
    if(isGroup(moved.reportsTo)&&!reportingManagers(moved,employees).length)moved.reportsTo='';
    moved.unassigned=!moved.reportsTo;
    validateLine(moved,moved.reportsTo,employees);
    validateLine(vacancy,vacancy.reportsTo,employees);
    for(const row of employees)if(row.id!==id&&row.id!==vacancyId&&(row.reportsTo===id||row.reportsTo===vacancyId))validateLine(row,row.reportsTo,employees);
    return {employees,selectedId:id,vacancyId,removedId:target?.id};
  }
  function assignmentPlan(targetId,sourceId,access,rows){
    const target=rows.find(row=>row.id===targetId),source=rows.find(row=>row.id===sourceId);
    if(!canEdit(target,access,rows)||!assignable(source,access,rows)||sourceId===targetId)throw Error('Choose an employee you can manage for this position.');
    if(!target.reportsTo)throw Error('Assign a reporting manager to this position first.');
    if(access.mode!=='admin'&&!(access.editablePositions||[]).includes(normalize(target.position)))throw Error('This title is above your management responsibility.');
    if(descendants(source.id,rows).size)throw Error('Reassign this employee’s direct reports before moving them to another position.');
    const moved={...source,position:target.position,station:target.station,account:target.account,reportsTo:target.reportsTo,unassigned:false,isInserted:!!target.isInserted,createdForOrganization:false};
    if(source.station!==target.station||source.account!==target.account)moved.additionalAccounts=(source.additionalAccounts||[]).filter(scope=>scope.station!==target.station||scope.account!==target.account);
    let next=rows.filter(row=>!(row.id===target.id&&target.createdForOrganization)).map(row=>row.id===source.id?moved:row.id===target.id?{...row,reportsTo:'',unassigned:true,isInserted:false}:row.reportsTo===target.id?{...row,reportsTo:source.id}:row);
    // An employee promoted from this team must not become their own report.
    next=next.map(row=>row.id!==source.id&&row.reportsTo===target.id?{...row,reportsTo:source.id}:row);
    validateLine(moved,moved.reportsTo,next);for(const row of next)if(row.reportsTo)validateLine(row,row.reportsTo,next);
    return {employees:next,selectedId:source.id};
  }
  function removalPlan(id,access,rows){
    const target=rows.find(row=>row.id===id);if(!target?.isInserted||!canEdit(target,access,rows))throw Error('Only an added level within your responsibility can be removed.');
    if(!target.reportsTo)throw Error('Assign a reporting manager before removing this level.');
    const next=rows.filter(row=>!(row.id===id&&target.createdForOrganization)).map(row=>row.id===id?{...row,reportsTo:'',unassigned:true,isInserted:false}:row.reportsTo===id?{...row,reportsTo:target.reportsTo}:row);
    for(const row of next)if(row.reportsTo)validateLine(row,row.reportsTo,next);
    return {employees:next};
  }
  return {managerTitles,teamKey,teamTitles,sameScope,membershipIndex,membershipView,forWorkspace,applyDefaultReporting,descendants,canEdit,canDelete,titlesFor,validateLine,managersFor,rank,supervisorGroup,reportingTeam,memberTeam,teamTitleFor,isGroup,reportingManagers,insertionPlan,mainAccountPlan,assignmentPlan,removalPlan,assignable};
});



