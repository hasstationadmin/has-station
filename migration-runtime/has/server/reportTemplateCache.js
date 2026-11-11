const {serialize}=require('node:v8');
function dataOnly(model){const {workbook,...view}=model;return structuredClone(view);}
function createReportTemplateCache({load,version=()=>'',maxEntries=8,maxSerializedBytes=4*1024*1024,ttlMs=120000,maxConcurrent=2,maxPending=32,now=Date.now}){
 const entries=new Map(),pending=new Map(),queue=[];let bytes=0,active=0,closed=false;
 const busy=()=>Object.assign(Error('Reports are busy. Please retry shortly.'),{status:503});
 function remove(key){const entry=entries.get(key);if(entry){bytes-=entry.bytes;entries.delete(key);}}
 function prune(){for(const [key,entry] of entries)if(entry.until<=now())remove(key);}
 function remember(key,model){
  if(closed)return;
  const size=serialize(model).byteLength;if(size>maxSerializedBytes)return;
  prune();remove(key);
  while(entries.size&&(entries.size>=maxEntries||bytes+size>maxSerializedBytes))remove(entries.keys().next().value);
  entries.set(key,{model,bytes:size,until:now()+ttlMs});bytes+=size;
 }
 function pump(){
  while(!closed&&active<maxConcurrent&&queue.length){
   const job=queue.shift();active++;
   Promise.resolve().then(()=>load(...job.args)).then(dataOnly).then(model=>{remember(job.key,model);return model;}).then(job.resolve,job.reject).finally(()=>{active--;pump();});
  }
 }
 const timer=setInterval(prune,Math.min(ttlMs,30000));timer.unref?.();
 async function read(kind,month,scope,extraRows={}){
  if(closed)throw busy();
  const key=JSON.stringify([kind,month,scope.station,scope.account,extraRows,version(kind)]),entry=entries.get(key);
  if(entry&&entry.until>now()){
   entries.delete(key);entries.set(key,entry);entry.until=now()+ttlMs;
   return structuredClone(entry.model);
  }
  remove(key);let task=pending.get(key);
  if(!task){
   if(pending.size>=maxPending)throw busy();
   task=new Promise((resolve,reject)=>queue.push({key,args:[kind,month,{...scope},structuredClone(extraRows)],resolve,reject}));
   pending.set(key,task);
   task.then(()=>pending.delete(key),()=>pending.delete(key));pump();
  }
  return structuredClone(await task);
 }
 return {read,prune,stats:()=>({entries:entries.size,serializedBytes:bytes,pending:pending.size,active}),close(){closed=true;clearInterval(timer);entries.clear();bytes=0;for(const job of queue.splice(0))job.reject(busy());}};
}
module.exports={createReportTemplateCache,dataOnly};
