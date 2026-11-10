const groups=require('../public/employee-account-groups');
const positions=require('../public/employee-positions');
let policies={},directory=()=>[];
const unique=rows=>[...new Map((rows||[]).map(row=>{const scope=groups.scope(row);return [groups.key(scope),scope];})).values()];
function configure(next={},accounts=directory){policies=next;directory=accounts;}
function rule(employee){return policies[positions.normalize(employee?.position)]||{mode:'assigned',accounts:[]};}
function accounts(employee,known=directory(),{admin=false,assigned}={}){
 if(!employee)return [];
 const owned=unique(assigned||groups.memberships(employee)),catalog=unique(known),access=rule(employee);
 const permitted=admin?unique([...catalog,...owned]):access.mode==='all'?catalog:access.mode==='selected'?unique(access.accounts).filter(scope=>catalog.some(item=>groups.same(item,scope))):owned;
 const main=groups.scope(employee);
 return permitted.sort((a,b)=>Number(groups.same(b,main))-Number(groups.same(a,main))||a.station.localeCompare(b.station)||a.account.localeCompare(b.account));
}
function allows(employee,scope,known=directory(),options){return accounts(employee,known,options).some(item=>groups.same(item,scope));}
module.exports={configure,rule,accounts,allows};
