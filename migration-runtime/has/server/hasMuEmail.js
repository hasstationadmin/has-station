const {mailBody}=require('./pbbEtab');
const MONTHS='JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
const ZONE='America/Los_Angeles';
const clean=s=>String(s||'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/\r/g,'').toUpperCase();
function dateFor(day,month,received){
 const ref=new Date(received),candidates=[];
 for(let y=ref.getUTCFullYear()-1;y<=ref.getUTCFullYear()+1;y++)for(let m=0;m<12;m++){
  if(month&&MONTHS[m]!==month)continue;
  const d=new Date(Date.UTC(y,m,+day,12));if(d.getUTCMonth()===m)candidates.push(d);
 }
 candidates.sort((a,b)=>Math.abs(a-ref)-Math.abs(b-ref));
 return candidates[0]&&Math.abs(candidates[0]-ref)<20*86400000?candidates[0].toISOString().slice(0,10):null;
}
function utcTime(raw,date){
 const m=String(raw).match(/^(?:(\d{2}))?(\d{2})(\d{2})$/);if(!m||+m[2]>23||+m[3]>59)return null;
 let d=new Date(date+'T12:00:00Z');
 if(m[1]){const options=[-1,0,1].map(n=>new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+n,+m[1],+m[2],+m[3]))).filter(v=>v.getUTCDate()===+m[1]);options.sort((a,b)=>Math.abs(a-d)-Math.abs(b-d));d=options[0];if(!d)return null;}
 else d=new Date(date+'T'+m[2]+':'+m[3]+':00Z');
 const p=new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d),get=k=>p.find(v=>v.type===k).value;
 return {date:['year','month','day'].map(get).join('-'),time:get('hour')+':'+get('minute')};
}
const delayCodes=require('../public/has-delay-codes');
// MVT delay line: DL<code>[/<code>]/<hhmm>[/<hhmm>], also "DL 11/0015", sub-codes (31A), alpha codes (PD) and EDL.
function delayEntries(body){
 const reasons=new Map(),entries=[];
 for(const m of body.matchAll(/(?:^|\n)\s*(?:SI\s+)?(\d{2})[A-Z]?\s*[-:]\s*([^\n]+)/g))reasons.set(m[1],m[2].trim());
 for(const m of body.matchAll(/(?:^|\n)[ \t]*E?DL[ \t]*([0-9A-Z]+(?:[ \t]*\/[ \t]*[0-9A-Z]+)*)/g)){
  const parts=m[1].replace(/\s/g,'').split('/'),codes=[],durations=[];
  for(const part of parts){if(/^\d{4}$/.test(part))durations.push(part);else if(delayCodes.numeric(part))codes.push(/^\d/.test(part)?part:delayCodes.numeric(part));}
  if(!codes.length||durations.length>codes.length)continue;
  codes.forEach((code,i)=>{const t=durations[i];let minutes=null;if(t){if(+t.slice(2)>59)return;minutes=Number(t.slice(0,2))*60+Number(t.slice(2));}const number=delayCodes.numeric(code);entries.push({code,number,minutes,reason:reasons.get(number)||'',has:delayCodes.isHas(number)});});
 }
 return entries;
}
function parseDelay(body){
 const delays=delayEntries(body).map((e,i)=>(e.minutes===null?'':String(e.minutes).padStart(2,'0')+(i?' MINS':'')+' ')+'ON '+e.code+(e.reason?' '+e.reason:''));
 return delays.length?'DELAY '+delays.join(', '):'';
}
function parseEmail(subject,text,received){
 if(!Number.isFinite(Number(received)))return [];
 const normalized=clean(text),start=normalized.search(/(?:^|\n)\s*(?:MVT\s*\n|\/*\s*E T A B|MU\d{3,4}\/\d{2}[A-Z]{3})/),body=(start>=0?normalized.slice(start):normalized).split(/REGARDS|\nON .+WROTE:/)[0],title=clean(subject),out=[];
 if(/\bMVT\b/.test(title)&&/^\s*MVT\b/m.test(body)){
  const h=body.match(/\b(MU\d{3,4})\/(\d{2})\.\s*B[.\-]?([0-9][0-9A-Z]{3,4})\.?\s*([A-Z]{3})\b/);if(!h||h[4]!=='LAX')return [];
  const sm=title.match(/\bMU\d{3,4}[\s/]+(\d{2})([A-Z]{3})\b/),date=dateFor(h[2],sm?.[1]===h[2]?sm[2]:null,Number(received));if(!date)return [];
  const actual=body.match(/\b(AA|AD)\s*(\d{4}|\d{6})\s*\/\s*(\d{4}|\d{6})\b/);if(!actual)return [];
  const a=utcTime(actual[2],date),b=utcTime(actual[3],date);if(!a||!b)return [];
  const arrival=actual[1]==='AA',fields=arrival?{F:b.time}:{H:a.time,I:b.time};
  // Passenger count is only recorded for departures; arrival PAX is not written to the DA.
  const pax=!arrival&&body.match(/\bPX\s*(\d{1,3})\b/);if(pax)fields.K=+pax[1];
  const delay=parseDelay(body);if(delay)fields.J=delay;const hasDelay=delayEntries(body).some(e=>e.has);
  out.push({flightNo:h[1],date:arrival?b.date:a.date,fields,notes:{registration:'B-'+h[3],...(arrival?{touchdown:a.time}: {})},kind:'MVT',hasDelay});
 }
 return out;
}
// Bump when parseEmail reads more formats: emails it could not read before are downloaded again once.
const DONE_GRACE_MS=3600000,SEEN_DAYS=8,PARSER_VERSION='2026-12-17';
const blank=value=>value==null||String(value).trim()==='';
const localDate=at=>new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
// Today's DA is filled when every configured arrival has its actual arrival (F) and every configured
// departure, and any other row with an STD, has its actual departure (H). With no configured flight
// that day, or a flight that never departs, the day stays open and email keeps being imported.
async function dayFilled({read,template,schedule,scope,date}){
 const weekday=new Date(date+'T12:00:00Z').getUTCDay()||7,normalize=value=>String(value??'').replace(/\s/g,'').toUpperCase();
 const legs=(schedule()||[]).filter(p=>p.station===scope.station&&p.account===scope.account).flatMap(p=>[['F',p.inbound],['H',p.outbound]]).filter(([,leg])=>leg?.flightNo&&leg.days?.includes(weekday));
 if(!legs.length)return false;
 const month=date.slice(0,7),saved=read(scope,'da',month),model=await template('da',month,scope,saved.extraRows),day=model.days.find(d=>d.day===+date.slice(8));if(!day)return false;
 const value=address=>saved.values?.[address]??model.cells[address]?.value,rows=[];for(let r=day.start;r<=day.end;r++)rows.push(r);
 for(const [column,leg] of legs){const matches=rows.filter(r=>normalize(value('C'+r))===normalize(leg.flightNo));if(matches.length!==1||blank(value(column+matches[0])))return false;}
 return rows.every(r=>!/^MU\d{3,4}$/.test(normalize(value('C'+r)))||blank(value('G'+r))||!blank(value('H'+r)));
}
function createImporter({database,read,key,template,live,schedule=()=>[],getClient=()=>require('./hasPbbGmail').getClient(),now=Date.now,mailbox=process.env.HAS_MU_EMAIL_MAILBOX||require('./hasPbbGmail').sender,log=console.log}){
 let timer,busy=false,filled=null;
 const scope={station:'LAX',account:'MU'};
 async function apply(record,id,received){
  const month=record.date.slice(0,7),snapshot=read(scope,'da',month),model=await template('da',month,scope,snapshot.extraRows);
  return database().transaction(()=>{
   const latest=read(scope,'da',month);if((latest.layoutRevision||0)!==(snapshot.layoutRevision||0))throw Error('DA layout changed; retry later');
   const db=database(),event='delay-v3|'+id+'|'+record.flightNo+'|'+record.date;
   if(db.prepare('SELECT 1 FROM has_mu_email_events WHERE id=?').get(event))return;
   const values={...latest.values},value=a=>values[a]??model.cells[a]?.value,day=model.days.find(d=>d.day===+record.date.slice(8));if(!day)throw Error('DA date unavailable');
   const matches=[];for(let r=day.start;r<=day.end;r++)if(String(value('C'+r)||'').replace(/\s/g,'').toUpperCase()===record.flightNo)matches.push(r);
   if(matches.length>1)throw Error('Ambiguous DA flight rows');
   let row=matches[0];if(row===undefined)for(let r=day.start;r<=day.end;r++)if('CDEFGHIJKOP'.split('').every(c=>value(c+r)==null||value(c+r)==='')){row=r;break;}
   if(row===undefined)throw Error('No empty DA row');
   const changed=[],put=(a,v)=>{if(value(a)!==v){values[a]=v;changed.push(a);}};put('C'+row,record.flightNo);
   for(const [column,v] of Object.entries(record.fields)){
    const sourceKey=record.date+'|'+record.flightNo+'|'+column,old=db.prepare('SELECT * FROM has_mu_email_sources WHERE id=?').get(sourceKey),current=value(column+row);
    if(old&&(old.received>received||old.received===received&&old.message>=id))continue;
    // Preserve edits made by staff or signed checklists after an email import.
    if(current!=null&&current!==''&&(!old||String(current)!==old.value))continue;
    put(column+row,v);db.prepare('INSERT OR REPLACE INTO has_mu_email_sources VALUES(?,?,?,?,?)').run(sourceKey,received,id,record.kind,String(v));
   }
   let departures=0;for(let r=day.start;r<=day.end;r++)if(/^MU\d{3,4}$/.test(String(value('C'+r)||''))&&['G','H'].some(c=>value(c+r)!=null&&value(c+r)!==''))departures++;
   if(departures)put('L'+day.start,departures);
   // HAS Delay (M): one per flight in the day whose delay code is a HAS code (11–19, 31). Never lowered here, so a manual count stays.
   let hasDelays=0;for(let r=day.start;r<=day.end;r++)if(delayCodes.hasDelayIn(value('J'+r)))hasDelays++;
   const currentHas=Number(value('M'+day.start));if(hasDelays&&!(Number.isFinite(currentHas)&&currentHas>=hasDelays&&String(value('M'+day.start)).trim()!==''))put('M'+day.start,hasDelays);
   if(changed.length){const at=new Date(now()).toISOString(),data={...latest,values,revision:latest.revision+1,updatedAt:at,updatedBy:'MU Email',history:[...(latest.history||[]),{at,name:'MU Email',action:record.kind+' '+record.flightNo+' '+record.date,cells:changed}].slice(-30)};db.prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(scope),'da',month,JSON.stringify(data));}
   db.prepare('INSERT INTO has_mu_email_events VALUES(?)').run(event);return changed.length;
  })();
 }
 // Gmail is not searched again for the rest of the day once today's DA has been filled for an hour.
 function resting(){const today=localDate(now());return filled?.date===today&&now()-filled.since>=DONE_GRACE_MS;}
 async function checkFilled(){
  const today=localDate(now());
  let done=false;try{done=await dayFilled({read,template,schedule,scope,date:today});}catch(e){console.error('MU email day check:',e.message);}
  if(!done){filled=null;return;}
  if(filled?.date!==today){filled={date:today,since:now()};log('MU email import: '+today+' DA is filled; Gmail search stops after one more hour.');}
 }
 async function tick(){if(busy)return;busy=true;try{
  // While resting, re-check the DA (no Gmail) so a cleared actual time resumes the import.
  if(resting()){await checkFilled();if(resting())return;}
  const db=database();db.exec('CREATE TABLE IF NOT EXISTS has_mu_email_events(id TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS has_mu_email_sources(id TEXT PRIMARY KEY,received INTEGER,message TEXT,kind TEXT,value TEXT); CREATE TABLE IF NOT EXISTS has_mu_email_seen2(id TEXT PRIMARY KEY,at INTEGER NOT NULL,parser TEXT)');
  db.prepare('DELETE FROM has_mu_email_seen2 WHERE at<?').run(now()-SEEN_DAYS*86400000);
  const {gmail,userId}=await getClient(),profile=await gmail.users.getProfile({userId},{timeout:15000});if(profile.data.emailAddress?.toLowerCase()!==mailbox.toLowerCase())throw Error('MU email mailbox does not match configured account');
  const messages=[];let pageToken;
  do{const r=await gmail.users.messages.list({userId,q:'in:anywhere -in:spam -in:trash newer_than:7d subject:MVT',maxResults:100,...(pageToken?{pageToken}:{})},{timeout:15000});messages.push(...(r.data.messages||[]));pageToken=r.data.nextPageToken;}while(pageToken);
  // A message whose records were all imported is not downloaded again (email content never changes).
  const seen=db.prepare('SELECT 1 FROM has_mu_email_seen2 WHERE id=? AND (parser IS NULL OR parser=?)'),full=[];for(const m of messages){if(seen.get(m.id,PARSER_VERSION))continue;const r=await gmail.users.messages.get({userId,id:m.id,format:'full'},{timeout:15000});full.push(r.data);}
  full.sort((a,b)=>Number(a.internalDate)-Number(b.internalDate)||a.id.localeCompare(b.id));
  for(const m of full){const subject=m.payload?.headers?.find(h=>h.name.toLowerCase()==='subject')?.value||'';let complete=true;const body=mailBody(m.payload),records=parseEmail(subject,body,m.internalDate);
   // An MVT email the parser cannot read is retried when PARSER_VERSION changes; its first lines are logged once.
   if(!records.length)log('MU email import: no LAX MU flight read from "'+subject.slice(0,80)+'" '+m.id+' · '+clean(body).replace(/\s+/g,' ').trim().slice(0,160));
   for(const record of records){try{if(await apply(record,m.id,Number(m.internalDate)))live.publish(scope,'da',record.date.slice(0,7));}catch(e){complete=false;console.error('MU email flight import:',record.flightNo,record.date,e.message);}}
   if(complete)db.prepare('INSERT OR REPLACE INTO has_mu_email_seen2 VALUES(?,?,?)').run(m.id,now(),records.length?null:PARSER_VERSION);}
  await checkFilled();
 }catch(e){console.error('MU email import:',e.message);}finally{busy=false;}}
 return {tick,apply,resting,start(){if(timer)return;void tick();timer=setInterval(()=>void tick(),600000);timer.unref?.();},close(){clearInterval(timer);timer=null;}};
}
module.exports={parseEmail,parseDelay,delayEntries,utcTime,createImporter,dayFilled};

