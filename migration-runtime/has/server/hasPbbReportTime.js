const {valid}=require('../public/has-pbb-time');
const normalize=value=>String(value??'').replace(/\s/g,'').toUpperCase();
// Match the saved DA flight within its date block, including inserted rows.
function flightTimeCell(model,values,record,fromDaSchedule=false){
 const block=model.days.find(day=>day.day===Number(record.date.slice(8,10)));
 if(!block)throw Error('The flight date is outside the DA month.');
 let rows=[];for(let row=block.start;row<=block.end;row++)if(normalize(values['C'+row]??model.cells['C'+row]?.value)===normalize(record.flightNo))rows.push(row);
 // Shared flight numbers require a direction match when Config creates two DA rows.
 if(rows.length>1){const value=address=>values[address]??model.cells[address]?.value,leg=record.type==='departure'?'G':'E',other=record.type==='departure'?'E':'G';const candidates=rows.filter(row=>normalize(value(leg+row))!==''&&normalize(value(other+row))==='');if(candidates.length===1)rows=candidates;}
 if(rows.length!==1)throw Error(rows.length?'Multiple matching DA flight rows. Review the flight numbers.':'No matching flight row in DA. Add the flight to its date first.');
 const row=rows[0];
 if(!fromDaSchedule)return (record.type==='departure'?'H':'F')+row;
 const value=address=>values[address]??model.cells[address]?.value;
 const arrival=normalize(value('E'+row))!=='';
 const departure=normalize(value('G'+row))!=='';
 if(arrival===departure)throw Error('Set either STA or STD on the matching DA flight row.');
 const cell=(departure?'H':'F')+row;
 if(!model.cells[cell]?.editable)throw Error('The matching DA time cell is not editable.');
 return cell;
}
function createFlightTimeWriter({database,read,key,template,live,ensureFlights=async()=>{}}){
 return async (record,isCurrent=()=>true)=>{
  if(!valid(record.blockTime)||!record.signatures?.driver)throw Error('A signed driver time is required.');
  const scope=require('./hasDaSplit').scopeForFlight({station:record.station,account:record.account},record.flightNo),month=record.date.slice(0,7);
  if(!isCurrent())throw Error('Checklist changed before time synchronization.');
  await ensureFlights(scope,month);
  // Template loading is asynchronous; retry if rows are inserted in the meantime.
  for(let attempt=0;attempt<3;attempt++){
   const snapshot=read(scope,'da',month),model=await template('da',month,scope,snapshot.extraRows);
   const result=database().transaction(()=>{
    if(!isCurrent())throw Error('Checklist changed before time synchronization.');
    const latest=read(scope,'da',month);if((latest.layoutRevision||0)!==(snapshot.layoutRevision||0))return null;
    const source=record.id+':'+(record.resetToken||'')+':'+record.signatures.driver.at;
    const previous=latest.pbbTimeSources?.[source];
    if(previous)return {cell:previous.cell};
    const cell=flightTimeCell(model,latest.values,record);
    const field=cell.startsWith('H')?'ATD':'ATA';
    const movement=JSON.stringify([record.date,normalize(record.flightNo),field]);
    const signedAt=record.signatures.driver.at;
    const signedTime=Date.parse(signedAt);
    if(!Number.isFinite(signedTime))throw Error('A valid driver signature timestamp is required.');
    if(signedTime<Date.parse(latest.pbbLatestSignatures?.[movement]))return {cell,superseded:true};
    const at=new Date().toISOString(),name=record.signatures.driver.name;
    const data={...latest,revision:latest.revision+1,values:{...latest.values,[cell]:record.blockTime},updatedAt:at,updatedBy:name,pbbTimeSources:{...latest.pbbTimeSources,[source]:{cell,time:record.blockTime}},pbbLatestSignatures:{...latest.pbbLatestSignatures,[movement]:signedAt},history:[...(latest.history||[]),{at,name,action:'Jet Bridge time synced to '+(cell.startsWith('H')?'ATD':'ATA'),cells:[cell]}].slice(-30)};
    database().prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(scope),'da',month,JSON.stringify(data));return {cell};
   })();
   if(result){if(!result.superseded)live.publish(scope,'da',month);return result;}
  }
  throw Error('DA rows changed. Time synchronization will retry.');
 };
}
// DA is the report time source; retain the signed operator answer for history.
function createPdfTimeReader({read,template}){
 return async record=>{
  const scope=require('./hasDaSplit').scopeForFlight({station:record.station,account:record.account},record.flightNo),month=record.date.slice(0,7);
  const saved=read(scope,'da',month);if(!saved.updatedAt)return null;
  const model=await template('da',month,scope,saved.extraRows);
  let cell;try{cell=flightTimeCell(model,saved.values,record);}catch{return null;}
  const value=saved.values[cell]??model.cells[cell]?.value;
  if(value==null||value==='')return null;
  const math=require('../public/has-report-math'),normalized=math.setInput({type:'time'},value).value;
  if(typeof normalized!=='number'||!Number.isFinite(normalized)||normalized<0||normalized>=1)return null;
  const time=math.format(normalized,{type:'time'});if(!valid(time))return null;
  return {time,source:'DA',field:record.type==='departure'?'ATD':'ATA',cell,month,station:scope.station,account:scope.account,...(scope.part?{part:scope.part}:{}),revision:saved.revision};
 };
}
module.exports={flightTimeCell,createFlightTimeWriter,createPdfTimeReader};
