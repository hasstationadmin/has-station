(() => {
 const $=id=>document.getElementById(id),status=$('report-status'),editor=$('report-editor'),math=window.hasReportMath;
 const mobileReportsOnly=Boolean(window.matchMedia('(max-width:760px)').matches||navigator.userAgentData?.mobile||/Android.*Mobile|iPhone|iPod/i.test(navigator.userAgent));
 const phoneKinds=new Set(['da','wwh']);
 window.hasStationMobileReports=mobileReportsOnly;
 const availableOnDevice=kind=>!mobileReportsOnly||phoneKinds.has(kind);
 let dashboardAllowed=false,model=null,busy=false,dirty=false,baseline={},saveTimer,paused=false,saveConflict=false,stopLive,liveKey='',pendingRevision,computed={},grid,formatChanges={};const invalid=new Set();
 const col=n=>{let s='';while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}return s;};
 const coord=a=>{const [,c,r]=a.match(/^([A-Z]+)(\d+)$/);return {r:+r,c:[...c].reduce((n,x)=>n*26+x.charCodeAt(0)-64,0)};};
 let daParts=null,baseScope='';
 function updateDashboard(){
  if(baseScope)setDaScope();
  document.querySelectorAll('[data-report-category]').forEach(button=>{const active=button.dataset.reportCategory===$('report-kind').value&&(!button.dataset.daPart||button.dataset.daPart===window.hasDaPart);button.classList.toggle('is-active',active);button.setAttribute('aria-pressed',String(active));button.disabled=busy;});
  $('report-clear').hidden=!['terrific','expense'].includes(model?.kind)||$('report-kind').value!==model?.kind;
  $('report-dashboard').hidden=!dashboardAllowed||$('report-kind').value!=='wwh';
 }
 let categoryNavObserver;
 function alignReportCollapse(){
  const sidebar=document.querySelector('.report-category-sidebar'),heading=sidebar?.querySelector('[data-report-group="general"]'),button=sidebar?.querySelector('.sidebar-collapse');
  if(!heading?.offsetHeight||!button?.offsetHeight)return;
  const top=heading.getBoundingClientRect().top-sidebar.getBoundingClientRect().top+sidebar.scrollTop-sidebar.clientTop+(heading.offsetHeight-button.offsetHeight)/2;
  button.style.top=Math.round(top)+'px';
 }

 function setDaScope(){$('report-scope').textContent=baseScope+(daParts&&$('report-kind').value==='da'?' · '+window.hasDaPart:'');}
 function renderReportCategories(){
  const sidebar=document.querySelector('.profile-sidebar'),nav=sidebar?.querySelector('#report-category-navigation,nav[aria-label="Workspace pages"]');if(!nav)return;
  nav.id='report-category-navigation';
  sidebar.classList.add('report-category-sidebar');sidebar.querySelector('.sidebar-caption').textContent='REPORT CATEGORIES';
  nav.setAttribute('aria-label','Report categories');nav.replaceChildren();
  for(const group of $('report-kind').children){
   const heading=document.createElement('p');heading.className='report-category-group';heading.textContent=group.label;heading.dataset.reportGroup=group.label.toLowerCase();nav.append(heading);
   for(const option of group.children){
    const button=document.createElement('button');button.type='button';button.dataset.reportCategory=option.value;button.title=option.textContent;
    const icon=document.createElement('span');icon.className='art-icon icon-'+(['da','wwh','rechargeable'].includes(option.value)?'report':'request');icon.setAttribute('aria-hidden','true');
    const label=document.createElement('span');label.textContent=({da:'DA',wwh:'WWH',rechargeable:'RECHARGE',terrific:'Terrific Ten',expense:'expense',investigation:'Incident Report'})[option.value]||option.textContent;button.append(icon,label);
    button.onclick=()=>{if(busy||$('report-kind').value===option.value)return;$('report-kind').value=option.value;void load();};
    // Split DA (e.g. LHG): one button per airline report.
    if(option.value==='da'&&daParts?.length){for(const part of daParts){const item=button.cloneNode(true);item.dataset.daPart=part;item.title='DA · '+part;item.lastChild.textContent='DA · '+part;item.onclick=()=>{if(busy||$('report-kind').value==='da'&&window.hasDaPart===part)return;window.hasDaPart=part;setDaScope();$('report-kind').value='da';void load();};nav.append(item);}continue;}
    nav.append(button);
   }
  }
  if(!categoryNavObserver){categoryNavObserver=new ResizeObserver(()=>requestAnimationFrame(alignReportCollapse));categoryNavObserver.observe(nav);}
  requestAnimationFrame(alignReportCollapse);
  updateDashboard();
 }
 function setBusy(value){busy=value;updateDashboard();for(const id of ['report-kind','report-month','report-month-name','report-year','report-export','report-dashboard','report-clear'])$(id).disabled=value;editor.querySelectorAll('[data-add-day],[data-remove-day],[data-terrific-row]').forEach(b=>b.disabled=value||(b.dataset.terrificRow!==undefined&&model?.kind==='terrific'&&(Number(b.dataset.terrificRow)>0?model.rows>=202:model.rows<=3)));grid?.update();if(!value)flushRevision();}
 function stopUpdates(){stopLive?.();stopLive=null;liveKey='';pendingRevision=null;}
 function flushRevision(){if(!pendingRevision||!model||busy||dirty||document.hidden)return;const latest=pendingRevision;pendingRevision=null;if(latest.revision!==model.revision||model.kind==='wwh'&&latest.daRevision!==model.daRevision||model.kind==='wwh'&&latest.rechargeRevision!==model.rechargeRevision)void load();}
 function startUpdates(){
  const key=JSON.stringify([model.scope.station,model.scope.account,model.kind,model.month]);if(key===liveKey)return;stopUpdates();liveKey=key;
  stopLive=window.watchHasReport({path:'/'+model.kind+'/'+model.month,onRevision:state=>{if(key!==liveKey||!model)return;if(state.scope.station!==model.scope.station||state.scope.account!==model.scope.account){accessError('Your selected account changed. Reload the page.');return;}pendingRevision=state;flushRevision();},onError:error=>{if(key===liveKey&&[401,403].includes(error.status))accessError(error.message);}});
 }
 // Display the viewer's defaults, but only persist them when that row is edited.
 const previewDefaults=new Map(),touchedRows=new Set();
 const editableValues=()=>Object.fromEntries(Object.entries(model.cells).filter(([,c])=>c.editable).map(([a,c])=>{const preview=previewDefaults.get(a);return [a,preview&&!touchedRows.has(coord(a).r)&&c.value===preview.value?preview.original:c.value];}));
 function conflictNotice(message='Another editor changed these cells. Your edits remain local.'){status.textContent=message+' ';const review=document.createElement('button');review.type='button';review.textContent='Review latest version';review.onclick=()=>load(true);status.append(review);}
 function saveError(error){saveConflict=error.status===409;paused=saveConflict||error.status===400;if(saveConflict)conflictNotice(error.message);else status.textContent=error.message;if([401,403].includes(error.status))accessError(error.message);else if(!paused&&dirty)scheduleSave(5000);}
 function scheduleSave(delay=1000){clearTimeout(saveTimer);if(paused||invalid.size)return;saveTimer=setTimeout(async()=>{if(busy){scheduleSave();return;}setBusy(true);try{await save();}catch(error){saveError(error);}finally{setBusy(false);}},delay);}
 function history(rows){$('report-history').replaceChildren(...(rows||[]).slice(-10).reverse().map(row=>{const li=document.createElement('li');li.textContent=new Date(row.at).toLocaleString('en-US')+' · '+row.name+' · '+row.action+' · '+row.cells.length+' cells';return li;}));}
 const visibleValue=cell=>math.format(cell.formula?computed[cell.address]:cell.value,cell);
 function fitTextarea(input){if(input.tagName==='TEXTAREA'){input.style.height='auto';input.style.height=Math.max(32,input.scrollHeight)+'px';}}
 function recalculate(){computed=math.calculate(model.cells);editor.querySelectorAll('[data-formula]').forEach(el=>el.textContent=math.format(computed[el.dataset.formula],model.cells[el.dataset.formula]));editor.querySelectorAll('[data-cell-input]').forEach(input=>{if(document.activeElement!==input&&!invalid.has(input.dataset.cellInput))input.value=visibleValue(model.cells[input.dataset.cellInput]);fitTextarea(input);});}
 const inputValue=(cell,text)=>(cell.formulaAllowed||cell.type==='time')&&/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(String(text))?Number(text):text;
 function applyGridValues(values){
  if(!model||busy||editor.inert)throw Error('Wait for the report to finish saving.');
  if([...invalid].some(address=>!Object.hasOwn(values,address)))throw Error('Complete the highlighted formulas before editing other cells.');
  // Validate the whole operation before changing any live cells.
  const trial={...model.cells};
  for(const [address,raw] of Object.entries(values)){
   const cell=model.cells[address],value=inputValue(cell||{},raw);
   if(!cell?.editable)throw Error('This template cell cannot be edited: '+address);
   if(!['string','number'].includes(typeof value)||String(value).length>4000||typeof value==='number'&&!Number.isFinite(value))throw Error('Invalid cell value. No cells were changed.');
   if(cell.maxLength&&String(value).length>cell.maxLength)throw Error('Issued By must be 50 characters or fewer.');
   if(cell.choices&&value!==''&&!cell.choices.includes(value))throw Error('Choose Compliment or Manager Direction. No cells were changed.');
   if(cell.webOnly&&value!==''&&(!Number.isSafeInteger(Number(value))||Number(value)<0))throw Error('Wheelchair counts must be non-negative whole numbers.');
   trial[address]=math.setInput({...cell},value);
  }
  math.calculate(trial);
  for(const address of Object.keys(values)){
   const cell=model.cells[address];delete cell.formula;Object.assign(cell,trial[address]);invalid.delete(address);touchedRows.add(coord(address).r);
   const input=editor.querySelector('[data-cell-input="'+address+'"]');if(input){input.removeAttribute('aria-invalid');input.value=cell.formula?'='+cell.formula:visibleValue(cell);}
  }
  recalculate();dirty=Object.keys(formatChanges).length>0||Object.entries(editableValues()).some(([a,v])=>baseline[a]!==v);if(!saveConflict)paused=false;
  if(saveConflict)conflictNotice();else status.textContent=dirty?'Saving changes…':'Changes restored.';
  if(dirty)scheduleSave();else clearTimeout(saveTimer);
 }
 function inputFor(address,cell){
  const input=document.createElement(cell.choices?'select':cell.multiline?'textarea':'input');if(cell.choices){input.add(new Option('Choose reason',''));cell.choices.forEach(value=>input.add(new Option(value,value)));if(cell.value&&!cell.choices.includes(cell.value)){const legacy=new Option(cell.value,cell.value);legacy.disabled=true;input.add(legacy);}}else if(cell.multiline)input.rows=1;else input.type='text';if(cell.maxLength)input.maxLength=cell.maxLength;input.dataset.cellInput=address;input.setAttribute('aria-label',address);input.spellcheck=false;input.value=visibleValue(cell);
  if(model?.kind==='terrific'&&coord(address).c===2&&coord(address).r>=3&&model.defaults?.recipients?.length){
   let list=document.getElementById('terrific-recipients');if(!list){list=document.createElement('datalist');list.id='terrific-recipients';document.body.append(list);}
   list.replaceChildren(...model.defaults.recipients.map(person=>{const option=document.createElement('option');option.value=person.name;if(person.email)option.label=person.email;return option;}));
   input.setAttribute('list','terrific-recipients');input.autocomplete='off';input.placeholder='Search employee';
   input.addEventListener('change',()=>{const name=input.value.trim().toLowerCase(),person=model.defaults.recipients.find(p=>p.name.toLowerCase()===name);if(!person?.email)return;const email=editor.querySelector('[data-cell-input="C'+coord(address).r+'"]');if(!email||email.value===person.email)return;email.value=person.email;email.dispatchEvent(new Event('input',{bubbles:true}));email.value=person.email;});
  }
  input.addEventListener('focus',()=>{input.value=cell.formula?'='+cell.formula:cell.type==='time'?math.format(cell.value,cell):String(cell.value??'');});
  input.addEventListener('blur',()=>{if(!invalid.has(address))input.value=visibleValue(cell);fitTextarea(input);});
  input.addEventListener('input',()=>{
   const before=cell.value,text=input.value,value=inputValue(cell,text);dirty=true;cell.value=value;touchedRows.add(coord(address).r);if(!saveConflict)paused=false;
   try{math.setInput(cell,value);invalid.delete(address);input.removeAttribute('aria-invalid');recalculate();if(saveConflict)conflictNotice();else status.textContent='Saving changes…';scheduleSave();}
   catch(error){invalid.add(address);input.setAttribute('aria-invalid','true');clearTimeout(saveTimer);status.textContent=error.message;}
   grid.record(address,before,cell.value);
  });return input;
 }
 function render(){
  formatChanges={};
  grid.reset();
  previewDefaults.clear();touchedRows.clear();
  if(model.kind==='terrific'&&!model.cleared)for(let r=3;r<=model.rows;r++)for(const [column,key] of [['E','issuedBy'],['G','message']]){const address=column+r,cell=model.cells[address],value=model.defaults?.[key];if(cell?.editable&&!cell.value&&value){previewDefaults.set(address,{original:cell.value,value});cell.value=value;}}
  $('report-instructions').hidden=model.kind!=='wwh';
  editor.replaceChildren();invalid.clear();computed=math.calculate(model.cells);for(const [address,cell] of Object.entries(model.cells))cell.address=address;
  editor.classList.toggle('report-expense-mode',model.kind==='expense');
  if(model.kind==='expense'){editor.append(window.renderHasExpense({model,inputFor,format:address=>visibleValue(model.cells[address])}));window.hasReportAlignment?.paint(editor,model.formats);return;}
  const table=document.createElement('table');table.dataset.kind=model.kind;const compact=model.kind==='da'&&model.scope.station==='LAX'&&model.scope.account==='MU';table.className='report-sheet'+(compact?' report-sheet-compact-da':'');const caption=document.createElement('caption');caption.textContent=({da:'Daily Flight Activity',wwh:'Weekly Worked Hours',terrific:'Terrific Ten Distribution Form',expense:'Expense Report'}[model.kind])+' · '+model.month;table.append(caption);
  const cols=document.createElement('colgroup'),wwhWidth=model.kind==='wwh'?model.widths.reduce((sum,w,i)=>sum+(model.hiddenColumns.includes(i+1)?0:w),0):0;model.widths.forEach((w,i)=>{const c=document.createElement('col');c.style.width=model.kind==='wwh'?(model.hiddenColumns.includes(i+1)?0:w/wwhWidth*100)+'%':compact?[3,3.5,5.5,6,4.5,4.5,4.5,4.5,5,28.5,5.5,5,3,5,6,6][i]+'%':Math.max(64,w*8)+'px';if(model.hiddenColumns.includes(i+1))c.style.display='none';cols.append(c);});table.append(cols);
  const hidden=new Set(),spans={};function span(start,end){const a=coord(start),b=coord(end);spans[start]={rows:b.r-a.r+1,cols:b.c-a.c+1};for(let r=a.r;r<=b.r;r++)for(let c=a.c;c<=b.c;c++)if(col(c)+r!==start)hidden.add(col(c)+r);}
  model.merges.forEach(range=>span(...range.split(':')));
  if(model.kind==='wwh'){
   span('C1','AC1');
   for(const r of [2,12,19,27,31,33,38,40,47,49,50,52,53])span('A'+r,'AC'+r);
   for(const r of [...Array.from({length:6},(_,i)=>13+i),...Array.from({length:6},(_,i)=>20+i)])span('B'+r,'AC'+r);
   for(const r of [32,39,48,51])span('A'+r,'AC'+r);
   span('A54','AC'+model.rows);
   for(const r of [26,30])span('A'+r,'AC'+r);
   for(const r of [28,29])span('F'+r,'AC'+r);
   for(let r=27;r<=model.rows;r++)span('M'+r,'AC'+r);
  }else if(model.kind==='da')for(const r of [1,2,3])span('A'+r,'N'+r);
  const head=document.createElement('thead'),body=document.createElement('tbody');
  for(let r=1;r<=model.rows;r++){
   const tr=document.createElement('tr'),day=model.kind==='da'?model.days.find(d=>r>=d.start&&r<=d.end):null;tr.style.height=Math.max(28,model.heights[r-1]*1.25)+'px';if(model.kind==='da'&&r<=3)tr.className='report-title-row';if(model.kind==='da'&&r===4)tr.className='report-account-row';if(day){tr.dataset.day=day.day;tr.className=day.day%2?'report-day-odd':'report-day-even';}
   for(let c=1;c<=model.columns;c++){
    const address=col(c)+r;if(hidden.has(address))continue;const inputAddress=model.kind==='wwh'&&address==='A54'?'B54':address,cell=model.cells[inputAddress];if(!cell)continue;const td=document.createElement('td');td.dataset.cell=address;if(spans[address]){td.rowSpan=spans[address].rows;td.colSpan=spans[address].cols;}td.title=cell.formula?'='+cell.formula:inputAddress;
    if(model.kind==='wwh'&&r===1)td.classList.add('report-wwh-account');if(model.kind==='wwh'&&(r===2||r===3&&c>=3))td.classList.add('report-header-divider');
    if(model.hiddenColumns.includes(c))td.style.display='none';if(model.kind==='wwh'&&r>=27&&c>=13||model.kind==='wwh'&&[28,29].includes(r)&&c===6)td.classList.add('report-unused');
    if(cell.style.background?.length===8&&cell.style.background!=='00000000')td.style.backgroundColor='#'+cell.style.background.slice(2);if(cell.style.bold)td.style.fontWeight='700';if(cell.style.align)td.style.textAlign=cell.style.align;
    if(cell.editable){td.classList.add('report-editable');const input=inputFor(inputAddress,cell);if(cell.multiline&&spans[address]?.rows>1)input.rows=Math.min(10,spans[address].rows);td.append(input);}
    else if(cell.formula){td.dataset.formula=address;td.classList.add('report-calculated');td.textContent=math.format(computed[address],cell);}
    else{td.textContent=math.format(cell.value,cell);if(cell.linked)td.title=/^[K-N]\d+$/.test(address)?'Automatically summed from Rechargeable hours and monthly allocations':'Automatically summed from the saved DA for this week';}
    if(day&&c===1&&r===day.start)td.classList.add('report-date-cell');
    if(day&&c===1&&r===day.end){td.classList.add('report-day-action');for(const delta of model.extraRows?.[day.day]>0?[1,-1]:[1]){const button=document.createElement('button');button.type='button';button.className='report-add-row';button.dataset[delta>0?'addDay':'removeDay']=day.day;button.textContent=delta>0?'+ row':'− row';button.setAttribute('aria-label',(delta>0?'Add':'Remove')+' row for day '+day.day);button.onclick=()=>addRow(day.day,delta);td.append(button);}}
    tr.append(td);
   }(r<=(model.kind==='da'?5:model.kind==='wwh'?4:model.kind==='terrific'?2:0)?head:body).append(tr);
  }table.append(head,body);if(model.kind==='terrific'){const footer=document.createElement('tfoot'),row=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=model.columns;cell.className='report-form-row-actions';for(const delta of [1,-1]){const button=document.createElement('button');button.type='button';button.className='report-add-row';button.dataset.terrificRow=String(delta);button.textContent=delta>0?'+ row':'− row';button.setAttribute('aria-label',delta>0?'Add Terrific Ten row':'Remove last Terrific Ten row');button.disabled=delta>0?model.rows>=202:model.rows<=3;button.onclick=()=>changeTerrificRows(delta);cell.append(button);}row.append(cell);footer.append(row);table.append(footer);}editor.append(table);window.hasReportAlignment?.paint(editor,model.formats);window.muSubmissionPilot?.attach({kind:model.kind,scope:model.scope,month:model.month,model,host:editor,beforeMark:async()=>{if(busy)throw Error('Wait for the current operation to finish.');if(dirty)await save();}});if(!window.muSubmissionPilot?.supports(model.scope))window.hasReportMobile?.enhance({kind:model.kind,scope:model.scope,month:model.month,model,host:editor});requestAnimationFrame(()=>editor.querySelectorAll('textarea').forEach(fitTextarea));
 }
 async function load(manual=false){
  if(busy||!$('report-kind').value||!availableOnDevice($('report-kind').value))return;window.muSubmissionPilot?.hide();window.muSubmissionPilot?.hide();setBusy(true);try{await window.hasWordReports.flush();}catch(error){status.textContent=error.message;$('report-kind').value=window.hasWordReports.currentKind()||model?.kind||$('report-kind').value;return;}finally{setBusy(false);}const target={kind:$('report-kind').value,month:$('report-month').value};clearTimeout(saveTimer);if(window.hasWordReports.kinds.includes(target.kind)){try{if(dirty)await save();stopUpdates();window.hasRecharge.hide();window.hasWordReports.hide();model=null;grid.reset();$('report-history').replaceChildren();setBusy(true);await window.hasWordReports.open(target.kind);}catch(error){saveError(error);}finally{setBusy(false);}return;}window.hasWordReports.hide();if(target.kind==='rechargeable'){try{if(dirty)await save();stopUpdates();model=null;grid.reset();$('report-history').replaceChildren();await window.hasRecharge.open(target.month);}catch(error){saveError(error);if(model)$('report-kind').value=model.kind;}return;}window.hasRecharge.hide();setBusy(true);editor.inert=true;
  try{
   if(dirty){if((saveConflict||invalid.size)&&manual&&confirm('Discard local edits and reload the shared report?')){dirty=false;invalid.clear();}else await save();}
   status.textContent='Loading report…';const next=await window.hasReportRequest('/'+target.kind+'/'+target.month),changed=!model||model.kind!==next.kind||model.month!==next.month||model.scope?.part!==next.scope?.part;model=next;render();if(changed){editor.scrollTop=0;editor.scrollLeft=0;}baseline=editableValues();history(model.history);dirty=false;paused=false;saveConflict=false;pendingRevision=null;startUpdates();status.textContent=model.updatedAt?'Saved by '+model.updatedBy+' · '+new Date(model.updatedAt).toLocaleString('en-US'):'Shared report · Changes save automatically.';
  }catch(error){if(model){$('report-kind').value=model.kind;setReportMonth(model.month);}status.textContent=error.message;}
  finally{editor.inert=false;setBusy(false);$('report-export').disabled=!model;if(dirty&&!paused)scheduleSave(5000);}
 }
 async function save(){
  clearTimeout(saveTimer);if(invalid.size)throw Object.assign(Error('Complete the highlighted formulas before continuing.'),{status:400});const values=Object.fromEntries(Object.entries(editableValues()).filter(([a,v])=>baseline[a]!==v));if(!Object.keys(values).length&&!Object.keys(formatChanges).length){dirty=false;return;}
  const formats={...formatChanges};const baseValues=Object.fromEntries(Object.keys(values).map(a=>[a,baseline[a]]));const result=await window.hasReportRequest('/'+model.kind+'/'+model.month,{revision:model.revision,layoutRevision:model.layoutRevision||0,values,baseValues,formats});for(const a of Object.keys(formats))if(JSON.stringify(formatChanges[a])===JSON.stringify(formats[a]))delete formatChanges[a];model.revision=result.revision;
  const localValues=editableValues();for(const [address,value] of Object.entries(result.values)){const cell=model.cells[address];if(!cell?.editable||Object.hasOwn(values,address)||localValues[address]!==baseline[address])continue;math.setInput(cell,value);previewDefaults.delete(address);baseline[address]=cell.value;}
  Object.assign(baseline,values);dirty=Object.entries(editableValues()).some(([a,v])=>baseline[a]!==v);recalculate();history(result.history);paused=false;status.textContent='Saved by '+result.updatedBy+' · '+new Date(result.updatedAt).toLocaleTimeString('en-US');if(dirty)scheduleSave();window.muSubmissionPilot?.refresh();
 }
 async function changeTerrificRows(delta){if(busy||model?.kind!=='terrific')return;const hasData=delta<0&&Object.entries(editableValues()).some(([address,value])=>coord(address).r===model.rows&&value!==''&&value!=null&&!(address==='F'+model.rows&&value===model.scope.station+'/'+model.scope.account));if(hasData&&!confirm('Remove the last Terrific Ten row and its contents?'))return;setBusy(true);editor.inert=true;try{if(dirty)await save();await window.hasReportRequest('/terrific/'+model.month+'/rows',{revision:model.revision,layoutRevision:model.layoutRevision||0,delta,confirmRemoval:hasData});dirty=false;setBusy(false);await load();}catch(error){saveError(error);}finally{editor.inert=false;setBusy(false);}}
 async function addRow(day,delta=1){if(busy||!model)return;const block=model.days.find(d=>d.day===day),hasData=delta<0&&Object.entries(model.cells).some(([address,cell])=>coord(address).r===block.end&&cell.editable&&cell.value!==''&&cell.value!=null);if(hasData&&!confirm('Remove the last added row for day '+day+' and its contents?'))return;setBusy(true);editor.inert=true;try{if(dirty)await save();await window.hasReportRequest('/da/'+model.month+'/rows',{day,delta,confirmRemoval:hasData,revision:model.revision,layoutRevision:model.layoutRevision||0});}catch(error){status.textContent=error.message;editor.inert=false;setBusy(false);if(dirty&&!paused)scheduleSave(5000);return;}editor.inert=false;setBusy(false);await load();}
 const monthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];
 monthNames.forEach((name,i)=>$('report-month-name').add(new Option(name,String(i+1).padStart(2,'0'))));
 function setReportMonth(value){$('report-month').value=value;const [year,month]=value.split('-');$('report-year').value=year;$('report-month-name').value=month;}
 function changeMonth(){if(busy||!$('report-year').checkValidity()){$('report-year').reportValidity();return;}setReportMonth(String(Number($('report-year').value)).padStart(4,'0')+'-'+$('report-month-name').value);load();}
 $('report-month-name').addEventListener('change',changeMonth);$('report-year').addEventListener('change',changeMonth);
 $('report-kind').addEventListener('change',()=>load());$('report-month').addEventListener('change',()=>{setReportMonth($('report-month').value);load();});
 $('report-dashboard').onclick=async()=>{if(busy||!model||model.kind!=='wwh'||!dashboardAllowed)return;setBusy(true);editor.inert=true;try{if(dirty)await save();location.href='/has-report-dashboard.html?year='+model.month.slice(0,4);}catch(error){saveError(error);}finally{editor.inert=false;setBusy(false);}};
 $('report-clear').onclick=async()=>{
  if(busy||!model||!['terrific','expense'].includes(model.kind))return;
  if(!confirm('Clear all filled fields in this '+model.kind+' report for '+model.month+'? This also clears saved values for this account.'))return;
  clearTimeout(saveTimer);setBusy(true);editor.inert=true;
  try{
   const cleared=await window.hasReportRequest('/'+model.kind+'/'+model.month+'/clear',{revision:model.revision,layoutRevision:model.layoutRevision||0,confirmClear:true});
   model.revision=cleared.revision;pendingRevision=null;dirty=false;invalid.clear();paused=false;saveConflict=false;setBusy(false);await load();status.textContent='Form cleared.';
  }catch(error){saveError(error);}finally{editor.inert=false;setBusy(false);}
 };
 $('report-instructions').onclick=()=>$('report-instructions-dialog').showModal();$('report-instructions-close').onclick=()=>$('report-instructions-dialog').close();
 $('report-export').onclick=async()=>{if(busy||!model)return;setBusy(true);editor.inert=true;try{if(dirty)await save();const blob=await window.hasReportRequest('/'+model.kind+'/'+model.month+'/export'),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=window.hasReportFilename(model.scope,model.kind,model.month)||model.kind.toUpperCase()+'_'+model.scope.station+'_'+model.scope.account+'_'+model.month+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);status.textContent='';}catch(error){status.textContent=error.message;}finally{editor.inert=false;setBusy(false);if(dirty&&!paused)scheduleSave(5000);}};
 window.addEventListener('mu-pilot-navigate',async event=>{const {kind,day}=event.detail;if(busy||!availableOnDevice(kind))return;try{if(dirty)await save();$('report-kind').value=kind;await load();if(kind==='da'&&day&&model?.kind==='da'){const block=model.days.find(d=>d.day===day);requestAnimationFrame(()=>{const cell=editor.querySelector('[data-cell="A'+block?.start+'"]');cell?.scrollIntoView({block:'center'});cell?.querySelector('.mu-pilot-check')?.focus();});}}catch(error){status.textContent=error.message;}});
 function accessError(message){window.dispatchEvent(new CustomEvent('has-report-context',{detail:{error:message}}));}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)flushRevision();});window.addEventListener('pagehide',stopUpdates);window.addEventListener('pageshow',event=>{if(event.persisted&&model)startUpdates();});window.addEventListener('online',()=>{if(dirty&&!saveConflict){paused=false;scheduleSave(0);}});window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
 window.addEventListener('has-report-context',event=>{
  const ctx=event.detail;
  dashboardAllowed=Boolean(ctx.canDashboard)&&!ctx.error;updateDashboard();
  $('report-device-note')?.remove();
  if(ctx.error){
   stopUpdates();status.textContent=ctx.error;editor.replaceChildren();$('report-controls').hidden=true;
   document.getElementById('report-category-navigation')?.replaceChildren();model=null;grid.reset();dirty=false;clearTimeout(saveTimer);return;
  }
  const permitted=Object.keys(ctx.permissions).filter(kind=>ctx.permissions[kind]);
  const kinds=permitted.filter(availableOnDevice);
  if(!kinds.length){
   const message=mobileReportsOnly&&permitted.length
    ?'DA and WWH are unavailable for this account. Open HAS Station on a computer to use your other reports.'
    :'Report access is unavailable for this account.';
   accessError(message);return;
  }
  $('report-controls').hidden=false;baseScope=ctx.scope.station+'/'+ctx.scope.account;daParts=Array.isArray(ctx.daParts)&&ctx.daParts.length?ctx.daParts:null;const requestedPart=String(new URLSearchParams(location.search).get('part')||'').toUpperCase();window.hasDaPart=daParts?(daParts.includes(window.hasDaPart)?window.hasDaPart:daParts.includes(requestedPart)?requestedPart:daParts[0]):'';setDaScope();
  const reportGroups=[['Weekly & Monthly',[['da','DA - Daily Flight Activity'],['wwh','WWH - Weekly Worked Hours'],['rechargeable','Rechargeable hours']]],['General',[['terrific','Terrific Ten Distribution Form']]],['Safety',[['investigation','Incident Investigation Report']]],['HR',[['cos','COS'],['paf','PAF'],['discussion','Record of Discussion']]]];
  $('report-kind').replaceChildren(...reportGroups.flatMap(([label,items])=>{
   const options=items.filter(([kind])=>kinds.includes(kind));
   if(!options.length)return [];
   const group=document.createElement('optgroup');group.label=label;
   group.append(...options.map(([kind,title])=>new Option(title,kind)));return [group];
  }));
  const requestedKind=new URLSearchParams(location.search).get('kind');
  if(kinds.includes(requestedKind))$('report-kind').value=requestedKind;
  else if(requestedKind&&!availableOnDevice(requestedKind)){
   const note=document.createElement('p');note.id='report-device-note';note.className='info-note';
   note.textContent='This report opens on the desktop website. You can use DA and WWH on your phone.';
   $('report-controls').before(note);
  }
  renderReportCategories();load();
 });
 grid=window.hasReportGrid.attach({editor,getModel:()=>model,applyValues:applyGridValues,onFormats:changes=>{if(!model||busy)return;model.formats={...model.formats,...changes};Object.assign(formatChanges,changes);window.hasReportAlignment?.paint(editor,model.formats);dirty=true;scheduleSave();},format:address=>{const cell=model.cells[address];return cell?.formula?computed[address]:cell?.value??'';},isBusy:()=>busy,onNotice:message=>status.textContent=message});
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit'}).formatToParts(new Date()),part=type=>parts.find(p=>p.type===type).value;const requestedMonth=new URLSearchParams(location.search).get('month');setReportMonth(/^20\d{2}-(0[1-9]|1[0-2])$/.test(requestedMonth||'')&&+requestedMonth.slice(0,4)>=2026?requestedMonth:Number(part('year'))>=2026?part('year')+'-'+part('month'):'2026-01');if(window.hasReportContext)window.dispatchEvent(new CustomEvent('has-report-context',{detail:window.hasReportContext}));
})();
