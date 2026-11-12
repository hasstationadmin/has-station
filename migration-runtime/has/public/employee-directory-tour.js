(() => {
 const tour=window.hasGuidedTour;
 const replay=document.getElementById('employee-tutorial');
 if(!tour||!replay)return;
 const one=selector=>document.querySelector(selector);
 const search=()=>one('#employee-search');
 const selected=()=>one('#employee-detail .employee-profile-heading');
 const assign=()=>one('#employee-detail .employee-assign-accounts');
 const accountDialog=()=>one('.employee-assignment-dialog[open]');
 let context=null,offer;

 function start(manual=false){
  if(!context||tour.active()||one('dialog[open]'))return;
  if(!context.canStart()){
   if(manual)one('#employee-profile-message').textContent='Save or discard your changes before starting the tutorial.';
   return;
  }
  const key='employee-directory-v1:'+context.uid;
  if(!manual&&tour.seen(key))return;
  tour.start({kind:'employee',key,steps:[
   {target:search,title:'Search employees',text:'Type a name or preferred name to search. You can find yourself and employees below your level. The list stays empty until you type.',allowNext:()=>true},
   {target:()=>one('#employee-people button')||search(),title:'Open an employee profile',
    text:()=>one('#employee-people button')?'Tap the highlighted result to open the profile.':'After searching, tap an employee’s name to open their profile and see their assigned accounts.',
    done:()=>!!selected(),allowNext:()=>true},
   {target:()=>selected()||one('#employee-detail'),title:'Check assigned accounts',
    text:'The profile shows the Main account, 2nd account and 3rd account. On editable profiles, use Save changes after updating the profile.',interactive:false},
   {target:()=>one('[data-employee-tab="pbb"]')||one('#employee-detail'),title:'Find PBB settings',
    text:'Open PBB settings to view the employee’s PBB IDs and expiry dates for TBIT / other stations and MSC at LAX.',
    done:()=>one('[data-employee-tab="pbb"]')?.getAttribute('aria-selected')==='true',allowNext:()=>true},
   {target:()=>assign()||selected()||one('#employee-detail'),title:'Assign accounts',
    text:()=>assign()?'Open Assign accounts to see which stations and accounts you can assign. This tutorial will not save assignments.':'When you have assignment access for an employee, Assign accounts appears under the account slots.',
    done:()=>!!accountDialog(),allowNext:()=>true},
   {target:()=>accountDialog()?.querySelector('[data-assignment-slot="0"]')||selected()||one('#employee-detail'),title:'Choose a slot and save',
    text:'To make an actual assignment, drag an account into a slot or select a slot and tap the account. Review the result, then select Save accounts after the tutorial.',interactive:false}
  ],onEnd:()=>accountDialog()?.close()});
 }

 replay.onclick=()=>start(true);
 window.addEventListener('employee-directory-ready',event=>{
  clearTimeout(offer);context=event.detail;replay.hidden=!context;
  if(!context){if(tour.active('employee'))tour.stop('interrupted');return;}
  offer=setTimeout(start,500);
 });
})();
