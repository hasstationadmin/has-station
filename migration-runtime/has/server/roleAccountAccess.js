const groups=require('../public/employee-account-groups');
const positions=require('../public/employee-positions');
let policies={},directory=()=>[],individual=()=>null,personal=()=>null;
function configurePersonal(resolve){personal=resolve||(()=>null);}
function configureIndividuals(resolve){individual=resolve;}
function stationAccounts(employee,catalog){if(!['Regional Manager','General Manager'].includes(positions.normalize(employee.position)))return null;const saved=individual(employee.id),stations=new Set((saved?saved.stations:[employee.station]).map(groups.normalize));return catalog.filter(scope=>stations.has(scope.station));}
const unique=rows=>[...new Map((rows||[]).map(row=>{const scope=groups.scope(row);return [groups.key(scope),scope];})).values()];
function configure(next={},accounts=directory){policies=next;directory=accounts;}
function rule(employee){return policies[positions.normalize(employee?.position)]||{mode:'assigned',accounts:[]};}
function accounts(employee,known=directory(),{admin=false,assigned}={}){
 if(!employee)return [];
 const owned=unique(assigned||groups.memberships(employee)),catalog=unique(known),access=rule(employee);
 const saved=personal(employee.id);
 const personalAccounts=saved?unique(saved.accounts).filter(scope=>catalog.some(known=>groups.same(known,scope))):stationAccounts(employee,catalog);
 const permitted=admin?unique([...catalog,...owned]):personalAccounts!==null?personalAccounts:access.mode==='all'?catalog:access.mode==='selected'?unique(access.accounts).filter(scope=>catalog.some(item=>groups.same(item,scope))):owned;
 const main=groups.scope(employee);
 return permitted.sort((a,b)=>Number(groups.same(b,main))-Number(groups.same(a,main))||a.station.localeCompare(b.station)||a.account.localeCompare(b.account));
}
function allows(employee,scope,known=directory(),options){return accounts(employee,known,options).some(item=>groups.same(item,scope));}
module.exports={configurePersonal,configureIndividuals,configure,rule,accounts,allows};
