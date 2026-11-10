const {valid}=require('../public/has-pbb-time');
const normalize=value=>String(value??'').replace(/\s/g,'').toUpperCase();
// Match the saved DA flight within its date block, including inserted rows.
function flightTimeCell(model,values,record){
 const block=model.days.find(day=>day.day===Number(record.date.slice(8,10)));
 if(!block)throw Error('The flight date is outside the DA month.');
 const rows=[];for(let row=block.start;row<=block.end;row++)if(normalize(values['C'+row]??model.cells['C'+row]?.value)===normalize(record.flightNo))rows.push(row);
 if(rows.length!==1)throw Error(rows.length?'Multiple matching DA flight rows. Review the flight numbers.':'No matching flight row in DA. Add the flight to its date first.');
 return (record.type==='departure'?'H':'F')+rows[0];
}
function createFlightTimeWriter({database,read,key,template,live}){
 return async (record,isCurrent=()=>true)=>{
  if(!valid(record.blockTime)||!record.signatures?.driver)throw Error('A signed driver time is required.');
  const scope={station:record.station,account:record.account},month=record.date.slice(0,7);
  // Template loading is asynchronous; retry if rows are inserted in the meantime.
  for(let attempt=0;attempt<3;attempt++){
   const snapshot=read(scope,'da',month),model=await template('da',month,scope,snapshot.extraRows);
   const result=database().transaction(()=>{
    if(!isCurrent())throw Error('Checklist changed before time synchronization.');
    const latest=read(scope,'da',month);if((latest.layoutRevision||0)!==(snapshot.layoutRevision||0))return null;
    const cell=flightTimeCell(model,latest.values,record),source=record.id+':'+(record.resetToken||'')+':'+record.signatures.driver.at;
    if(latest.pbbTimeSources?.[source])return {cell};
    const at=new Date().toISOString(),name=record.signatures.driver.name;
    const data={...latest,revision:latest.revision+1,values:{...latest.values,[cell]:record.blockTime},updatedAt:at,updatedBy:name,pbbTimeSources:{...latest.pbbTimeSources,[source]:{cell,time:record.blockTime}},history:[...(latest.history||[]),{at,name,action:'Jet Bridge '+(record.type==='departure'?'Push Back Time → ATD':'Block Time → ATA'),cells:[cell]}].slice(-30)};
    database().prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(scope),'da',month,JSON.stringify(data));return {cell};
   })();
   if(result){live.publish(scope,'da',month);return result;}
  }
  throw Error('DA rows changed. Time synchronization will retry.');
 };
}
// Read only: a DA fallback never changes a signed operator answer or writes back to DA.
function createPdfTimeReader({read,template}){
 const templates=new Map();
 return async record=>{
  if(valid(record.blockTime))return null;
  const scope={station:record.station,account:record.account},month=record.date.slice(0,7);
  const saved=read(scope,'da',month);if(!saved.updatedAt)return null;
  const templateKey=JSON.stringify([scope,month,saved.layoutRevision||0,saved.extraRows||{}]);
  if(!templates.has(templateKey)){if(templates.size>=12)templates.delete(templates.keys().next().value);templates.set(templateKey,template('da',month,scope,saved.extraRows));}
  let model;try{model=await templates.get(templateKey);}catch(error){templates.delete(templateKey);throw error;}
  let cell;try{cell=flightTimeCell(model,saved.values,record);}catch{return null;}
  const value=saved.values[cell]??model.cells[cell]?.value;
  if(value==null||value==='')return null;
  const math=require('../public/has-report-math'),normalized=math.setInput({type:'time'},value).value;
  if(typeof normalized!=='number'||!Number.isFinite(normalized)||normalized<0||normalized>=1)return null;
  const time=math.format(normalized,{type:'time'});if(!valid(time))return null;
  return {time,source:'DA',field:record.type==='departure'?'ATD':'ATA',cell,month,station:scope.station,account:scope.account,revision:saved.revision};
 };
}
module.exports={flightTimeCell,createFlightTimeWriter,createPdfTimeReader};
