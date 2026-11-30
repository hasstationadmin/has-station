// Permission checks loop over every employee and each step used to re-read and re-parse the
// whole employee store (about 1 ms per read, thousands of reads per request), blocking every
// other request. This wrapper reuses one read for the rest of the current synchronous run only:
// the cache is dropped on the next event-loop turn and whenever the database changes (writes on
// this connection via total_changes(), commits from other connections via data_version).
function sameRunEmployees(employees){
 const db=employees?.db;
 if(!db||typeof db.prepare!=='function'||typeof db.pragma!=='function')return employees;
 const changes=db.prepare('SELECT total_changes()').pluck();
 const version=()=>db.pragma('data_version',{simple:true})+':'+changes.get();
 let cache=null;
 const memo=(key,load)=>(...args)=>{
  if(args.length)return load(...args);
  const current=version();
  if(!cache){cache={version:current};setImmediate(()=>{cache=null;});}
  else if(cache.version!==current)cache={version:current};
  if(!Object.hasOwn(cache,key))cache[key]=load();
  // Callers may reassign top-level fields (data.employees=...); give each a fresh top level.
  return {...cache[key]};
 };
 const view={...employees,get:memo('get',(...a)=>employees.get(...a))};
 if(typeof employees.getAll==='function')view.getAll=memo('getAll',(...a)=>employees.getAll(...a));
 Object.defineProperty(view,'sameRunVersion',{value:version});
 return view;
}

// Reuse a per-user lookup for the rest of the current synchronous run. Include the store's
// sameRunVersion() in the key so a write in between forces a fresh lookup.
function sameRunLookup(lookup,key){
 let cache=null;
 return value=>{
  if(!cache){cache=new Map();setImmediate(()=>{cache=null;});}
  const id=key(value);
  if(!cache.has(id))cache.set(id,lookup(value));
  return cache.get(id);
 };
}

// Shared wrapper per store, for helpers that receive the store on every call.
const shared=new WeakMap();
function sameRunFor(employees){
 if(!employees||typeof employees!=='object')return employees;
 if(!shared.has(employees))shared.set(employees,sameRunEmployees(employees));
 return shared.get(employees);
}

module.exports={sameRunEmployees,sameRunLookup,sameRunFor};
