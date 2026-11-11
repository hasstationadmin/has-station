(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.FinanceReportDefaults=factory();})(globalThis,()=>{
 const today=now=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(now||new Date());
 function periods(month){const [year,m]=month.split('-').map(Number),end=new Date(Date.UTC(year,m,0)).getUTCDate(),rows=[];for(let from=1;from<=end;){const weekday=new Date(Date.UTC(year,m-1,from)).getUTCDay(),to=Math.min(end,from+(4-weekday+7)%7);rows.push({week:rows.length+1,from,to});from=to+1}return rows}
 function weekForMonth(month,now){const date=today(now),ended=periods(month).filter(p=>month+'-'+String(p.to).padStart(2,'0')<date);return (ended.at(-1)||periods(month)[0]).week}
 function selection(now){const date=today(now);let month=date.slice(0,7);if(!periods(month).some(p=>month+'-'+String(p.to).padStart(2,'0')<date)){const d=new Date(month+'-15T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-1);month=d.toISOString().slice(0,7)}if(month<'2026-01')month='2026-01';return {month,week:weekForMonth(month,now)}}
 return {today,periods,weekForMonth,selection};
});
