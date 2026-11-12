(() => {
 const make=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
 function build({state,values,inputs,editable}){
  const root=make('section');root.className='recharge-details';root.setAttribute('aria-label','Flight and recharge details');
  root.append(make('p','HALLMARK AVIATION SERVICES'),make('h3',state.scope.account+' Daily Log – Rechargeable Hours'));
  const masthead=make('div');masthead.className='recharge-details-masthead';
  masthead.append(make('strong','E-mail WEEKLY to: us.billing@hallmark-aviation.com'));
  const key=make('aside');key.className='recharge-details-key';key.append(make('strong','KEY:'));
  for(const text of ['ST = Straight Time Hours','T5 = Overtime Hrs (factor 1.5)','DT = Doubletime Hrs (factor 2)','TRAIN = Training Hours'])key.append(make('span',text));
  masthead.append(key);root.append(masthead);
  function field(parent,label,address,type='text'){
   const wrap=make('label');wrap.className='recharge-detail-field';wrap.append(make('span',label));
   if(editable){const input=make(address==='A16'?'textarea':'input');if(input.tagName==='INPUT')input.type=type;input.value=values[address]??'';input.dataset.cellInput=address;input.dataset.rechargeCell=address;input.setAttribute('aria-label',label+' ('+address+')');
    if(address==='F7'){input.min=state.month+'-01';input.max=state.month+'-'+new Date(+state.month.slice(0,4),+state.month.slice(5),0).getDate();}
    if(address==='A16'){input.rows=4;wrap.classList.add('recharge-detail-reason');}else input.dataset.defaultFill='#f6ff70';
    const control=make('span');control.className='recharge-detail-control';control.dataset.formCell=address;control.append(input);inputs[address]=input;wrap.append(control);
   }else{const value=make('span',values[address]||'—');value.className='recharge-detail-value';if(address==='A16')wrap.classList.add('recharge-detail-reason');wrap.append(value);}
   parent.append(wrap);
  }
  const meta=make('div');meta.className='recharge-details-meta';meta.append(make('strong','Account / Location: '+state.scope.account+' · '+state.scope.station));field(meta,'Date','F7','date');root.append(meta);
  const flights=make('div');flights.className='recharge-details-flights';
  for(let leg=0;leg<4;leg++){
   const source=leg<2?9:12,right=leg%2===1,columns=right?['M','P','S']:['B','F','I'];
   const block=make('div');block.className='recharge-details-flight';block.setAttribute('aria-label','Flight '+(leg+1));
   for(const [offset,labels] of [[0,['Flight No.','STA','STD']],[1,['Delay code','ATA','ATD']]])labels.forEach((label,index)=>field(block,label,columns[index]+(source+offset)));
   flights.append(block);
  }
  root.append(flights);field(root,'Reason for Delay / Recharge','A16');
  for(const address of ['A17','A18','A19']){const input=make('input');input.type='hidden';input.value=values[address]||'';inputs[address]=input;}
  return root;
 }
 function wrap(table,details){const root=make('div');root.className='recharge-details-layout';const scroll=make('div');scroll.className='recharge-hours-scroll';scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Recharge hours');scroll.tabIndex=0;scroll.append(table);const nav=make('div');nav.className='recharge-hours-nav';const left=make('button','←'),right=make('button','→'),range=make('input'),hint=make('span','Hours table · swipe or use slider');left.type=right.type='button';left.setAttribute('aria-label','Scroll hours left');right.setAttribute('aria-label','Scroll hours right');range.type='range';range.min='0';range.max='1000';range.value='0';range.setAttribute('aria-label','Scroll recharge hours horizontally');nav.append(hint,left,range,right);const sync=()=>{const max=scroll.scrollWidth-scroll.clientWidth;nav.hidden=max<2;range.value=String(max>0?Math.round(scroll.scrollLeft/max*1000):0);left.disabled=scroll.scrollLeft<2;right.disabled=scroll.scrollLeft>=max-2;};left.onclick=()=>scroll.scrollBy({left:-scroll.clientWidth*.7,behavior:'smooth'});right.onclick=()=>scroll.scrollBy({left:scroll.clientWidth*.7,behavior:'smooth'});range.oninput=event=>{event.stopPropagation();scroll.scrollLeft=(scroll.scrollWidth-scroll.clientWidth)*Number(range.value)/1000;};range.onchange=event=>event.stopPropagation();scroll.addEventListener('scroll',sync);root.append(details,nav,scroll);Promise.resolve().then(()=>{sync();if(table.querySelector('input,textarea')&&typeof ResizeObserver!=='undefined'){const resize=new ResizeObserver(sync);resize.observe(scroll);resize.observe(table);root._hoursResize=resize;}});return root;}
 const style=make('style');style.textContent=`

 .recharge-details-layout{width:100%;min-width:0}
 .recharge-details{box-sizing:border-box;width:100%;max-width:1200px;margin:0 0 20px;font:13px Arial,sans-serif;color:#172c46}
 .recharge-details>p:first-child{text-align:center;margin:0 0 6px;font-size:12px;font-weight:700}
 .recharge-details h3{text-align:center;margin:0 0 12px;font-size:14px;text-transform:uppercase}
 .recharge-details-masthead{display:flex;align-items:center;justify-content:space-between;gap:24px;margin-bottom:18px;font-size:12px}
 .recharge-details-key{display:grid;gap:8px;flex:none;min-width:170px;padding:10px 14px;border:1px solid #88909a;text-align:center;font-size:10px;color:#172c46}
 .recharge-details-meta{display:flex;align-items:center;gap:64px;flex-wrap:wrap;margin:0 0 20px}
 .recharge-details-meta>.recharge-detail-field{width:260px}
 .recharge-details-flights{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 48px;margin-bottom:28px}
 .recharge-details-flight{display:grid;grid-template-columns:1.25fr 1fr 1fr;gap:0 18px;min-width:0;padding:0;border:0;background:transparent}
 .recharge-detail-field{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:6px;min-width:0;margin:0!important}
 .recharge-details-flight>.recharge-detail-field{grid-template-columns:32px minmax(0,1fr)}
 .recharge-details-flight>.recharge-detail-field:nth-child(3n+1){grid-template-columns:80px minmax(0,1fr)}
 .recharge-detail-control{display:block;min-width:0;width:100%;position:relative}
 .recharge-detail-field>span:first-child{font-size:12px;white-space:nowrap;font-weight:600}
 .recharge-details .recharge-detail-field :is(input,textarea){box-sizing:border-box;width:100%;min-width:0;min-height:32px;height:32px;margin:0;padding:4px 6px;border:1px solid #92975c;border-radius:0;background:#f6ff70;color:#172c46;font:13px Arial,sans-serif}
 .recharge-details .recharge-detail-field :is(input,textarea):focus-visible{outline:2px solid #357bdd;outline-offset:-2px}
 .recharge-details .recharge-detail-reason{display:grid;grid-template-columns:140px minmax(0,600px);align-items:center;gap:14px}
 .recharge-detail-reason>span:first-child{white-space:normal;text-align:center}
 .recharge-details .recharge-detail-reason textarea{min-height:88px;height:88px;resize:vertical;text-align:left;background:#fff;border-color:#8d91b7;border-radius:3px}
 .recharge-detail-value{min-height:32px;white-space:pre-wrap;overflow-wrap:anywhere}
 .recharge-hours-scroll{box-sizing:border-box;width:100%;min-width:0;max-width:100%;overflow-x:auto;overflow-y:hidden;touch-action:pan-x pan-y}.recharge-dialog form,.recharge-dialog form>div{min-width:0;max-width:100%}.recharge-hours-nav{display:flex;align-items:center;gap:10px;margin:8px 0;min-width:0}.recharge-hours-nav[hidden]{display:none!important}.recharge-hours-nav>span{font-size:12px;flex:none}.recharge-hours-nav>input[type=range]{flex:1;min-width:40px;width:auto;max-width:100%;accent-color:#1675d1}.recharge-hours-nav>button{flex:none;min-width:36px;min-height:36px;margin:0;padding:5px 10px}.recharge-dialog .recharge-hours-nav>input{padding:0}@media(max-width:600px){.recharge-hours-nav{flex-wrap:wrap}.recharge-hours-nav>span{width:100%}}.recharge-hours-scroll>.recharge-form{margin:0}
 @media(max-width:900px){.recharge-details-flights{grid-template-columns:1fr;gap:20px}.recharge-details-meta{gap:16px 24px}.recharge-details-flight{column-gap:24px}}
 @media(max-width:480px){.recharge-details-masthead{align-items:flex-start;flex-direction:column;gap:14px}.recharge-details-key{align-self:stretch}.recharge-details-flight{grid-template-columns:1fr;gap:6px}.recharge-detail-field,.recharge-details-flight>.recharge-detail-field:nth-child(n){grid-template-columns:85px minmax(0,1fr)}.recharge-details .recharge-detail-reason{grid-template-columns:1fr;gap:8px}.recharge-detail-reason>span:first-child{text-align:left}}

 .recharge-mobile-role{display:none}
 .recharge-dialog .recharge-dialog-actions .recharge-editor-close{display:grid;place-items:center;flex:none;width:40px;height:40px;padding:0;margin-left:8px;font-size:26px;line-height:1;border:1px solid #b5c9df;border-radius:50%;background:#f5faff;color:#245477}
 .recharge-editor-close:focus-visible{outline:3px solid #4e9cf2;outline-offset:2px}
 .recharge-dialog-fullscreen .recharge-wide-table>tr:nth-of-type(2) td{white-space:nowrap;font-size:9px}
 .recharge-dialog-fullscreen{box-sizing:border-box!important;inset:0!important;margin:0!important;width:100vw!important;max-width:none!important;height:100dvh!important;max-height:100dvh!important;border:0!important;border-radius:0!important;padding:16px 24px!important;overflow-y:auto!important;overflow-x:hidden!important}
 .recharge-dialog-fullscreen .recharge-dialog-header{top:-16px;padding:14px 0;z-index:6;background:#fff}
 .recharge-dialog-fullscreen .recharge-dialog-header h2{font-size:18px}
 .recharge-dialog-fullscreen .recharge-details{max-width:1200px}
 .recharge-dialog-fullscreen .recharge-hours-nav{display:none!important}
 .recharge-dialog-fullscreen .recharge-hours-scroll{overflow:visible}
 .recharge-dialog-fullscreen .recharge-wide-table{width:100%!important;min-width:0!important;font-size:clamp(10px,.8vw,13px)!important}
 .recharge-dialog-fullscreen .recharge-wide-table td{padding:3px 1px!important;min-width:0;overflow-wrap:anywhere}
 .recharge-dialog-fullscreen .recharge-wide-table input{font-size:inherit!important;padding:4px 0!important;min-height:28px;appearance:textfield}
 .recharge-dialog-fullscreen .recharge-wide-table input::-webkit-inner-spin-button,.recharge-dialog-fullscreen .recharge-wide-table input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
 .recharge-dialog-fullscreen .recharge-wide-table [data-charge-column=name] input,.recharge-dialog-fullscreen .recharge-wide-table [data-charge-column=remark] input{text-align:left!important;padding-left:4px!important}
 @media(max-width:900px){
  .recharge-dialog-fullscreen{padding:10px!important}
  .recharge-dialog-fullscreen .recharge-dialog-header{top:-10px;gap:8px}
  .recharge-dialog-fullscreen .recharge-dialog-header h2{flex-basis:100%;font-size:16px}
  .recharge-dialog-fullscreen .report-grid-toolbar{position:static}
  .recharge-dialog-fullscreen .recharge-wide-table{display:block!important;font-size:14px!important}
  .recharge-dialog-fullscreen .recharge-wide-table colgroup,.recharge-dialog-fullscreen .recharge-wide-table>tr:not([data-charge-row]):not(.recharge-hours-total){display:none}
  .recharge-dialog-fullscreen .recharge-wide-table tr[data-charge-row]{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:0 0 16px;border:1px solid #a4b9d3;border-radius:10px;padding:10px;gap:5px;background:#fff}
  .recharge-dialog-fullscreen .recharge-wide-table td{display:block;border:0!important;padding:0!important;min-width:0}
  .recharge-dialog-fullscreen .recharge-wide-table .recharge-mobile-role{display:block;grid-column:1/-1;text-align:left!important;font-weight:700;color:#20466f;padding-top:8px!important;font-size:13px}
  .recharge-dialog-fullscreen .recharge-wide-table [data-charge-column=name],.recharge-dialog-fullscreen .recharge-wide-table [data-charge-column=remark]{grid-column:1/-1}
  .recharge-dialog-fullscreen .recharge-wide-table [data-charge-column=name]:before{content:'Name';display:block;text-align:left;font-size:12px}
  .recharge-dialog-fullscreen .recharge-wide-table [data-charge-column=remark]:before{content:'Remarks';display:block;text-align:left;font-size:12px;margin-top:8px}
  .recharge-dialog-fullscreen .recharge-wide-table [data-category]:before{content:attr(data-category);display:block;font-size:11px;color:#55708e}
  .recharge-dialog-fullscreen .recharge-wide-table input{box-sizing:border-box;font-size:16px!important;min-height:40px;border:1px solid #b4c9e0!important;border-radius:5px;background:#f7fbff!important}
  .recharge-dialog-fullscreen .recharge-hours-total{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.recharge-dialog-fullscreen .recharge-hours-total td:first-child{grid-column:1/-1}.recharge-dialog-fullscreen [data-total-label]:before{content:attr(data-total-label);display:block;font-size:10px;color:#55708e}
 }
 @media print{.recharge-hours-nav{display:none!important}.recharge-details{max-width:none;font-size:9pt;break-inside:avoid;margin-bottom:10px}.recharge-details h3{font-size:12pt;margin-bottom:8px}.recharge-details-masthead{flex-direction:row;margin-bottom:10px}.recharge-details-meta{margin-bottom:12px}.recharge-details-flights{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 24px;margin-bottom:16px}.recharge-details-flight{grid-template-columns:1.25fr 1fr 1fr;gap:0 8px}.recharge-detail-field>span:first-child{font-size:8pt}.recharge-detail-reason>.recharge-detail-value{min-height:40px}.recharge-hours-scroll{overflow:visible;max-width:none}.recharge-hours-scroll>.recharge-form{width:100%!important}.recharge-hours-scroll>.recharge-form col{width:auto!important}.recharge-details-key{font-size:7pt}}

 `;document.head.append(style);window.hasRechargeDetails={build,wrap};
})();
