// Accounts whose DA is kept as one report per airline. The first part keeps the account's
// original storage key, so existing data, finance and other readers continue to see it.
const SPLITS={'LAX|LHG':['LH','LX']};
const normalize=value=>String(value??'').replace(/\s/g,'').toUpperCase();
const parts=scope=>SPLITS[String(scope?.station||'').toUpperCase()+'|'+String(scope?.account||'').toUpperCase()]||null;
// Returns the DA scope for a requested part; unknown or missing parts fall back to the first part.
function scopeFor(scope,part){const list=parts(scope);const base={station:scope.station,account:scope.account};if(!list)return base;const wanted=normalize(part);return {...base,part:list.includes(wanted)?wanted:list[0]};}
const isDefault=scope=>{const list=parts(scope);return !list||!scope.part||scope.part===list[0];};
const storageKey=scope=>JSON.stringify(isDefault(scope)?[scope.station,scope.account]:[scope.station,scope.account,scope.part]);
const flightPart=(scope,flightNo)=>{const list=parts(scope)||[];const value=normalize(flightNo);return list.find(p=>value.startsWith(p)&&/^\d/.test(value.slice(p.length)))||null;};
// DA scope for a flight (e.g. PBB time sync): LX123 → LX part; flights matching no part stay in the first part.
const scopeForFlight=(scope,flightNo)=>scopeFor(scope,flightPart(scope,flightNo));
const belongs=(scope,flightNo)=>{const list=parts(scope);if(!list||!scope.part)return true;const part=flightPart(scope,flightNo);return part?part===scope.part:scope.part===list[0];};
const allScopes=scope=>{const list=parts(scope);return list?list.map(part=>scopeFor(scope,part)):[{station:scope.station,account:scope.account}];};
const label=scope=>scope.part?scope.account+' · '+scope.part:scope.account;
const ROW_COLUMNS='CDEFGHIJKOP'.split('');
// Moves rows of the other airlines out of a combined DA (written before the split) into their own reports.
function createSplitMigration({database,read,key,template}){
 return async(scope,month)=>{
  const list=parts(scope);if(!list)return false;
  const main=scopeFor(scope,list[0]),snapshot=read(main,'da',month);
  if(!snapshot.revision||snapshot.splitParts)return false;
  const model=await template('da',month,main,snapshot.extraRows);
  return database().transaction(()=>{
   const latest=read(main,'da',month);if(latest.revision!==snapshot.revision||latest.splitParts)return false;
   const value=(values,address)=>values[address]??model.cells[address]?.value;
   const rowsOf=part=>{const rows=[];for(const day of model.days)for(let r=day.start;r<=day.end;r++){const flight=value(latest.values,'C'+r);if(normalize(flight)&&flightPart(main,flight)===part)rows.push(r);}return rows;};
   const clear=(data,rows)=>{const values={...data.values},formats={...(data.formats||{})};for(const r of rows)for(const c of ROW_COLUMNS){delete values[c+r];delete formats[c+r];}return {values,formats};};
   const at=new Date().toISOString(),moved=[];
   for(const part of list.slice(1)){
    const target=scopeFor(scope,part),rows=rowsOf(part);if(!rows.length)continue;
    if(read(target,'da',month).revision)continue;
    const keep=new Set(rows),others=[];for(const day of model.days)for(let r=day.start;r<=day.end;r++)if(!keep.has(r))others.push(r);
    const {values,formats}=clear(latest,others),dayCells=new Set(model.days.flatMap(d=>['L'+d.start,'M'+d.start]));
    for(const address of dayCells)delete values[address];
    const data={revision:1,layoutRevision:latest.layoutRevision||0,extraRows:latest.extraRows||{},values,formats,updatedAt:at,updatedBy:'DA split',history:[{at,name:'DA split',action:'Moved '+part+' flights from the combined '+scope.account+' DA',cells:rows.map(r=>'C'+r)}]};
    database().prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(target),'da',month,JSON.stringify(data));moved.push(...rows);
   }
   const {values,formats}=clear(latest,moved);
   const data={...latest,values,formats,splitParts:true,revision:latest.revision+1,updatedAt:at,updatedBy:'DA split',history:[...(latest.history||[]),{at,name:'DA split',action:'Moved '+list.slice(1).join(', ')+' flights to their own DA',cells:moved.map(r=>'C'+r)}].slice(-30)};
   database().prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(main),'da',month,JSON.stringify(data));return true;
  })();
 };
}
module.exports={SPLITS,parts,scopeFor,storageKey,flightPart,scopeForFlight,belongs,allScopes,label,createSplitMigration};
