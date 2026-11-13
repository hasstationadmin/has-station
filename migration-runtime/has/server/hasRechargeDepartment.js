const {Readable}=require('node:stream');
const {createAttachments,submissionAccount}=require('./muReportAttachments');
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const isDepartment=scope=>scope?.station==='LAX'&&['CBS','OPS'].includes(scope.account);
function targets(scope,accounts){return isDepartment(scope)?[...new Set(accounts.filter(a=>a.station==='LAX'&&!['CBS','OPS','HQ'].includes(a.account)).map(a=>a.account))].sort():[];}
function context(c,target,accounts){
 if(!target)return c;
 if(!isDepartment(c.scope)||!targets(c.scope,accounts).includes(target))fail('Choose a configured LAX account for this department.',403);
 return {...c,scope:{...c.scope,rechargeAccount:target}};
}
function status(saved,scope,month,db){
 let last=saved.departmentSubmission;
 if(!last&&db&&month&&isDepartment(scope)&&scope.rechargeAccount){const store=createAttachments({db,account:submissionAccount({station:'LAX',account:scope.rechargeAccount})}),file=store.list(month).files.find(file=>file.slot===(scope.account==='CBS'?6:7));if(file)last={revision:saved.updatedAt&&saved.updatedAt>file.uploadedAt?null:saved.revision,at:file.uploadedAt,target:scope.rechargeAccount,id:file.id};}
 if(!last||last.target!==scope.rechargeAccount)return null;return {...last,status:last.revision===saved.revision?'sent':'changed'};
}
function register(app,{auth,recheck,read,key,database,handler,workbook,sharedScheduledTimes,rolesFor}){
 app.post('/has-report-api/rechargeable/:month/submit',handler(async(req,res)=>{
  const c=auth(req);if(!isDepartment(c.scope)||!c.scope.rechargeAccount)fail('Select the account receiving this report.');
  const month=req.params.month,saved=read(c.scope,'rechargeable',month);
  if(!saved.revision)fail('Save this account’s Recharge before submitting.');
  if(saved.revision!==req.body.revision)fail('The report changed. Reload before submitting.',409);
  const book=await workbook(month,c.scope,saved.entries||[],saved.dayFlights||{},saved.roleLabels||rolesFor(c.scope),sharedScheduledTimes(saved),saved.dayScheduledTimes||{},saved.summaryFormats||{});
  const content=await require('./hasReportLayout').exportWorkbook(book,book.worksheets[0].name);
  const validate=()=>{recheck(req,c);if(read(c.scope,'rechargeable',month).revision!==saved.revision)fail('The report changed. Reload before submitting.',409);};validate();
  const target={station:'LAX',account:c.scope.rechargeAccount},store=createAttachments({db:database(),account:submissionAccount(target)});
  const name=`LAX_${target.account}_${c.scope.account}_Recharge_${month}.xlsx`;
  const actor=String(req.reportUser.email||req.reportUser.uid),slot=c.scope.account==='CBS'?6:7;
  const uploaded=await store.upload(month,slot,name,Readable.from([content]),{length:content.length,actor,managed:true,validate});
  const attachment=uploaded.files.find(file=>file.slot===slot),last={revision:saved.revision,at:attachment.uploadedAt,by:c.employee.nickname||c.employee.name||actor,target:target.account,id:attachment.id};
  const current=database().transaction(()=>{const current=read(c.scope,'rechargeable',month);const data={...current,departmentSubmission:last};database().prepare('UPDATE has_reports SET data=? WHERE scope=? AND kind=? AND month=?').run(JSON.stringify(data),key(c.scope),'rechargeable',month);return data;})();
  res.json({ok:true,message:`Submitted ${c.scope.account} Recharge to LAX / ${target.account} · Others.`,target,name,departmentSubmission:status(current,c.scope)});
 }));
}
module.exports={isDepartment,targets,context,status,register};
