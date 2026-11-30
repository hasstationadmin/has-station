const columns=[['name','Employee',28],['email','Login email',42],['position','Title',25],['station','Station',12],['account','Account',12],['enabled','Status',14],['passwordSet','PW SET',14],['verified','Email verification',20],['passkeyCount','Passkey',12],['requestedBy','Requested by',28],['requestedAt','Requested',30],['createdAt','Created',30],['lastHasLogin','Last HAS sign-in',30],['lastFirebaseSignIn','Last Firebase sign-in',30]];
const date=value=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('en-US',{timeZone:'America/Los_Angeles',dateStyle:'medium',timeStyle:'short'})+' PT':'—';
function value(row,key){
 if(key==='passkeyCount')return row.passkeyCount>0?'Yes':'No';
 if(key==='requestedBy')return row.requestedBy||'—';
 if(key==='enabled')return row.missingAccount?'Removed':row.disabled?'Disabled':'Enabled';
 if(key==='passwordSet')return row.passwordSet?'Yes':'No';
 if(key==='verified')return row.emailVerified?'Verified':'Unverified';
 if(/(?:At|Login|SignIn)$/.test(key))return date(row[key]);
 return row[key]??'';
}
async function workbook(rows,{station='',account=''}={}){
 const Excel=require('exceljs'),book=new Excel.Workbook();book.creator='HAS Station';
 const groups=new Map();
 if(station&&!account){
  for(const row of rows){const seen=new Set();for(const scope of [row,...(row.additionalAccounts||[])]){
   if(scope.station!==station||seen.has(scope.account||''))continue;seen.add(scope.account||'');
   const name=scope.account||'Unassigned';if(!groups.has(name))groups.set(name,[]);
   groups.get(name).push({...row,station:scope.station,account:scope.account||'',position:scope.position||row.position});
  }}
 }else groups.set('Admin',rows.map(row=>{const scope=[row,...(row.additionalAccounts||[])].find(scope=>(!station||scope.station===station)&&(!account||scope.account===account));return station||account?{...row,station:scope?.station||row.station,account:scope?.account||row.account,position:scope?.position||row.position}:row;}));
 if(!groups.size)groups.set('Admin',[]);
 const used=new Set();
 for(const [label,people] of [...groups].sort(([a],[b])=>a.localeCompare(b))){
  const base=label.replace(/[\\/*?:\[\]]/g,'-').replace(/^'+|'+$/g,'').slice(0,31)||'Unassigned';let name=base,index=1;
  while(used.has(name.toLowerCase())||name.toLowerCase()==='history'){const suffix=' '+index++;name=base.slice(0,31-suffix.length)+suffix;}used.add(name.toLowerCase());
  const sheet=book.addWorksheet(name);sheet.columns=columns.map(([key,header,width])=>({key,header,width}));
 for(const row of people)sheet.addRow(Object.fromEntries(columns.map(([key])=>[key,value(row,key)])));
 sheet.views=[{state:'frozen',ySplit:1}];sheet.autoFilter={from:'A1',to:'N'+Math.max(1,sheet.rowCount)};
 sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF173F70'}};sheet.getRow(1).height=24;
 }
 return book.xlsx.writeBuffer();
}
module.exports={workbook};
