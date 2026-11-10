(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.FinanceDemo=factory();})(globalThis,()=>{
 const types=['wwh','da','rechargeable'];
 const titles={wwh:'WWH Report',da:'DA Report',rechargeable:'Rechargeable Hours'};
 const hash=text=>[...text].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,17);
 const key=(scope,month,type)=>JSON.stringify([scope.station,scope.account,month,type]);
 const localDay=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 function deadline(month){const [y,m]=month.split('-').map(Number);return new Date(Date.UTC(y,m,5)).toISOString().slice(0,10);}
 function coverage(month,today){const last=new Date(+month.slice(0,4),+month.slice(5),0).getDate();return month===today.slice(0,7)?+today.slice(8):month<today.slice(0,7)?last:0;}
 function periods(month){const [y,m]=month.split('-').map(Number),last=new Date(Date.UTC(y,m,0)).getUTCDate(),result=[];for(let from=1;from<=last;){const to=Math.min(last,from+(4-new Date(Date.UTC(y,m-1,from)).getUTCDay()+7)%7);result.push({from,to});from=to+1;}return result;}
 function createStore({now=()=>new Date()}={}){
  const reports=new Map();
  function get(scope,month,type){
   const id=key(scope,month,type);if(reports.has(id))return reports.get(id);
   const seed=hash(scope.station+'/'+scope.account),today=localDay(now()),end=coverage(month,today),variant=seed%6;
   const applicable=type!=='rechargeable'||seed%8!==1;
   const dueDate=type==='rechargeable'?deadline(month):month+'-'+String(Math.max(1,Math.min(end||1,7))).padStart(2,'0');
   const report={id,scope:{...scope},month,type,required:applicable,requirementSource:'Demo rule for UI evaluation',dueDate,versions:[]};
   const missing=!end||variant===3&&type==='da'||variant===2&&type==='rechargeable'||variant===4&&type==='wwh';
   if(applicable&&!missing){const days=type==='rechargeable'?[end]:[...new Set([Math.max(1,Math.min(3,end)),Math.max(1,Math.min(7,end)),end])];
    report.versions=days.map((day,i)=>{const latest=i===days.length-1,status=!latest||variant===0||variant===5?'reviewed':variant===1&&type==='da'?'revision-requested':'pending',stamp=month+'-'+String(day).padStart(2,'0');const submittedAt=new Date(Math.min(Date.parse(stamp+'T16:30:00Z'),now().getTime()-3600000)).toISOString(),reviewedAt=new Date(Math.min(Date.parse(stamp+'T18:15:00Z'),now().getTime()-1800000)).toISOString();
     return {id:id+':v'+(i+1),number:i+1,coverageDay:day,submittedAt,submittedBy:'Demo Station Team',status,reviewedBy:status==='pending'?null:'Demo Finance Team',reviewedAt:status==='pending'?null:reviewedAt,notes:status==='reviewed'?'Demo: report checked for the layout preview.':status==='revision-requested'?'Demo: please verify the highlighted submission details.':'',history:status==='pending'?[]:[{status,by:'Demo Finance Team',at:reviewedAt,notes:'Demonstration review record.'}],attachments:type==='rechargeable'?[{id:'support-v'+(i+1),name:scope.station+'_'+scope.account+'_'+month+'_supporting-note_v'+(i+1)+'.DEMO.txt',type:'text/plain',text:'DEMO DATA — NOT A BUSINESS RECORD\n\nSupporting note for '+scope.station+' / '+scope.account+'\nMonth: '+month+'\nReport version: v'+(i+1)+'\n\nThis sample demonstrates version-linked attachments. Original uploaded files will be connected in Phase 2.'}]:[]};
    });
   }
   reports.set(id,report);return report;
  }
  function latest(report){return report.versions.at(-1)||null;}
  function status(report){if(!report.required)return 'not-applicable';const v=latest(report);if(v)return v.status;return localDay(now())>report.dueDate?'missing':'not-due';}
  function overall(scope,month){const states=types.map(type=>status(get(scope,month,type)));if(states.includes('missing'))return 'incomplete';if(states.every(s=>['reviewed','not-applicable'].includes(s)))return 'reviewed';return 'pending';}
  function review(report,versionId,status,notes){if(!['pending','reviewed','revision-requested'].includes(status))throw Error('Choose a review status.');if(status==='revision-requested'&&!notes.trim())throw Error('Add a note explaining the requested revision.');const version=report.versions.find(v=>v.id===versionId);if(!version)throw Error('Choose a report version.');const at=now().toISOString();Object.assign(version,{status,notes:notes.trim(),reviewedBy:status==='pending'?null:'You · Demo reviewer',reviewedAt:status==='pending'?null:at});version.history.push({status,notes:version.notes,by:'You · Demo reviewer',at});return version;}
  function addVersion(report){if(!report.required)throw Error('This report is not applicable.');const previous=latest(report),number=(previous?.number||0)+1;const version={id:report.id+':v'+number,number,coverageDay:Math.max(1,coverage(report.month,localDay(now()))),submittedAt:now().toISOString(),submittedBy:'Demo Station Team',status:'pending',reviewedBy:null,reviewedAt:null,notes:'',history:[],attachments:[]};if(report.type==='rechargeable')version.attachments=[{id:'demo-v'+number,name:'support-v'+number+'.DEMO.txt',type:'text/plain',text:'DEMO DATA — NOT A BUSINESS RECORD\n\nSample attachment for '+report.scope.station+'/'+report.scope.account+' '+report.month+' version '+number+'.'}];report.versions.push(version);return version;}
  return {get,latest,status,overall,review,addVersion};
 }
 return {types,titles,hash,key,localDay,deadline,coverage,periods,createStore};
});
