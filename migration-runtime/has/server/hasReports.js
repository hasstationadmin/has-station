const path=require('node:path'),fs=require('node:fs');
const {dailyActivityApplies}=require('./reportApplicability');
const groups=require('../public/employee-account-groups'),positions=require('../public/employee-positions');
const {calculate,setInput,isError}=require('../public/has-report-math');
const {field,exportWorkbook}=require('./hasReportLayout');
const {days,validateRows,applyExtraRows,moveValues}=require('./hasReportRows');
const {reportMonth,prepareCalendar}=require('./hasReportCalendar');
const {flightDelays}=require('./hasReportDelays');
const recharge=require('./hasRecharge');
const forms=require('./hasReportForms');
const wordForms=require('./hasWordReports');
const daSplit=require('./hasDaSplit');
const templateDir=path.join(require('node:path').resolve(__dirname,'../..'),"has","resources","has-report-templates");
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const unavailable=()=>fail('Reports are temporarily unavailable. Please retry later.',503);
function excel(){try{return require('exceljs');}catch(error){console.error('HAS report Excel dependency:',error);unavailable();}}
const DA_ROLES=['Lead','Supervisor','Senior Supervisor','Duty Manager','Business Manager','Airport Operations Manager','Airport Manager','Interim General Manager','General Manager','Regional Manager'];
const permissionPolicy=require('../public/employee-permissions');
function stationReport(employee){return Boolean(employee&&(employee.reportAdmin||employee.isServerOwner||require('./serverOwners').isOwner(employee.loginId)||!groups.isHeadquarter(employee)));}
function roleAllows(employee,key){return Boolean(employee?.reportAdmin||permissionPolicy.allowed(employee,key));}
function access(employee){const main=stationReport(employee);return {da:Boolean(main&&dailyActivityApplies(employee)&&roleAllows(employee,'report.da')),wwh:Boolean(main&&roleAllows(employee,'report.wwh'))};}
function canDashboard(employee){return Boolean(stationReport(employee)&&roleAllows(employee,'report.dashboard'));}
function canHrSafety(employee,kind){return Boolean(stationReport(employee)&&require('./personalAccess').permitted(employee,'report.'+kind,roleAllows(employee,'report.hrSafety')));}
function canReportForm(employee,kind){return Boolean(stationReport(employee)&&require('./personalAccess').permitted(employee,'report.'+kind,roleAllows(employee,'report.dashboard')));}
function canChecklistManage(employee){return Boolean(stationReport(employee)&&roleAllows(employee,'checklist.supervisor'));}
function monthFormat(cell,name){cell.style={...cell.style,numFmt:'"'+name.toUpperCase()+'"-yy'};}
async function template(kind,month,scope,extraRows={}){
 const {year,name}=reportMonth(month);
 if(forms.kinds.includes(kind))return forms.template(kind,month,scope,extraRows);
 if(!['da','wwh'].includes(kind))fail('Unknown report type.',404);
 const cells={},wheelchair=kind==='da'&&scope.station==='LAX'&&scope.account==='MU';
 const Excel=excel(),workbook=new Excel.Workbook();await workbook.xlsx.readFile(path.join(templateDir,kind+'-2026.xlsx'));const sheet=workbook.getWorksheet(name),columns=kind==='wwh'?29:14;
 prepareCalendar(sheet,kind,year);if(kind==='da')monthFormat(sheet.getCell('I4'),name);
 if(kind==='da')applyExtraRows(sheet,extraRows);else for(const row of [47,50,53])sheet.getCell('A'+row).value=row===47?'ADDITIONAL COMMENTS:':'COMMENTS:';
 if(kind==='wwh')for(const [address,label] of Object.entries({T4:'Delays (#)',U4:'Delay (hrs)',V4:'Delays (#)',W4:'CNXL FLT (#)',X4:'CNXL FLT (#)'}))sheet.getCell(address).value=label;
 // DA source contains hundreds of unused trailing rows; keep them in exports.
 let rows=sheet.rowCount;if(kind==='da')rows=days(sheet).at(-1).end+3;
 for(let r=1;r<=rows;r++)for(let c=1;c<=columns;c++){
  const cell=sheet.getCell(r,c);if(cell.isMerged&&cell.master!==cell)continue;
  let value=cell.value?.richText?cell.value.richText.map(t=>t.text).join(''):cell.value;
  if(value instanceof Date)value=value.toISOString().slice(0,10);
  const input=field(kind,r,c,cell.formula);if(kind==='da'&&r>=6&&c>=11&&c<=14&&!String(cell.numFmt||'').includes('%'))input.unit='count';if(kind==='da'&&r>=rows-2)input.editable=false;
  cells[cell.address]={value:cell.formula?(input.inputFormula?'='+cell.formula:''):value??'',...(cell.formula?{formula:cell.formula}:{}),...input,monthLabel:kind==='da'&&r===4&&c===9,numFmt:input.type==='time'?'hh:mm':input.unit==='count'?'0':input.unit==='hours'?'0.00':cell.numFmt||'',style:{background:cell.fill?.fgColor?.argb,color:cell.font?.color?.argb,bold:cell.font?.bold,align:cell.alignment?.horizontal}};
 }
 // Browser-only cells use the shared report storage but never enter Excel exports.
 if(wheelchair)for(let r=1;r<=rows;r++)for(const column of ['O','P'])cells[column+r]={value:r===4&&column==='O'?'WHEELCHAIR':r===5?(column==='O'?'Arrival':'Departure'):'',editable:r>=6&&r<rows-2,type:'text',formulaAllowed:false,webOnly:true,style:{align:'center',bold:r===4}};
 if(kind==='wwh')for(let r=5;r<=10;r++)for(const c of ['F','G','H','I','K','L','M','N','T','U','V','W','X'])if(cells[c+r]&&!cells[c+r].formula&&(cells[c+r].value===''||cells[c+r].value==null))cells[c+r].value=0;
 // DA # flights: one flight per completed departure row: ATD, Airborne and PAX CNT filled (Delay Time / Code / Reason not needed).
 if(kind==='da')for(const day of days(sheet)){const cell=cells['L'+day.start];if(!cell)continue;const terms=[];for(let r=day.start;r<=day.end;r++)terms.push('IF(K'+r+'>0,IF(H'+r+'>0,IF(I'+r+'>0,1,0),0),0)');Object.assign(cell,{value:'',formula:terms.join('+'),editable:false,formulaAllowed:false,inputFormula:false,unit:'count',numFmt:'0'});}
 const accountCell=kind==='wwh'?'B1':'C4';cells[accountCell].value=scope.station+'/'+scope.account;cells[accountCell].editable=false;cells[accountCell].accountLocked=true;
 return {kind,month,rows,columns:wheelchair?16:columns,cells,days:kind==='da'?days(sheet):[],extraRows,merges:wheelchair?[...sheet.model.merges,'O4:P4']:sheet.model.merges,widths:Array.from({length:columns},(_,i)=>sheet.getColumn(i+1).width||12).concat(wheelchair?[12,12]:[]),hiddenColumns:Array.from({length:columns},(_,i)=>sheet.getColumn(i+1).hidden?i+1:0).filter(Boolean),heights:Array.from({length:rows},(_,i)=>sheet.getRow(i+1).height||20),sheetName:name,workbook};
}
function registerHasReports(app,{employees,profiles,authenticate,reportDb,pbbDb=employees.db,liveHeartbeatMs}){
 const {createReportTemplateCache,dataOnly}=require('./reportTemplateCache');
 const templateCache=createReportTemplateCache({load:template,version:kind=>{const stat=fs.statSync(path.join(templateDir,kind+'-2026.xlsx'));return stat.mtimeMs+':'+stat.size;}});
 const readTemplate=async(kind,...args)=>['da','wwh'].includes(kind)?templateCache.read(kind,...args):dataOnly(await template(kind,...args));
 let db,ownsDatabase=false;
 function database(){
  if(db)return db;
  let candidate,owned=false;
  try{
   const filename=process.env.HAS_REPORT_DB_PATH;
   if(reportDb)candidate=reportDb;
   else if(filename){if(filename!==':memory:')fs.mkdirSync(path.dirname(path.resolve(filename)),{recursive:true});candidate=new (require('better-sqlite3'))(filename);owned=true;}
   else candidate=employees.db;
   candidate.exec('CREATE TABLE IF NOT EXISTS has_reports(scope TEXT NOT NULL,kind TEXT NOT NULL,month TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(scope,kind,month))');
   db=candidate;ownsDatabase=owned;return db;
  }catch(error){if(owned&&candidate?.open)candidate.close();console.error('HAS report database initialization:',error);unavailable();}
 }
 app.use('/has-report-api',async(req,res,next)=>{res.set('Cache-Control','private, no-store');if(/^\/muwch\/\d{4}-\d{2}\/entries$/.test(req.path)&&['GET','POST'].includes(req.method))return next();try{req.reportUser=require('./workspaceScope').attachWorkspace(req,await authenticate(req));next();}catch{res.status(401).json({error:'Sign in required.'});}});
 const context=user=>{const employee=require('./workspaceScope').scopeReportEmployee(profiles.linked(user),user,user.workspaceScope,require('./workspaceScope').knownReportAccounts(employees));if(!employee)fail('Link your employee profile first.',403);return {employee,scope:groups.scope(employee),permissions:{...access(employee),terrific:canReportForm(employee,'terrific'),expense:canReportForm(employee,'expense')}};};
 const authorize=req=>{const ctx=context(req.reportUser);if(!['da','wwh',...forms.kinds].includes(req.params.kind))fail('Unknown report type.',404);if(!ctx.permissions[req.params.kind])fail('Report access denied for this account.',403);if(req.params.kind==='da')ctx.scope=daSplit.scopeFor(ctx.scope,req.query?.part);return ctx;};
 const key=daSplit.storageKey,account=scope=>JSON.stringify([scope.station,scope.account]);
 const daRevision=(scope,month)=>daSplit.allScopes(scope).reduce((sum,part)=>sum+(read(part,'da',month).revision||0),0);
 const read=(scope,kind,month)=>{const row=database().prepare('SELECT data FROM has_reports WHERE scope=? AND kind=? AND month=?').get(key(scope),kind,month);const data=row?JSON.parse(row.data):{revision:0,values:{}};if(['da','wwh'].includes(kind))delete data.values[kind==='wwh'?'B1':'C4'];if(kind==='wwh')for(const [old,target] of [['A31','A32'],['A38','A39'],['A47','A48'],['A50','A51'],['A53','B54']]){const value=data.values[old];if(typeof value==='string'&&!data.values[target]&&!/^(?:ADDITIONAL\s+)?COMMENTS:\s*(?:NIL)?$/i.test(value.trim()))data.values[target]=value.replace(/^(?:ADDITIONAL\s+)?COMMENTS:\s*/i,'');}return data;};
 const live=require('./hasReportLive').createReportLive({context,read,heartbeatMs:liveHeartbeatMs,daRevision});
 const syncConfigFlights=require('./hasReportFlightConfig').createConfigFlightSync({pbbDatabase:pbbDb,database,read,key,template:readTemplate,live}),migrateSplit=daSplit.createSplitMigration({database,read,key,template:readTemplate});
 // Split accounts (LHG → LH, LX) sync each airline's DA; a scope without a part syncs all of them.
 const ensureConfigFlights=async(scope,month)=>{if(daSplit.parts(scope)&&await migrateSplit(scope,month))for(const part of daSplit.allScopes(scope))live.publish(part,'da',month);for(const part of scope.part?[scope]:daSplit.allScopes(scope))await syncConfigFlights(part,month);};
 const daListeners=new Set(),publishReport=live.publish.bind(live);
 live.publish=(scope,kind,month)=>{publishReport(scope,kind,month);if(kind==='da')for(const listener of daListeners)Promise.resolve().then(()=>listener(scope,month)).catch(error=>console.error('DA PDF time update:',error.message));};
 const handler=fn=>async(req,res)=>{try{await fn(req,res);}catch(e){const infrastructure=['ENOENT','EACCES','EPERM','ENOTDIR'].includes(e.code)||String(e.code||'').startsWith('SQLITE_');if(infrastructure)console.error('HAS report request:',e);const status=infrastructure?503:e.status||400;if(status===503)res.set('Retry-After','30');res.status(status).json({error:infrastructure?'Reports are temporarily unavailable. Please retry later.':e.message});}};
 const build=async(req,forExport=false)=>{const ctx=authorize(req);reportMonth(req.params.month);if(req.params.kind==='da')await ensureConfigFlights(ctx.scope,req.params.month);const saved=read(ctx.scope,req.params.kind,req.params.month),model=await (forExport?exportTemplate:scopedTemplate)(req.params.kind,req.params.month,ctx.scope,saved.extraRows);const latest=authorize(req);if(key(latest.scope)!==key(ctx.scope))fail('Account access changed. Reload the report.',403);return {ctx:latest,model,saved};};
 const apply=(model,values,stored=false)=>{if(!values||typeof values!=='object'||Array.isArray(values))fail('Invalid report values.');for(const [address,value] of Object.entries(values)){const cell=model.cells[address];if(!cell?.editable){if(stored)continue;fail('This template cell cannot be edited: '+address);}if(!['string','number'].includes(typeof value)||String(value).length>4000||typeof value==='number'&&!Number.isFinite(value))fail('Invalid cell value.');if(!stored&&cell.maxLength&&String(value).length>cell.maxLength)fail('Issued By must be 50 characters or fewer.');if(!stored&&cell.choices&&value!==''&&!cell.choices.includes(value))fail('Choose Compliment or Manager Direction.');if(cell.webOnly&&value!==''&&(!Number.isSafeInteger(Number(value))||Number(value)<0))fail('Wheelchair counts must be non-negative whole numbers.');setInput(cell,value===''&&wwhZeroCell(model,address)?0:value);}return model;};
 const wwhZeroCell=(model,address)=>model.kind==='wwh'&&/^[FGHIKLMNTUVWX]([5-9]|10)$/.test(address)&&!model.cells[address]?.formula;
 const {createHoursTemplate,hoursValues}=require('./hasReportHours');
 const scopedTemplate=createHoursTemplate({template:readTemplate,read,apply}),exportTemplate=createHoursTemplate({template,historyTemplate:readTemplate,read,apply});
 app.get('/has-report-api/context',handler(async(req,res)=>{const {employee,scope,permissions}=context(req.reportUser),supervisor=canHrSafety(employee);res.json({scope,daParts:daSplit.parts(scope),permissions:{...permissions,rechargeable:recharge.allowed(employee),...Object.fromEntries(wordForms.kinds.map(kind=>[kind,canHrSafety(employee,kind)]))},canChecklist:require('./hasChecklists').allowed(employee),canEpn:require('./emergencyAccess').canView(employee),canDashboard:canDashboard(employee),canAdmin:require('./stationPbbAccess').enabled(employee)||require('./personalAccess').permitted(employee,'admin.access',['Supervisor','Business Manager'].includes(positions.normalize(employee.position)))||require('./employees').ADMIN_EMAILS.has(String(req.reportUser.email||'').trim().toLowerCase())});}));
 wordForms.register(app,{context,database,read,key,handler,allowed:canHrSafety,employees});
 require('./hasChecklists').register(app,{context,handler,supervisor:canChecklistManage,database,read,key,employees});
 const linkDA=async(model,scope)=>{
  if(model.kind!=='wwh')return null;
  for(let r=5;r<=10;r++)for(const c of ['F','G','H','I','K','L','M','N','T','U','V','W','X'])if(model.cells[c+r]&&!model.cells[c+r].formula&&model.cells[c+r].value==='')model.cells[c+r].value=0;
  recharge.link(model,read(scope,'rechargeable',model.month));
  if(!dailyActivityApplies(scope))return null;
  await ensureConfigFlights(scope,model.month);
  // A split account (LHG → LH, LX) adds both airlines' DA; Excel then gets the totals as values, since only one DA Source sheet exists.
  const parts=daSplit.allScopes(scope),sources=[];
  for(const part of parts){const saved=read(part,'da',model.month),source=await readTemplate('da',model.month,part,saved.extraRows);apply(source,saved.values,true);sources.push({saved,source,results:calculate(source.cells)});}
  const single=sources.length===1;
  for(let r=5;r<=10;r++){
   const range=String(model.cells['B'+r]?.value||'').match(/^(\d+)(?:\s*-\s*(\d+))?/);if(!range)continue;
   const from=+range[1],to=+(range[2]||range[1]);
   let flights=0,paxTotal=0,linked=false,first;
   for(const {source,results:sourceResults} of sources){
    const start=source.days.find(day=>day.day===from)?.start,end=source.days.find(day=>day.day===to)?.end;
    if(!start)continue;linked=true;first??={start,end};
    const sumRows=(column,include=()=>true)=>{
     let total=0;
     for(let row=start;row<=end;row++){
      if(!include(row))continue;
      const address=column+row,cell=source.cells[address],value=cell?.formula?sourceResults[address]:cell?.value;
      if(isError(value))return value;
      total+=Number(value)||0;
     }
     return total;
    };
    const hasTime=(column,row)=>{
     const cell=source.cells[column+row];
     return cell?.formula||cell?.value!==undefined&&cell.value!==null&&cell.value!=='';
    };
    const add=(total,value)=>isError(total)?total:isError(value)?value:total+value;
    flights=add(flights,sumRows('L'));paxTotal=add(paxTotal,sumRows('K',row=>hasTime('G',row)||hasTime('H',row)));
   }
   if(!linked)continue;
   const rangeFor=column=>`'DA Source'!${column}${first.start}:${column}${first.end}`;
   const pax=rangeFor('K'), std=rangeFor('G'), atd=rangeFor('H');
   Object.assign(model.cells['Z'+r],{value:flights,editable:false,linked:true,sourceFormula:single?`SUM(${rangeFor('L')})`:undefined});
   Object.assign(model.cells['AA'+r],{value:paxTotal,editable:false,linked:true,sourceFormula:single?`SUMIF(${std},"<>",${pax})+SUMIFS(${pax},${std},"",${atd},"<>")`:undefined});
  }
  model.daRevision=sources.reduce((sum,item)=>sum+(item.saved.revision||0),0);Object.defineProperty(model,'daSources',{value:sources.map(item=>item.source),enumerable:false,configurable:true});return sources[0].source;
 };
 require('./finOverview').register(app,{handler,database,read,template:readTemplate,apply,profiles,pbbDb,prepare:ensureConfigFlights,exportDa:(...args)=>exportDa(...args)});
 app.get('/has-report-api/dashboard/:year',handler(async(req,res)=>{
  const ctx=context(req.reportUser);if(!canDashboard(ctx.employee))fail('Dashboard access requires Supervisor or above for this account.',403);
  if(!/^\d{4}$/.test(req.params.year)||+req.params.year<2026)fail('Select a year from 2026 onward.');
  const year=+req.params.year,months=[],hoursCache=new Map();
  for(let m=1;m<=12;m++){
   const month=year+'-'+String(m).padStart(2,'0'),wwh=read(ctx.scope,'wwh',month),da=daSplit.allScopes(ctx.scope).map(part=>read(part,'da',month)).reduce((sum,item)=>({revision:sum.revision+(item.revision||0),updatedAt:[sum.updatedAt,item.updatedAt].filter(Boolean).sort().at(-1)}),{revision:0,updatedAt:undefined});
   const row={month,hasDA:dailyActivityApplies(ctx.scope)&&da.revision>0,hasWWH:wwh.revision>0||recharge.isLinked(read(ctx.scope,'rechargeable',month)),updatedAt:[da.updatedAt,wwh.updatedAt].filter(Boolean).sort().at(-1)||null};
   const metrics=['budgetHours','actualHours','rechargeHours','balanceHours','netActualHours','flights','pax'];for(const metric of metrics)row[metric]=null;
   row.rechargeBreakdown=null;row.flightDelays=null;row.state='not-started';row.errors=[];
   if(!row.hasDA&&!row.hasWWH){months.push(row);continue;}
   const model=await scopedTemplate('wwh',month,ctx.scope,undefined,hoursCache);apply(model,wwh.values,true);const source=await linkDA(model,ctx.scope),calculated=calculate(model.cells);if(row.hasDA){const delays=(model.daSources||[source]).map(flightDelays);row.flightDelays=delays.reduce((sum,item)=>{for(const kind of ['arrival','departure'])for(const metric of Object.keys(item[kind]))sum[kind][metric]+=item[kind][metric];return sum;});}
   const numeric=address=>{const cell=model.cells[address],value=cell?.formula?calculated[address]:cell?.value;if(typeof value==='number'&&Number.isFinite(value))return value;row.errors.push(address);return null;};
   if(row.hasDA){row.flights=numeric('Z11');row.pax=numeric('AA11');}
   if(row.hasWWH){
    row.budgetHours=numeric('D11');row.actualHours=numeric('E11');row.rechargeHours=numeric('J11');
    row.rechargeBreakdown={regular:numeric('K11'),overtime:numeric('L11'),doubleTime:numeric('M11'),training:numeric('N11')};
    if(row.rechargeHours!==null&&row.actualHours!==null)row.netActualHours=row.actualHours-row.rechargeHours;
    if(row.budgetHours!==null&&row.netActualHours!==null)row.balanceHours=row.budgetHours-row.netActualHours;
    row.state=row.errors.length?'calculation-error':!row.hasDA?'incomplete':row.balanceHours>0.005?'surplus':row.balanceHours< -0.005?'overrun':'balanced';
   }else row.state='incomplete';
   if(!row.hasDA){row.balanceHours=null;row.budgetHours=null;}
   months.push(row);
  }
  const latest=context(req.reportUser);if(!canDashboard(latest.employee)||key(latest.scope)!==key(ctx.scope))fail('Your account access changed. Reload the page.',403);
  res.json({year,scope:ctx.scope,months,generatedAt:new Date().toISOString(),basis:'budgetHours + rechargeHours - actualHours'});
 }));
 recharge.register(app,{context,database,read,key,handler,template:readTemplate,live,accounts:()=>require("./workspaceScope").knownReportAccounts(employees)});
 app.get('/has-report-api/:kind/:month',handler(async(req,res)=>{const {ctx,model,saved}=await build(req);apply(model,saved.values,true);await linkDA(model,ctx.scope);const latest=authorize(req);if(key(latest.scope)!==key(ctx.scope))fail('Account access changed. Reload the report.',403);const {workbook,...view}=model;res.json({...view,...saved,scope:ctx.scope,...(model.kind==='terrific'?{defaults:{issuedBy:require('./hasReportDefaults').issuedBy(employees.get().employees,ctx.scope),message:'Thank you! Keep up the great work!',recipients:require('./hasReportDefaults').recipients(employees.get().employees,ctx.scope)}}:{}),calculated:calculate(model.cells),...(model.kind==='da'?{completion:require('../public/has-da-guide').assess(model)}:{})});}));
 const write=(ctx,model,user,body,action='Edited')=>{const saved=database().transaction(()=>{
  const current=context(user);if(account(current.scope)!==account(ctx.scope)||!current.permissions[model.kind])fail('Report access changed. Reload before saving.',403);
  const latest=read(ctx.scope,model.kind,model.month);if((body.layoutRevision||0)!==(latest.layoutRevision||0))fail('Daily rows changed. Reload the report before continuing.',409);apply(model,latest.values,true);
  if(model.kind==='wwh')recharge.link(model,read(ctx.scope,'rechargeable',model.month));
  const entries=Object.entries(body.values||{}),formats=require('./hasReportFormatting').validate(body.formats||{},model.cells);if(!entries.length&&!Object.keys(formats).length)fail('No cell changes to save.');if(Object.keys(formats).length&&body.revision!==latest.revision)fail('Report changed. Reload before formatting.',409);
  if(body.revision!==latest.revision){
   if(!body.baseValues||entries.some(([a])=>!Object.hasOwn(body.baseValues,a)||body.baseValues[a]!==model.cells[a]?.value))fail('Another editor changed these cells. Your changes have not been overwritten. Reload to review the latest report.',409);
  }
  apply(model,body.values||{});calculate(model.cells);
  const at=new Date().toISOString(),name=ctx.employee.nickname||ctx.employee.name||ctx.employee.position;
  const history=[...(latest.history||[]),{at,name,action,cells:[...new Set([...entries.map(([a])=>a),...Object.keys(formats)])]}].slice(-30);
  const data={...latest,formats:{...latest.formats,...formats},cleared:latest.cleared||false,revision:latest.revision+1,layoutRevision:latest.layoutRevision||0,extraRows:latest.extraRows||{},values:{...latest.values,...hoursValues(model),...body.values},updatedAt:at,updatedBy:name,history};
  db.prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(ctx.scope),model.kind,model.month,JSON.stringify(data));return data;
 })();live.publish(ctx.scope,model.kind,model.month);return saved;};
 require('./hasMuWheelchair').register(app,{database,read,key,template:readTemplate,apply,handler,pbbDb,ensureConfigFlights,live});
 app.post('/has-report-api/:kind/:month',handler(async(req,res)=>{const {ctx,model}=await build(req);res.json(write(ctx,model,req.reportUser,req.body));}));
 app.post('/has-report-api/:kind/:month/clear',handler(async(req,res)=>{
  const {ctx,model}=await build(req);if(!forms.kinds.includes(model.kind))fail('This report cannot be cleared.');
  const saved=database().transaction(()=>{
   const latest=read(ctx.scope,model.kind,model.month);
   if(req.body.confirmClear!==true)fail('Confirm before clearing this report.');
   if(req.body.revision!==latest.revision||(req.body.layoutRevision||0)!==(latest.layoutRevision||0))fail('This report changed. Reload before clearing.',409);
   const at=new Date().toISOString(),name=ctx.employee.nickname||ctx.employee.name||ctx.employee.position;
   const values=Object.fromEntries(Object.entries(model.cells).filter(([,cell])=>cell.editable).map(([address])=>[address,'']));
   const data={...latest,cleared:true,revision:latest.revision+1,values,updatedAt:at,updatedBy:name,history:[...(latest.history||[]),{at,name,action:'Cleared form',cells:Object.keys(values)}].slice(-30)};
   database().prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(ctx.scope),model.kind,model.month,JSON.stringify(data));return data;
  })();live.publish(ctx.scope,model.kind,model.month);res.json(saved);
 }));
 app.post('/has-report-api/:kind/:month/rows',handler(async(req,res)=>{
  const {ctx,model}=await build(req);const delta=req.body.delta??1;if(delta!==1&&delta!==-1)fail('Choose add or remove row.');
  if(model.kind==='terrific'){
   const saved=database().transaction(()=>{const latest=read(ctx.scope,'terrific',model.month);if(req.body.revision!==latest.revision||(req.body.layoutRevision||0)!==(latest.layoutRevision||0))fail('Report rows changed. Reload before changing rows.',409);
    const count=(latest.extraRows?.terrificRows??13)+delta;if(count<1||count>200)fail('Terrific Ten supports 1 to 200 rows.');apply(model,latest.values,true);
    if(delta<0&&req.body.confirmRemoval!==true&&Object.entries(latest.values).some(([address,value])=>Number(address.match(/\d+$/)[0])===model.rows&&model.cells[address]?.editable&&value!==''&&value!=null&&!(address==='F'+model.rows&&value===ctx.scope.station+'/'+ctx.scope.account)))fail('This row contains data. Confirm removal before deleting it.',409);
    const at=new Date().toISOString(),name=ctx.employee.nickname||ctx.employee.name||ctx.employee.position,data={...latest,revision:latest.revision+1,layoutRevision:(latest.layoutRevision||0)+1,extraRows:{...latest.extraRows,terrificRows:count},values:Object.fromEntries(Object.entries(latest.values).filter(([address])=>Number(address.match(/\d+$/)[0])<=count+2)),updatedAt:at,updatedBy:name,history:[...(latest.history||[]),{at,name,action:delta>0?'Added Terrific Ten row':'Removed Terrific Ten row',cells:['A'+(delta>0?model.rows+1:model.rows)]}].slice(-30)};
    database().prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(ctx.scope),'terrific',model.month,JSON.stringify(data));return data;
   })();live.publish(ctx.scope,'terrific',model.month);return res.json({revision:saved.revision,layoutRevision:saved.layoutRevision,extraRows:saved.extraRows});
  }
  if(model.kind!=='da')fail('Rows can only be changed in DA or Terrific Ten.');const day=Number(req.body.day),block=model.days.find(d=>d.day===day);if(!block)fail('Choose a date in this month.');
  const saved=database().transaction(()=>{const latest=read(ctx.scope,'da',model.month);if(req.body.revision!==latest.revision||(req.body.layoutRevision||0)!==(latest.layoutRevision||0))fail('Report changed. Wait for the latest version before changing rows.',409);if(delta<0&&!(latest.extraRows?.[day]>0))fail('Only added rows can be removed.');apply(model,latest.values,true);if(delta<0&&req.body.confirmRemoval!==true&&Object.entries(model.cells).some(([address,cell])=>Number(address.match(/\d+$/)[0])===block.end&&cell.editable&&cell.value!==''&&cell.value!=null))fail('This row contains data. Confirm removal before deleting it.',409);const extraRows=validateRows({...latest.extraRows,[day]:(latest.extraRows?.[day]||0)+delta}),at=new Date().toISOString(),name=ctx.employee.nickname||ctx.employee.name||ctx.employee.position;
   const data={...latest,revision:latest.revision+1,layoutRevision:(latest.layoutRevision||0)+1,extraRows,formats:moveValues(latest.formats||{},block.end+(delta>0?1:0),delta,model),values:moveValues(latest.values,block.end+(delta>0?1:0),delta,model),updatedAt:at,updatedBy:name,history:[...(latest.history||[]),{at,name,action:(delta>0?'Added row to day ':'Removed row from day ')+day,cells:['A'+block.start]}].slice(-30)};database().prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(ctx.scope),'da',model.month,JSON.stringify(data));return data;
  })();live.publish(ctx.scope,'da',model.month);res.json({revision:saved.revision,layoutRevision:saved.layoutRevision,extraRows:saved.extraRows});
 }));
 app.get('/has-report-api/:kind/:month/updates',handler(async(req,res)=>{const ctx=authorize(req);const saved=read(ctx.scope,req.params.kind,req.params.month);res.json({scope:ctx.scope,revision:saved.revision,updatedBy:saved.updatedBy,daRevision:req.params.kind==='wwh'?daRevision(ctx.scope,req.params.month):0,rechargeRevision:req.params.kind==='wwh'?read(ctx.scope,'rechargeable',req.params.month).revision:0});}));
 app.get('/has-report-api/:kind/:month/stream',handler(async(req,res)=>{const ctx=authorize(req);reportMonth(req.params.month);live.subscribe(req,res,ctx);}));
 app.post('/has-report-api/:kind/:month/import',handler(async(req,res)=>{
  const {ctx,model}=await build(req);if(forms.kinds.includes(model.kind))fail('Excel import is unavailable for this form.');if(model.kind==='wwh')recharge.link(model,read(ctx.scope,'rechargeable',model.month));if(typeof req.body.file!=='string'||req.body.file.length>14000000)fail('Choose an Excel file up to 10 MB.');
  const Excel=excel(),workbook=new Excel.Workbook();await workbook.xlsx.load(Buffer.from(req.body.file,'base64'));const sheet=workbook.getWorksheet(model.sheetName);if(!sheet)fail('The workbook has no sheet for the selected month.');
  const expected=req.params.kind==='wwh'?'WEEK':'DATE';if(String(sheet.getCell(req.params.kind==='wwh'?'A3':'A5').text).trim()!==expected)fail('Choose the matching DA or WWH workbook.');
  const values={};for(const [address,cell] of Object.entries(model.cells))if(cell.editable&&!cell.webOnly){const source=sheet.getCell(address);let value=source.value;if(source.formula){if(cell.formulaAllowed)value='='+source.formula;else value=source.result??'';}if(value instanceof Date)value=(value.getTime()-Date.UTC(1899,11,30))/86400000;if(value?.richText)value=value.richText.map(t=>t.text).join('');if(value==null)value='';if(['string','number'].includes(typeof value))values[address]=value;}
  res.json(write(ctx,model,req.reportUser,{revision:req.body.revision,layoutRevision:req.body.layoutRevision||0,values},'Imported Excel'));
 }));
 // Fills the annual DA/WWH workbook of a scope (all monthly tabs) for Excel export.
 async function fillWorkbook(scope,model){
  const year=model.month.slice(0,4);
  // The originals are annual workbooks. Populate every monthly tab from this
  // Main Account's shared records, including the selected month's live totals.
  const hoursCache=new Map();
  for(let m=1;m<=12;m++){
   const month=year+'-'+String(m).padStart(2,'0');if(model.kind==='da')await ensureConfigFlights(scope,month);const stored=read(scope,model.kind,month),current=month===model.month?model:await scopedTemplate(model.kind,month,scope,stored.extraRows,hoursCache);
   apply(current,stored.values,true);const source=await linkDA(current,scope),results=calculate(current.cells),sheet=model.workbook.getWorksheet(current.sheetName);if(current!==model){prepareCalendar(sheet,model.kind,+year);if(model.kind==='da')applyExtraRows(sheet,stored.extraRows);}
   if(model.kind==='wwh')for(const row of [47,50,53])sheet.getCell('A'+row).value=row===47?'ADDITIONAL COMMENTS:':'COMMENTS:';
   const sourceName=month===model.month?'DA Source':'DA Source '+current.sheetName;
   if(source){const data=model.workbook.addWorksheet(sourceName,{state:'hidden'}),computed=calculate(source.cells);for(const [address,cell] of Object.entries(source.cells))if(!cell.webOnly)data.getCell(address).value=cell.formula?{formula:cell.formula,result:typeof computed[address]==='string'?{error:computed[address]}:computed[address]}:cell.value===''?null:cell.value;}
   // Template cells share style objects; clone before changing number formats.
   for(const [address,cell] of Object.entries(current.cells)){if(cell.webOnly)continue;if(cell.sourceFormula)sheet.getCell(address).value={formula:cell.sourceFormula.replaceAll("'DA Source'","'"+sourceName+"'"),result:typeof cell.value==='string'?{error:cell.value}:cell.value};else if(cell.formula)sheet.getCell(address).value={formula:cell.formula,result:typeof results[address]==='string'?{error:results[address]}:results[address]};else if(cell.linked||cell.editable||cell.accountLocked||model.kind==='wwh'&&['T4','U4','V4','W4','X4'].includes(address))sheet.getCell(address).value=cell.value===''?null:cell.value;if(cell.unit)sheet.getCell(address).style={...sheet.getCell(address).style,numFmt:cell.numFmt};if(cell.type==='time')sheet.getCell(address).style={...sheet.getCell(address).style,numFmt:'hh:mm'};if(cell.monthLabel)monthFormat(sheet.getCell(address),current.sheetName);}
   // Cells in different dates can share template styles; band each cell independently.
   if(model.kind==='da')for(const day of current.days)for(let row=day.start;row<=day.end;row++)for(let column=1;column<=13;column++){const cell=sheet.getCell(row,column);cell.style={...cell.style,fill:{type:'pattern',pattern:'solid',fgColor:{argb:day.day%2?'FFFFFFFF':'FFEDF5FF'}}};}
   require('./hasReportFormatting').apply(sheet,stored.formats);if(model.kind==='da'){const summary=model.workbook.getWorksheet('Summary Page'),value=results['M'+current.rows];summary.getCell(m,2).value={formula:current.sheetName+'!M'+current.rows,result:typeof value==='string'?{error:value}:value};}
  }
  model.workbook.calcProperties.fullCalcOnLoad=true;
 }
 // FIN download: the DA Excel of any scope, without switching the workspace account.
 async function exportDa(scope,month){
  await ensureConfigFlights(scope,month);const saved=read(scope,'da',month),model=await exportTemplate('da',month,scope,saved.extraRows);await fillWorkbook(scope,model);
  const filename=((require('../public/report-filename')(scope,'da',month)||`DA_${scope.station}_${scope.account}_${month}.xlsx`).replace(/\.xlsx$/,'')+(scope.part?'_'+scope.part:''))+'.xlsx';
  return {bytes:await exportWorkbook(model.workbook,model.sheetName),filename};
 }
 app.get('/has-report-api/:kind/:month/export',handler(async(req,res)=>{
  const {ctx,model}=await build(req,true),year=model.month.slice(0,4),filename=(require('../public/report-filename')(ctx.scope,model.kind,model.month)||`${model.kind.toUpperCase()}_${ctx.scope.station}_${ctx.scope.account}_${model.month}.xlsx`).replace(/\.xlsx$/,'')+(ctx.scope.part?'_'+ctx.scope.part:'');
  if(forms.kinds.includes(model.kind)){apply(model,read(ctx.scope,model.kind,model.month).values,true);model.formats=read(ctx.scope,model.kind,model.month).formats||{};const bytes=await forms.exportForm(model),latest=authorize(req);if(key(latest.scope)!==key(ctx.scope))fail('Account access changed.',403);return res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').attachment(model.kind+'_'+ctx.scope.station+'_'+ctx.scope.account+'_'+model.month+'.xlsx').send(bytes);}
  await fillWorkbook(ctx.scope,model);
  const bytes=await exportWorkbook(model.workbook,model.sheetName),latest=authorize(req);if(key(latest.scope)!==key(ctx.scope))fail('Account access changed.',403);res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').attachment(filename+'.xlsx').send(bytes);
 }));
 const muEmailImporter=require('./hasMuEmail').createImporter({database,read,key,template:readTemplate,live,schedule:()=>{try{const row=pbbDb.prepare('SELECT data FROM has_pbb_schedule WHERE singleton=1').get();return row?JSON.parse(row.data).pairs||[]:[];}catch{return [];}}});
 const wheelchairMailer=require('./hasWheelchairMail').createMailer({database,read,template:readTemplate});
 return {context,financeSource:require('./financeSource').createFinanceSource({database,read,template:readTemplate,scopedTemplate,exportTemplate,apply,linkDA}),onDaChange(listener){daListeners.add(listener);return ()=>daListeners.delete(listener);},resolvePdfTime:require('./hasPbbReportTime').createPdfTimeReader({read,template:readTemplate}),syncFlightTime:require('./hasPbbReportTime').createFlightTimeWriter({database,read,key,template:readTemplate,live,ensureFlights:ensureConfigFlights}),startWheelchairMail:()=>{wheelchairMailer.start();muEmailImporter.start();},close(){muEmailImporter.close();templateCache.close();daListeners.clear();wheelchairMailer.close();live.close();if(ownsDatabase&&db?.open)db.close();db=undefined;ownsDatabase=false;}};
}
module.exports={access,template,registerHasReports};
