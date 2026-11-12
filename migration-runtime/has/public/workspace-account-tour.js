(() => {
 if(document.body.dataset.workspacePage!=='home'||!window.hasGuidedTour)return;
 const tour=window.hasGuidedTour;let timer,session;
 const control=()=>document.querySelector('.workspace-account select');
 const identity=()=>{const uid=window.workspaceProfile?.user?.uid||window.firebase?.auth?.().currentUser?.uid;return uid?(sessionStorage.getItem('has-employee-preview')?'preview:'+sessionStorage.getItem('has-employee-preview'):uid):null;};
 const eligible=select=>select&&!select.disabled&&new Set([...select.options].map(o=>o.value).filter(Boolean)).size>1;
 function offer(){
  const select=control(),id=identity();
  if(!eligible(select)||!id){if(session&&tour.active('workspace-account'))tour.stop('interrupted');return;}
  const key='workspace-account-v1:'+id;if(tour.seen(key)||tour.active()||timer)return;
  timer=setTimeout(()=>{timer=null;const selected=control();if(!eligible(selected)||identity()!==id||tour.active()||tour.seen(key))return;
   session={select:selected,value:selected.value};
   tour.start({kind:'workspace-account',key,steps:[{target:()=>control(),title:'Switch your account',text:'You have access to more than one account. Use this menu to choose the Station / Account you want to work on. The page refreshes with that account’s reports and available tools.',interactive:true}],onEnd:()=>{session=null;}});
  },400);
 }
 // Finish before the normal account-change handler refreshes the page.
 document.addEventListener('change',event=>{if(session&&event.target===session.select&&event.target.value!==session.value)tour.stop('completed');},true);
 window.addEventListener('workspace-profile',offer);window.addEventListener('workspace-account-ready',offer);window.addEventListener('guided-tour-end',offer);
 const observer=new MutationObserver(offer);observer.observe(document.body,{childList:true,subtree:true});offer();
 window.addEventListener('pagehide',()=>{clearTimeout(timer);observer.disconnect();},{once:true});
})();
