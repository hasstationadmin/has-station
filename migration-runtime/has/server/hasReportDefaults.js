const groups=require('../public/employee-account-groups'),positions=require('../public/employee-positions');
function issuedBy(employees,scope){
 const managers=employees.filter(row=>!row.mergedInto&&positions.normalize(row.position)==='Business Manager'&&String(row.name||'').trim());
 const primary=managers.filter(row=>groups.same(row,scope));
 const matches=primary.length?primary:managers.filter(row=>groups.belongs(row,scope));
 const names=[...new Set(matches.map(row=>String(row.name).trim()))];
 return names.length===1?names[0].slice(0,50):'';
}
// Terrific Ten recipients: active employees of the report's account, with the email to send to.
function recipients(employees,scope){
 const email=row=>[row.companyEmail,row.loginId,row.email].map(v=>String(v||'').trim()).find(v=>/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v))||'';
 const seen=new Set();
 return employees.filter(row=>!row.mergedInto&&!row.accountDisabled&&!row.accountStatusPending&&String(row.name||'').trim()&&groups.belongs(row,scope))
  .map(row=>({name:String(row.name).trim().slice(0,50),email:email(row)}))
  .filter(row=>{const k=row.name.toLowerCase();if(seen.has(k))return false;seen.add(k);return true;})
  .sort((a,b)=>a.name.localeCompare(b.name));
}
module.exports={issuedBy,recipients};
