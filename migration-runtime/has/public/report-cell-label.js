/* Human-readable report locations shared by Finance and revision notifications. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.reportCellLabel=factory();
})(typeof globalThis==='object'?globalThis:this,function(){
 const text=value=>String(value??'').replace(/\s+/g,' ').trim();
 function coordinate(address){
  const match=/^([A-Z]+)(\d+)$/.exec(address||'');
  return match?{column:match[1],row:Number(match[2]),index:[...match[1]].reduce((value,letter)=>value*26+letter.charCodeAt(0)-64,0)}:null;
 }
 function heading(model,column,row){
  const direct=text(model.cells?.[column+row]?.value);if(direct)return direct;
  const index=coordinate(column+row).index;
  for(const range of model.merges||[]){
   const [first,last=first]=range.split(':'),start=coordinate(first),end=coordinate(last);
   if(start&&end&&row>=start.row&&row<=end.row&&index>=start.index&&index<=end.index)return text(model.cells?.[first]?.value);
  }
  return '';
 }
 return function reportCellLabel(model,address){
  const location=coordinate(address);if(!location||!model?.cells)return 'Report field';
  const {column,row,index}=location;
  if(model.kind==='da'){
   const fields={C:'Flight number',D:'A/C type',E:'STA',F:'ATA',G:'STD',H:'ATD',I:'Airborne',J:'Delay time / code / reason',K:'PAX count',L:'# Flights',M:'HAS Delay',N:'Weekly flight count'};
   const field=heading(model,column,5)||fields[column]||'Report field';
   if(row<=5)return 'Report header · '+(text(model.cells[address]?.value)||field);
   const day=model.days?.find(day=>row>=day.start&&row<=day.end);
   if(!day)return 'Monthly summary · '+field;
   const [year,month]=String(model.month||'').split('-').map(Number);
   const date=year&&month?new Date(Date.UTC(year,month-1,day.day)).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'Day '+day.day;
   const flight=index>=3&&index<=11?heading(model,'C',row):'';
   return [date,flight,field].filter(Boolean).join(' · ');
  }
  if(model.kind==='wwh'){
   if(row>=13&&row<=18)return 'Week '+(row-12)+' · Comments';
   if(row>=20&&row<=25)return 'Week '+(row-19)+' · Training comments';
   if(row>=5&&row<=11){
    const context=row===11?'Totals':'Week '+(row-4)+(text(model.cells['B'+row]?.value)?' ('+text(model.cells['B'+row].value)+')':'');
    const fields=[heading(model,column,3),heading(model,column,4)].filter(Boolean);
    return [context,...new Set(fields)].join(' · ');
   }
   for(let section=row-1;section>=1;section--){
    const title=text(model.cells['A'+section]?.value);
    if(/^\d+\.\d+\s/.test(title))return [title,heading(model,column,section+1)].filter(Boolean).join(' · ');
   }
   return row>=54?'WWH report · Additional comments':'WWH report · '+(heading(model,column,3)||'Report notes');
  }
  return 'Report field · '+address;
 };
});
