(() => {
 const button=document.createElement('button');button.type='button';button.className='profile-pbb-secondary';button.textContent='Edit PBB information';button.hidden=true;
 document.querySelector('.profile-pbb-actions').prepend(button);
 const dialog=document.createElement('dialog');dialog.className='profile-edit-dialog';dialog.setAttribute('aria-labelledby','own-pbb-title');
 dialog.innerHTML='<form><h2 id="own-pbb-title">My PBB information</h2><div class="profile-fields"></div><p role="status" aria-live="polite"></p><div class="profile-actions"><button type="button">Cancel</button><button type="submit" class="profile-primary">Save changes</button></div></form>';
 document.body.append(dialog);
 const form=dialog.querySelector('form'),fields=dialog.querySelector('.profile-fields'),status=dialog.querySelector('[role="status"]'),cancel=dialog.querySelector('[type="button"]');
 let profile,version=0,view,busy=false;
 const own=result=>result.employees?.find(row=>row.id===profile?.id&&row.canEdit);
 window.addEventListener('employee-profile-updated',async event=>{
  const current=++version;profile=event.detail;button.hidden=true;
  if(profile?.position!=='Safety Advocate')return;
  try{const result=await peopleApi('/employee-admin-api/pbb');if(current===version)button.hidden=!own(result);}catch{}
 });
 button.onclick=async()=>{
  if(busy)return;busy=true;button.disabled=true;
  try{
   view=await peopleApi('/employee-admin-api/pbb');const row=own(view);if(!row)throw Error('You cannot edit your PBB information.');
   fields.replaceChildren();
   for(const [key,label] of [['pbbId',profile.station==='LAX'?'TBIT PBB ID':'PBB ID'],['pbbExpiry','PBB valid through'],...(profile.station==='LAX'?[['pbbMscId','MSC PBB ID'],['pbbMscExpiry','MSC valid through']]:[])]){
    const wrapper=document.createElement('label'),input=document.createElement('input');wrapper.textContent=label;input.name=key;input.type=key.endsWith('Expiry')?'date':'text';if(input.type==='text')input.maxLength=80;input.value=row[key]||'';wrapper.append(input);fields.append(wrapper);
   }
   status.textContent='';dialog.showModal();fields.querySelector('input').focus();
  }catch(error){document.querySelector('#profile-status').textContent=error.message;}finally{busy=false;button.disabled=false;}
 };
 cancel.onclick=()=>{if(!busy)dialog.close();};dialog.oncancel=event=>{if(busy)event.preventDefault();};
 form.onsubmit=async event=>{
  event.preventDefault();if(busy)return;busy=true;form.querySelectorAll('button,input').forEach(el=>el.disabled=true);
  try{
   const row=own(view);if(!row)throw Error('Reload your profile before saving.');
   const body={id:profile.id,revision:view.revision};for(const input of fields.querySelectorAll('input'))body[input.name]=input.value.trim();
   await peopleApi('/employee-admin-api/pbb',body);
   // Reload the profile so qualification warnings and displayed certificates use saved values.
   document.querySelector('#reload-profile').click();dialog.close();
  }catch(error){status.textContent=error.message;}finally{busy=false;form.querySelectorAll('button,input').forEach(el=>el.disabled=false);}
 };
})();
