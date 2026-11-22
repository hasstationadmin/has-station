(() => {
 const status=document.getElementById('home-emergency-status'),contact=document.getElementById('home-emergency-contact'),list=document.getElementById('home-emergency-list'),scope=document.getElementById('home-emergency-scope');
 if(!status||!contact)return;
 const panel=status.closest('.home-emergency-panel'),setup=document.getElementById('home-emergency-setup');
 const preview=['127.0.0.1','localhost','[::1]'].includes(window.location?.hostname)&&new URLSearchParams(window.location.search).get('preview')==='1';
 let generation=0,context=window.hasReportContext;
 function clear(message){if(setup)setup.hidden=true;contact.hidden=true;list.replaceChildren();scope.textContent='';status.hidden=false;status.textContent=message;}
 async function refresh(){
  const current=++generation;
  panel.hidden=!context?.canChecklist||!!context.error;
  if(!context?.canChecklist||context.error){clear(context?.error?'Sign in to view your account’s emergency contact.':'Emergency contact is unavailable for your account.');return;}
  clear('Loading emergency contact…');
  try{
   let data;
   if(preview){const values=JSON.parse(localStorage.getItem('has-emergency-design')||'null');data={revision:values?1:0,contacts:values||{},scope:{station:'LAX',account:'MU'}};}
   else data=await window.hasReportRequest('/checklist/emergency-notification/content');
   if(current!==generation)return;
   if(!data.revision){clear('Emergency contacts have not been set up for this account.');if(setup)setup.hidden=data.canEdit!==true;return;}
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
   scope.textContent=data.scope.station+' / '+data.scope.account;status.hidden=true;contact.hidden=false;
  }catch(error){if(current===generation){if(error.status===403)panel.hidden=true;clear('Unable to load the emergency contact. Open Checklist to view the procedure.');}}
 }
 window.addEventListener('has-report-context',event=>{context=event.detail;refresh();});
 window.addEventListener('focus',()=>{if(context?.canChecklist)refresh();});
 window.addEventListener('storage',event=>{if(event.key==='has-emergency-updated'&&context?.canChecklist)refresh();});
 if(context)refresh();
})();
