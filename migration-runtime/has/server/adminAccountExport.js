const columns=[['name','Employee',28],['email','Login email',42],['position','Title',25],['station','Station',12],['account','Account',12],['enabled','Status',14],['signedIn','Sign-in',22],['verified','Email verification',20],['passkeyCount','Passkey',12],['requestedBy','Requested by',28],['requestedAt','Requested',30],['createdAt','Created',30],['lastHasLogin','Last HAS sign-in',30],['lastFirebaseSignIn','Last Firebase sign-in',30]];
const date=value=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('en-US',{timeZone:'America/Los_Angeles',dateStyle:'medium',timeStyle:'short'})+' PT':'—';
function value(row,key){
 if(key==='passkeyCount')return row.passkeyCount>0?'Yes':'No';
 if(key==='requestedBy')return row.requestedBy||'—';
 if(key==='enabled')return row.missingAccount?'Removed':row.disabled?'Disabled':'Enabled';
 if(key==='signedIn')return row.hasLoggedIn?'Signed In':'No recorded login';
 if(key==='verified')return row.emailVerified?'Verified':'Unverified';
 if(/(?:At|Login|SignIn)$/.test(key))return date(row[key]);
 return row[key]??'';
}
async function workbook(rows){
 const Excel=require('exceljs'),book=new Excel.Workbook(),sheet=book.addWorksheet('Admin');
 book.creator='HAS Station';sheet.columns=columns.map(([key,header,width])=>({key,header,width}));
 for(const row of rows)sheet.addRow(Object.fromEntries(columns.map(([key])=>[key,value(row,key)])));
 sheet.views=[{state:'frozen',ySplit:1}];sheet.autoFilter={from:'A1',to:'N'+Math.max(1,sheet.rowCount)};
 sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF173F70'}};sheet.getRow(1).height=24;
 return book.xlsx.writeBuffer();
}
module.exports={workbook};
