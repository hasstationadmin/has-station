/* Position titles only; never import names from the organizational chart.
 * Source: Organizational Chart 2026.xlsx, 2026 station sheets and HQ 2026.
 * CSA is the existing Agent position. Legacy Manager is treated as Business Manager.
 */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.employeePositions=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 const groups=[
  {label:'Station operations',positions:['Regional Manager','General Manager','Interim General Manager','Airport Manager','Airport Operations Manager','Business Manager','Duty Manager','Senior Supervisor','Supervisor','Lead','Agent']},
  {label:'Headquarters',positions:['President','CFO','Senior Vice President Commercial','Vice President of Operations','Senior Vice President Human Resources','Director of Cash Management & Internal Control','Director of Sales & Marketing','Director Training & Compliance','Senior Manager Airport Services','Quality Assurance Manager & Project Coordinator','HQ Safety & Security Manager','HR Director','HR Manager','HRIS Administrator','Benefits Administrator','Admin Assistant','Badge Coordinator','Workers Comp Advocate','Accounts Receivable','Accounts Payable','Payroll','Accounting','HQ Out Station Recruiter','HQ Recruiter','JFK Recruiter','HQ Senior Instructor','HQ Corporate Instructor','DFW Corporate Instructor','TX Corporate Instructor','SFO Corporate Instructor','Technical Instructor','Safety Advocate']}
 ];
 const selectablePositions=groups.flatMap(group=>group.positions);
 const positions=[...selectablePositions,'Manager'];
 const normalize=value=>value==='CSA'?'Agent':value==='Manager'?'Business Manager':value;
 const permissionRole=value=>normalize(value)==='Senior Supervisor'?'Business Manager':normalize(value);
 const choices=current=>selectablePositions;
 const readSignPublishers=['Regional Manager','General Manager','Interim General Manager','Airport Manager','Airport Operations Manager','Business Manager','Duty Manager','Senior Supervisor','Supervisor','President','CFO','Senior Vice President Commercial','Vice President of Operations','Senior Vice President Human Resources','Director of Cash Management & Internal Control','Director of Sales & Marketing','Director Training & Compliance','Senior Manager Airport Services','Quality Assurance Manager & Project Coordinator','HQ Safety & Security Manager','HR Director','HR Manager','Safety Advocate'];
 const canPublishReadSign=position=>readSignPublishers.includes(normalize(position));
 const valid=value=>positions.includes(normalize(value));
 const same=(left,right)=>normalize(left)===normalize(right);
 const finalApprover=valid;
 const maxWorkflowStages=20;
 // Lead and every higher station title may edit their own PBB ID and valid-through date (LAKE, 2026-12-17).
 const stationLadder=groups[0].positions;
 const canEditOwnPbb=position=>{const index=stationLadder.indexOf(normalize(position));return index>=0&&index<=stationLadder.indexOf('Lead');};
 return {canEditOwnPbb,groups,positions,selectablePositions,choices,readSignPublishers,canPublishReadSign,normalize,permissionRole,valid,same,finalApprover,maxWorkflowStages};
});
