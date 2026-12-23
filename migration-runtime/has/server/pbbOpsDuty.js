// PBB parts that LAX/OPS does for the airline accounts, e.g. the Driver of every BR flight.
// They count under LAX/OPS and leave the airline account, which keeps only the parts it does itself.
const OPS={station:'LAX',account:'OPS'},ROLES=['driver','spotter'],TYPES=['arrival','departure'];
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
function create({db}){
 // Every save adds a row, so earlier settings can be traced. The last row is the current one.
 db.exec('CREATE TABLE IF NOT EXISTS has_pbb_ops_duty(revision INTEGER PRIMARY KEY,rules TEXT NOT NULL,by TEXT NOT NULL,at TEXT NOT NULL)');
 const last=db.prepare('SELECT revision,rules FROM has_pbb_ops_duty ORDER BY revision DESC LIMIT 1');
 let memo={revision:0,rules:[]};
 // rules: {account,type,role,flights}; flights null = every flight of that direction, also ones added later.
 const current=()=>{const row=last.get();if(row&&row.revision!==memo.revision)memo={revision:row.revision,rules:JSON.parse(row.rules)};return memo;};
 const moveOf=r=>r.movement||r.type||'arrival';
 // Roles that LAX/OPS does on one flight. Tow Off and Tow In always stay with the airline account.
 const roles=f=>f.station!==OPS.station||!TYPES.includes(moveOf(f))?[]:ROLES.filter(role=>current().rules.some(rule=>rule.account===f.account&&rule.type===moveOf(f)&&rule.role===role&&(!rule.flights||rule.flights.includes(f.flightNo))));
 const raws=new WeakMap();
 // A checklist as one side sees it: only its own roles, completed as soon as those are signed.
 function view(r,own,account,other){
  const pick=value=>Object.fromEntries(Object.entries(value||{}).filter(([role])=>own.includes(role))),signatures=pick(r.signatures);
  const signed=own.every(role=>signatures[role]&&signatures[role].source!=='configured-ops-arrival');
  const completedAt=own.length===2?r.completedAt:signed?own.map(role=>signatures[role].at).filter(Boolean).sort().at(-1)||r.completedAt||r.createdAt:r.completedAt||null;
  const out={...r,account,airline:r.account,signatures,owners:pick(r.owners),ready:pick(r.ready),completedAt,otherRoles:Object.fromEntries(ROLES.filter(role=>!own.includes(role)).map(role=>[role,other]))};
  raws.set(out,r);return out;
 }
 // One checklist becomes the airline's part and/or the LAX/OPS part.
 function split(r){
  const ops=roles(r);if(!ops.length)return [r];
  const own=ROLES.filter(role=>!ops.includes(role));
  return [...(own.length?[view(r,own,r.account,'LAX/OPS')]:[]),view(r,ops,OPS.account,r.station+'/'+r.account)];
 }
 // The same for configured flight pairs. An OPS pair keeps its airline in "airline".
 function pairs(list){
  const none={flightNo:'',days:[]};
  return list.flatMap(pair=>{
   const legs=[['inbound','arrival'],['outbound','departure']].map(([name,type])=>[name,pair[name]?.flightNo?roles({...pair,type,movement:type,flightNo:pair[name].flightNo}).length:0]);
   if(!legs.some(([,n])=>n))return [pair];
   const side=keep=>Object.fromEntries(legs.map(([name,n])=>[name,pair[name]?.flightNo&&keep(n)?pair[name]:none]));
   return [{...pair,...side(n=>n<2)},{...pair,account:OPS.account,airline:pair.account,...side(n=>n>0)}].filter(p=>p.inbound.flightNo||p.outbound.flightNo);
  });
 }
 function save({revision,rules},{known,by,at}){
  if(revision!==current().revision)fail('OPS duties changed. Reopen the dialog and try again.',409);
  if(!Array.isArray(rules)||rules.length>400)fail('Check the OPS duties.');
  const seen=new Set(),clean=rules.map(rule=>{
   const account=String(rule?.account||'').trim().toUpperCase(),{type,role,flights}=rule||{},key=[account,type,role].join('/');
   if(!known.has(account)||!TYPES.includes(type)||!ROLES.includes(role)||seen.has(key))fail('Choose valid accounts, directions and roles.');
   if(flights!==null&&(!Array.isArray(flights)||!flights.length||flights.length>100||flights.some(no=>typeof no!=='string'||!/^[A-Z0-9]{2,3}\d{1,4}$/.test(no))))fail('Choose the flights LAX/OPS does.');
   seen.add(key);return {account,type,role,flights:flights&&[...new Set(flights)].sort()};
  });
  db.prepare('INSERT INTO has_pbb_ops_duty VALUES(?,?,?,?)').run(revision+1,JSON.stringify(clean),by,at);
  return current();
 }
 return {OPS,current,any:()=>current().rules.length>0,roles,split,pairs,save,raw:r=>raws.get(r)||r,isOps:scope=>scope?.station===OPS.station&&scope?.account===OPS.account};
}
module.exports={create};
