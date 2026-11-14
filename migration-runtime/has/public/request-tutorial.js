(() => {
 const tour=window.hasGuidedTour;if(!tour)return;
 const one=selector=>document.querySelector(selector),visible=node=>node&&!node.closest('[hidden]')&&node.getClientRects().length>0;
 let offered=false,timer;
 const key=()=>{const user=window.firebase?.auth?.().currentUser;return user?'request-access-v1:'+user.uid:null;};
 function start(replay=false){
  if(tour.active()||one('dialog[open]'))return;
  const userKey=key();if(!userKey||!replay&&tour.seen(userKey))return;
  const steps=[
   {target:'[data-request-tab="new"]',title:'Start a new request',text:'Use New request to request sign-in access for an employee. Your account permissions decide whether you can submit a new request.'},
   {target:'[data-access-form] .new-access-fields',title:'Enter the employee details',text:'Check the employee name, position, EID and sign-in email. Confirm the Station and Main account. Use RMK for any additional information.'},
   {target:'[data-access-form] [name="email"]',title:'Check the sign-in account',text:'Use the employee’s intended sign-in email. If this account already exists, use the account assignment panel to add access instead of creating a duplicate.'},
   {target:'[data-access-form] button[type="submit"]',title:'Submit for approval',text:'Check all the details, then use Submit request when you are ready. The request goes to System Admin for approval. This tutorial does not submit anything.'},
   {target:'[data-request-tab="mine"]',title:'Track My requests',text:'Open My requests to see the status, approval timeline and remarks. If returned for revision, correct the request and resubmit. After approval, return to the request and select Complete to finish.'},
   {target:'[data-request-tab="pending"]',title:'Review pending approvals',text:'Authorized reviewers find requests here. Open a request, check its employee profile and requested access, then review the details and remarks before making a decision.'},
   {target:'[data-request-tab="approved"]',title:'Find your approval history',text:'My approvals keeps the requests you have processed. Reopen a record to check its timeline. Use Tutorial beside the Request title whenever you want to see this guide again.'}
  ].filter(step=>visible(one(step.target))).map(step=>({...step,interactive:false}));
  if(!steps.length)return;tour.start({kind:'request',key:userKey,steps});
 }
 function ready(){
  const heading=one('main h1');if(!heading)return;
  if(!one('#request-tutorial')){const button=document.createElement('button');button.id='request-tutorial';button.type='button';button.className='guided-tour-replay';button.textContent='Tutorial';button.style.marginLeft='12px';button.onclick=()=>start(true);heading.append(button);}
  if(!offered&&key()&&visible(one('[data-request-tab="new"]'))&&(one('[data-access-form]')||/Main Account Business Manager/.test(one('.new-access-report')?.textContent||''))){offered=true;timer=setTimeout(()=>start(),600);}
 }
 ready();const observer=new MutationObserver(ready);observer.observe(document.body,{childList:true,subtree:true});
 window.addEventListener('uniform-requests-loaded',ready);window.addEventListener('new-access-requests-loaded',ready);
 window.firebase?.auth?.().onAuthStateChanged(()=>ready());
 window.addEventListener('pagehide',()=>{clearTimeout(timer);observer.disconnect();if(tour.active('request'))tour.stop('interrupted');});
})();
