const groups=require('../public/employee-account-groups'),positions=require('../public/employee-positions');
const normalize=value=>String(value||'').trim().toLowerCase();
const valid=value=>typeof value==='string'&&value.length<=254&&/^[^\s<>@\r\n]+@[^\s<>@\r\n]+\.[^\s<>@\r\n]+$/.test(value);
const active=row=>row&&!row.mergedInto&&!row.accountDisabled&&!row.accountStatusPending;
const list=value=>Array.isArray(value)?value:value?[value]:[];
function unique(values,to=[]){const excluded=new Set(list(to).map(normalize));return [...new Set(list(values).map(normalize).filter(value=>valid(value)&&!excluded.has(value)))];}
function forAccount(people,scopes,to,existing=[]){const accounts=list(scopes).filter(scope=>scope?.station&&scope?.account),addresses=people.filter(row=>active(row)&&positions.normalize(row.position)==='Duty Manager'&&accounts.some(scope=>groups.belongs(row,scope))).map(row=>[row.companyEmail,row.email,row.loginId].map(normalize).find(valid)).filter(Boolean);return unique([...list(existing),...addresses],to);}
function forRecipient(people,scopes,to,existing=[]){const accounts=list(scopes).filter(scope=>scope?.station&&scope?.account),target=normalize(to),matched=accounts.filter(scope=>people.some(row=>active(row)&&positions.permissionRole(row.position)==='Business Manager'&&groups.belongs(row,scope)&&[row.companyEmail,row.email,row.loginId].map(normalize).includes(target)));return matched.length?forAccount(people,matched,to,existing):unique(existing,to);}
const headers=(cc,to)=>{const values=unique(cc,to);return values.length?['Cc: '+values.join(', ')]:[];};
module.exports={forAccount,forRecipient,headers};
