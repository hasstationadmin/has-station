// Jet Bridge workspace frame: phone sidebar toggle (same behavior as PBB Dashboard).
(() => {
 const toggle=document.querySelector('.jet-bridge-workspace .menu-toggle'),scrim=document.querySelector('.jet-bridge-workspace .sidebar-scrim');
 if(!toggle||!scrim)return;
 const show=open=>{document.body.classList.toggle('sidebar-open',open);toggle.setAttribute('aria-expanded',String(open));scrim.hidden=!open;};
 toggle.onclick=()=>show(scrim.hidden);
 scrim.onclick=()=>{show(false);toggle.focus();};
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!scrim.hidden)scrim.onclick();});
})();
