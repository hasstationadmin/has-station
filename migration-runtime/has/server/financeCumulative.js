const {calculate}=require('../public/has-report-math');
function cumulative(model,throughDay){
 if(!Number.isInteger(throughDay)||throughDay<1||throughDay>31||!['da','wwh'].includes(model.kind))return model;
 const hidden=new Set(),rows=Array.from({length:model.rows},(_,i)=>i+1);
 if(model.kind==='wwh')for(let week=0;week<6;week++){
  const start=Number(String(model.cells['B'+(week+5)]?.value||'').match(/^\d+/)?.[0]);
  if(!start||start>throughDay)for(const row of [week+5,week+13,week+20])hidden.add(row);
 }else{
  for(const day of model.days||[])if(day.day>throughDay)for(let r=day.start;r<=day.end;r++)hidden.add(r);
  model.days=(model.days||[]).filter(day=>day.day<=throughDay);
 }
 for(const [address,cell] of Object.entries(model.cells))if(hidden.has(Number(address.match(/\d+$/)?.[0]))){cell.value='';delete cell.formula;delete cell.sourceFormula;}
 model.financeThroughDay=throughDay;model.financeRows=rows.filter(row=>!hidden.has(row));model.calculated=calculate(model.cells);return model;
}
function inputWithinPeriod(data,kind,throughDay,daDays=[]){
 if(!throughDay||!['da','wwh'].includes(kind))return data;
 const hidden=new Set();if(kind==='da')for(const day of daDays)if(day.day>throughDay)for(let r=day.start;r<=day.end;r++)hidden.add(r);
 if(kind==='wwh'){
  // Calendar periods are supplied with the snapshot, including shorter first weeks.
  for(const period of data._periods||[])if(period.from>throughDay)for(const row of [period.week+4,period.week+12,period.week+19])hidden.add(row);
 }
 const copy={...data};for(const key of ['values','formats'])if(data[key])copy[key]=Object.fromEntries(Object.entries(data[key]).filter(([address])=>!hidden.has(Number(address.match(/\d+$/)?.[0]))));delete copy._periods;return copy;
}
module.exports={cumulative,inputWithinPeriod};
