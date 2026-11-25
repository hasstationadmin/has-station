(()=>{
 const $=id=>document.getElementById(id),node=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
 let loading=false;
 async function load(){if(loading)return;loading=true;
  await Promise.allSettled([
   peopleApi('/read-sign-api').then(data=>{$('profile-pending-sign').textContent=`${data.memos.filter(m=>['pending','overdue'].includes(m.myStatus)).length} pending items`;$('profile-signed-count').textContent=`${data.memos.filter(m=>m.myStatus==='signed').length} signed acknowledgments`;}).catch(()=>{$('profile-pending-sign').textContent='Open Read & Sign to load records';}),

  ]);loading=false;
 }
 window.addEventListener('employee-profile-updated',load);
})();
