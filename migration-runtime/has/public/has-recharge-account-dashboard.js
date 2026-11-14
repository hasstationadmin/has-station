(() => {
 const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
 let active=null;
 function destroy(){if(!active)return;active.closed=true;clearInterval(active.timer);active.section.remove();window.muReportAttachments?.hide();active=null;}
 const rememberKey=scope=>'department-rh-account:'+scope.station+':'+scope.account;
 function mount(options){
  const identity=options.scope.station+'/'+options.scope.account+'/'+options.month;
  if(active?.identity===identity&&active.host===options.host&&!active.closed){active.options=options;if(options.selected&&active.selected!==options.selected){active.selected=options.selected;active.draw();}return active.api;}
  destroy();const view={identity,host:options.host,options,closed:false,busy:false,sequence:0,data:null,selected:options.selected||'',rows:[]};active=view;
  if(!view.selected)try{view.selected=sessionStorage.getItem(rememberKey(options.scope))||'';}catch{}
  const section=view.section=el('section',undefined,'department-rh'),heading=el('div',undefined,'department-rh-heading'),select=el('select'),list=el('div'),summary=el('p',undefined,'department-rh-summary'),message=el('p',undefined,'mu-pilot-message'),files=el('div');
  select.setAttribute('aria-label','RH account');heading.append(el('h3','RH · Monthly'),select);message.setAttribute('role','status');section.append(heading,summary,list,files,message);options.host.querySelector('.mu-pilot-message')?.before(section);if(!section.isConnected)options.host.append(section);
  async function choose(account){if(view.busy)return;const previous=view.selected;view.selected=account;try{sessionStorage.setItem(rememberKey(options.scope),account);}catch{}try{if(view.options.onSelect&&account!==previous)await view.options.onSelect(account);if(!view.closed)draw();}catch(error){if(!view.closed){view.selected=previous;draw();message.textContent=error.message;}}}
  select.onchange=()=>void choose(select.value);
  function draw(){
   if(view.closed||!view.data)return;files.inert=view.busy;const choices=view.data.availableAccounts||view.rows.map(row=>row.account);if(!choices.includes(view.selected))view.selected=choices[0]||'';
   select.replaceChildren();for(const account of choices){const option=el('option','LAX / '+account);option.value=account;select.append(option);}select.value=view.selected;select.disabled=view.busy;
   list.replaceChildren();summary.textContent='Select an account, add files, then Send RH + files.';
   if(!view.rows.length)list.append(el('p','No RH hours or attachments to send yet.','department-rh-empty'));
   else{
    const table=el('table',undefined,'mu-pilot-status-table'),head=el('tr');for(const title of ['Account','Hours','Files','Send'])head.append(el('th',title));table.append(head);
    for(const row of view.rows){const tr=el('tr'),name=el('td'),hours=el('td',Number(row.total||0).toFixed(2)),count=el('td',String(row.attachments||0)),action=el('td'),account=el('button',row.account,'department-rh-account');account.type='button';account.disabled=view.busy;account.setAttribute('aria-current',String(row.account===view.selected));account.onclick=()=>void choose(row.account);name.append(account,el('small',row.submission?.status==='sent'?'Sent':row.submission?.status==='changed'?'Changes not sent':'Not sent'));if(row.submission?.at)name.title='Last sent: '+new Date(row.submission.at).toLocaleString('en-US');tr.classList.toggle('is-selected',row.account===view.selected);
     const send=el('button',row.submission?'Resend':'Send','department-rh-send');send.type='button';send.disabled=view.busy;send.setAttribute('aria-label','Send '+row.account+' RH and attachments');send.onclick=()=>void sendRow(row.account);action.append(send);tr.append(name,hours,count,action);table.append(tr);
    }list.append(table);
   }
   if(view.selected)window.muReportAttachments?.attach(files,'/rechargeable/'+options.month,()=>refresh(),{query:'?targetAccount='+encodeURIComponent(view.selected),title:'Attachments · LAX / '+view.selected,note:'Up to 5 files · 50 MB each. Use this account’s Send to deliver RH and files together.'});
  }
  view.draw=draw;
  async function refresh(){if(view.closed)return;const sequence=++view.sequence;try{const data=await window.hasReportRequest('/rechargeable/'+options.month+'/accounts');if(view.closed||sequence!==view.sequence)return;view.data=data;view.rows=data.accounts;draw();return data;}catch(error){if(!view.closed&&sequence===view.sequence)message.textContent=error.message;throw error;}}
  async function sendRow(account){
   if(view.busy||view.closed)return;if(window.muReportAttachments?.isBusy?.()){message.textContent='Wait for the attachment upload to finish.';return;}view.busy=true;draw();message.textContent='Sending '+account+'…';
   try{await view.options.beforeSend?.();if(view.closed)return;await refresh();const row=view.rows.find(row=>row.account===account);if(!row)throw Error('This account has no RH hours or attachments to send.');const result=await window.hasReportRequest('/rechargeable/'+options.month+'/submit?targetAccount='+encodeURIComponent(account),{revision:row.revision,attachmentToken:row.attachmentToken});if(!view.closed)message.textContent=result.message;}
   catch(error){if(!view.closed)message.textContent=error.message;}
   finally{view.busy=false;if(!view.closed)await refresh().catch(()=>{});}
  }
  view.api={refresh,destroy};view.timer=setInterval(()=>{if(!view.busy)void refresh().catch(()=>{});},15000);void refresh().catch(()=>{});return view.api;
 }
 window.hasRechargeAccountDashboard={mount,refresh:()=>active?.api.refresh().catch(()=>{}),destroy};
})();
