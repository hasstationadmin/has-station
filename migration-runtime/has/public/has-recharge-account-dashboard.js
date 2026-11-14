(() => {
 const el=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;};
 let current=null;
 function destroy(){if(!current)return;current.closed=true;clearInterval(current.timer);window.removeEventListener('resize',current.layout);current.rail.remove();current.tab.remove();current.shade.remove();document.body.classList.remove('mu-pilot-side','mu-pilot-mobile','mu-pilot-mobile-open');document.querySelector('.report-shell')?.classList.remove('mu-pilot-enabled');current=null;}
 function attach(options){
  destroy();const view={closed:false,pending:false,sequence:0,mobileOpen:false,options};current=view;
  const panel=el('aside',undefined,'mu-pilot-dashboard recharge-account-dashboard');panel.id='recharge-account-submission-dashboard';panel.setAttribute('aria-label','Submission dashboard');
  const header=el('div',undefined,'mu-pilot-dashboard-heading');header.append(el('strong','Submission dashboard'),el('span',options.scope.station+'/'+options.scope.account,'mu-pilot-badge'));
  const list=el('div'),message=el('p',undefined,'mu-pilot-message');message.setAttribute('role','status');
  panel.append(header,el('p',options.month+' · Rechargeable hours','recharge-account-heading'),list,message,el('p','Accounts appear when their monthly TOTAL has hours. Each Send delivers only that account’s Recharge to its Others category.','recharge-account-note'));
  const rail=view.rail=el('div',undefined,'mu-pilot-side-rail');rail.append(panel);
  const tab=view.tab=el('button','Submission','mu-pilot-mobile-tab');tab.type='button';tab.setAttribute('aria-controls',panel.id);
  const shade=view.shade=el('button',undefined,'mu-pilot-mobile-shade');shade.type='button';shade.setAttribute('aria-label','Close submission dashboard');
  const layout=view.layout=()=>{if(view.closed)return;const mobile=(window.innerWidth||globalThis.innerWidth||1200)<=760;document.body.classList.toggle('mu-pilot-side',!mobile);document.body.classList.toggle('mu-pilot-mobile',mobile);document.body.classList.toggle('mu-pilot-mobile-open',mobile&&view.mobileOpen);panel.inert=mobile&&!view.mobileOpen;tab.hidden=!mobile;tab.setAttribute('aria-expanded',String(mobile&&view.mobileOpen));shade.hidden=!mobile||!view.mobileOpen;};
  tab.onclick=()=>{view.mobileOpen=!view.mobileOpen;layout();};shade.onclick=()=>{view.mobileOpen=false;layout();};
  document.body.append(rail,shade,tab);document.querySelector('.report-shell')?.classList.add('mu-pilot-enabled');window.addEventListener('resize',layout);layout();
  function paint(data){
   list.replaceChildren();if(!data.accounts.length){list.append(el('p','No accounts have Recharge hours for this month.','recharge-account-empty'));return;}
   const table=el('table',undefined,'mu-pilot-status-table'),head=el('tr');for(const title of ['Account','Total','Send'])head.append(el('th',title));table.append(head);
   for(const row of data.accounts){
    const tr=el('tr'),name=el('td'),hours=el('td',row.total.toFixed(2)),action=el('td');
    const select=el('button',row.account,'recharge-account-link');select.type='button';select.setAttribute('aria-current',String(row.account===options.selected));select.onclick=()=>{if(!view.pending)void options.onSelect(row.account).catch(error=>{message.textContent=error.message;});};name.append(select);
    name.append(el('small',row.submission?.status==='sent'?'Sent':row.submission?.status==='changed'?'Changes not sent':'Not sent'));
    if(row.submission?.at)name.title='Last sent: '+new Date(row.submission.at).toLocaleString('en-US');
    const send=el('button',row.submission?'Resend':'Send','recharge-account-send');send.type='button';send.setAttribute('aria-label','Send '+row.account+' Recharge');send.disabled=view.pending;
    send.onclick=async()=>{if(view.pending||view.closed)return;view.pending=true;message.textContent='Sending '+row.account+'…';list.querySelectorAll('button').forEach(button=>button.disabled=true);try{await options.onSend(row.account,row.revision);if(!view.closed)message.textContent='Sent to LAX / '+row.account+' · Others.';}catch(error){if(!view.closed)message.textContent=error.message;}finally{view.pending=false;if(!view.closed)await refresh();}};
    action.append(send);tr.append(name,hours,action);table.append(tr);
   }list.append(table);
  }
  async function refresh(){if(view.closed||view.pending)return;const sequence=++view.sequence;try{const data=await window.hasReportRequest('/rechargeable/'+options.month+'/accounts');if(!view.closed&&sequence===view.sequence)paint(data);}catch(error){if(!view.closed&&sequence===view.sequence)message.textContent=error.message;}}
  view.timer=setInterval(()=>void refresh(),15000);void refresh();return {refresh,destroy};
 }
 window.hasRechargeAccountDashboard={attach,destroy};
})();
