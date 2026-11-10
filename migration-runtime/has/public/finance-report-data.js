(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.financeReportData=api;})(typeof globalThis==='object'?globalThis:this,()=>{
 const has=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
 const value=(m,a)=>has(m?.calculated,a)?m.calculated[a]:m?.cells?.[a]?.value??'';
 const numeric=v=>v===''||v==null?0:typeof v==='number'&&Number.isFinite(v)?v:typeof v==='string'&&v.trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
 const plus=values=>{const n=values.map(numeric);return n.includes(null)?null:n.reduce((a,b)=>a+b,0);};
 const periodRows=m=>Array.from({length:6},(_,i)=>i+5).map(row=>{const label=String(value(m,'B'+row)),match=label.match(/^(\d+)(?:\s*[-–]\s*(\d+))?/);return match?{row,label,start:+match[1],end:+(match[2]||match[1])}:null;}).filter(Boolean);
 const fields={daily:'C',contract:'D',actual:'E',reg:'F',ot:'G',dt:'H',training:'I',rebill:'J',rebReg:'K',rebOt:'L',rebDt:'M',rebTraining:'N',balance:'O',delays:'T',delayHours:'U',rebDelays:'V',cancel:'W',rebCancel:'X',planned:'Y',flights:'Z',pax:'AA'};
 function hours(m,cutoff){const rows=periodRows(m).filter(p=>p.end<=cutoff).map(p=>({...p,week:value(m,'A'+p.row),...Object.fromEntries(Object.entries(fields).map(([key,col])=>[key,value(m,col+p.row)]))}));return {rows,total:{label:'Total',...Object.fromEntries(Object.keys(fields).map(key=>[key,plus(rows.map(r=>r[key]))]))}};}
 function time(m,address){const v=value(m,address);if(m?.cells?.[address]?.type==='time'&&typeof v==='number'&&v>=0&&v<=1){const mins=Math.round(v*1440)%1440;return String(Math.floor(mins/60)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0');}return v;}
 function daily(m,cutoff){const rows=[],pax=[],flights=[],delays=[],counts=[];for(const day of m.days||[]){if(day.day>cutoff)continue;for(let row=day.start;row<=day.end;row++){
  pax.push(value(m,'K'+row));flights.push(value(m,'L'+row));delays.push(value(m,'M'+row));counts.push(value(m,'N'+row));
  const flight=value(m,'C'+row);if(flight===''||flight==null)continue;
  rows.push({day:day.day,weekday:value(m,'B'+day.start),flight,aircraft:value(m,'D'+row),sta:time(m,'E'+row),ata:time(m,'F'+row),std:time(m,'G'+row),atd:time(m,'H'+row),airborne:time(m,'I'+row),reason:value(m,'J'+row),pax:value(m,'K'+row)});
 }}const total={pax:plus(pax),flights:plus(flights),delays:plus(delays),flightCount:plus(counts)};total.otp=total.flights>0&&total.delays!==null?(1-total.delays/total.flights)*100:null;return {rows,total};}
 return {value,numeric,plus,periodRows,hours,daily};
});
