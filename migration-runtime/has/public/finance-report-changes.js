(() => {
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
 const value=x=>x===null||x===undefined||x===''?'(empty)':typeof x==='object'?JSON.stringify(x):String(x);
 const label=field=>field.replace(/^(?:cells|values)\./,'').replace(/^entries\.(\d+)\./,(_,n)=>'Entry '+(+n+1)+' · ').replace(/^formats\./,'Cell formatting · ').replace(/^layout\./,'Row layout · ');
 const time=x=>new Date(x).toLocaleString('en-US',{timeZone:'America/Los_Angeles'});
 function table(changes){const t=el('table',undefined,'finance-changes-table'),head=el('tr');for(const name of ['Location / field','Before','After'])head.append(el('th',name));t.append(head);for(const change of changes){const row=el('tr');row.append(el('td',label(change.field)),el('td',value(change.before)),el('td',value(change.after)));t.append(row)}const scroll=el('div',undefined,'finance-changes-scroll');scroll.append(t);return scroll;}
 function render(selected){
  if(!selected?.live&&!selected?.changesAfterReview?.changed)return null;
  const root=el('section',undefined,'finance-live-changes'),audit=selected.changesAfterReview;
  if(!selected.reviewed){root.append(el('p','Live report · Employee changes sync automatically until Finance marks this report Reviewed.','finance-live-copy'));return root;}
  if(!audit?.changed){root.append(el('p','Reviewed · No changes since this review.','finance-live-copy'));return root;}
  root.classList.add('has-changes');root.setAttribute('aria-label','Changes after Finance review');
  root.append(el('h3','Changed after review'),el('p','Review recorded '+time(audit.reviewedAt)+'. The report below and its Download show the latest saved data. Changes are compared with the reviewed copy.'));
  if(audit.net.length){const net=el('details');net.open=true;net.append(el('summary',audit.net.length+' current field changes'),table(audit.net));root.append(net);}
  if(audit.events.length){const history=el('details');history.append(el('summary','Saved change history ('+audit.events.length+')'));for(const event of [...audit.events].reverse()){const group=el('details');group.append(el('summary',event.kind.toUpperCase()+' · '+(event.month?event.month+' · ':'')+event.actor+' · '+time(event.at)),table(event.changes));history.append(group)}root.append(history);}
  else root.append(el('p','These edits predate detailed change tracking; their exact authors and edit times were not recorded.','finance-live-copy'));
  return root;
 }
 function highlight(root,selected){for(const change of selected?.changesAfterReview?.net||[]){const address=/^cells\.([A-Z]+\d+)$/.exec(change.field)?.[1];if(!address)continue;const cell=root.querySelector('[data-cell="'+address+'"]');if(cell){cell.classList.add('finance-changed-cell');cell.title='Changed after review: '+value(change.before)+' → '+value(change.after);}}
  for(const change of selected?.revisionCorrections||[]){
   const cell=root.querySelector('[data-source-cell="'+change.address+'"],[data-cell="'+change.address+'"]');if(!cell)continue;
   cell.classList.add(change.changed?'finance-corrected-cell':'finance-revision-unchanged-cell');
   cell.title=(change.changed?'Corrected after revision':'Resubmitted · Value unchanged')+'\n'+change.label+'\n'+value(change.before)+' → '+value(change.after)+'\n'+change.reason;
   cell.setAttribute('aria-description',cell.title);
  }
 }
 window.FinanceReportChanges={render,highlight};
})();
