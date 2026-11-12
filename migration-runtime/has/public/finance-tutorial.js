(() => {
 const tour=window.hasGuidedTour,content=document.querySelector('[data-finance-content]');
 if(!tour||!content)return;
 const center=Boolean(document.getElementById('finance-workspace'));
 const kind=center?'finance-center':'finance-home';
 let access=null,offer;
 const visible=element=>Boolean(element&&!element.hidden&&element.getClientRects().length);
 const target=selector=>()=>{const element=document.querySelector(selector);return visible(element)&&!element.disabled?element:document.getElementById('finance-workspace')};
 function start(replay=false){
  if(!access?.canAccess||!visible(content)||tour.active()||document.querySelector('dialog[open]'))return;
  const uid=window.firebase?.auth?.().currentUser?.uid;if(!uid)return;
  const key=kind+'-v1:'+uid;if(!replay&&tour.seen(key))return;
  const steps=center?[
   {target:target('#finance-stations'),title:'Choose a station',text:'Choose a station to see its accounts and reports. Accounts Receivable can view all configured stations.'},
   {target:target('.finance-month-control'),title:'Select the month',text:'Choose the reporting month. Use the arrows to move to the previous or next month.'},
   {target:target('#finance-week-list'),title:'Choose a reporting week',text:'Select a week to see reports through that week. Later weeks include earlier weeks. All weeks shows the available month.'},
   {target:target('.finance-account-panel'),title:'Find an account',text:'Search by account code. Use All, Pending or Reviewed to filter the list, then choose an account to open its reports.'},
   {target:target('.finance-report-tabs'),title:'Open the report',text:'Switch between WWH, DA, Rechargeable Hours and Others. Report availability follows the account’s requirements.'},
   {target:target('.finance-version-actions'),title:'Download reports',text:'Use Download to get the saved report. Files and supporting attachments are listed below the report.'}
  ]:[
   {target:target('.finance-home-title'),title:'Finance',text:'Open Report Center to find submitted reports by station, account, month and reporting week.'},
   {target:target('.finance-feature-card'),title:'Open Report Center',text:'After finishing this tutorial, select Report Center to view reports and download their files. Review actions appear when your account has Finance Operate permission.'}
  ];
  if(center&&(access.canManage||document.querySelector('.finance-request-revision'))){
   steps.push({target:target('.finance-request-revision'),title:'Request corrections',text:'Right-click a report cell and choose Need to fix. Use Add another cell to mark multiple places, enter the reason, then send Request revision. The account’s Business Manager receives an email and notification.'});
   steps.push({target:target('.finance-workspace'),title:'Check the revised report',text:'After the Manager corrects and resubmits the report, corrected marked cells appear green. Marked values that remain unchanged keep a yellow outline. Hover over a marked cell to see the values and revision reason.'});
   steps.push({target:target('.finance-reviewed-toggle'),title:'Mark Reviewed',text:'After checking the report, use Mark reviewed. The report will show a purple check with a lock. Use the same control to remove the reviewed marker when available.'});
  }
  tour.start({kind,key,steps:steps.map(step=>({...step,interactive:false}))});
 }
 function ready(detail){
  access=detail;
  if(!detail.canAccess){clearTimeout(offer);if(tour.active(kind))tour.stop('interrupted');document.getElementById('finance-tutorial')?.remove();return;}
  let replay=document.getElementById('finance-tutorial');
  if(!replay){
   replay=document.createElement('button');replay.id='finance-tutorial';replay.type='button';replay.className='guided-tour-replay';replay.textContent='Tutorial';replay.onclick=()=>start(true);
   document.querySelector(center?'.finance-title-flags':'.finance-home-title')?.append(replay);
  }
  clearTimeout(offer);offer=setTimeout(()=>start(),800);
 }
 window.addEventListener('finance-access',event=>ready(event.detail));
 if(window.financeCatalog&&!content.hidden)ready({canAccess:true});
 window.addEventListener('pagehide',()=>{clearTimeout(offer);if(tour.active(kind))tour.stop('interrupted')});
})();
