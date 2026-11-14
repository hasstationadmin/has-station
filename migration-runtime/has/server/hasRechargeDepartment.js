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
function totalColumns(saved,scope,totals){const columns=Array(12).fill(0);for(const day of Object.values(totals(saved.entries||[],scope)))day.forEach((hours,i)=>columns[i]+=Number(hours)||0);return columns;}
function register(app,{auth,recheck,read,key,database,handler,workbook,sharedScheduledTimes,rolesFor,accounts=()=>[],totals}){
 app.get('/has-report-api/rechargeable/:month/accounts',handler(async(req,res)=>{
  const c=auth(req);if(!isDepartment(c.scope))fail('This dashboard is for LAX / CBS and LAX / OPS.',403);
  const month=req.params.month,rows=[];
  for(const account of targets(c.scope,accounts())){const scope={...c.scope,rechargeAccount:account},saved=read(scope,'rechargeable',month),columns=totalColumns(saved,scope,totals);if(!columns.some(value=>Math.abs(value)>=0.005))continue;rows.push({account,revision:saved.revision,totals:columns,total:columns.reduce((sum,value)=>sum+value,0),submission:status(saved,scope,month,database())});}
  recheck(req,c);res.json({month,scope:{station:c.scope.station,account:c.scope.account},accounts:rows});
 }));
 app.post('/has-report-api/rechargeable/:month/submit',handler(async(req,res)=>{
  const c=auth(req);if(!isDepartment(c.scope)||!c.scope.rechargeAccount)fail('Select the account receiving this report.');
  const month=req.params.month,saved=read(c.scope,'rechargeable',month);
  if(!saved.revision)fail('Save this account’s Recharge before submitting.');
  if(!totalColumns(saved,c.scope,totals).some(value=>Math.abs(value)>=0.005))fail('This account has no Recharge hours to send.');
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
