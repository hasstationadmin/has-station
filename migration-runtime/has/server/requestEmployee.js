// Older requests lack account snapshots; use their employee's current account as fallback.
module.exports=(record,store)=>{
 const employees=require('./employeeSnapshot').sameRunFor(store);
 const current=employees.get().employees.find(e=>e.id===record.employee.id);
 return {...record.employee,...require('./requestPerson')(record.employee,employees),station:record.employee.station??current?.station,account:record.employee.account??current?.account};
};
