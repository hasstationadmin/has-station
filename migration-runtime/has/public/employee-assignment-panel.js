(function(root){
 'use strict';
 root.createEmployeeAssignmentPanel=function({dialog,form,onChange,status}){
  const names=['scope','secondScope','thirdScope'];
  let stations=[],catalog=[],editable=false,busy=false,chosen='',target='scope',stationOnly=false,homeStation='';
  const key=a=>a.station+'|'+a.account;
  const aside=document.createElement('aside');aside.className='hr-assignment-panel';aside.setAttribute('aria-label','Assign stations and accounts');
  const zone=document.createElement('section');zone.className='hr-station-drop';zone.tabIndex=0;zone.setAttribute('aria-label','Assigned stations. Drop a station here.');
  form.elements.scope.closest('label').before(zone);
  const mobile=window.matchMedia?.('(max-width:760px)');
  const side=document.createElement('section');side.className='hr-editor-side';
  const sideActions=document.createElement('div');sideActions.className='hr-sidebar-actions';
  const originalActions=form.querySelector('.hr-drawer-actions'),closeButton=form.querySelector('#cancel-person'),saveButton=form.querySelector('#save-person');if(saveButton)saveButton.setAttribute('form',form.id||'person-form');
  let activeTab='profile';
  function placeAssignments(){
   const settings=form.querySelector('.hr-management-settings'),inline=dialog.classList.contains('account-inline-editor'),sideBySide=inline&&!mobile?.matches&&activeTab==='profile';
   if(sideBySide){side.append(aside,sideActions);sideActions.append(...[closeButton,saveButton].filter(Boolean));dialog.append(side);}
   else{if(mobile?.matches&&settings)settings.before(aside);else dialog.append(aside);if(originalActions)originalActions.append(...[closeButton,saveButton].filter(Boolean));side.remove();}
  }
  placeAssignments();mobile?.addEventListener('change',placeAssignments);
  function button(text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.disabled=!editable;b.onclick=fn;return b;}
  function changed(){onChange();render();}
  const safety=()=>form.elements.position?.value==='Safety Advocate';
  form.elements.position?.addEventListener('change',()=>{if(editable&&!busy)changed();});
  function addStation(station){if(!editable||busy||!catalog.some(a=>a.station===station))return;if(safety()){stations=[station];homeStation=station;}else if(!stations.includes(station))stations.push(station);chosen=station;changed();}
  function assign(scope,name){
   if(!editable||busy||safety()||!names.includes(name)||form.elements[name].disabled)return;
   if(!stations.includes(scope.station)){status('Assign '+scope.station+' to the profile first.');return;}
   if(!catalog.some(a=>key(a)===key(scope)))return;
   if(names.some(other=>other!==name&&form.elements[other].value===key(scope))){status('This account is already assigned to another slot.');return;}
   if(stationOnly&&name!=='scope'){status('Assign a Main account to use account slots.');return;}
   if(name==='scope')stationOnly=false;
   form.elements[name].value=key(scope);changed();status('Unsaved assignments · Save changes to apply.');
  }
  function drop(el,kind,fn){el.addEventListener('dragover',e=>{if(editable&&!busy){e.preventDefault();e.dataTransfer.dropEffect='copy';el.classList.add('is-drop-target');}});el.addEventListener('dragleave',()=>el.classList.remove('is-drop-target'));el.addEventListener('drop',e=>{e.preventDefault();el.classList.remove('is-drop-target');if(!editable||busy)return;try{const value=JSON.parse(e.dataTransfer.getData('application/x-has-assignment'));if(value.kind===kind)fn(value);}catch{status('Choose a station or account from the assignment panel.');}});}
  drop(zone,'station',value=>addStation(value.station));
  for(const name of names){const select=form.elements[name],el=select.closest('label');el.classList.add('hr-account-drop');el.tabIndex=0;select.hidden=true;drop(el,'account',value=>assign(value,name));el.addEventListener('focus',()=>{target=name;renderAside();});el.addEventListener('click',()=>{target=name;renderAside();});}
  function draggable(b,value){b.draggable=editable;b.addEventListener('dragstart',e=>{if(!editable||busy){e.preventDefault();return;}e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('application/x-has-assignment',JSON.stringify(value));});return b;}
  function renderAside(){
   aside.replaceChildren();const h=document.createElement('h2');h.textContent='Station & Account';aside.append(h);
   const help=document.createElement('p');help.textContent=safety()?'Safety Advocate is assigned to a station. No account assignment is needed.':editable?'Drag a station into the profile, then drag an account into a slot. You can also use the buttons below.':'Station and account assignments are managed by an administrator.';aside.append(help);
   const title=document.createElement('h3');title.textContent='1 · Station';aside.append(title);
   const list=document.createElement('div');list.className='hr-assignment-stations';
   for(const station of [...new Set(catalog.map(a=>a.station))].sort()){
    const b=draggable(button(station,()=>{chosen=station;renderAside();}),{kind:'station',station});b.setAttribute('aria-pressed',String(chosen===station));list.append(b);
   }aside.append(list);
   if(!chosen)return;
   const add=button(stations.includes(chosen)?chosen+' assigned':'Assign '+chosen,()=>addStation(chosen));add.disabled=!editable||stations.includes(chosen);if(editable&&!stations.includes(chosen))aside.append(add);
   if(safety())return;
   const only=button('Station only · No Main account',()=>{if(!editable||busy)return;const role=form.elements.position?.value;if(!['Regional Manager','General Manager','Interim General Manager','Airport Manager','Airport Operations Manager','Safety Advocate'].includes(role)){status('Station only is available for station management titles.');return;}if(!stations.includes(chosen))stations.push(chosen);homeStation=chosen;stationOnly=true;for(const name of names)form.elements[name].value='';changed();status('Station-only assignment · Save changes to apply.');});only.setAttribute('aria-pressed',String(stationOnly&&stations.includes(chosen)));if(editable&&['Regional Manager','General Manager','Interim General Manager','Airport Manager','Airport Operations Manager','Safety Advocate'].includes(form.elements.position?.value))aside.append(only);
   const heading=document.createElement('h3');heading.textContent='2 · '+chosen+' Accounts';aside.append(heading);
   const label=document.createElement('label');label.textContent='Click an account to assign to';const select=document.createElement('select');select.setAttribute('aria-label','Account destination');for(const [i,name] of names.entries()){const o=document.createElement('option');o.value=name;o.textContent=['Main account','2nd account','3rd account'][i];select.append(o);}select.value=target;select.disabled=!editable;select.onchange=()=>target=select.value;label.append(select);aside.append(label);
   const accounts=document.createElement('div');accounts.className='hr-assignment-accounts';for(const scope of catalog.filter(a=>a.station===chosen)){const b=draggable(button(scope.account,()=>assign(scope,target)),{kind:'account',...scope});b.title=scope.station+' / '+scope.account;b.disabled=!editable||!stations.includes(chosen);accounts.append(b);}aside.append(accounts);
  }
  function render(){
   if(safety()){stationOnly=true;for(const name of names)form.elements[name].value='';}else if(!['Regional Manager','General Manager','Interim General Manager','Airport Manager','Airport Operations Manager'].includes(form.elements.position?.value))stationOnly=false;
   for(const name of names)form.elements[name].closest('label').hidden=safety();
   if(form.elements.reportingScope)form.elements.reportingScope.closest('label').hidden=safety();
   zone.replaceChildren();const h=document.createElement('strong');h.textContent='Assigned stations';zone.append(h);
   const help=document.createElement('p');help.textContent='Drop stations here. General Manager and Regional Manager can access all reports in these stations.';zone.append(help);
   for(const station of stations){const b=button(station+' ×',()=>{if(names.some(name=>{const value=form.elements[name].value;return value.split('|')[0]===station&&!(name==='scope'&&value==='HQ|HQ'&&employeeAccountGroups.stationOnlyAllowed({position:form.elements.position?.value}));})){status('Move or clear the accounts in '+station+' before removing it.');return;}if(stationOnly&&station===homeStation){status('Choose another station-only home station before removing this station.');return;}stations=stations.filter(s=>s!==station);changed();});b.setAttribute('aria-label','Remove station '+station);b.disabled=!editable||busy;zone.append(b);}
   for(const name of names){
    const select=form.elements[name],value=select.value,el=select.closest('label');select.replaceChildren();const empty=document.createElement('option');empty.value='';empty.textContent='None';select.append(empty);
    for(const scope of catalog.filter(a=>stations.includes(a.station)||name==='scope'&&key(a)===value&&value==='HQ|HQ')){const o=document.createElement('option');o.value=key(scope);o.textContent=scope.account+' · '+scope.station;select.append(o);}select.value=value;
    for(const o of select.options)o.disabled=!!o.value&&names.some(other=>other!==name&&form.elements[other].value===o.value);
    el.querySelector('.hr-account-chips')?.remove();const chips=document.createElement('div');chips.className='hr-account-chips';
    if(select.value){
     const [station,account]=select.value.split('|');const remove=button(station+' / '+account+' ×',()=>{if(!editable||busy||select.disabled)return;select.value='';changed();status(name==='scope'?'Main account cleared · Assign a Main account before saving.':'Unsaved assignments · Save changes to apply.');});remove.disabled=!editable||select.disabled;remove.setAttribute('aria-label','Remove '+['Main account','2nd account','3rd account'][names.indexOf(name)]+' '+station+' / '+account);chips.append(remove);
    }else{const hint=document.createElement('span');hint.className='hr-account-empty';hint.textContent=stationOnly?(name==='scope'?homeStation+' · Station only (no Main account)':'Not used for station-only assignment'):editable?'Drop an account here':'No account assigned';chips.append(hint);}
    el.append(chips);
   }
   renderAside();
  }
  return {setTab(value){activeTab=value;placeAssignments();},load(row,accounts,canEdit){placeAssignments();catalog=accounts;stationOnly=row.stationOnly===true||safety();homeStation=row.station;stations=[...new Set(row.workspaceStations??[row.station,...(row.additionalAccounts||[]).map(a=>a.station)])];editable=canEdit;chosen=stations[0]||catalog[0]?.station||'';render();},stations:()=>[...stations],isStationOnly:()=>stationOnly,homeStation:()=>homeStation,setBusy(value){busy=value;aside.inert=value;zone.inert=value;for(const name of names)form.elements[name].closest('label').inert=value;}};
 };
})(window);
