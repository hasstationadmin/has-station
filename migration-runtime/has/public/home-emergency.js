(() => {
 const status=document.getElementById('home-emergency-status'),contact=document.getElementById('home-emergency-contact'),list=document.getElementById('home-emergency-list'),scope=document.getElementById('home-emergency-scope');
 if(!status||!contact)return;
 const panel=status.closest('.home-emergency-panel'),setup=document.getElementById('home-emergency-setup');
 const preview=['127.0.0.1','localhost','[::1]'].includes(window.location?.hostname)&&new URLSearchParams(window.location.search).get('preview')==='1';
 let generation=0,context=window.hasReportContext,loadedKey=null,loadingKey=null;
 const contextKey=()=>JSON.stringify([window.firebase?.auth?.().currentUser?.uid||null,context?.scope||null,window.workspaceHeaders?.()||{}]);
 const edit=document.createElement('button');edit.type='button';edit.className='home-emergency-edit';edit.textContent='EDIT';edit.hidden=true;
 const download=document.createElement('button');download.type='button';download.className='home-emergency-download';download.textContent='DOWNLOAD';download.setAttribute('aria-label','Download Emergency Notification Procedure PDF');download.hidden=true;panel.querySelector('.panel-heading').append(download,edit);
 download.onclick=async()=>{
  const key=contextKey(),label=scope.textContent;download.disabled=true;download.textContent='PREPARING…';
  try{
   const blob=await window.hasReportRequest('/checklist/emergency-notification/export');if(key!==contextKey())throw Error('Account changed. Please download again.');
   const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=['Emergency_Notification_Procedure',...label.split('/').map(part=>part.trim()).filter(Boolean)].join('_')+'.pdf';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
   if(!contact.hidden)status.hidden=true;
  }catch(error){status.hidden=false;status.textContent=error.message;}finally{download.disabled=false;download.textContent='DOWNLOAD';}
 };
 const editDialog=document.createElement('dialog');editDialog.className='home-emergency-editor';editDialog.setAttribute('aria-label','Edit Emergency Notification Procedure');document.body.append(editDialog);
 let editingDirty=false,savingEmergency=false;
 const closeEmergency=()=>{if(savingEmergency)return;if(editingDirty&&!confirm('Discard unsaved emergency contact changes?'))return;editingDirty=false;editDialog.close();};
 editDialog.addEventListener('cancel',event=>{event.preventDefault();closeEmergency();});editDialog.addEventListener('click',event=>{if(event.target===editDialog){const rect=editDialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)closeEmergency();}});
 edit.onclick=async()=>{
  edit.disabled=true;
  try{
   const account=window.workspaceHeaders?.()['X-Workspace-Account']||'',data=await window.hasReportRequest('/checklist/emergency-notification/content');if(account!==(window.workspaceHeaders?.()['X-Workspace-Account']||''))throw Error('Account changed. Please reopen the editor.');if(!data.canEdit)throw Error('You do not have permission to edit these contacts.');
   const model=window.emergencyNotification,contacts=model.normalize({...data.values,...data.contacts},data.directory),fields=[];
   editDialog.replaceChildren();const heading=document.createElement('h2');heading.textContent='Emergency Notification Procedure';const sub=document.createElement('p');sub.textContent=data.scope.station+' / '+data.scope.account;const form=document.createElement('form');form.className='home-emergency-edit-form';form.method='dialog';
   for(const call of model.calls){const group=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=call.ordinal+' CALL · '+model.titleFor(call,contacts,data.directory);group.append(legend);
    for(const [key,label,options] of [...(call.titleKey?[[call.titleKey,'Title',call.titleOptions]]:[]),...(call.name?[[call.name,'Name',call.select?[...new Set([contacts[call.name],...(data.directory||[]).map(r=>r.name)].filter(Boolean))]:null]]:[]),[call.phone,'Phone',null]]){
     const holder=document.createElement('label');holder.textContent=label;const input=document.createElement(options?'select':'input');if(options)for(const text of options){const option=document.createElement('option');option.value=text;option.textContent=text;input.append(option);}else{input.type=label==='Phone'?'tel':'text';input.maxLength=label==='Phone'?80:160;}input.value=contacts[key]||'';input.required=true;input.name=key;holder.append(input);group.append(holder);fields.push([key,input]);
    }form.append(group);
   }
   const message=document.createElement('p');message.setAttribute('role','status');const actions=document.createElement('div');actions.className='home-emergency-edit-actions';const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';cancel.onclick=closeEmergency;const save=document.createElement('button');save.type='submit';save.textContent='Save changes';actions.append(cancel,save);form.append(message,actions);form.oninput=()=>{editingDirty=true;};
   form.onsubmit=async event=>{event.preventDefault();if(savingEmergency||!form.reportValidity())return;if(account!==(window.workspaceHeaders?.()['X-Workspace-Account']||'')){message.textContent='Account changed. Close and reopen this editor.';return;}savingEmergency=true;save.disabled=true;cancel.disabled=true;form.querySelectorAll('input,select').forEach(input=>input.disabled=true);try{await window.hasReportRequest('/checklist/emergency-notification/content',{revision:data.revision,values:{...data.values,...Object.fromEntries(fields.map(([key,input])=>[key,input.value.trim()]))}});editingDirty=false;editDialog.close();try{localStorage.setItem('has-emergency-updated',String(Date.now()));}catch{}await refresh(true);}catch(error){message.textContent=error.message;}finally{savingEmergency=false;save.disabled=false;cancel.disabled=false;form.querySelectorAll('input,select').forEach(input=>input.disabled=false);}};
   editDialog.append(heading,sub,form);editingDirty=false;editDialog.showModal();
  }catch(error){status.hidden=false;status.textContent=error.message;}finally{edit.disabled=false;}
 };

 function clear(message){edit.hidden=true;download.hidden=true;if(setup)setup.hidden=true;contact.hidden=true;list.replaceChildren();scope.textContent='';status.hidden=false;status.textContent=message;}
 async function refresh(force=false){
  const key=contextKey();
  panel.hidden=!context?.canEpn||!!context.error;
  if(!context?.canEpn||context.error){++generation;loadedKey=null;loadingKey=null;clear(context?.error?'Sign in to view your account’s emergency contact.':'Emergency contact is unavailable for your account.');return;}
  if(!force&&(loadedKey===key||loadingKey===key))return;
  const current=++generation;loadingKey=key;loadedKey=null;
  clear('Loading emergency contact…');
  try{
   let data;
   if(preview){const values=JSON.parse(localStorage.getItem('has-emergency-design')||'null');data={revision:values?1:0,contacts:values||{},scope:{station:'LAX',account:'MU'}};}
   else data=await window.hasReportRequest('/checklist/emergency-notification/content');
   if(current!==generation)return;edit.hidden=data.canEdit!==true;
   if(!data.revision){loadedKey=key;clear('Emergency contacts have not been set up for this account.');edit.hidden=data.canEdit!==true;return;}
   const model=window.emergencyNotification,contacts=model.normalize({...data.values,...data.contacts},data.directory);
   for(const call of model.calls){
    const row=document.createElement('li');row.dataset.call=String(call.number);
    const heading=document.createElement('div');heading.className='home-emergency-call-heading';
    const order=document.createElement('span');order.className='home-emergency-order';order.textContent=call.ordinal+' CALL';
    const title=document.createElement('strong');title.className='home-emergency-role';title.textContent=model.titleFor(call,contacts,data.directory);heading.append(order,title);row.append(heading);
    const number=String(contacts[call.phone]||'').trim(),dial=number.replace(/[^+\d]/g,''),canDial=/^\+?\d{3,}$/.test(dial),phone=document.createElement('a');phone.className='home-emergency-phone';phone.textContent=number||'Phone not set';phone.setAttribute('aria-label',call.ordinal+' call '+model.titleFor(call,contacts,data.directory)+' phone number');if(canDial)phone.href='tel:'+dial;
    if(call.name){
     const actions=document.createElement('div');actions.className='home-emergency-contact-actions';const name=String(contacts[call.name]||'').trim()||'Name not set',toggle=document.createElement('button'),dialLink=document.createElement('a');
     phone.id='home-emergency-phone-'+call.number;phone.hidden=true;
     toggle.type='button';toggle.className='home-emergency-person home-emergency-name-toggle';toggle.textContent=name;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',phone.id);toggle.onclick=()=>{phone.hidden=!phone.hidden;toggle.setAttribute('aria-expanded',String(!phone.hidden));};
     dialLink.className='home-emergency-person home-emergency-name-call';dialLink.textContent=name;dialLink.setAttribute('aria-label','Call '+name);if(canDial)dialLink.href='tel:'+dial;else{dialLink.setAttribute('aria-disabled','true');dialLink.title='Phone not set';}
     actions.append(toggle,dialLink,phone);row.append(actions);
    }else row.append(phone);
    list.append(row);
   }
   scope.textContent=data.scope.station+' / '+data.scope.account;status.hidden=true;contact.hidden=false;download.hidden=preview;loadedKey=key;
  }catch(error){if(current===generation){loadedKey=null;if(error.status===403)panel.hidden=true;clear('Unable to load the emergency contact. Please retry.');}}
  finally{if(current===generation)loadingKey=null;}
 }
 window.addEventListener('has-report-context',event=>{context=event.detail;refresh();});
 window.addEventListener('storage',event=>{if(event.key==='has-emergency-updated'&&context?.canEpn)refresh(true);});
 if(context)refresh();
})();

