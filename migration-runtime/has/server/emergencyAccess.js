const groups=require('../public/employee-account-groups'),positions=require('../public/employee-positions');
const editors=new Set(['Duty Manager','Business Manager','Airport Operations Manager','Airport Manager','Interim General Manager','General Manager','Regional Manager']);
// Workspace context validates that the selected account belongs to the caller.
const canView=employee=>Boolean(employee&&!employee.accountDisabled&&employee.station&&employee.account&&!groups.isHeadquarter(employee));
const canEdit=employee=>Boolean(canView(employee)&&(employee.reportAdmin||employee.isServerOwner||editors.has(positions.normalize(employee.position))));
module.exports={canView,canEdit};
