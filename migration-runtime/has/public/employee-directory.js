(() => {
 const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 let user,selected=null,current=null,tab='profile',listRun=0,detailRun=0,timer,busy=false,dirty=false;
 async function api(path,body){if(!user)throw Error('Please sign in.');const r=await fetch('/employee-api'+path,{cache:'no-store',method:body?'POST':'GET',headers:{Authorization:'Bearer '+await user.getIdToken(),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error||'Employee information is unavailable.'),{code:data.code});return data;}
 function avatar(person){const a=el('span',undefined,'employee-avatar');if(person.avatar){const image=el('img');image.src=person.avatar;image.alt='';a.append(image);}else a.textContent=person.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();return a;}
 async function search(){const run=++listRun,query=$('employee-search').value.trim();if(!query){$('employee-people').replaceChildren();$('employee-list-status').textContent='';return;}try{const data=await api('/people?q='+encodeURIComponent(query));if(run!==listRun)return;$('employee-people').replaceChildren();$('employee-list-status').textContent=data.people.length+' employees';for(const person of data.people){const b=el('button',undefined,'employee-person-button');b.type='button';b.setAttribute('aria-pressed',String(person.id===selected));const text=el('span');text.append(el('strong',person.name+(person.self?' · You':'')),el('small',person.position+' · '+person.station+' / '+person.account));b.append(avatar(person),text);b.onclick=()=>open(person.id);$('employee-people').append(b);}}catch(e){if(run===listRun)$('employee-list-status').textContent=e.message;}}
 async function open(id){if(busy)return;if(dirty){$('employee-profile-message').textContent='Save your changes before selecting another employee.';return;}const run=++detailRun;selected=id;$('employee-detail').replaceChildren(el('p','Loading profile…'));try{const data=await api('/people/'+encodeURIComponent(id));if(run!==detailRun)return;current=data;render();void search();}catch(e){if(run===detailRun)$('employee-detail').replaceChildren(el('p',e.message));}}
 function render(){const person=current.employee,canEditSection=tab==='pbb'?(person.canEditPbb??person.canEdit):person.canEdit,root=$('employee-detail');root.replaceChildren();const heading=el('header',undefined,'employee-profile-heading');heading.append(avatar(person),el('h2',person.name),el('p',person.position));const accounts=el('dl',undefined,'employee-account-slots');
  const memberships=[person,...(person.additionalAccounts||[])];
  for(const [index,label] of ['Main account','2nd account','3rd account'].entries()){
   const membership=memberships[index],slot=el('div',undefined,'employee-account-slot');
   const assigned=Boolean(membership?.station&&membership?.account);
   slot.classList.toggle('is-unassigned',!assigned);
   slot.classList.toggle('is-main',index===0);const title=el('dt'),number=el('span',String(index+1).padStart(2,'0'),'employee-account-order');title.append(el('span',label),number);const value=el('dd');if(assigned)value.append(el('span',membership.station,'employee-account-station'),document.createTextNode(' / '),el('strong',membership.account,'employee-account-code'));else value.append(el('span','+','employee-account-empty-icon'),el('span','Not assigned'));slot.append(title,value);
   accounts.append(slot);
  }
  heading.append(accounts);
  if(person.canViewProfile){
   const view=el('button','View employee profile','employee-assign-accounts');view.type='button';
   view.onclick=()=>{if(busy)return;if(dirty){$('employee-profile-message').textContent='Save or discard changes before opening employee settings.';return;}location.assign('/hr?person='+encodeURIComponent(person.id));};
   heading.append(view);
  }
  if(current.assignment?.available?.length){
   const assign=el('button','Assign accounts','employee-assign-accounts');assign.type='button';assign.setAttribute('aria-haspopup','dialog');
   assign.onclick=()=>{
    if(busy)return;
    if(dirty){$('employee-profile-message').textContent='Save or discard profile changes before assigning accounts.';return;}
    const profile=current,viewer=user;
    window.openEmployeeAccountEditor({...profile,onSave:async changes=>{
     const result=await api('/people/'+encodeURIComponent(person.id)+'/accounts',{revision:profile.revision,...changes});
     if(user!==viewer||current!==profile)return;
     current=result;render();$('employee-profile-message').textContent='Accounts saved.';void search();
     window.dispatchEvent(new Event('employee-accounts-updated'));
    }});
   };
   heading.append(assign);
  }
  root.append(heading);window.dispatchEvent(new CustomEvent('employee-login-support-selected',{detail:{id:person.id,root,canStart:()=>!busy&&!dirty}}));const tabs=el('div',undefined,'employee-profile-tabs');tabs.setAttribute('role','tablist');for(const [key,label] of [['profile','Profile'],['pbb','PBB settings']]){const b=el('button',label);b.type='button';b.dataset.employeeTab=key;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(tab===key));b.onclick=()=>{if(dirty){$('employee-profile-message').textContent='Save your changes before changing tabs.';return;}tab=key;render();};tabs.append(b);}root.append(tabs);
  if(!canEditSection)root.append(el('p',person.self?'Your profile · View only. Use My Profile for your own updates.':'View only. This profile is protected.','employee-profile-note'));
  const form=el('form',undefined,'employee-profile-form'),fields={};const field=(key,label,type='text',readOnly=false)=>{const wrap=el('label',label),input=el('input');input.name=key;input.type=type;input.value=person[key]||'';input.readOnly=readOnly||!canEditSection;input.maxLength=key==='name'?100:key==='nickname'?60:key==='companyEmail'?254:80;fields[key]=input;wrap.append(input);form.append(wrap);};
  if(tab==='profile'){field('name','Full name');field('nickname','Preferred name');field('companyEmail','HAS email','email');field('position','Title','text',true);}else{const isLax=String(person.station||'').trim().toUpperCase()==='LAX';field('pbbId','PBB ID');field('pbbExpiry','Valid through','date');if(isLax){form.append(el('h3','MSC · LAX'));field('pbbMscId','MSC PBB ID');field('pbbMscExpiry','Valid through','date');}form.append(el('p','Enter each PBB ID together with its valid-through date.','employee-profile-note'));}
  const footer=el('footer'),message=el('p','','employee-profile-message');message.id='employee-profile-message';message.setAttribute('role','status');footer.append(message);if(canEditSection){const save=el('button','Save changes');save.type='submit';const discard=el('button','Discard changes');discard.type='button';discard.onclick=()=>{dirty=false;render();};footer.append(discard,save);}form.append(footer);form.oninput=()=>{dirty=true;};form.onsubmit=async event=>{event.preventDefault();if(busy||!canEditSection)return;busy=true;for(const b of form.querySelectorAll('button'))b.disabled=true;message.textContent='Saving…';try{const changes=Object.fromEntries(Object.entries(fields).filter(([,input])=>!input.readOnly).map(([key,input])=>[key,input.value]));current=await api('/people/'+encodeURIComponent(person.id),{revision:current.revision,section:tab,changes});dirty=false;render();$('employee-profile-message').textContent='Saved.';void search();}catch(e){message.textContent=e.message;}finally{busy=false;for(const b of form.querySelectorAll('button'))b.disabled=false;}};root.append(form);
 }
 $('employee-search').oninput=()=>{clearTimeout(timer);++listRun;if($('employee-search').value.trim())timer=setTimeout(search,180);else void search();};window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
 window.firebase?.auth().onAuthStateChanged(async currentUser=>{user=currentUser;window.dispatchEvent(new CustomEvent('employee-directory-ready',{detail:null}));current=null;selected=null;dirty=false;++listRun;++detailRun;clearTimeout(timer);$('employee-search').value='';$('employee-people').replaceChildren();$('employee-list-status').textContent='';$('employee-detail').replaceChildren(el('p','Select an employee to view their profile.','employee-empty'));$('employee-workspace').hidden=true;$('employee-access-status').textContent=user?'Checking access…':'Please sign in to view Employee.';if(!user)return;try{const access=await api('/access');if(user!==currentUser)return;if(!access.canAccess)throw Error('Employee access is not granted.');$('employee-access-status').textContent='';$('employee-workspace').hidden=false;window.dispatchEvent(new CustomEvent('employee-directory-ready',{detail:{uid:user.uid,canStart:()=>!busy&&!dirty}}));await search();}catch(e){$('employee-access-status').textContent=e.message;}});
})();
