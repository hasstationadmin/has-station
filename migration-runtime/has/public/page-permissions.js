(()=>{
 if ((sessionStorage.getItem('has-role-preview')||sessionStorage.getItem('has-employee-preview')) && document.body.dataset.workspacePage !== 'home') {
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = '/home-role-preview.css?v=20261127-organization-scope';
  document.head.append(style);
  import('/home-role-preview.js?v=20261127-organization-scope');
 }
 const page=document.body.dataset.workspacePage,auth=window.firebase?.apps?.length&&firebase.auth();
 let button=document.querySelector('[data-page-permissions]');
 if(page&&!button){button=document.createElement('button');button.type='button';button.hidden=true;button.className='workspace-permission-button';button.textContent='Page permissions';button.dataset.pagePermissions='/has-page-api/'+page+'/permissions';document.body.append(button);}
 if(!auth||!button){document.body.removeAttribute('data-permission-pending');return;}
 function bindPermissionButton(button){
 const endpoint=button.dataset.pagePermissions;
 const request=async(path,body)=>{const response=await fetch(path,{cache:'no-store',headers:{Authorization:'Bearer '+await auth.currentUser.getIdToken(),...(body?{'Content-Type':'application/json'}:{})},...(body?{method:'POST',body:JSON.stringify(body)}:{})});const data=await response.json();if(!response.ok)throw Error(data.error||'Permissions unavailable.');return data;};
 const dialog=document.createElement('dialog');dialog.className='page-permission-dialog';dialog.innerHTML='<form><aside class="permission-sidebar"><h2>Page permissions</h2><p>Access by Role</p><button class="permission-discard" type="button">Close</button></aside><section class="permission-main"><header><h3>Roles</h3><button class="permission-close" type="button" aria-label="Close permissions">×</button></header><label class="permission-private"><span><strong>Restrict page by Role</strong><small>Administrators retain access. Business actions still require role permissions.</small></span><input name="restricted" type="checkbox" class="permission-switch"></label><div class="permission-audience"><fieldset><legend>Roles with page access</legend><div class="role-choices"></div></fieldset></div><p class="permission-status" role="status"></p><footer><button type="submit">Save permissions</button></footer></section></form>';document.body.append(dialog);
 const form=dialog.querySelector('form'),status=dialog.querySelector('[role=status]'),choices=dialog.querySelector('.role-choices');let revision=0;
 function render(data){revision=data.revision;form.elements.restricted.checked=data.restricted;choices.replaceChildren(...data.roleOptions.map(role=>{const label=document.createElement('label'),input=document.createElement('input'),text=document.createElement('span');label.className='permission-row';input.type='checkbox';input.className='permission-switch';input.name='role';input.value=role;input.checked=data.roles.includes(role);text.textContent=role;label.append(text,input);return label;}));}
 dialog.querySelector('.permission-close').onclick=()=>dialog.close();dialog.querySelector('.permission-discard').onclick=()=>dialog.close();
 button.onclick=async()=>{status.textContent='Loading…';dialog.showModal();try{render(await request(endpoint));status.textContent='';}catch(e){status.textContent=e.message;}};
 form.onsubmit=async event=>{event.preventDefault();const save=form.querySelector('[type=submit]');save.disabled=true;try{render(await request(endpoint,{revision,restricted:form.elements.restricted.checked,roles:[...choices.querySelectorAll('input:checked')].map(i=>i.value),members:[],accounts:[]}));status.textContent='Role access saved.';}catch(e){status.textContent=e.message;}finally{save.disabled=false;}};
 auth.onAuthStateChanged(async user=>{button.hidden=true;if(!user){document.body.removeAttribute('data-permission-pending');return;}if(page){try{const data=await request(page==='organization'?'/organization-api/access':'/has-page-api/'+page+'/access');if(data.canAccess)document.body.removeAttribute('data-permission-pending');else{let notice=document.querySelector('.workspace-permission-notice')||document.createElement('p');notice.className='workspace-permission-notice';notice.textContent='Your Role does not have access to this page.';document.body.append(notice);}}catch{document.body.removeAttribute('data-permission-pending');}}
 try{await request('/role-permissions-api');button.hidden=false;}catch{}
 });
 }
 document.querySelectorAll('[data-page-permissions]').forEach(bindPermissionButton);
})();
