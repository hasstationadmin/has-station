const owners=require('./serverOwners');
const groups=require('../public/employee-account-groups');
function catalogFrom(employees){
 const scopes=employees.get().accounts||[];
 const stations=new Map();
 for(const raw of scopes){const scope=groups.scope(raw);if(groups.isHeadquarter({...scope,position:''}))continue;if(!stations.has(scope.station))stations.set(scope.station,[]);stations.get(scope.station).push({code:scope.account,...(scope.account==='MU'?{logo:'/assets/charge-form/china-eastern-logo.png'}:{})});}
 return [...stations].sort(([a],[b])=>a.localeCompare(b)).map(([code,accounts])=>({code,accounts:[...new Map(accounts.map(a=>[a.code,a])).values()].sort((a,b)=>a.code.localeCompare(b.code))}));
}
function registerFinanceDemo(app,{employees,authenticate}){
 app.use('/finance-demo-api',async(req,res,next)=>{res.set('Cache-Control','private, no-store');try{req.financeUser=req.loginUser||await authenticate(req);next();}catch{res.status(401).json({error:'Please sign in to continue.'});}});
 app.get('/finance-demo-api/access',(req,res)=>res.json({canAccess:owners.isOwner(req.financeUser),mode:'demo',phase:1}));
 app.get('/finance-demo-api/catalog',(req,res)=>{
  if(!owners.isOwner(req.financeUser))return res.status(403).json({error:'Finance is currently available only to the site administrator.'});
  const stations=catalogFrom(employees);res.json({mode:'demo',source:'Configured station and account directory. All report content is demonstration data.',stations,schemas:{defaultRoles:['Agent','Supervisor','Duty Manager'],ekRoles:require('./hasRechargeEk').roles,sqRoles:require('./hasRechargeSq').roles}});
 });
 app.all('/finance-demo-api/*path',(req,res)=>res.status(405).json({error:'Phase 1 is a read-only demo. Real report and review operations are not connected.'}));
}
module.exports={catalogFrom,registerFinanceDemo};
