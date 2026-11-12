(() => {
 const el=(tag,text,className)=>{
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(className)node.className=className;
  return node;
 };
 const dates=/^(?:F4|H4|J4|A1[01]|A2[6-9]|A3[0-5])$/;
 const column=(id,label,kind='',weight=1)=>({id,label,kind,weight});
 const local=id=>column(id,'Local amount','amount',1.1);
 const card=id=>column(id,'Company credit card','card',1.15);
 const cash=id=>column(id,'Cash','cash');
 const foreign=id=>column(id,'Foreign currency','foreign',1.15);
 const rate=id=>column(id,'Exchange rate','rate');
 const sections=[
  {id:'advance',short:'Advance',title:'Cash advance',from:10,to:11,add:'Add advance',columns:[
   column('A','Date','date',1.5),column('C','Reason','description',4),column('G','Amount','amount',1.3)
  ]},
  {id:'travel',short:'Travel',title:'Travel itinerary',from:14,to:21,add:'Add travel expense',
   help:'Air tickets, bus, train, car rental, mileage and parking.',columns:[
    column('A','From'),column('B','To'),column('C','Date / departure and arrival time','',1.5),
    column('E','Purpose, transportation or miles','description',2.4),local('I'),card('J'),cash('K')
   ],totals:['I22','J22','K22']},
  {id:'meals',short:'Meals',title:'Personal meal costs',from:26,to:35,add:'Add meal expense',columns:[
   column('A','Date','date',1.5),column('B','Breakfast'),column('C','Lunch'),column('D','Dinner'),column('E','Tel / sundry'),
   column('F','Daily total','amount'),foreign('G'),rate('H'),local('I'),card('J'),cash('K')
  ],totals:['I36','J36','K36']},
  {id:'hotel',short:'Hotel',title:'Hotel at fixed rate',from:40,to:43,add:'Add hotel expense',columns:[
   column('A','City'),column('B','Hotel','description',2),column('D','Days'),column('E','Daily rate'),foreign('F'),rate('G'),local('H'),card('I'),cash('J')
  ],totals:['H44','I44','J44']},
  {id:'other',short:'Other',title:'Other expenses',from:48,to:65,add:'Add expense',
   help:'For entertainment, include the business purpose, guests, titles and companies.',columns:[
    column('A','Details / business purpose','description',3.5),foreign('F'),rate('G'),local('H'),card('I'),cash('J')
   ],totals:['H66','I66','J66']}
 ];
 const hasValue=cell=>cell?.editable&&String(cell.value??'').trim()!=='';

 window.renderHasExpense=({model,inputFor,format})=>{
  const root=el('div',undefined,'expense-editor');
  const heading=el('header',undefined,'expense-editor-heading');
  heading.append(el('h2','Expense Report'),el('p',model.scope.station+' / '+model.scope.account+' · '+model.month,'expense-period'));
  root.append(heading);
  function control(address,label){
   const cell=model.cells[address];
   if(!cell)return el('span');
   if(cell.editable){
    const date=dates.test(address);
    if(date||['A4','G7','J7','A77','E77','G77'].includes(address))cell.multiline=false;
    const input=inputFor(address,cell);input.setAttribute('aria-label',label);
    if(cell.formulaAllowed)input.inputMode='decimal';
    if(date&&(!cell.value||/^\d{4}-\d{2}-\d{2}$/.test(cell.value)))input.type='date';
    return input;
   }
   const output=el('output',format(address));
   if(cell.formula)output.dataset.formula=address;
   return output;
  }
  function fields(parent,items,className=''){
   const grid=el('div',undefined,'expense-fields '+className);
   for(const [address,label,kind] of items){
    const field=el('label');if(kind)field.dataset.kind=kind;
    field.append(el('span',label),control(address,label));grid.append(field);
   }
   parent.append(grid);
  }
  const nav=el('nav',undefined,'expense-jump');nav.setAttribute('aria-label','Expense report sections');
  for(const [id,label] of [...sections.map(({id,short})=>[id,short]),['totals','Totals']]){
   const jump=el('a',label);jump.href='#expense-'+id;
   jump.onclick=event=>{event.preventDefault();root.querySelector('#expense-'+id)?.scrollIntoView({block:'start'});};
   nav.append(jump);
  }
  heading.append(nav);
  const info=el('section',undefined,'expense-section');info.append(el('h3','Report details'));
  fields(info,[['A4','Name / title / department','wide'],['F4','Report date'],['H4','Period from'],['J4','Period to']],'expense-detail-fields');
  fields(info,[['A7','Department or account / reason','wide'],['G7','Company expense','card'],['J7','Credit rebill','rebill']],'expense-purpose-fields');
  root.append(info);

  function expenseSection({id,title,help,from,to,columns,add,totals}){
   const section=el('section',undefined,'expense-section');section.id='expense-'+id;section.append(el('h3',title));
   if(help)section.append(el('p',help,'expense-help'));
   const wrap=el('div',undefined,'expense-table-wrap'),table=el('table',undefined,'expense-table');
   const cols=el('colgroup'),head=el('thead'),headers=el('tr'),body=el('tbody');
   const weight=columns.reduce((sum,c)=>sum+c.weight,0);
   for(const {label,kind,weight:size} of columns){
    const col=el('col');col.style.width=(100*size/weight)+'%';cols.append(col);
    const th=el('th',label);th.scope='col';if(kind)th.dataset.kind=kind;headers.append(th);
   }
   head.append(headers);table.setAttribute('aria-label',title);table.append(cols,head,body);wrap.append(table);section.append(wrap);
   const rows=[];
   const hasEntries=Array.from({length:to-from+1},(_,i)=>from+i).some(r=>columns.some(c=>hasValue(model.cells[c.id+r])));
   for(let r=from;r<=to;r++){
    const row=el('tr');const line=r-from+1;
    row.hidden=(hasEntries||r>from)&&!columns.some(c=>hasValue(model.cells[c.id+r]));
    for(const {id:letter,label,kind} of columns){
     const address=letter+r,cell=model.cells[address],td=el('td');
     td.dataset.label=label;if(kind)td.dataset.kind=kind;
     td.className=cell?.editable?'expense-entry':'expense-result';
     if(cell)td.append(control(address,label+' · line '+line));
     row.append(td);
    }
    rows.push(row);body.append(row);
   }
   const action=el('button','+ '+add,'expense-add-line');action.type='button';
   const refreshAction=()=>{action.hidden=rows.every(row=>!row.hidden);};
   action.onclick=()=>{
    const row=rows.find(r=>r.hidden);if(!row)return;
    row.hidden=false;row.querySelector('input,textarea')?.focus();refreshAction();
   };
   refreshAction();
   const footer=el('div',undefined,'expense-section-footer');footer.append(action);
   if(totals){
    const values=el('div',undefined,'expense-subtotals');
    for(const [index,label] of ['Subtotal','Company credit card','Cash'].entries()){
     const item=el('span');item.append(el('span',label),control(totals[index],title+' '+label));values.append(item);
    }
    footer.append(values);
   }
   section.append(footer);root.append(section);
  }
  sections.forEach(expenseSection);
  const used=new Set([...root.querySelectorAll('[data-cell-input]')].map(node=>node.dataset.cellInput));
  const extra=Object.entries(model.cells).filter(([address,cell])=>hasValue(cell)&&!used.has(address)&&!['J74','A77','E77','G77'].includes(address));
  if(extra.length){
   const saved=el('details',undefined,'expense-section');saved.append(el('summary','Additional saved entries'));
   fields(saved,extra.map(([address])=>[address,'Additional entry '+address]),'expense-extra-fields');root.append(saved);
  }
  const total=el('section',undefined,'expense-section expense-summary');total.id='expense-totals';total.append(el('h3','Totals & balance'));
  const summary=el('div',undefined,'expense-total-grid');
  for(const [address,label,kind] of [
   ['H68','Total expenses','total'],['I68','Company credit card','card'],['J68','Cash expenses','cash'],
   ['J70','Cash advance received',''],['J72','Balance due to employee',''],['J74','Balance due to company','rebill']
  ]){
   const item=el('label');if(kind)item.dataset.kind=kind;item.append(el('span',label),control(address,label));summary.append(item);
  }
  total.append(summary,el('p','Fill in the balance due to company if the balance due to employee is negative.','expense-help'));
  root.append(total);
  const signatures=el('section',undefined,'expense-section');signatures.append(el('h3','Signatures'));
  fields(signatures,[['A77','Signature'],['E77','Approved by'],['G77','Signature and date']],'expense-signature-fields');
  root.append(signatures);
  return root;
 };
})();
