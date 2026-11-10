const groups=require('../public/employee-account-groups'),positions=require('../public/employee-positions');
function issuedBy(employees,scope){
 const managers=employees.filter(row=>!row.mergedInto&&positions.normalize(row.position)==='Business Manager'&&String(row.name||'').trim());
 const primary=managers.filter(row=>groups.same(row,scope));
 const matches=primary.length?primary:managers.filter(row=>groups.belongs(row,scope));
 const names=[...new Set(matches.map(row=>String(row.name).trim()))];
 return names.length===1?names[0].slice(0,50):'';
}
module.exports={issuedBy};
