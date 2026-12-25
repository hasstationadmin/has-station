(() => {
 const labels=['Main account','2nd account','3rd account'];
 const key=scope=>scope?JSON.stringify([scope.station,scope.account]):'';
 const same=(a,b)=>key(a)===key(b);
 // LAX/OPS is an extra account for people of another account, never a new Main account.
 const extraOnly=scope=>scope?.station==='LAX'&&scope.account==='OPS';
 const el=(tag,text,className)=>{
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(className)node.className=className;
  return node;
 };
 const button=(text,action,className)=>{
  const node=el('button',text,className);
  node.type='button';node.onclick=action;
  return node;
 };

 window.openEmployeeAccountEditor=({employee,assignment,onSave})=>{
  const {available,canChangeMain,canChangeStations}=assignment;
  let slots=[employee,...(employee.additionalAccounts||[])],stations=[...assignment.stations];
  let chosen=available.some(a=>a.station===employee.station)?employee.station:available[0]?.station;
  let destination=canChangeMain?0:1,busy=false;
  const initial=JSON.stringify([slots.map(key),[...stations].sort()]);
  const dialog=el('dialog',undefined,'employee-assignment-dialog');
  dialog.setAttribute('aria-labelledby','employee-assignment-title');
  const heading=el('header'),title=el('h2','Assign accounts');title.id='employee-assignment-title';
  heading.append(title,el('p',employee.name));
  const workbench=el('div',undefined,'employee-assignment-workbench');
  const status=el('p','','employee-assignment-status');status.setAttribute('role','status');
  const footer=el('footer'),cancel=button('Discard changes',()=>dialog.close()),save=button('Save accounts',saveAssignments,'employee-assignment-primary');
  footer.append(cancel,save);dialog.append(heading,workbench,status,footer);
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});

  function canEditSlot(index){return index===0?canChangeMain:!slots[index]||available.some(a=>same(a,slots[index]));}
  function canRemoveSlot(index){return index>0&&canEditSlot(index);}
  function changed(){return initial!==JSON.stringify([slots.map(key),[...stations].sort()]);}
  function assign(scope,index){
   if(busy||!canEditSlot(index)||!available.some(a=>same(a,scope)))return;
   if(!stations.includes(scope.station)){status.textContent='Assign '+scope.station+' first.';return;}
   if(index>slots.length){status.textContent='Fill the 2nd account first.';return;}
   const existing=slots.findIndex(a=>same(a,scope));
   if(existing===index)return;
   if(index===0&&extraOnly(scope)||existing===0&&extraOnly(slots[index])){status.textContent='LAX / OPS can only be the 2nd or 3rd account.';return;}
   if(existing>=0){
    if(!slots[index]||!canEditSlot(existing)){status.textContent='This account is already in another slot.';return;}
    slots[existing]=slots[index];
   }
   slots[index]=scope;slots=slots.filter(Boolean);status.textContent='';render();
  }
  function assignStation(station){
   if(busy||!canChangeStations||stations.includes(station)||!available.some(scope=>scope.station===station))return;
   stations.push(station);chosen=station;status.textContent='';render();
  }
  function drag(node,payload){
   node.draggable=!node.disabled;
   node.ondragstart=event=>{event.dataTransfer.effectAllowed='copy';event.dataTransfer.setData('application/x-has-assignment',JSON.stringify(payload));};
   return node;
  }
  function drop(node,kind,enabled,apply){
   if(!enabled)return;
   node.ondragover=event=>{if(event.dataTransfer.types.includes('application/x-has-assignment')){event.preventDefault();event.dataTransfer.dropEffect='copy';node.classList.add('is-over');}};
   node.ondragleave=()=>node.classList.remove('is-over');
   node.ondrop=event=>{event.preventDefault();node.classList.remove('is-over');try{const data=JSON.parse(event.dataTransfer.getData('application/x-has-assignment'));if(data?.kind===kind)apply(data);}catch{}};
  }
  function render(){
   const zones=el('section',undefined,'employee-assignment-zones');
   const stationZone=el('div',undefined,'employee-assignment-zone');stationZone.append(el('strong','Assigned stations'));
   drop(stationZone,'station',canChangeStations,data=>assignStation(data.station));
   const stationChips=el('div',undefined,'employee-assignment-chips');
   for(const station of stations){
    const canRemove=canChangeStations&&!slots.some(scope=>scope.station===station);
    if(!canRemove){stationChips.append(el('span',station));continue;}
    const chip=button(station+' ×',()=>{stations=stations.filter(item=>item!==station);render();});
    chip.setAttribute('aria-label','Remove station '+station);stationChips.append(chip);
   }
   stationZone.append(stationChips);zones.append(stationZone);
   for(const [index,label] of labels.entries()){
    const scope=slots[index],zone=el('div',undefined,'employee-assignment-zone');zone.dataset.assignmentSlot=String(index);
    zone.append(el('strong',label));drop(zone,'account',canEditSlot(index),data=>assign(data,index));
    const chips=el('div',undefined,'employee-assignment-chips');
    if(scope){
     const name=scope.station+' / '+scope.account;
     if(canRemoveSlot(index)){
      const remove=button(name+' ×',()=>{slots.splice(index,1);render();});
      remove.setAttribute('aria-label','Remove '+label+' '+name);chips.append(remove);
     }else chips.append(el('span',name));
    }else chips.append(el('small',canEditSlot(index)?'Drop an account here':'Not assigned'));
    zone.append(chips);zones.append(zone);
   }
   const pool=el('aside',undefined,'employee-assignment-pool');
   pool.append(el('h3','Station & Account'),el('p','Drag an account to a slot, or choose a slot and tap an account.'));
   const stationPicker=el('div',undefined,'employee-assignment-choices');
   for(const station of [...new Set(available.map(scope=>scope.station))].sort()){
    const choose=button(station,()=>{chosen=station;render();});
    choose.setAttribute('aria-pressed',String(chosen===station));
    stationPicker.append(canChangeStations?drag(choose,{kind:'station',station}):choose);
   }
   pool.append(stationPicker);
   if(chosen&&canChangeStations&&!stations.includes(chosen))pool.append(button('Assign '+chosen,()=>assignStation(chosen)));
   const slotLabel=el('label','Account slot'),select=el('select');
   if(!canEditSlot(destination))destination=labels.findIndex((_,index)=>canEditSlot(index));
   for(const [index,label] of labels.entries()){const option=new Option(label,String(index));option.disabled=!canEditSlot(index);select.append(option);}
   select.value=String(destination);select.onchange=()=>{destination=Number(select.value);};slotLabel.append(select);pool.append(slotLabel);
   const accounts=el('div',undefined,'employee-assignment-choices');
   for(const scope of available.filter(scope=>scope.station===chosen)){
    const item=button(scope.account,()=>assign(scope,destination));item.title=scope.station+' / '+scope.account;item.disabled=!stations.includes(scope.station);
    accounts.append(drag(item,{kind:'account',station:scope.station,account:scope.account}));
   }
   pool.append(accounts);workbench.replaceChildren(zones,pool);save.disabled=busy||!changed();
  }
  async function saveAssignments(){
   if(busy||!changed())return;
   busy=true;workbench.inert=true;save.disabled=cancel.disabled=true;status.textContent='Saving accounts…';
   try{
    await onSave({accounts:slots.map(({station,account})=>({station,account})),stations});dialog.close();
   }catch(error){
    status.textContent=error.message;
    if(['PASSKEY_REAUTH_REQUIRED','PASSKEY_REQUIRED'].includes(error.code)){
     const verify=el('a',' Verify your passkey again.');verify.href='/has-login.html?reauth=1&next='+encodeURIComponent(location.pathname+location.search);status.append(verify);
    }
   }finally{busy=false;workbench.inert=false;save.disabled=cancel.disabled=false;}
  }
  render();document.body.append(dialog);dialog.showModal();
 };
})();
