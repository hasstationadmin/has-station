(() => {
  const $=selector=>document.querySelector(selector), model=window.organizationModel;
  const organizationOnly=/\/(?:has\/)?organization(?:\.html)?$/.test(location.pathname);
  const preview=['127.0.0.1','localhost','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).get('preview')==='1';
  if(new URLSearchParams(location.search).get('embedded')==='1'){document.documentElement.classList.add('hr-embedded');const style=document.createElement('style');style.textContent='.hr-embedded,.hr-embedded body{height:100%;margin:0;overflow:hidden}.hr-embedded body{background:transparent}.hr-embedded body:has(#person-dialog[open])>*:not(dialog):not(script){visibility:hidden}.hr-embedded #person-dialog{position:fixed;inset:0;margin:0;width:100%;max-width:none;height:100dvh;max-height:100dvh;border:0;border-radius:24px}.hr-embedded #person-dialog::backdrop{background:#eef5ff}.hr-embedded #close-person{visibility:hidden}.hr-embedded #person-dialog{box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain}.hr-embedded #person-form{box-sizing:border-box}.hr-embedded #person-dialog,.hr-embedded #person-form,.hr-embedded .hr-permission-person-list{scrollbar-width:none;-ms-overflow-style:none}.hr-embedded #person-dialog::-webkit-scrollbar,.hr-embedded #person-form::-webkit-scrollbar,.hr-embedded .hr-permission-person-list::-webkit-scrollbar{display:none;width:0;height:0}';document.head.append(style);}
  const safetyStyle=document.createElement('style');safetyStyle.textContent='.safety-pbb-only #person-dialog>.hr-assignment-panel,.safety-pbb-only #person-dialog>.hr-editor-side{display:none!important}';document.head.append(safetyStyle);
  const storageKey='has-hr-design-v1';
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let accountEditorHost=null;
  let permissionManager=false,personDirty=false,profileDirty=false;
  let permissionStation='',permissionAccount='';
  let data={employees:[],accounts:[],access:null},user=null,scope='all',selected=null,zoom=1,view='chart',saving=false,loaded=false;
  let activeStation='LAX';
  const collapsed=new Set();
  let assignmentId=null,mergeId=null,reportingWorkspace=null;
  const titleCache=new Map();
  const key=row=>row.station+'|'+row.account;
  const initials=name=>name.split(/\s+/).slice(0,2).map(part=>part[0]||'').join('').toUpperCase();
  const label=value=>value==='all'?'All workspaces':value==='HQ|HQ'?'Headquarters':value.startsWith('station:')?value.slice(8)+' · All accounts':value.endsWith('|')?value.slice(0,-1)+' · Station only':value.replace('|',' / ');
  function role(){
    if(!preview)return data.access;
    const value=$('#demo-role').value;
    return value==='admin'?{mode:'admin',employeeId:'account-MU',canManagePending:true}:{mode:'business-manager',employeeId:value==='bm'?'account-MU':'MU-sup-1',station:'LAX',account:'MU',editablePositions:value==='bm'?['Duty Manager','Senior Supervisor','Supervisor','Lead','Agent']:['Lead','Agent']};
  }
  const canManageAccounts=()=>role()?.mode==='admin'||role()?.canManageAccounts===true;
  const chartScope=()=>scope.startsWith('station:')?{station:scope.slice(8),account:''}:scope!=='all'&&scope!=='HQ|HQ'?{station:scope.split('|')[0],account:scope.split('|')[1]}:null;
  const chartRow=row=>model.membershipView(row,data.employees,chartScope());
  const accessProfileIds=()=>data.access?.profileEditableEmployeeIds;
  function reportingContext(){const row=data.employees.find(value=>value.id===selected),rows=model.forWorkspace(data.employees,reportingWorkspace),shown=rows.find(value=>value.id===selected),access={...role(),...(reportingWorkspace||{})};return {row,shown,rows,access,secondary:shown?.membershipSlot>0,editable:model.canEdit(shown,access,rows)};}
  const stationRows=()=>data.employees.filter(row=>row.stationOnly||row.station==='HQ'?row.station===activeStation:employeeAccountGroups.memberships(row).some(value=>value.station===activeStation));
  function scopedRows(){return stationRows().filter(row=>scope==='all'||scope.startsWith('station:')||(row.stationOnly||(scope==='HQ|HQ'?employeeAccountGroups.isHeadquarter(row):employeeAccountGroups.memberships(row).some(account=>key(account)===scope))));}
  function contextFor(workspace){
    const local=data.employees.filter(row=>row.stationOnly?row.station===activeStation:model.sameScope(row,workspace)||employeeAccountGroups.memberships(row).some(value=>model.sameScope(value,workspace)));
    const projected=model.forWorkspace(local,workspace),rows=projected.filter(row=>row.station===activeStation&&(workspace.account?(!row.stationOnly&&model.sameScope(row,workspace)):row.stationOnly)),ids=new Set(rows.map(row=>row.id));
    for(let index=0;index<rows.length;index++)for(const manager of model.reportingManagers(rows[index],projected))if(manager.station===activeStation&&!ids.has(manager.id)){ids.add(manager.id);rows.push(manager);}
    return rows;
  }  function stationChartRows(){
    const wholeStation=scope==='all'||scope.startsWith('station:');
    const workspaces=wholeStation?(data.accounts||[]).filter(value=>value.station===activeStation):[{station:scope.split('|')[0],account:scope.split('|')[1]}];
    const merged=new Map();
    if(wholeStation)for(const row of data.employees.filter(row=>row.stationOnly&&row.station===activeStation))merged.set(row.id,{...row,employeeId:row.id});
    for(const workspace of workspaces){
      const members=contextFor(workspace),identities=new Map(members.map(row=>[row.id,row.stationOnly||!row.membershipSlot?row.id:'chart-membership:'+JSON.stringify([row.id,row.station,row.account])]));
      for(const row of members){const id=identities.get(row.id);merged.set(id,{...row,id,employeeId:row.id,chartWorkspace:row.stationOnly?null:workspace,reportsTo:identities.get(row.reportsTo)||row.reportsTo});}
    }
    return [...merged.values()];
  }
  function collapseAccountBranches(){
    if(scope!=='all'&&!scope.startsWith('station:'))return;
    const rows=groupedRows(stationChartRows()),byId=new Map(rows.map(row=>[row.id,row]));
    for(const row of rows){const parent=byId.get(row.reportsTo);if(!row.stationOnly&&(!parent||parent.stationOnly)&&rows.some(child=>child.reportsTo===row.id))collapsed.add(row.id);}
  }
  function avatar(row){return `<span class="org-avatar tone-${row.id.length%4}" aria-hidden="true">${escape(initials(row.name||row.nickname||'?'))}${row.avatar?'<img class="org-avatar-photo" src="'+escape(row.avatar)+'" alt="" loading="lazy">':''}</span>`;}
  document.addEventListener('error',event=>{if(event.target.matches?.('.org-avatar-photo'))event.target.remove();},true);
  function card(row){const current=role(),match=$('#org-search').value.trim().toLowerCase(),matches=(!match||(row.name+' '+(row.nickname||'')+' '+row.position).toLowerCase().includes(match));return `<button type="button" ${organizationOnly&&!current?.canOpenPersonnel?'disabled aria-disabled="true"':''} class="org-card${(row.employeeId||row.id)===current?.employeeId?' is-you':''}${selected===(row.employeeId||row.id)?' is-selected':''}${model.rank(row.position)>=0&&model.rank(row.position)<6||row.position==='President'?' is-senior':''}${match?(matches?' is-match':' is-dim'):''}" data-person="${escape(row.employeeId||row.id)}" data-chart-workspace="${escape(row.chartWorkspace?key(row.chartWorkspace):'')}" aria-label="${escape(row.name+', '+row.position+((row.employeeId||row.id)===current?.employeeId?', You':''))}">${avatar(row)}${row.membershipSlot?'<span class="org-membership-badge">'+(row.membershipSlot===1?'2nd Acc':'3rd Acc')+'</span>':''}${(row.employeeId||row.id)===current?.employeeId?'<span class="org-you"><span aria-hidden="true">●</span> YOU</span>':''}<strong>${escape(row.name||row.nickname||(row.createdForOrganization?'Vacant · Assign employee':'Unnamed employee'))}</strong>${row.unassigned?'<span class="org-pending-line">Reporting manager · To be assigned</span>':''}<span class="org-title">${escape(employeePositions.normalize(row.position))}</span><span class="org-location">${escape(row.station==='HQ'?'HEADQUARTERS':row.station+(row.stationOnly?' · Station only':' / '+(row.account==='REGION'?'STATION OPERATIONS':row.account)))}</span></button>`;}
  function renderNode(row,rows,path=new Set()){
    if(path.has(row.id))return '';const next=new Set([...path,row.id]),children=rows.filter(r=>r.reportsTo===row.id&&!next.has(r.id));
    const anchor=row.members?`<div class="org-team-group org-anchor"><span class="org-team-label">${escape(row.teamLabel||row.position.toUpperCase()+' TEAM')}</span><div class="org-team-members">${row.members.map(member=>card(member)).join('')}</div><span class="org-team-note">${escape(row.teamNote||row.position+'s in this account')}</span></div>`:card(row).replace('class="org-card','class="org-anchor org-card');
    const insert=row.reportsTo&&rows.some(parent=>parent.id===row.reportsTo)&&!row.unassigned&&!row.membershipSlot&&insertionTitles(row.employeeId||row.id).length?`<button type="button" class="org-insert-on-line" data-insert-target="${escape(row.employeeId||row.id)}" aria-label="Insert a level above ${escape(row.name)}" title="Insert a level above ${escape(row.name)}">＋</button>`:'';
    const poolTitle=children.length&&children.every(child=>['Agent','Lead'].includes(child.position))?'AGENT & LEAD TEAM':children.length>1&&children.every(child=>child.position==='Business Manager')?'BUSINESS MANAGER TEAM':'';
    const expanded=children.some(child=>!collapsed.has(child.id)&&rows.some(report=>report.reportsTo===child.id));
    const content=collapsed.has(row.id)?'':children.map(child=>renderNode(child,rows,next)).join('');
    const branch=poolTitle?`<ul class="org-list org-pooled-branch"><li><div class="org-team-group org-peer-pool org-anchor"><span class="org-team-label">${poolTitle}</span><ul class="org-pool-members${expanded?' is-expanded':''}">${content}</ul></div></li></ul>`:`<ul class="org-list">${content}</ul>`;
    return `<li>${insert}${anchor}${children.length?`<button type="button" class="org-expand" data-expand="${escape(row.id)}" aria-expanded="${!collapsed.has(row.id)}">${children.length} ${row.members?'team members':'direct report'+(children.length===1?'':'s')} <span aria-hidden="true">${collapsed.has(row.id)?'+':'−'}</span></button>${collapsed.has(row.id)?'':branch}`:''}</li>`;

  }
  function groupedRows(rows){
    const groups=new Map();
    for(const row of rows.filter(r=>model.teamTitles.includes(employeePositions.normalize(r.position)))){
      const id=model.memberTeam(row);if(!groups.has(id))groups.set(id,{id,members:[]});groups.get(id).members.push(row);
    }
    const memberIds=new Map([...groups.values()].flatMap(group=>group.members.map(member=>[member.id,group.id])));
    const parentOf=row=>memberIds.get(row.reportsTo)||row.reportsTo||'';
    // Combine the two supervisor titles only when both report to the same upper manager.
    for(const senior of [...groups.values()].filter(group=>employeePositions.normalize(group.members[0].position)==='Senior Supervisor')){
      const first=senior.members[0],supervisorId=model.supervisorGroup(first),supervisors=groups.get(supervisorId),parent=parentOf(first);
      if(!supervisors||!parent||!rows.some(row=>row.id===parent)&&!groups.has(parent))continue;
      if(![...senior.members,...supervisors.members].every(row=>parentOf(row)===parent))continue;
      const id='chart-supervision:'+JSON.stringify([first.station,first.account,parent]);
      const combined={id,members:[...senior.members,...supervisors.members],teamLabel:'SUPERVISOR TEAM',teamNote:'Senior Supervisors and Supervisors in this account'};
      groups.delete(senior.id);groups.delete(supervisorId);groups.set(id,combined);
      memberIds.set(senior.id,id);memberIds.set(supervisorId,id);
      for(const member of combined.members)memberIds.set(member.id,id);
    }
    for(const group of groups.values())memberIds.set(group.id,group.id);
    return [...rows.filter(row=>!memberIds.has(row.id)).map(row=>({...row,reportsTo:memberIds.get(row.reportsTo)||row.reportsTo})),...[...groups.values()].map(group=>{
      const first=group.members[0];return {...group,name:group.teamNote?'Supervisors and Senior Supervisors':employeePositions.normalize(first.position)+' team',position:employeePositions.normalize(first.position),station:first.station,account:first.account,reportsTo:memberIds.get(first.reportsTo)||first.reportsTo};
    })];
  }
  function drawConnections(){if($('#person-dialog').open)return;for(const surface of [...$('#org-tree').querySelectorAll('.org-station-tree'),...$('#org-unassigned').querySelectorAll('.org-unassigned-tree')])drawSurfaceConnections(surface);}
  function drawSurfaceConnections(tree){
    tree.querySelector('.org-connectors')?.remove();
    if(!tree.getClientRects().length)return;
    const viewportWidth=tree.parentElement.clientWidth;
    const available=Math.max(1,(viewportWidth-52)/zoom);
    for(const grid of tree.querySelectorAll('.org-member-grid,.org-pool-members:not(.is-expanded)')){const card=grid.querySelector('.org-card'),cardWidth=card?card.getBoundingClientRect().width/zoom:182,columns=grid.matches('.org-pool-members')?Math.max(1,Math.min(5,grid.children.length)):Math.max(1,Math.min(5,Math.floor((available+20)/(cardWidth+20))));grid.style.setProperty('--org-member-columns',String(columns));}
    const bounds=tree.getBoundingClientRect(),scale=zoom,width=bounds.width/scale,height=bounds.height/scale;
    const point=(element,bottom)=>{const rect=element.getBoundingClientRect();return {x:(rect.left+rect.width/2-bounds.left)/scale,y:((bottom?rect.bottom:rect.top)-bounds.top)/scale};};
    const paths=[];
    for(const li of tree.querySelectorAll('li')){
      const parent=li.querySelector(':scope > .org-anchor'),children=[...li.querySelectorAll(':scope > .org-list > li > .org-anchor')];if(!parent||!children.length)continue;
      const from=point(parent,true),targets=children.map(child=>point(child,false));
      const grid=li.querySelector(':scope > .org-member-grid');
      const rows=[];targets.forEach((target,index)=>{let row=rows.find(row=>Math.abs(row.y-target.y)<2);if(!row){row={y:target.y,indices:[]};rows.push(row);}row.indices.push(index);});rows.sort((a,b)=>a.y-b.y);
      const firstBusY=rows[0].y-28;paths.push(`M ${from.x} ${from.y} V ${firstBusY}`);
      let railX=null;
      if(grid&&rows.length>1){const left=Math.min(...children.map(child=>(child.getBoundingClientRect().left-bounds.left)/scale));railX=left-14;paths.push(`M ${railX} ${firstBusY} H ${from.x}`,`M ${railX} ${firstBusY} V ${rows.at(-1).y-28}`);}
      for(const row of rows){const busY=row.y-28,xs=row.indices.map(index=>targets[index].x),minX=railX===null?Math.min(from.x,...xs):railX,maxX=grid?Math.max(...xs):Math.max(from.x,...xs);if(minX!==maxX)paths.push(`M ${minX} ${busY} H ${maxX}`);
        for(const index of row.indices){const target=targets[index],child=children[index];paths.push(`M ${target.x} ${busY} V ${target.y}`);const button=child.parentElement.querySelector(':scope > .org-insert-on-line');if(!button)continue;const liBounds=child.parentElement.getBoundingClientRect();button.style.left=(target.x-(liBounds.left-bounds.left)/scale)+'px';button.style.top=(busY-(liBounds.top-bounds.top)/scale-button.offsetHeight/2)+'px';}
      }
    }
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('org-connectors');svg.setAttribute('aria-hidden','true');svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',paths.join(' '));svg.append(path);tree.prepend(svg);
  }
  $('#hr-account-status').insertAdjacentHTML('beforebegin', '<button type="button" class="hr-pending-link" data-back-stations hidden>← All stations</button>');
  const backStations=$('[data-back-stations]');
  function render(){document.body.classList.toggle('safety-pbb-only',!!data.access?.pbbOnly);data.employees=model.applyDefaultReporting(data.employees);
    $('#hr-permissions').hidden=organizationOnly||!loaded||!role()||!!role()?.pbbOnly;if(permissionManager)renderPermissionPeople();
    $('#add-hr-account').hidden=!canManageAccounts();
    window.employeeAdminState={...data,access:role()};window.dispatchEvent(new CustomEvent('employee-admin-state',{detail:window.employeeAdminState}));
    $('#hr-pending-link').hidden=!(role()?.mode==='admin'&&role()?.canManagePending===true);
    if(loaded&&!permissionManager&&new URLSearchParams(location.search).get('person')&&!requestedPersonOpened)openRequestedPerson();
    if($('#person-dialog').open)return;
    if(!organizationOnly&&$('#hr-admin-content').hidden&&!permissionManager)return;
    const rows=scopedRows();
    $('#people-count').textContent=rows.length;
    $('#team-count').textContent=rows.filter(r=>r.reportsTo).length;
    $('#chart-heading').textContent=(activeStation==='HQ'?'Headquarters':activeStation)+' · '+(scope==='all'||scope.startsWith('station:')?'All accounts':label(scope));
    $('#chart-description').textContent='One connected chart for this station. Choose an account to focus on its branch, or expand a team below.';
    renderStationNavigation();
    const query=$('#org-search').value.trim().toLowerCase();
    let display=groupedRows(stationChartRows());
    if(query){const ids=new Set();for(const row of display.filter(r=>(r.name+' '+(r.nickname||'')+' '+r.position+' '+(r.members||[]).map(member=>member.name+' '+(member.nickname||'')+' '+member.position).join(' ')).toLowerCase().includes(query))){ids.add(row.id);let parent=row.reportsTo,seen=new Set();while(parent&&!seen.has(parent)){seen.add(parent);const manager=display.find(r=>r.id===parent);if(!manager)break;ids.add(parent);collapsed.delete(parent);parent=manager.reportsTo;}}display=display.filter(row=>ids.has(row.id));}
    const ids=new Set(display.map(row=>row.id)),roots=display.filter(row=>!row.reportsTo||!ids.has(row.reportsTo));
    $('#org-tree').innerHTML=display.length?`<div class="org-station-scroll org-account-scroll"><div class="org-station-tree"><ul class="org-list">${roots.map(row=>renderNode(row,display)).join('')}</ul></div></div>`:'';
    $('#org-unassigned').innerHTML='';
    $('#hr-status').textContent=!loaded?'Sign in to view your organization.':!rows.length?'No employees are available in this station.':!display.length?'No people match your search.':'';
    $('#org-canvas').hidden=!display.length;
    const accountsByStation=new Map();
    for(const account of data.accounts||[]){
      if(!accountsByStation.has(account.station))accountsByStation.set(account.station,[]);
      accountsByStation.get(account.station).push(account);
    }
    const priority=['LAX','HQ'];
    const stations=[...priority.filter(station=>accountsByStation.has(station)),
      ...[...accountsByStation.keys()].filter(station=>!priority.includes(station)).sort((a,b)=>a.localeCompare(b))];
    const accountList=$('#org-accounts');
    const selected=accountList.dataset.station;
    backStations.hidden=!accountsByStation.has(selected);
    if(backStations.hidden){
      accountList.innerHTML=`<section class="hr-account-region"><div>${stations.map((station,index)=>{
        const count=accountsByStation.get(station).length;
        return `<button type="button" class="hr-account-card" data-station-index="${index}"><small>STATION</small><strong>${escape(station==='HQ'?'Headquarter':station)}</strong><span>${count} ${count===1?'account':'accounts'}</span><em>View accounts →</em></button>`;
      }).join('')}</div></section>`;
      accountList.querySelectorAll('[data-station-index]').forEach(button=>button.onclick=()=>{
        accountList.dataset.station=stations[Number(button.dataset.stationIndex)];
        render();
        backStations.focus();
      });
    }else{
      const accounts=accountsByStation.get(selected);
      accountList.innerHTML=`<section class="hr-account-region"><h3>${escape(selected==='HQ'?'Headquarter':selected)}</h3><div>${accounts.map(account=>{
        const count=account.employeeCount??data.employees.filter(r=>key(r)===key(account)||(r.additionalAccounts||[]).some(other=>key(other)===key(account))).length;return `<article class="hr-account-card"><button type="button" class="hr-account-open" data-scope="${escape(key(account))}"><small>${account.station==='HQ'?'HEADQUARTERS':'STATION / ACCOUNT'}</small><strong>${escape(label(key(account)))}</strong><span>${count} ${count===1?'person':'people'}</span><em>Explore team →</em></button>${canManageAccounts()&&account.station!=='HQ'?`<button type="button" class="hr-account-delete" data-delete-scope="${escape(key(account))}" ${count?'disabled title="Move all employees and account memberships before deleting"':''}>Delete account</button>`:''}</article>`;
      }).join('')}</div></section>`;
      backStations.onclick=()=>{
        delete accountList.dataset.station;
        render();
        accountList.querySelectorAll('[data-station-index]')[stations.indexOf(selected)]?.focus();
      };
    }
    applyZoom();
  }
  const stationOptions=()=>[...new Set((data.accounts||[]).map(row=>row.station))].sort((a,b)=>a==='LAX'?-1:b==='LAX'?1:a.localeCompare(b));
  function renderStationNavigation(){
    const stations=stationOptions();
    $('#org-stations').innerHTML=stations.map(station=>`<button type="button" data-org-station="${escape(station)}" aria-current="${station===activeStation?'page':'false'}">${escape(station==='HQ'?'Headquarters':station)}</button>`).join('');
    $('#org-all-workspaces').setAttribute('aria-pressed',String(scope==='all'));
    $('#org-station-page').textContent=(stations.indexOf(activeStation)+1)+' / '+stations.length;
    $('#org-prev-station').disabled=stations.indexOf(activeStation)<=0;
    $('#org-next-station').disabled=stations.indexOf(activeStation)>=stations.length-1;
  }
  function populateScopes(){
    const stations=stationOptions();if(!stations.includes(activeStation))activeStation=stations[0]||'LAX';
    const values=['all',...stations.map(station=>'station:'+station),...(data.accounts||[]).map(key)];
    if(!values.includes(scope))scope='all';
    $('#org-scope').innerHTML=values.map(value=>`<option value="${escape(value)}">${escape(label(value))}</option>`).join('');$('#org-scope').value=scope;
  }
  function currentOrganizationScope(explicit){
    const candidates=[explicit],params=new URLSearchParams(location.search);
    if(params.get('station')&&params.get('account'))candidates.push({station:params.get('station'),account:params.get('account')});
    try{candidates.push(JSON.parse(window.workspaceHeaders?.()['X-Workspace-Account']||'null'));}catch{}
    try{candidates.push(JSON.parse(sessionStorage.getItem('workspace-account:'+user?.uid)||'null'));}catch{}
    candidates.push(window.workspaceProfile?.profile);
    const candidate=candidates.find(value=>value?.station&&value?.account&&(data.accounts||[]).some(account=>model.sameScope(value,account)));
    return candidate?key((data.accounts||[]).find(account=>model.sameScope(candidate,account))):(data.accounts?.[0]?key(data.accounts[0]):'all');
  }
  window.addEventListener('workspace-account-ready',event=>{if(organizationOnly&&loaded&&event.detail?.scope)chooseScope(currentOrganizationScope(event.detail.scope));});
  function chooseScope(value){scope=value;if(value!=='all')activeStation=value.startsWith('station:')?value.slice(8):value.split('|')[0];$('#org-scope').value=value;collapsed.clear();collapseAccountBranches();zoom=1;$('#org-chart-panel').classList.remove('is-org-fitted');render();$('#org-canvas').scrollTop=0;}
  $('#org-all-workspaces').onclick=()=>chooseScope('all');
  $('#org-stations').onclick=event=>{const button=event.target.closest('[data-org-station]');if(button){activeStation=button.dataset.orgStation;chooseScope('all');}};
  for(const [id,offset] of [['org-prev-station',-1],['org-next-station',1]])$('#'+id).onclick=()=>{const stations=stationOptions(),station=stations[stations.indexOf(activeStation)+offset];if(station){activeStation=station;chooseScope('all');}};
  function setView(value){view=value;for(const [name,panel] of [['chart','org-chart-panel'],['accounts','org-accounts-panel']]){const button=$('#'+name+'-tab');button.setAttribute('aria-selected',String(value===name));button.tabIndex=value===name?0:-1;$('#'+panel).hidden=value!==name;}$('#org-search').disabled=value!=='chart';}
  function applyZoom(){$('#org-tree').style.zoom=String(zoom);$('#org-unassigned').querySelectorAll('.org-unassigned-tree').forEach(surface=>surface.style.zoom=String(zoom));$('#zoom-reset').textContent=Math.round(zoom*100)+'%';requestAnimationFrame(drawConnections);}
  function fitChart(){
    const surfaces=[$('#org-tree'),...$('#org-unassigned').querySelectorAll('.org-unassigned-tree')].filter(surface=>surface.getClientRects().length&&surface.querySelector('.org-card'));
    if(!surfaces.length)return;
    $('#org-chart-panel').classList.add('is-org-fitted');
    const fit=passes=>{
      drawConnections();
      let widthScale=1,totalHeight=0;
      for(const surface of surfaces){
        const list=surface.querySelector(':scope > .org-list');if(!surface.isConnected||!list)return;const bounds=list.getBoundingClientRect();
        widthScale=Math.min(widthScale,Math.max(1,surface.parentElement.clientWidth-56)/(bounds.width/zoom));
        totalHeight+=bounds.height/zoom;
      }
      const height=Math.max(300,Math.min(650,innerHeight-220));
      zoom=Math.min(1,widthScale);applyZoom();
      requestAnimationFrame(()=>{
        if(passes>1){fit(passes-1);return;}
        for(const surface of surfaces){if(surface.isConnected){surface.parentElement.scrollLeft=0;surface.parentElement.scrollTop=0;}}
      });
    };
    requestAnimationFrame(()=>fit(3));
  }
  const chartPanel=$('#org-chart-panel');let drag=null,blockChartClickUntil=0;
  const chartViewport=target=>target.closest('.org-account-scroll,.hr-unassigned > div');
  chartPanel.addEventListener('pointerdown',event=>{
    const viewport=chartViewport(event.target);
    if(!viewport||event.button!==0||event.pointerType==='touch')return;
    blockChartClickUntil=0;
    if(event.target.closest('input,textarea,select,a'))return;
    drag={viewport,pointerId:event.pointerId,x:event.clientX,y:event.clientY,left:viewport.scrollLeft,top:viewport.scrollTop,moved:false};
  });
  chartPanel.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<5)return;
    if(!drag.moved){drag.moved=true;drag.viewport.classList.add('is-panning');drag.viewport.setPointerCapture(event.pointerId);}
    event.preventDefault();drag.viewport.scrollLeft=drag.left-dx;drag.viewport.scrollTop=drag.top-dy;
  });
  function endChartDrag(event){
    if(!drag||event.pointerId!==drag.pointerId)return;
    const current=drag;drag=null;current.viewport.classList.remove('is-panning');
    if(current.moved)blockChartClickUntil=performance.now()+300;
    if(current.viewport.hasPointerCapture(event.pointerId))current.viewport.releasePointerCapture(event.pointerId);
  }
  window.addEventListener('pointerup',endChartDrag);window.addEventListener('pointercancel',endChartDrag);
  chartPanel.addEventListener('click',event=>{
    if(chartViewport(event.target)&&performance.now()<blockChartClickUntil){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  chartPanel.addEventListener('dragstart',event=>{if(chartViewport(event.target))event.preventDefault()});
  const chartResize=new ResizeObserver(()=>requestAnimationFrame(drawConnections));chartResize.observe($('#org-tree'));chartResize.observe($('#org-canvas'));chartResize.observe($('#org-unassigned'));
  window.hrAdminRequest=async(path,body)=>{const currentUser=user||window.firebase?.auth?.().currentUser;if(!currentUser)throw Error('Sign in required.');const response=await fetch((window.MU_API_BASE||'https://has-station.com').replace(/\/$/,'')+'/employee-admin-api'+path,{method:body?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+await currentUser.getIdToken(),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const result=await response.json();if(!response.ok)throw Error(result.error||'Account request failed.');return result;};
  let deletingAccount=null;
  $('#add-hr-account').onclick=()=>{if(!canManageAccounts())return;$('#hr-account-form').reset();$('#hr-account-form-status').textContent='';$('#hr-account-dialog').showModal();};
  const closeAccount=()=>{if(!saving)$('#hr-account-dialog').close();};$('#close-hr-account').onclick=closeAccount;$('#cancel-hr-account').onclick=closeAccount;$('#hr-account-dialog').addEventListener('cancel',event=>{event.preventDefault();closeAccount();});
  async function changeAccount(account,remove){if(!canManageAccounts())throw Error('Only an administrator can manage accounts.');if(preview){const exists=data.accounts.some(row=>key(row)===key(account));if(remove){const count=data.employees.filter(row=>key(row)===key(account)||(row.additionalAccounts||[]).some(other=>key(other)===key(account))).length;if(count)throw Error('Move all employees and account memberships before deleting.');data={...data,revision:data.revision+1,accounts:data.accounts.filter(row=>key(row)!==key(account))};}else{if(exists)throw Error('This station/account already exists.');if(account.station==='HQ'||account.account==='HQ')throw Error('Headquarters is a permanent group.');data={...data,revision:data.revision+1,accounts:[...data.accounts,account]};}localStorage.setItem(storageKey,JSON.stringify(data));}else{await window.hrAdminRequest(remove?'/accounts/delete':'/accounts',{revision:data.revision,...account});data=await api();}populateScopes();setView('accounts');render();}
  $('#hr-account-form').onsubmit=async event=>{event.preventDefault();if(saving)return;const form=event.currentTarget,account={station:form.elements.station.value.trim().toUpperCase(),account:form.elements.account.value.trim().toUpperCase()};saving=true;$('#save-hr-account').disabled=true;try{await changeAccount(account,false);$('#hr-account-dialog').close();$('#hr-account-status').textContent=label(key(account))+' added.';}catch(error){$('#hr-account-form-status').textContent=error.message;}finally{saving=false;$('#save-hr-account').disabled=false;}};
  $('#confirm-hr-delete-account').onclick=async()=>{if(saving||!deletingAccount)return;saving=true;$('#confirm-hr-delete-account').disabled=true;try{await changeAccount(deletingAccount,true);$('#hr-delete-account-dialog').close();$('#hr-account-status').textContent=label(key(deletingAccount))+' deleted.';deletingAccount=null;}catch(error){$('#hr-delete-account-status').textContent=error.message;}finally{saving=false;$('#confirm-hr-delete-account').disabled=false;}};
  $('#cancel-hr-delete-account').onclick=()=>{if(!saving)$('#hr-delete-account-dialog').close();};$('#hr-delete-account-dialog').addEventListener('cancel',event=>{if(saving)event.preventDefault();});
  async function api(options,suffix=''){const send=async(sendOptions,path)=>{const token=await user.getIdToken();const response=await fetch((window.MU_API_BASE||'https://has-station.com').replace(/\/$/,'')+(organizationOnly?'/organization-api':'/employee-admin-api/organization')+path,{cache:'no-store',...sendOptions,headers:{...(organizationOnly?(window.workspaceHeaders?.()||{}):{}),Authorization:'Bearer '+token,'Content-Type':'application/json'}});return {response,result:await response.json()};};let {response,result}=await send(options,suffix);/* If someone else saved in the meantime, pick up the latest version automatically and send the edit once more. */if(response.status===409&&options?.method==='POST'&&typeof options.body==='string'){const body=JSON.parse(options.body);if(Object.hasOwn(body,'revision')){const latest=await send(undefined,'?summary=1');if(latest.response.ok&&latest.result.revision!==body.revision){body.revision=latest.result.revision;({response,result}=await send({...options,body:JSON.stringify(body)},suffix));}}}if(!response.ok)throw Error(result.error||'Organization unavailable.');return result;}
  function insertionTitles(id){if(organizationOnly)return [];if(chartRow(data.employees.find(row=>row.id===id)||{}).membershipSlot)return [];const cacheKey=data.revision+'|'+role()?.employeeId+'|'+role()?.mode+'|'+id;if(titleCache.has(cacheKey))return titleCache.get(cacheKey);const values=employeePositions.selectablePositions.filter(position=>{try{model.insertionPlan(id,position,'New employee',role(),data.employees);return true;}catch{return false;}});titleCache.set(cacheKey,values);return values;}
  function updateInsertTitles(){const form=$('#insert-form'),titles=insertionTitles(form.elements.target.value);form.elements.position.innerHTML=titles.map(title=>`<option>${escape(title)}</option>`).join('');const target=groupedRows(data.employees).find(row=>row.id===form.elements.target.value),manager=target&&data.employees.find(row=>row.id===target.reportsTo);$('#insert-route').textContent=target?`${manager?.name||'Supervisor team'} → New level → ${target.name}`:'';$('#confirm-insert').disabled=!titles.length;}
  function openInsert(targetId){const target=groupedRows(data.employees).find(row=>row.id===targetId);if(!target)return;const form=$('#insert-form');form.reset();form.elements.target.innerHTML=`<option value="${escape(target.id)}">${escape(target.name+' · '+label(key(target)))}</option>`;$('#insert-status').textContent='';updateInsertTitles();$('#insert-dialog').showModal();}
  $('#insert-form').elements.target.onchange=updateInsertTitles;
  const closeInsert=()=>{if(!saving)$('#insert-dialog').close();};$('#close-insert').onclick=closeInsert;$('#cancel-insert').onclick=closeInsert;$('#insert-dialog').addEventListener('cancel',event=>{event.preventDefault();closeInsert();});
  $('#insert-form').onsubmit=async event=>{event.preventDefault();if(saving)return;const form=event.currentTarget,body={revision:data.revision,targetId:form.elements.target.value,position:form.elements.position.value,name:form.elements.name.value.trim()};saving=true;$('#confirm-insert').disabled=true;try{const plan=model.insertionPlan(body.targetId,body.position,body.name,role(),data.employees);if(preview){const id=crypto.randomUUID(),result={...data,revision:data.revision+1,employees:[...data.employees.map(row=>plan.targets.includes(row.id)?{...row,reportsTo:id}:row),{...plan.employee,id,isInserted:true,createdForOrganization:true}]};localStorage.setItem(storageKey,JSON.stringify(result));data=result;}else data=await api({method:'POST',body:JSON.stringify(body)},'/insert');$('#insert-dialog').close();collapsed.clear();render();}catch(error){$('#insert-status').textContent=error.message;}finally{saving=false;$('#confirm-insert').disabled=false;}};
  function updateAdditionalOptions(){const form=$('#person-form');for(const name of ['secondScope','thirdScope']){const other=form.elements[name==='secondScope'?'thirdScope':'secondScope'].value;for(const option of form.elements[name].options)option.disabled=Boolean(option.value&&(option.value===form.elements.scope.value||option.value===other));}}
  for(const name of ['scope','secondScope','thirdScope'])$('#person-form').elements[name].addEventListener('change',updateAdditionalOptions);
  const canMerge=row=>Boolean(row)&&!model.membershipView(row,data.employees,reportingWorkspace)?.membershipSlot&&!preview&&role()?.mode==='admin'&&role()?.canManagePending&&!row?.createdForOrganization&&!row?.isInserted&&!row?.isAdministrator&&!row?.isServerOwner&&row?.id!==role()?.employeeId;
  function otherEdits(row){const form=$('#person-form');return ['nickname','email','companyEmail','position','reportsTo','pbbId','pbbExpiry','pbbMscId','pbbMscExpiry'].some(field=>form.elements[field].value.trim()!==String(field==='position'?employeePositions.normalize(row.position):row[field]||'').trim())||form.elements.scope.value!==key(row)||['secondScope','thirdScope'].some((name,i)=>form.elements[name].value!==(row.additionalAccounts?.[i]?key(row.additionalAccounts[i]):''));}
  async function mergePerson(){if(saving||!mergeId)return;const row=data.employees.find(person=>person.id===selected),target=data.employees.find(person=>person.id===mergeId);if(!canMerge(row)||!target)return;saving=true;$('#merge-person').disabled=true;$('#person-status').textContent='Merging…';try{data=await api({method:'POST',body:JSON.stringify({id:row.id,employeeId:target.id,revision:data.revision})},'/merge');showPerson(data.selectedId);$('#person-status').textContent='Merged into '+target.name+'.';}catch(error){$('#person-status').textContent=error.message;}finally{saving=false;$('#merge-person').disabled=false;}}
  $('#merge-person').onclick=()=>void mergePerson();
  window.addEventListener('message',event=>{if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='schedule-open-person'||!loaded)return;showPerson(String(event.data.id));});
  let requestedPersonOpened=false;
  function openRequestedPerson(){if(requestedPersonOpened)return;const id=new URLSearchParams(location.search).get('person');if(id&&data.employees.some(row=>row.id===id)){requestedPersonOpened=true;showPerson(id);}}
  const assignments=window.createEmployeeAssignmentPanel({dialog:$('#person-dialog'),form:$('#person-form'),onChange:()=>{profileDirty=true;},status:message=>$('#person-status').textContent=message});
  function showPerson(id,requestedScope){
    if(organizationOnly){if(role()?.canOpenPersonnel===true)location.assign('/admin?person='+encodeURIComponent(id));return;}
    if(permissionManager&&(personDirty||profileDirty)&&id!==selected){$('#person-status').textContent='Save your changes or discard edits before selecting another employee.';return;}personDirty=false;profileDirty=false;
    selected=id;const row=data.employees.find(r=>r.id===id);if(!row)return;loadSecurityActions(row);
    const memberships=permissionMemberships(row);
    if(!memberships.some(value=>value.station===permissionStation&&value.account===permissionAccount)){
      const chosen=memberships.find(value=>requestedScope&&key(value)===key(requestedScope))||memberships[0];
      permissionStation=chosen.station;permissionAccount=chosen.account;
    }
    $('#person-form').hidden=false;permissionEmpty.hidden=true;
    if(!permissionManager){requestedScope||=chartScope();permissionManager=true;$('#person-dialog').classList.add('hr-permission-manager');peoplePane.querySelector('input').value='';}
    const candidate=requestedScope||(permissionManager?{station:row.station,account:row.account}:chartScope());reportingWorkspace=candidate&&model.membershipIndex(row,candidate)>=0?{station:candidate.station,account:row.stationOnly?'':candidate.account}:{station:row.station,account:row.account};const context=reportingContext(),access=role(),editable=context.editable,profileEditable=editable&&!context.secondary&&(!accessProfileIds()||accessProfileIds().includes(row.id)),form=$('#person-form');
    assignmentId=null;mergeId=null;$('#person-merge-action').hidden=true;$('#assignment-note').hidden=true;$('#employee-suggestions').hidden=true;form.elements.name.setAttribute('aria-expanded','false');$('#remove-level').hidden=!row.isInserted||!editable;$('#delete-employee').hidden=preview||!data.access?.deletableEmployeeIds?.includes(row.id);
    $('#person-summary').innerHTML=`<div class="hr-person-heading">${avatar(row)}${context.secondary?'<span class="org-membership-badge">'+(context.shown.membershipSlot===1?'2nd Acc':'3rd Acc')+'</span>':''}<h2 id="person-name">${escape(row.name||row.nickname||(row.createdForOrganization?'Vacant · Assign employee':'Unnamed employee'))}</h2><p>${escape(employeePositions.normalize(row.position))}</p><small>${escape(label(key(row)))}</small></div>`;
    $('#person-permission').textContent=context.secondary?'Reporting line for '+label(key(reportingWorkspace))+'.':editable?'You can update this employee’s details and reporting line.':row.id===access?.employeeId?'Your title and reporting line are managed by your manager.':'View only · This person is outside your management responsibility.';
    form.elements.username.value=row.username||'';form.elements.username.disabled=!data.access?.isServerOwner||row.isAdministrator||row.isServerOwner;
    for(const field of ['name','nickname','email','companyEmail']){form.elements[field].value=row[field]||'';form.elements[field].disabled=!profileEditable;}
    $('#person-pbb-msc').hidden=data.access?.canViewMsc===false||employeeAccountGroups.normalize(row.station)!=='LAX';
    for(const field of ['pbbId','pbbExpiry','pbbMscId','pbbMscExpiry']){form.elements[field].value=row[field]||'';form.elements[field].disabled=access.pbbOnly?!data.access?.pbbEditableEmployeeIds?.includes(row.id):!profileEditable;}
    form.elements.name.disabled=!profileEditable;personTab('profile');renderPermissions(row,profileEditable);
    const titles=[...new Set([employeePositions.normalize(row.position),...model.titlesFor(row,access,data.employees)])];
    form.elements.position.innerHTML=titles.map(title=>`<option>${escape(title)}</option>`).join('');form.elements.position.value=employeePositions.normalize(row.position);form.elements.position.disabled=!profileEditable;
    const reportingRow=context.shown,managers=model.managersFor(reportingRow,context.access,context.rows.filter(person=>!person.accountDisabled)),existing=managers.find(r=>r.id===reportingRow.reportsTo)||context.rows.find(r=>r.id===reportingRow.reportsTo&&!r.accountDisabled);if(access.mode==='admin'&&existing&&!managers.some(r=>r.id===existing.id))managers.unshift(existing);
    form.elements.reportsTo.innerHTML=`<option value="">${reportingRow.reportsTo&&!existing?'Manager outside this view':'Not assigned'}</option>`+managers.map(manager=>{const scopes=[manager,...(manager.additionalAccounts||[])].filter(scope=>scope.station).map(scope=>scope.station+(scope.account?' / '+scope.account:''));return `<option value="${escape(manager.id)}">${escape([...new Set(scopes),manager.position,manager.name].join(' · '))}</option>`}).join('');
    // Keep an out-of-scope relationship intact when viewing a scoped roster.
    if(reportingRow.reportsTo&&!managers.some(manager=>manager.id===reportingRow.reportsTo)){const option=document.createElement('option');option.value=reportingRow.reportsTo;option.textContent=existing?'Current manager outside your reporting choices':'Manager outside this view';option.disabled=true;form.elements.reportsTo.append(option);}
    form.elements.reportsTo.value=reportingRow.reportsTo||'';form.elements.reportsTo.disabled=!editable||!!accessProfileIds()&&!accessProfileIds().includes(row.id);
    window.createSearchableSelect(form.elements.reportsTo,{placeholder:'Search account, title or name',matchTokens:true});
    form.elements.scope.innerHTML=(data.accounts||[]).filter(account=>employeeAccountGroups.normalize(account.station)===employeeAccountGroups.normalize(row.station)).map(account=>`<option value="${escape(key(account))}">${escape(label(key(account)))}</option>`).join('');
    if(![...form.elements.scope.options].some(option=>option.value===key(row))){const option=document.createElement('option');option.value=key(row);option.textContent=label(key(row));form.elements.scope.append(option);}
    form.elements.scope.value=row.stationOnly?'':key(row);form.elements.scope.disabled=!profileEditable||access.mode!=='admin';
    for(const [i,name] of ['secondScope','thirdScope'].entries()){const value=row.additionalAccounts?.[i]?key(row.additionalAccounts[i]):'',accounts=(data.accounts||[]).filter(account=>!employeeAccountGroups.isHeadquarter(account)&&employeeAccountGroups.normalize(account.station)===employeeAccountGroups.normalize(row.station));if(value&&!accounts.some(account=>key(account)===value))accounts.push(row.additionalAccounts[i]);form.elements[name].innerHTML='<option value="">None</option>'+accounts.map(account=>`<option value="${escape(key(account))}" ${employeeAccountGroups.normalize(account.station)!==employeeAccountGroups.normalize(row.station)?'disabled':''}>${escape(label(key(account)))}</option>`).join('');form.elements[name].value=value;form.elements[name].disabled=!profileEditable||access.mode!=='admin';}updateAdditionalOptions();form.elements.reportingScope.innerHTML=(row.stationOnly?(row.workspaceStations||[row.station]).map(station=>({station,account:''})):[row,...(row.additionalAccounts||[])]).map((value,i)=>'<option value="'+escape(key(value))+'">'+escape(label(key(value))+' · '+(row.stationOnly?'Station assignment':i===0?'Main account':i===1?'2nd account':'3rd account'))+'</option>').join('');form.elements.reportingScope.value=key(reportingWorkspace);
    assignments.load(row,data.accounts||[],profileEditable&&access.mode==='admin');
    $('.hr-management-settings').open=true;
    const direct=context.rows.filter(r=>model.reportingManagers(r,context.rows).some(manager=>manager.id===id));
    $('#person-reports').innerHTML=direct.length?`<h3>Direct reports · ${direct.length}</h3>`+direct.map(child=>`<button type="button" data-person="${escape(child.id)}">${escape(child.name)} <span>→</span></button>`).join(''):'';
    $('#person-status').textContent='';$('#save-person').hidden=access.pbbOnly?!data.access?.pbbEditableEmployeeIds?.includes(row.id):!editable;$('#save-person').disabled=false;if(access.pbbOnly){$('#person-permission').textContent='PBB settings only · Employees in your station.';personTab('pbb');}
    if(!$('#person-dialog').open){if(accountEditorHost)$('#person-dialog').show();else $('#person-dialog').showModal();}renderPermissionPeople();
  }
  let securityCapabilitiesRun=0,passwordSending=false;
  async function passwordApi(path,body){const identity=firebase.auth().currentUser;if(!identity)throw Error('Sign in required.');const response=await fetch((window.MU_API_BASE||location.origin).replace(/\/$/,'')+'/employee-security-api/'+path,{method:body?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+await identity.getIdToken(),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),result=await response.json();if(identity!==firebase.auth().currentUser)throw Error('Your sign-in changed. Reload the page.');if(!response.ok)throw Object.assign(Error(result.error||'Security action unavailable.'),{code:result.code});return result;}
  async function loadSecurityActions(row){const run=++securityCapabilitiesRun;$('#person-security-tools').hidden=true;$('#reset-password').hidden=true;$('#reset-passkey-authorization').hidden=true;try{const caps=await passwordApi('capabilities/'+encodeURIComponent(row.id));if(run!==securityCapabilitiesRun||selected!==row.id)return;$('#reset-password').hidden=!caps.resetPassword;$('#reset-password').disabled=passwordSending;$('#reset-passkey-authorization').hidden=!caps.resetPasskey;$('#person-security-tools').hidden=!caps.resetPassword&&!caps.resetPasskey;}catch{}}
  $('#reset-password').onclick=async()=>{if(passwordSending||personDirty||profileDirty){$('#person-status').textContent='Save or discard changes before resetting the password.';return;}const id=selected;passwordSending=true;$('#reset-password').disabled=true;$('#person-status').textContent='Sending password reset email…';try{const result=await passwordApi('password-reset/'+encodeURIComponent(id),{});if(selected===id)$('#person-status').textContent='Password reset link sent to '+result.email+'.';}catch(error){if(selected===id){$('#person-status').textContent=error.message;if(['PASSKEY_REAUTH_REQUIRED','PASSKEY_REQUIRED'].includes(error.code)){const link=document.createElement('a');link.href='/has-login.html?reauth=1&next='+encodeURIComponent('/hr?person='+id);link.textContent=' Verify your passkey again';$('#person-status').append(link);}}}finally{passwordSending=false;if(selected===id)$('#reset-password').disabled=false;}};
  const securityDialog=document.createElement('dialog');securityDialog.className='hr-security-dialog';securityDialog.setAttribute('aria-labelledby','security-reset-title');securityDialog.innerHTML='<form><div class="hr-security-heading"><h2 id="security-reset-title">Reset passkey</h2><button type="button" data-close aria-label="Close security reset">×</button></div><p data-employee></p><p data-impact></p><label>Identity verification method / reference<textarea data-reason minlength="10" maxlength="300" required placeholder="How did you verify the employee’s identity?"></textarea></label><label class="hr-security-confirm"><input type="checkbox" data-identity required>I have independently verified this employee’s identity.</label><label class="hr-security-confirm" data-revoke-label hidden><input type="checkbox" data-revoke>I understand that old passkeys and login sessions will be revoked.</label><p data-status role="status"></p><a data-reauth hidden>Verify your passkey again</a><div class="hr-security-actions"><button type="button" data-cancel>Cancel</button><button type="submit" data-submit>Authorize for 7 days</button></div></form>';document.body.append(securityDialog);
  const sq=selector=>securityDialog.querySelector(selector);let securityState=null,securityBusy=false,securityRun=0;
  async function securityApi(id,body){const identity=firebase.auth().currentUser;if(!identity)throw Error('Sign in required.');const response=await fetch((window.MU_API_BASE||location.origin).replace(/\/$/,'')+'/employee-admin-api/organization/passkey-authorization/'+encodeURIComponent(id),{method:body?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+await identity.getIdToken(),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),result=await response.json();if(identity!==firebase.auth().currentUser)throw Error('Your sign-in changed. Reload the page.');if(!response.ok)throw Object.assign(Error(result.error||'Security reset unavailable.'),{code:result.code});return result;}
  $('#reset-passkey-authorization').onclick=async()=>{if(securityBusy||personDirty||profileDirty){$('#person-status').textContent='Save or discard profile and permission changes before resetting security.';return;}securityState=null;const current=++securityRun,id=selected;securityDialog.showModal();sq('form').reset();sq('[data-status]').textContent='Loading employee security…';sq('[data-reauth]').hidden=true;sq('[data-submit]').disabled=true;sq('[data-submit]').hidden=false;sq('[data-revoke-label]').hidden=true;sq('[data-employee]').textContent='';sq('[data-impact]').textContent='';try{const result=await securityApi(id);if(current!==securityRun||selected!==id||!securityDialog.open)return;securityState=result;sq('[data-employee]').textContent=result.name+' · '+result.email;sq('[data-impact]').textContent=result.credentialCount?'This account has '+result.credentialCount+' passkey(s). Resetting revokes old passkeys and login sessions, then opens 7 days to create a replacement. The password stays the same.':'Open a fresh 7-day window to create a passkey. The employee must sign in again with their email and password.';sq('[data-revoke-label]').hidden=!result.credentialCount;sq('[data-revoke]').required=!!result.credentialCount;sq('[data-submit]').textContent=result.credentialCount?'Reset & authorize 7 days':'Authorize for 7 days';sq('[data-status]').textContent='';sq('[data-submit]').disabled=false;}catch(error){sq('[data-status]').textContent=error.message;}};
  function closeSecurity(){if(securityBusy)return;securityRun++;securityDialog.close();securityState=null;}sq('[data-close]').onclick=closeSecurity;sq('[data-cancel]').onclick=closeSecurity;securityDialog.addEventListener('cancel',event=>{if(securityBusy)event.preventDefault();else{securityRun++;securityState=null;}});
  sq('form').onsubmit=async event=>{event.preventDefault();if(securityBusy||!securityState||selected!==securityState.employeeId)return;securityBusy=true;for(const node of securityDialog.querySelectorAll('button,input,textarea'))node.disabled=true;sq('[data-status]').textContent='Updating passkey authorization…';try{const result=await securityApi(securityState.employeeId,{version:securityState.version,identityVerified:sq('[data-identity]').checked,revokeExisting:sq('[data-revoke]').checked,confirmation:securityState.email,reason:sq('[data-reason]').value.trim()});securityState=null;sq('[data-status]').textContent='Authorized until '+new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',dateStyle:'medium',timeStyle:'short'}).format(new Date(result.expires))+' Los Angeles time. Ask the employee to sign in with email and password and create a passkey.';sq('[data-submit]').hidden=true;}catch(error){sq('[data-status]').textContent=error.message;if(error.code==='PASSKEY_REAUTH_REQUIRED'||error.code==='PASSKEY_REQUIRED'){sq('[data-reauth]').hidden=false;sq('[data-reauth]').href='/has-login.html?reauth=1&next='+encodeURIComponent('/hr?person='+selected);}}finally{securityBusy=false;for(const node of securityDialog.querySelectorAll('button,input,textarea'))node.disabled=false;}};
  const stationPane=document.createElement('section');stationPane.className='hr-permission-scope hr-permission-stations';stationPane.setAttribute('aria-label','Stations');stationPane.innerHTML='<h2 id="permission-manager-title">Permission</h2><p>1 · Station</p><div class="hr-permission-scope-list"></div>';
  const accountPane=document.createElement('section');accountPane.className='hr-permission-scope hr-permission-accounts';accountPane.setAttribute('aria-label','Accounts');accountPane.innerHTML='<h2>Account</h2><p>2 · Choose account</p><div class="hr-permission-scope-list"></div>';
  const peoplePane=document.createElement('section');peoplePane.className='hr-permission-people';peoplePane.setAttribute('aria-label','Employees');peoplePane.innerHTML='<div class="hr-permission-people-heading"><h2>Employees</h2><p>3 · Choose employee</p><input type="search" aria-label="Find an employee" placeholder="Find an employee…"></div><div class="hr-permission-person-list"></div><button type="button" class="hr-discard-edits">Discard edits</button>';
  const permissionEmpty=document.createElement('section');permissionEmpty.className='hr-permission-empty';permissionEmpty.hidden=true;permissionEmpty.innerHTML='<button type="button" aria-label="Close permission manager">×</button><h2>Choose an employee</h2><p>Select a Station, then an Account, then an employee to view their settings.</p>';
  window.addEventListener('personal-access-dirty',event=>{if(event.detail?.employeeId===selected)personDirty=!!event.detail.dirty;});window.addEventListener('personal-access-updated',event=>{if(event.detail?.employeeId===selected)personDirty=false;});
  $('#person-dialog').addEventListener('cancel',event=>{if(personDirty){event.preventDefault();$('#person-status').textContent='Save or discard permission changes before closing.';}});
  $('#person-dialog').prepend(stationPane,accountPane,peoplePane,permissionEmpty);$('#person-dialog').setAttribute('aria-labelledby','permission-manager-title');
  permissionEmpty.querySelector('button').onclick=()=>closePerson();
  function permissionMemberships(row){if(row.stationOnly)return (row.workspaceStations||[row.station]).map(station=>({station,account:'Station only'}));return [{station:row.station,account:row.account},...(row.additionalAccounts||[])].filter(value=>value.station&&value.account);}
  function permissionScopes(){const values=[...(role()?.pbbOnly?[]:[{station:'HQ',account:'HQ'}]),...(data.accounts||[]),...data.employees.flatMap(permissionMemberships)];return [...new Map(values.filter(value=>value.station&&value.account).map(value=>[key(value),value])).values()];}
  function renderPermissionPeople(){
    const scopes=permissionScopes(),stations=[...new Set(scopes.map(value=>value.station))].sort((a,b)=>{const rank=value=>value==='HQ'?0:value==='LAX'?1:2;return rank(a)-rank(b)||a.localeCompare(b);});
    stationPane.querySelector('.hr-permission-scope-list').innerHTML=stations.map(station=>'<button type="button" data-permission-station="'+escape(station)+'" aria-pressed="'+(station===permissionStation)+'">'+escape(station==='HQ'?'Headquarter':station)+'</button>').join('');
    const accounts=scopes.filter(value=>value.station===permissionStation).sort((a,b)=>a.account.localeCompare(b.account));
    accountPane.querySelector('.hr-permission-scope-list').innerHTML=permissionStation?accounts.map(value=>'<button type="button" data-permission-account="'+escape(value.account)+'" aria-pressed="'+(value.account===permissionAccount)+'">'+escape(value.account)+'</button>').join('')||'<p>No accounts found.</p>':'<p>Select a Station first.</p>';
    const search=peoplePane.querySelector('input'),query=search.value.trim().toLowerCase();search.disabled=!permissionAccount;
    const rows=permissionAccount?data.employees.filter(row=>permissionMemberships(row).some(value=>value.station===permissionStation&&value.account===permissionAccount)&&(row.name+' '+(row.nickname||'')+' '+row.position).toLowerCase().includes(query)).sort((a,b)=>(a.name||'').localeCompare(b.name||'')):[],list=peoplePane.querySelector('.hr-permission-person-list');
    list.innerHTML=rows.map(row=>'<button type="button" data-permission-person="'+escape(row.id)+'" aria-pressed="'+(row.id===selected)+'">'+avatar(row)+'<span><strong>'+escape(row.name||row.nickname||(row.createdForOrganization?'Vacant · Assign employee':'Unnamed employee'))+'</strong><small>'+escape(row.position)+' · '+escape(label(key(row)))+'</small></span></button>').join('');
    if(!rows.length)list.textContent=permissionAccount?'No employees found.':'Select an Account first.';
    peoplePane.querySelector('.hr-discard-edits').disabled=!selected||saving;
  }
  function choosePermissionScope(station,account){
    if(saving)return;
    if(station===permissionStation&&account===permissionAccount)return;
    if(personDirty||profileDirty){$('#person-status').textContent='Save your changes or discard edits before selecting another Station or Account.';return;}
    permissionStation=station;permissionAccount=account;selected=null;peoplePane.querySelector('input').value='';$('#person-form').hidden=true;permissionEmpty.hidden=false;renderPermissionPeople();
  }
  stationPane.onclick=event=>{const button=event.target.closest('[data-permission-station]');if(button&&button.dataset.permissionStation!==permissionStation)choosePermissionScope(button.dataset.permissionStation,'');};
  accountPane.onclick=event=>{const button=event.target.closest('[data-permission-account]');if(button)choosePermissionScope(permissionStation,button.dataset.permissionAccount);};
  peoplePane.querySelector('input').oninput=renderPermissionPeople;
  peoplePane.querySelector('.hr-permission-person-list').onclick=event=>{const button=event.target.closest('[data-permission-person]');if(!button||saving)return;const tab=selected?$('.hr-profile-tabs [aria-selected=true]').id.split('-')[1]:'permission';showPerson(button.dataset.permissionPerson);personTab(tab);};
  peoplePane.querySelector('.hr-discard-edits').onclick=()=>{if(saving)return;const tab=$('.hr-profile-tabs [aria-selected=true]').id.split('-')[1];personDirty=false;showPerson(selected);personTab(tab);};
  const markPersonDirty=event=>{if(event.target.closest('#permission-list,#person-history-panel'))return;if(event.target.name&&event.target.name!=='reportingScope')profileDirty=true;};$('#person-form').addEventListener('input',markPersonDirty);$('#person-form').addEventListener('change',markPersonDirty);
  $('#hr-permissions').onclick=()=>{if(!loaded||!role())return;permissionManager=true;personDirty=false;profileDirty=false;selected=null;permissionStation='';permissionAccount='';$('#person-dialog').classList.add('hr-permission-manager');peoplePane.querySelector('input').value='';$('#person-form').hidden=true;permissionEmpty.hidden=false;renderPermissionPeople();$('#person-dialog').showModal();};
  window.adminAccountEmployeeEditor={
    open(id,container,tab='profile'){if(saving||personDirty||profileDirty){$('#person-status').textContent='Save or discard your changes first.';return false;}if(!loaded||!data.employees.some(row=>row.id===id))return false;const dialog=$('#person-dialog');if(dialog.open)dialog.close();accountEditorHost=container;container.replaceChildren(dialog);dialog.classList.add('account-inline-editor');showPerson(id);personTab(tab);return true;},
    close(){if(saving||personDirty||profileDirty){$('#person-status').textContent='Save or discard your changes before leaving Account.';return false;}const dialog=$('#person-dialog');if(accountEditorHost){window.dispatchEvent(new Event('personal-access-reset'));if(dialog.open)dialog.close();document.body.append(dialog);dialog.classList.remove('account-inline-editor');accountEditorHost=null;permissionManager=false;selected=null;}return true;},
    discard(){if(saving||!selected)return;personDirty=false;profileDirty=false;showPerson(selected);personTab('profile');},
    dirty:()=>saving||personDirty||profileDirty
  };
  $('#person-form').elements.reportingScope.onchange=event=>{if(saving)return;const [station,account]=event.target.value.split('|');showPerson(selected,{station,account});};
  $('.hr-settings').onclick=event=>{event.preventDefault();setView('accounts');};
  const closePerson=()=>{if(saving)return;if(personDirty||profileDirty){$('#person-status').textContent='Save or discard permission changes before closing.';return;}window.dispatchEvent(new Event('personal-access-reset'));if(new URLSearchParams(location.search).get('embedded')==='1')parent.postMessage({type:'schedule-close-person'},location.origin);$('#person-dialog').close();if(accountEditorHost){document.body.append($('#person-dialog'));$('#person-dialog').classList.remove('account-inline-editor');accountEditorHost=null;}permissionManager=false;personDirty=false;$('#person-dialog').classList.remove('hr-permission-manager');selected=null;render();};
  $('#person-form').elements.name.addEventListener('input',event=>{if(assignmentId||mergeId){const text=event.target.value;showPerson(selected);event.target.value=text;}assignmentId=null;mergeId=null;$('#person-merge-action').hidden=true;$('#assignment-note').hidden=true;const query=event.target.value.trim().toLowerCase(),host=$('#employee-suggestions');const matches=query?data.employees.filter(row=>row.id!==selected&&!row.createdForOrganization&&(canMerge(data.employees.find(person=>person.id===selected))?row.name.trim()&&!row.isAdministrator&&!row.isServerOwner&&row.id!==role().employeeId&&!(row.hasGoogleLogin&&data.employees.find(person=>person.id===selected)?.hasGoogleLogin):model.assignable(row,role(),data.employees))&&(row.name+' '+(row.nickname||'')).toLowerCase().includes(query)).slice(0,8):[];host.innerHTML=matches.map(row=>`<button type="button" data-assign-person="${escape(row.id)}">${avatar(row)}<span><strong>${escape(row.name)}</strong><small>${escape(row.position+' · '+label(key(row)))}</small></span></button>`).join('');host.hidden=!matches.length;event.target.setAttribute('aria-expanded',String(!!matches.length));});
  $('#employee-suggestions').addEventListener('click',event=>{const button=event.target.closest('[data-assign-person]');if(!button)return;const current=data.employees.find(row=>row.id===selected);if(canMerge(current)){const target=data.employees.find(row=>row.id===button.dataset.assignPerson);$('#employee-suggestions').hidden=true;$('#person-form').elements.name.setAttribute('aria-expanded','false');if(otherEdits(current)){$('#person-form').elements.name.value=current.name;$('#person-status').textContent='Save other profile changes before merging.';return;}mergeId=target.id;for(const field of ['nickname','email','companyEmail','position','reportsTo','pbbId','pbbExpiry','pbbMscId','pbbMscExpiry','scope','secondScope','thirdScope'])$('#person-form').elements[field].disabled=true;$('#person-form').elements.name.value=target.name;$('#person-merge-target').textContent='Merge into '+target.name+' · '+label(key(target));$('#person-merge-action').hidden=false;$('#save-person').hidden=true;$('#person-status').textContent='';return;}assignmentId=button.dataset.assignPerson;const source=data.employees.find(row=>row.id===assignmentId),target=data.employees.find(row=>row.id===selected);const form=$('#person-form');form.elements.name.value=source.name;for(const field of ['nickname','email','companyEmail','pbbId','pbbExpiry','pbbMscId','pbbMscExpiry']){form.elements[field].value=source[field]||'';form.elements[field].disabled=true;}for(const field of ['position','reportsTo','scope','secondScope','thirdScope'])form.elements[field].disabled=true;$('#employee-suggestions').hidden=true;$('#person-form').elements.name.setAttribute('aria-expanded','false');$('#assignment-note').hidden=false;$('#assignment-note').textContent=`Assign ${source.name} to ${target.position} · ${label(key(target))}. Their existing profile and PBB details will be retained.${target.createdForOrganization?'':` ${target.name} will move to Unassigned.`}`;});
  $('#person-profile-panel').append($('#delete-employee'));
  $('#delete-employee').onclick=async()=>{if(saving)return;const row=data.employees.find(person=>person.id===selected);if(!row)return;if(preview){$('#person-status').textContent='Employee deletion requires the connected HR page.';return;}if(!window.confirm('Delete '+row.name+' including the employee profile, permissions, linked Firebase accounts and sign-in credentials? Business history will remain. This cannot be undone.'))return;saving=true;$('#delete-employee').disabled=true;$('#person-status').textContent='Deleting employee and login accounts…';try{data=await api({method:'POST',body:JSON.stringify({id:row.id,revision:data.revision,confirmation:row.name})},'/delete-employee');$('#person-dialog').close();selected=null;permissionManager=false;personDirty=false;profileDirty=false;$('#person-dialog').classList.remove('hr-permission-manager');render();$('#hr-status').textContent=row.name+' deleted.';}catch(error){try{data=await api();}catch{}$('#person-status').textContent=error.message;}finally{saving=false;$('#delete-employee').disabled=false;}};
  $('#remove-level').onclick=()=>{const row=data.employees.find(r=>r.id===selected),manager=data.employees.find(r=>r.id===row.reportsTo);$('#remove-explanation').textContent=`Remove ${row.name} from this added level. Direct reports will reconnect to ${manager?.name||'the Supervisor team'}.${row.createdForOrganization?' This added placeholder will be removed.':' The employee’s real profile will remain in Unassigned.'}`;$('#remove-status').textContent='';$('#remove-dialog').showModal();};
  const closeRemove=()=>{if(!saving)$('#remove-dialog').close();};$('#close-remove').onclick=closeRemove;$('#cancel-remove').onclick=closeRemove;$('#remove-dialog').addEventListener('cancel',event=>{event.preventDefault();closeRemove();});
  $('#confirm-remove').onclick=async()=>{if(saving)return;saving=true;$('#confirm-remove').disabled=true;try{if(preview){const plan=model.removalPlan(selected,role(),data.employees),result={...data,employees:plan.employees,revision:data.revision+1};localStorage.setItem(storageKey,JSON.stringify(result));data=result;}else data=await api({method:'POST',body:JSON.stringify({id:selected,revision:data.revision})},'/remove');$('#remove-dialog').close();$('#person-dialog').close();selected=null;render();}catch(error){$('#remove-status').textContent=error.message;}finally{saving=false;$('#confirm-remove').disabled=false;}};
  let historyEmployee=null,historyCursor=null,historyRun=0,historyBusy=false;
  async function loadPbbHistory(more=false){const id=selected;if(!id||historyBusy)return;if(!more&&historyEmployee===id)return;historyEmployee=id;historyBusy=true;const current=++historyRun;$('#pbb-history-status').textContent='Loading PBB history…';$('#pbb-history-more').disabled=true;if(!more){historyCursor=null;$('#pbb-history-list').replaceChildren();}try{const token=await firebase.auth().currentUser.getIdToken(),query=new URLSearchParams({employeeId:id,role:$('#pbb-history-role').value,...(more&&historyCursor?{cursor:historyCursor}:{})}),response=await fetch((window.MU_API_BASE||location.origin)+'/pbb-history-api?'+query,{headers:{Authorization:'Bearer '+token},cache:'no-store'}),result=await response.json();if(current!==historyRun||selected!==id)return;if(!response.ok)throw Error(result.error||'PBB history unavailable.');for(const row of result.entries){const article=document.createElement('article');article.className='hr-pbb-history-row';const title=document.createElement('strong'),detail=document.createElement('p');title.textContent=row.role==='driver'?'Driver':'Spotter';const date=new Date(row.at),when=Number.isFinite(date.getTime())?new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',timeZoneName:'short'}).format(date):'Time unavailable';detail.textContent=row.account+' · '+when+' · '+(row.bridge||'—')+' · '+(row.operation==='departure'?'Departure':'Arrival');const extra=document.createElement('small');extra.textContent=row.station+' · Gate '+(row.gate||'—')+(row.flight?' · '+row.flight:'');article.append(title,detail,extra);$('#pbb-history-list').append(article);}historyCursor=result.nextCursor;$('#pbb-history-more').hidden=!historyCursor;$('#pbb-history-status').textContent=$('#pbb-history-list').children.length?'':'No recorded Driver movements or Spotter checks yet.';}catch(error){if(selected===id){historyEmployee=null;$('#pbb-history-status').textContent=error.message;}}finally{if(current===historyRun){historyBusy=false;$('#pbb-history-more').disabled=false;}}}
  document.querySelectorAll('[data-pbb-history-role]').forEach(button=>button.onclick=()=>{$('#pbb-history-role').value=button.dataset.pbbHistoryRole;document.querySelectorAll('[data-pbb-history-role]').forEach(node=>node.setAttribute('aria-pressed',String(node===button)));$('#pbb-history-role').dispatchEvent(new Event('change'));});
  $('#pbb-history-role').onchange=()=>{historyRun++;historyBusy=false;historyEmployee=null;void loadPbbHistory();};$('#pbb-history-more').onclick=()=>void loadPbbHistory(true);
  let permissionEmployee=null,permissionLoader=null,permissionMount=0;
  async function mountPermissionEditor(force=false){
    const employeeId=selected,container=$('#profile-permission-editor'),generation=++permissionMount;
    if(!employeeId||!container||!force&&permissionEmployee===employeeId&&container.querySelector('.personal-access-dialog'))return;
    if(personDirty){$('#permission-status').textContent='Save or discard permission changes before reloading.';return;}
    try{
      if(!window.personalAccessEditor?.open){
        container.textContent='Loading the permission editor…';
        if(!permissionLoader)permissionLoader=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/personal-access.js?v=20261128-senior-business-manager';script.dataset.personalAccessRetry='true';script.onload=()=>window.personalAccessEditor?.open?resolve():reject(Error('The permission editor could not start. Please retry.'));script.onerror=()=>reject(Error('Unable to load the permission editor. Please retry.'));document.head.append(script);}).finally(()=>{permissionLoader=null;});
        await permissionLoader;
      }
      if(generation!==permissionMount||selected!==employeeId||!container.isConnected||$('#person-permission-tab').getAttribute('aria-selected')!=='true')return;
      permissionEmployee=employeeId;await window.personalAccessEditor.open('employee',{employeeId,container});
    }catch(error){if(generation!==permissionMount||selected!==employeeId||!container.isConnected)return;permissionEmployee=null;container.replaceChildren();const message=document.createElement('p'),retry=document.createElement('button');message.textContent=error.message;retry.type='button';retry.textContent='Retry loading permissions';retry.onclick=()=>void mountPermissionEditor(true);container.append(message,retry);}
  }

  function personTab(value){if(role()?.pbbOnly)value='pbb';for(const name of ['profile','permission','history'])$('#person-'+name+'-tab').hidden=!!role()?.pbbOnly;if(personDirty&&value!=='permission'){$('#person-status').textContent='Save or discard permission changes before changing tabs.';return;}if(profileDirty&&value==='permission'){$('#person-status').textContent='Save profile changes before editing permissions.';return;}$('#person-dialog').classList.toggle('account-profile-tab',value==='profile');assignments.setTab?.(value);for(const name of ['profile','pbb','permission','history']){const active=value===name,tab=$('#person-'+name+'-tab');tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;$('#person-'+name+'-panel').hidden=!active;}$('#delete-employee').hidden=value!=='profile'||preview||!data.access?.deletableEmployeeIds?.includes(selected);$('#save-person').hidden=role()?.pbbOnly?!data.access?.pbbEditableEmployeeIds?.includes(selected):Boolean(mergeId)||['permission','history'].includes(value)||!reportingContext().editable||!!accessProfileIds()&&!accessProfileIds().includes(selected);if(value==='permission'&&selected)void mountPermissionEditor();if(value==='history')void loadPbbHistory();}
  for(const name of ['profile','pbb','permission','history']){$('#person-'+name+'-tab').onclick=()=>personTab(name);$('#person-'+name+'-tab').onkeydown=event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const names=['profile','pbb','permission','history'],index=names.indexOf(name),next=event.key==='Home'?'profile':event.key==='End'?'permission':names[(index+(event.key==='ArrowRight'?1:2))%3];personTab(next);$('#person-'+next+'-tab').focus();}};}
  function renderPermissions(row,editable){permissionMount++;historyRun++;historyBusy=false;historyEmployee=null;permissionEmployee=null;window.dispatchEvent(new Event('personal-access-reset'));
    $('#permission-status').textContent='';$('#save-permissions').hidden=true;$('#permission-list').innerHTML='<div id="profile-permission-editor"><p>Open the Permission tab to manage this employee’s access by account.</p></div><button type="button" class="hr-permission-save" data-reload-permission-editor>Reload permissions</button>';
  }
  async function changeAccountStatus(input){if(saving||input.disabled)return;const row=data.employees.find(person=>person.id===selected),disabled=input.checked;saving=true;input.disabled=true;$('#permission-status').textContent='Updating Firebase account status…';try{if(preview)throw Error('Account status requires the connected HR page.');data=await api({method:'POST',body:JSON.stringify({id:row.id,revision:data.revision,disabled})},'/account-status');renderPermissions(data.employees.find(person=>person.id===row.id),reportingContext().editable);personDirty=false;$('#permission-status').textContent=disabled?'Account disabled. Login, notifications and employee functions are blocked.':'Account enabled. The employee must sign in again.';}catch(error){try{if(!preview)data=await api();}catch{}const current=data.employees.find(person=>person.id===row.id);renderPermissions(current,reportingContext().editable);$('#permission-status').textContent=error.message;}finally{saving=false;}}
  $('#permission-list').addEventListener('click',event=>{if(event.target.closest('[data-reload-permission-editor]')){void mountPermissionEditor(true);return;}if(event.target.closest('[data-retry-account-disable]')){const input=$('[data-account-disable]');input.checked=true;void changeAccountStatus(input);}});
  $('#permission-list').addEventListener('change',event=>{if(event.target.matches('[data-account-disable]'))void changeAccountStatus(event.target);});
  $('#person-form').addEventListener('submit',async event=>{
    event.preventDefault();if(saving)return;if(role()?.pbbOnly){if(!data.access?.pbbEditableEmployeeIds?.includes(selected))return;saving=true;$('#save-person').disabled=true;$('#person-status').textContent='Saving PBB settings…';try{const identity=user,token=await identity.getIdToken(),changes=Object.fromEntries(['pbbId','pbbExpiry','pbbMscId','pbbMscExpiry'].filter(key=>data.access?.canViewMsc!==false||!key.startsWith('pbbMsc')).map(key=>[key,event.currentTarget.elements[key].value.trim()]));const response=await fetch((window.MU_API_BASE||location.origin).replace(/\/$/,'')+'/employee-admin-api/pbb',{method:'POST',headers:{...(organizationOnly?(window.workspaceHeaders?.()||{}):{}),Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({id:selected,revision:data.revision,...changes})});const result=await response.json();if(user!==identity)throw Error('Your sign-in changed. Reload the page.');if(!response.ok)throw Error(result.error||'Unable to save PBB settings.');const id=selected;data=await api(undefined,'?summary=1');profileDirty=false;showPerson(id);$('#person-status').textContent='PBB settings saved.';}catch(error){$('#person-status').textContent=error.message;}finally{saving=false;$('#save-person').disabled=false;}return;}if(accessProfileIds()&&!accessProfileIds().includes(selected)){ $('#person-status').textContent='Edit profile permission is required.';return;}if(permissionManager&&personDirty){$('#person-status').textContent='Save permission changes before saving profile changes.';return;}if(mergeId){void mergePerson();return;}const context=reportingContext();if(context.secondary){if(!context.editable)return;saving=true;$('#save-person').disabled=true;try{const reportsTo=event.currentTarget.elements.reportsTo.value;model.validateLine(context.shown,reportsTo,context.rows);data=await api({method:'POST',body:JSON.stringify({id:selected,scope:reportingWorkspace,reportsTo,revision:data.revision})},'/membership-reporting');const currentScope=reportingWorkspace;showPerson(selected,currentScope);$('#person-status').textContent='Reporting line saved for '+label(key(currentScope))+'.';}catch(error){$('#person-status').textContent=error.message;}finally{saving=false;assignments.setBusy(false);$('#save-person').disabled=false;}return;}const row=data.employees.find(r=>r.id===selected),access=role(),form=event.currentTarget;
    if(!model.canEdit(row,access,data.employees))return;
    if(access.mode==='admin'&&!form.elements.scope.value&&!assignments.isStationOnly()){$('#person-status').textContent='Assign a Main account before saving.';return;}
    const changes=Object.fromEntries(['name','nickname','email','position','companyEmail','reportsTo'].map(field=>[field,form.elements[field].value.trim()]));
    for(const field of ['pbbId','pbbExpiry','pbbMscId','pbbMscExpiry'])changes[field]=form.elements[field].value.trim();
    if(access.mode==='admin'){const stationOnly=assignments.isStationOnly(),[station,account]=stationOnly?[assignments.homeStation(),'']:form.elements.scope.value.split('|');changes.station=station;changes.account=account;changes.stationOnly=stationOnly;changes.workspaceStations=assignments.stations();changes.additionalAccounts=['secondScope','thirdScope'].map(name=>form.elements[name].value).filter(Boolean).map(value=>{const [station,account]=value.split('|');return {station,account};});}
    saving=true;assignments.setBusy(true);$('#save-person').disabled=true;$('#person-status').textContent='Saving changes…';
    try{
      if(assignmentId){const sourceId=assignmentId;if(preview){const plan=model.assignmentPlan(row.id,sourceId,access,data.employees),result={...data,employees:plan.employees,revision:data.revision+1};localStorage.setItem(storageKey,JSON.stringify(result));data=result;}else data=await api({method:'POST',body:JSON.stringify({id:row.id,employeeId:sourceId,revision:data.revision})},'/assign');showPerson(sourceId);$('#person-status').textContent='Employee assigned. Their existing profile and PBB details have been retained.';return;}
      if(data.access?.isServerOwner&&!form.elements.username.disabled)changes.username=form.elements.username.value.trim();
      const moving=changes.station&&!changes.stationOnly&&!row.stationOnly&&(!model.sameScope(changes,row));
      if(moving)changes.additionalAccounts=changes.additionalAccounts.filter(value=>!model.sameScope(value,changes));
      if(changes.additionalAccounts){const keys=[form.elements.scope.value,...changes.additionalAccounts.map(key)];if(new Set(keys).size!==keys.length)throw Error('Choose distinct Main, 2nd and 3rd accounts.');}
      const next={...row,...changes};if(!moving)model.validateLine(next,next.reportsTo,data.employees);
      for(const [idField,dateField] of [['pbbId','pbbExpiry'],['pbbMscId','pbbMscExpiry']])if(Boolean(next[idField])!==Boolean(next[dateField]))throw Error('Enter each PBB ID together with its valid-through date.');
      if(!model.titlesFor(row,access,data.employees).includes(next.position))throw Error('Choose a permitted title.');
      if(access.mode!=='admin'&&(!next.reportsTo||!model.managersFor(next,access,data.employees).some(r=>r.id===next.reportsTo)))throw Error('Choose a manager within your reporting team.');
      const nextRows=moving?model.mainAccountPlan(row.id,next,access,data.employees,crypto.randomUUID()).employees:data.employees.map(r=>r.id===row.id?next:r);if(!moving)for(const child of data.employees.filter(r=>model.reportingManagers(r,data.employees).some(manager=>manager.id===row.id)))model.validateLine(child,child.reportsTo,nextRows);
      if(preview){const result={...data,employees:nextRows,revision:data.revision+1};localStorage.setItem(storageKey,JSON.stringify(result));data=result;}else {const scopeValue=value=>(value||[]).map(scope=>({station:scope.station,account:scope.account})),same=(field,value)=>field==='username'?false:JSON.stringify(field==='additionalAccounts'?scopeValue(value):value??'')===JSON.stringify(field==='additionalAccounts'?scopeValue(row[field]):row[field]??''),sent=Object.fromEntries(Object.entries(changes).filter(([field,value])=>!same(field,value)));if(['station','account','stationOnly'].some(field=>Object.hasOwn(sent,field)))for(const field of ['station','account','stationOnly','workspaceStations','additionalAccounts'])if(Object.hasOwn(changes,field))sent[field]=changes[field];data=await api({method:'POST',body:JSON.stringify({id:row.id,revision:data.revision,changes:sent})});}
      if(permissionManager){const tab=$('.hr-profile-tabs [aria-selected=true]').id.split('-')[1];showPerson(row.id);personTab(tab);}else{$('#person-dialog').close();selected=null;render();}const toast=$('#hr-toast');toast.textContent=preview?'Preview updated · Saved in this browser':'Employee profile updated';toast.hidden=false;setTimeout(()=>toast.hidden=true,4000);
    }catch(error){$('#person-status').textContent=error.message;}finally{saving=false;assignments.setBusy(false);$('#save-person').disabled=false;}
  });
  document.addEventListener('click',event=>{const remove=event.target.closest('[data-delete-scope]');if(remove){if(remove.disabled||!canManageAccounts())return;const [station,account]=remove.dataset.deleteScope.split('|');deletingAccount={station,account};$('#hr-delete-account-description').textContent='Delete '+station+' / '+account+'? Only empty accounts can be deleted.';$('#hr-delete-account-status').textContent='';$('#hr-delete-account-dialog').showModal();return;}const insert=event.target.closest('[data-insert-target]');if(insert){openInsert(insert.dataset.insertTarget);return;}const person=event.target.closest('[data-person]');if(person){const parts=person.dataset.chartWorkspace?.split('|');showPerson(person.dataset.person,parts?{station:parts[0],account:parts[1]}:undefined);return;}const expand=event.target.closest('[data-expand]');if(expand){const id=expand.dataset.expand;collapsed.has(id)?collapsed.delete(id):collapsed.add(id);render();}const account=event.target.closest('[data-scope]');if(account){setView('chart');chooseScope(account.dataset.scope);}});
  $('#org-scope').onchange=event=>chooseScope(event.target.value);$('#org-search').oninput=render;
  for(const value of ['chart','accounts']){$('#'+value+'-tab').onclick=()=>setView(value);$('#'+value+'-tab').onkeydown=event=>{if(['ArrowRight','ArrowLeft','Home','End'].includes(event.key)){event.preventDefault();const next=event.key==='Home'?'chart':event.key==='End'?'accounts':value==='chart'?'accounts':'chart';setView(next);$('#'+next+'-tab').focus();}};}
  $('#close-person').onclick=closePerson;$('#cancel-person').onclick=closePerson;$('#person-dialog').addEventListener('cancel',event=>{event.preventDefault();closePerson();});
  $('#person-dialog').addEventListener('click',event=>{if(event.target===$('#person-dialog')){const bounds=event.target.getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)closePerson();}});
  $('#zoom-out').onclick=()=>{zoom=Math.max(.01,zoom/1.2);applyZoom();};$('#zoom-in').onclick=()=>{zoom=Math.min(1.5,zoom*1.2);applyZoom();};$('#zoom-reset').onclick=()=>{zoom=1;applyZoom();};
  $('#org-fit').onclick=()=>{collapsed.clear();$('#org-search').value='';render();fitChart();};
  $('#demo-role').onchange=()=>{closePerson();if($('#demo-role').value!=='admin')chooseScope('LAX|MU');else render();};
  $('#reset-preview').onclick=()=>{localStorage.removeItem(storageKey);data=hrReferenceData();const own=data.employees.find(row=>row.id==='account-MU');if(own)own.name='Lake';titleCache.clear();populateScopes();chooseScope(scope);};
  if(new URLSearchParams(location.search).get('view')==='accounts')setView('accounts');
  const mobile=matchMedia('(max-width:760px)'),sidebar=$('#hr-sidebar'),menu=$('.menu-toggle');
  function drawer(open){document.body.classList.toggle('sidebar-open',open);menu.setAttribute('aria-expanded',String(open));$('.sidebar-scrim').hidden=!open;sidebar.inert=mobile.matches&&!open;if(open)sidebar.querySelector('a').focus();}
  menu.onclick=()=>drawer(!document.body.classList.contains('sidebar-open'));$('.sidebar-scrim').onclick=()=>{drawer(false);menu.focus();};mobile.addEventListener('change',()=>drawer(false));drawer(false);
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){drawer(false);document.querySelectorAll('.department-nav').forEach(details=>details.open=false);}if(event.key==='Tab'&&mobile.matches&&document.body.classList.contains('sidebar-open')){const links=[...sidebar.querySelectorAll('a[href]')],first=links[0],last=links.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}});
  document.addEventListener('click',event=>document.querySelectorAll('.department-nav').forEach(details=>{if(!details.contains(event.target))details.open=false;}));
  $('#hr-date').textContent=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',weekday:'short',month:'short',day:'numeric'}).format(new Date());
  if(preview){
    data=hrReferenceData();try{const saved=JSON.parse(localStorage.getItem(storageKey));if(Array.isArray(saved?.employees)&&Array.isArray(saved?.accounts))data=saved;}catch{}
    const referenceIds=new Set(hrReferenceData().employees.map(row=>row.id));for(const row of data.employees){if(!referenceIds.has(row.id)&&row.isInserted===undefined){row.isInserted=true;row.createdForOrganization=true;}}
    const own=data.employees.find(row=>row.id==='account-MU');if(own?.name==='MU Business Manager')own.name='Lake';$('#flight-account').innerHTML='<div class="hr-preview-account"><span class="hr-preview-scope">LAX / MU</span><a href="/profile?preview=1" class="hr-user" aria-label="Lake profile"><span class="hr-user-avatar">L</span><span>Lake</span></a></div>';
    loaded=true;$('#hr-preview-note').hidden=false;$('#demo-role-label').hidden=false;populateScopes();chooseScope(scope);openRequestedPerson();
    // Keep the complete local design journey in preview mode, including Home → HR.
    document.querySelectorAll('a[href="/home"],a[href="/admin"]').forEach(link=>link.href+='?preview=1');
  }else if(window.firebase?.apps?.length){
    const accountScript=document.createElement('script');accountScript.src='/flight-account.js?v=20261127-supervisor-personnel';document.head.append(accountScript);
    firebase.auth().onAuthStateChanged(async current=>{user=current;$('#person-dialog').close();if(accountEditorHost){document.body.append($('#person-dialog'));$('#person-dialog').classList.remove('account-inline-editor');accountEditorHost=null;}permissionManager=false;personDirty=false;$('#person-dialog').classList.remove('hr-permission-manager');data={employees:[],accounts:[],access:null};loaded=false;render();if(!user){$('#hr-status').innerHTML='Sign in to view HR. <a href="/login.html">Sign in →</a>';return;}try{data=await api(undefined,organizationOnly?'':'?summary=1');loaded=true;populateScopes();chooseScope(organizationOnly?currentOrganizationScope():scope);openRequestedPerson();}catch(error){$('#hr-status').textContent=error.message;}});
  }else{$('#hr-status').innerHTML='Sign in to view HR. <a href="/login.html">Sign in →</a>';}
})();






