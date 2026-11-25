const normalize=value=>String(value??'').replace(/\s/g,'').toUpperCase();
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
function entries(model,date,pairs=[]){
 const day=model.days.find(d=>d.day===Number(date.slice(8)));if(!day)fail('Choose a valid flight date.');
 const result=[];
 for(let row=day.start;row<=day.end;row++){
  const flight=normalize(model.cells['C'+row]?.value);if(!flight)continue;
  const directions=new Set();
  for(const pair of pairs.filter(p=>p.station==='LAX'&&p.account==='MU')){
   if(normalize(pair.inbound?.flightNo)===flight)directions.add('arrival');
   if(normalize(pair.outbound?.flightNo)===flight)directions.add('departure');
  }
  if(!directions.size){if(flight==='MU583')directions.add('arrival');else if(flight==='MU586')directions.add('departure');else{
   if(['E','F'].some(c=>String(model.cells[c+row]?.value??'').trim()))directions.add('arrival');
   if(['G','H'].some(c=>String(model.cells[c+row]?.value??'').trim()))directions.add('departure');
  }}
  // A DA row without movement metadata remains usable for future flights.
  if(!directions.size){directions.add('arrival');directions.add('departure');}
  for(const direction of directions){const address=(direction==='arrival'?'O':'P')+row;if(model.cells[address]?.editable)result.push({id:row+':'+direction,flight,direction,address,count:model.cells[address].value??''});}
 }
 return result;
}
function register(app,{database,read,key,template,apply,handler,pbbDb,ensureConfigFlights,live}){
 const scope={station:'LAX',account:'MU'};
 async function load(req){
  const date=String(req.method==='POST'?req.body.date:req.query.date);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date.slice(0,7)!==req.params.month||new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date)fail('Choose a valid flight date.');
  await ensureConfigFlights(scope,req.params.month);
  const saved=read(scope,'da',req.params.month),model=await template('da',req.params.month,scope,saved.extraRows),data={saved,model};apply(model,saved.values,true);
  const schedule=pbbDb.prepare('SELECT data FROM has_pbb_schedule WHERE singleton=1').get();
  return {...data,date,entries:entries(data.model,date,schedule?JSON.parse(schedule.data).pairs:[])};
 }
 app.get('/has-report-api/muwch/:month/entries',handler(async(req,res)=>{const data=await load(req);res.json({date:data.date,entries:data.entries,revision:data.saved.revision,layoutRevision:data.saved.layoutRevision||0});}));
 app.post('/has-report-api/muwch/:month/entries',handler(async(req,res)=>{
  const data=await load(req),entry=data.entries.find(e=>e.id===req.body.entry);
  if(!entry||entry.flight!==req.body.flight)fail('The flight row changed. Reload this form.',409);
  if(typeof req.body.count!=='number'||!Number.isSafeInteger(req.body.count)||req.body.count<0)fail('Enter a non-negative whole number.');
  const saved=database().transaction(()=>{
   const latest=read(scope,'da',req.params.month);
   if((latest.layoutRevision||0)!==req.body.layoutRevision)fail('DA rows changed. Reload this form.',409);
   const current=latest.values[entry.address]??data.model.cells[entry.address].value??'';
   if(current!==req.body.baseValue)fail('This wheelchair count changed. Reload this form before saving.',409);
   const at=new Date().toISOString(),name='MU Wheelchair Form';
   const result={...latest,revision:latest.revision+1,values:{...latest.values,[entry.address]:req.body.count},updatedAt:at,updatedBy:name,history:[...(latest.history||[]),{at,name,action:'Updated wheelchair count from public MU form',cells:[entry.address]}].slice(-30)};
   database().prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(scope),'da',req.params.month,JSON.stringify(result));return result;
  })();
  live.publish(scope,'da',req.params.month);
  res.json({revision:saved.revision,count:req.body.count});
 }));
}
module.exports={register,entries};
