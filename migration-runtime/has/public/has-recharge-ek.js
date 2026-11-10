(()=>{
 const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 function grid({state,entry,editable,roles,cats,onDirty,isBusy}){
  const table=make('table');table.className='recharge-form';table.style.cssText='border-collapse:collapse;table-layout:fixed;width:2200px;background:white;color:#111;font:12px Arial';
  const inputs={},formats=structuredClone(entry.formats||{}),values={...state.scheduledTimes,...entry.fields,...state.dayScheduledTimes?.[entry.day],F7:state.month+'-'+String(entry.day||1).padStart(2,'0'),B9:entry.fields?.B9||entry.flight||state.dayFlights?.[entry.day]||'',A16:entry.reason||''};
  const col=n=>String.fromCharCode(64+n);
  for(const row of entry.rows||[]){values['A'+row.row]=row.name;values['Z'+row.row]=row.reason||'';}
  for(const l of entry.lines||[]){values['A'+l.row]=l.name;values[col(2+roles.indexOf(l.role)*4+cats.indexOf(l.category))+l.row]=l.hours;values['Z'+l.row]=l.reason||values['Z'+l.row]||'';}
  function cell(tr,a,value,span=1,type='text',input=false){const td=make('td');td.colSpan=span;td.dataset.formCell=a;td.style.cssText='border:1px solid #a4b2c2;padding:5px;text-align:center;white-space:pre-wrap';if(editable&&input){const e=make(a==='A16'?'textarea':'input');e.type=type;e.value=value??'';e.dataset.cellInput=a;e.dataset.rechargeCell=a;e.setAttribute('aria-label',a);e.style.cssText='width:100%;min-width:0;box-sizing:border-box;border:0;background:transparent;color:#111;font:12px Arial;text-align:center';if(type==='number'){e.min=0;e.step='.01';}if(a==='F7'){e.min=state.month+'-01';e.max=state.month+'-'+new Date(+state.month.slice(0,4),+state.month.slice(5),0).getDate();}if(a==='A16'){e.rows=4;e.style.textAlign='left';}inputs[a]=e;td.append(e);}else td.textContent=value??'';tr.append(td);return td;}
  const cols=make('colgroup');for(let c=1;c<=26;c++){const e=make('col');e.style.width=c===1?'190px':c===26?'240px':'65px';cols.append(e);}table.append(cols);
  for(const title of ['HALLMARK AVIATION SERVICES','EK DAILY LOG – RECHARGEABLE HOURS',state.scope.station+'/EK']){const tr=make('tr');cell(tr,'',title,26);table.append(tr);}
  let tr=make('tr');cell(tr,'','Date',2);cell(tr,'F7',values.F7,6,'date',true);cell(tr,'','Account',3);cell(tr,'',state.scope.station+'/EK',15);table.append(tr);
  for(let leg=0;leg<4;leg++){
   const source=leg<2?9:12,right=leg%2===1,addresses=right?['M'+source,'P'+source,'S'+source,'M'+(source+1),'P'+(source+1),'S'+(source+1)]:['B'+source,'F'+source,'I'+source,'B'+(source+1),'F'+(source+1),'I'+(source+1)];
   tr=make('tr');for(const label of ['Flight','STA','STD','Delay code','ATA','ATD'])cell(tr,'',label,4);cell(tr,'','',2);table.append(tr);tr=make('tr');for(const a of addresses)cell(tr,a,values[a]||'',4,'text',true);cell(tr,'','',2);table.append(tr);
  }
  tr=make('tr');cell(tr,'','Reason for Delay / Recharge',26);table.append(tr);tr=make('tr');cell(tr,'A16',values.A16,26,'text',true);table.append(tr);
  tr=make('tr');cell(tr,'','Name');roles.forEach((r,i)=>cell(tr,'',state.roleLabels?.[i]||r,4));cell(tr,'','Remarks');table.append(tr);tr=make('tr');cell(tr,'','');roles.forEach(()=>cats.forEach(c=>cell(tr,'',c)));cell(tr,'','');table.append(tr);
  for(let r=23;r<=59;r++){tr=make('tr');for(let c=1;c<=26;c++)cell(tr,col(c)+r,values[col(c)+r]||'',1,c>1&&c<26?'number':'text',true);table.append(tr);}
  tr=make('tr');cell(tr,'A60','TOTAL');for(let i=0;i<24;i++)cell(tr,col(i+2)+'60','0.00');cell(tr,'','');table.append(tr);
  function update(){for(let c=2;c<=25;c++){let total=0;for(let r=23;r<=59;r++)total+=Number(editable?inputs[col(c)+r]?.value:values[col(c)+r])||0;table.querySelector('[data-form-cell="'+col(c)+'60"]').textContent=total.toFixed(2);}}update();
  for(const a of ['A17','A18','A19']){inputs[a]=make('input');inputs[a].value=entry.fields?.[a]||'';}
  table.addEventListener('input',()=>{update();onDirty();});
  return {table,inputs,formats,attach:editor=>{const model={rows:60,columns:26,cells:{},formats};for(const [a,input] of Object.entries(inputs))model.cells[a]={editable:true,value:input.value};
   const control=window.hasReportGrid.attach({editor,getModel:()=>model,isBusy,format:a=>inputs[a]?.value||'',applyValues:changes=>{for(const [a,v] of Object.entries(changes)){const c=a.match(/^[A-Z]+/)[0];if(inputs[a]?.type==='number'&&String(v).trim()!==''&&(!Number.isFinite(Number(v))||Number(v)<0||Number(v)>10000||Math.abs(Number(v)*100-Math.round(Number(v)*100))>1e-7))throw Error('Hours must be non-negative numbers with up to two decimals.');}for(const [a,v] of Object.entries(changes)){inputs[a].value=v;model.cells[a].value=v;}update();onDirty();},onFormats:changes=>{Object.assign(formats,changes);window.hasReportAlignment.paint(editor,formats);onDirty();},onNotice:message=>table.dispatchEvent(new CustomEvent('recharge-grid-notice',{bubbles:true,detail:message}))});
   table.addEventListener('input',event=>{const a=event.target.dataset.cellInput;if(a){control.record(a,model.cells[a].value,event.target.value);model.cells[a].value=event.target.value;}});window.hasReportAlignment.paint(editor,formats);return control;
  }};
 }
 window.hasRechargeEk={grid};
})();
