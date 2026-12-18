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
const daSplit=require('./hasDaSplit');
// Flight numbers compare without spaces or leading zeros: LH0452 = LH 452 = LH452.
const flightKey=value=>{const v=String(value??'').replace(/\s/g,'').toUpperCase(),m=v.match(/^([A-Z0-9]{2}?)(\d{1,4})([A-Z]?)$/);return m?m[1]+Number(m[2])+m[3]:v;};
const FLIGHT=/^[A-Z0-9]{2}\d{1,4}[A-Z]?$/;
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
 const normalized=clean(text),start=normalized.search(/(?:^|\n)\s*(?:MVT\s*\n|\/*\s*E T A B|[A-Z0-9]{2}\d{1,4}\/\d{2}[A-Z]{3})/),body=(start>=0?normalized.slice(start):normalized).split(/REGARDS|\nON .+WROTE:/)[0],title=clean(subject),out=[];
 if(/\bMVT\b/.test(title)&&/^\s*MVT\b/m.test(body)){
  // Header: FLIGHT/DD.REGISTRATION.STATION (e.g. MU586/14.B2002.LAX, LH452/14.DAIMA.LAX); the station is where the movement happened.
  const h=body.match(/(?:^|\n)\s*([A-Z0-9]{2}\d{1,4}[A-Z]?)\/(\d{2})\.\s*(B[.\-]?[0-9][0-9A-Z]{3,4}|[A-Z0-9][A-Z0-9\-]{2,7})\.?\s*([A-Z]{3})\b/);if(!h)return [];
  const sm=title.match(new RegExp('\\b'+h[1]+'[\\s/]+(\\d{2})([A-Z]{3})\\b')),date=dateFor(h[2],sm?.[1]===h[2]?sm[2]:null,Number(received));if(!date)return [];
  const actual=body.match(/\b(AA|AD)\s*(\d{4}|\d{6})\s*\/\s*(\d{4}|\d{6})\b/);if(!actual)return [];
  const a=utcTime(actual[2],date),b=utcTime(actual[3],date);if(!a||!b)return [];
  const arrival=actual[1]==='AA',fields=arrival?{F:b.time}:{H:a.time,I:b.time};
  // Passenger count is only recorded for departures; arrival PAX is not written to the DA.
  const pax=!arrival&&body.match(/\bPX\s*(\d{1,3})\b/);if(pax)fields.K=+pax[1];
  const delay=parseDelay(body);if(delay)fields.J=delay;const hasDelay=delayEntries(body).some(e=>e.has);
  out.push({flightNo:h[1],station:h[4],date:arrival?b.date:a.date,fields,notes:{registration:/^B[.\-]?\d/.test(h[3])?'B-'+h[3].replace(/^B[.\-]?/,''):h[3],...(arrival?{touchdown:a.time}: {})},kind:'MVT',hasDelay});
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
async function dayFilled({read,template,schedule,scope,date,empty=false}){
 const weekday=new Date(date+'T12:00:00Z').getUTCDay()||7,normalize=value=>String(value??'').replace(/\s/g,'').toUpperCase();
 const legs=(schedule()||[]).filter(p=>p.station===scope.station&&p.account===scope.account).flatMap(p=>[['F',p.inbound],['H',p.outbound]]).filter(([,leg])=>leg?.flightNo&&leg.days?.includes(weekday)&&daSplit.belongs(scope,leg.flightNo));
 if(!legs.length)return empty;
 const month=date.slice(0,7),saved=read(scope,'da',month),model=await template('da',month,scope,saved.extraRows),day=model.days.find(d=>d.day===+date.slice(8));if(!day)return false;
 const value=address=>saved.values?.[address]??model.cells[address]?.value,rows=[];for(let r=day.start;r<=day.end;r++)rows.push(r);
 for(const [column,leg] of legs){const matches=rows.filter(r=>flightKey(value('C'+r))===flightKey(leg.flightNo));if(matches.length!==1||blank(value(column+matches[0])))return false;}
 return rows.every(r=>!FLIGHT.test(normalize(value('C'+r)))||blank(value('G'+r))||!blank(value('H'+r)));
}
function createImporter({database,read,key,template,live,schedule=()=>[],getClient=()=>require('./hasPbbGmail').getClient(),now=Date.now,mailbox=process.env.HAS_MU_EMAIL_MAILBOX||require('./hasPbbGmail').sender,log=console.log,restWhenFilled=false}){
 let timer,busy=false,filled=null,labelsOffUntil=0;
 // Each imported MVT email gets the STATION/MVT/ACCOUNT Gmail label of the Flight Config account it was matched to,
 // so labels follow Flight Config without Gmail filters. Needs the gmail.modify scope; without it labelling pauses for 6 h.
 async function labelMessage(gmail,userId,m,names,cache){
  if(!names.size||now()<labelsOffUntil)return;
  try{
   if(!cache.map){const r=await gmail.users.labels.list({userId},{timeout:15000});cache.map=new Map((r.data.labels||[]).map(l=>[l.name,l.id]));}
   const ids=[];for(const name of names){let id=cache.map.get(name);if(!id){const r=await gmail.users.labels.create({userId,requestBody:{name,labelListVisibility:'labelShow',messageListVisibility:'show'}},{timeout:15000});id=r.data.id;cache.map.set(name,id);}ids.push(id);}
   // Labelled MVT emails skip the inbox (archived), like a Gmail filter with "Skip the Inbox" (LAKE, 2026-12-18).
   const add=ids.filter(id=>!(m.labelIds||[]).includes(id)),remove=(m.labelIds||[]).includes('INBOX')?['INBOX']:[];if(add.length||remove.length)await gmail.users.messages.modify({userId,id:m.id,requestBody:{addLabelIds:add,removeLabelIds:remove}},{timeout:15000});
  }catch(e){const status=e.code||e.status||e.response?.status;if(status===403||status===401){labelsOffUntil=now()+6*3600000;log('MVT labels: Gmail permission to label mail is missing ('+String(e.message||'').slice(0,120)+'); labelling paused.');}else console.error('MVT labels:',m.id,e.message);}
 }
 const labelName=scope=>scope.station+'/MVT/'+scope.account;
 const MU={station:'LAX',account:'MU'};
 // The DA account comes from Flight Config: the pair at the MVT's station whose inbound or outbound flight matches.
 function scopeOf(record){
  const flight=flightKey(record.flightNo),station=record.station||'LAX',pair=(schedule()||[]).find(p=>p.station===station&&[p.inbound,p.outbound].some(leg=>leg?.flightNo&&flightKey(leg.flightNo)===flight));
  if(pair)return daSplit.scopeForFlight({station:pair.station,account:pair.account},record.flightNo);
  return station==='LAX'&&/^MU\d/.test(flight)?MU:null;
 }
 async function apply(record,id,received){
  database().exec('CREATE TABLE IF NOT EXISTS has_mu_email_scopes(scope TEXT PRIMARY KEY,at INTEGER NOT NULL)');
  const scope=scopeOf(record);if(!scope)throw Object.assign(Error('No Flight Config account for '+record.flightNo+' at '+(record.station||'LAX')),{unmatched:true});
  const month=record.date.slice(0,7),snapshot=read(scope,'da',month),model=await template('da',month,scope,snapshot.extraRows);
  return database().transaction(()=>{
   const latest=read(scope,'da',month);if((latest.layoutRevision||0)!==(snapshot.layoutRevision||0))throw Error('DA layout changed; retry later');
   const db=database(),event='delay-v3|'+id+'|'+record.flightNo+'|'+record.date;
   if(db.prepare('SELECT 1 FROM has_mu_email_events WHERE id=?').get(event))return;
   const values={...latest.values},value=a=>values[a]??model.cells[a]?.value,day=model.days.find(d=>d.day===+record.date.slice(8));if(!day)throw Error('DA date unavailable');
   const matches=[];for(let r=day.start;r<=day.end;r++)if(flightKey(value('C'+r))===flightKey(record.flightNo))matches.push(r);
   if(matches.length>1)throw Error('Ambiguous DA flight rows');
   let row=matches[0];if(row===undefined)for(let r=day.start;r<=day.end;r++)if('CDEFGHIJKOP'.split('').every(c=>value(c+r)==null||value(c+r)==='')){row=r;break;}
   if(row===undefined)throw Error('No empty DA row');
   const changed=[],put=(a,v)=>{if(value(a)!==v){values[a]=v;changed.push(a);}};if(matches[0]===undefined)put('C'+row,record.flightNo);
   for(const [column,v] of Object.entries(record.fields)){
    const sourceKey=(scope===MU?'':scope.station+'|')+record.date+'|'+flightKey(record.flightNo)+'|'+column,old=db.prepare('SELECT * FROM has_mu_email_sources WHERE id=?').get(sourceKey),current=value(column+row);
    if(old&&(old.received>received||old.received===received&&old.message>=id))continue;
    // Preserve edits made by staff or signed checklists after an email import.
    if(current!=null&&current!==''&&(!old||String(current)!==old.value))continue;
    put(column+row,v);db.prepare('INSERT OR REPLACE INTO has_mu_email_sources VALUES(?,?,?,?,?)').run(sourceKey,received,id,record.kind,String(v));
   }
   let departures=0;for(let r=day.start;r<=day.end;r++)if(FLIGHT.test(String(value('C'+r)||'').replace(/\s/g,'').toUpperCase())&&['H','I','K'].every(c=>value(c+r)!=null&&value(c+r)!==''))departures++;
   if(departures)put('L'+day.start,departures);
   // HAS Delay (M): one per flight in the day whose delay code is a HAS code (11–19, 31). Never lowered here, so a manual count stays.
   let hasDelays=0;for(let r=day.start;r<=day.end;r++)if(delayCodes.hasDelayIn(value('J'+r)))hasDelays++;
   const currentHas=Number(value('M'+day.start));if(hasDelays&&!(Number.isFinite(currentHas)&&currentHas>=hasDelays&&String(value('M'+day.start)).trim()!==''))put('M'+day.start,hasDelays);
   if(changed.length){const at=new Date(now()).toISOString(),data={...latest,values,revision:latest.revision+1,updatedAt:at,updatedBy:'MVT Email',history:[...(latest.history||[]),{at,name:'MVT Email',action:record.kind+' '+record.flightNo+' '+record.date,cells:changed}].slice(-30)};db.prepare('INSERT OR REPLACE INTO has_reports VALUES(?,?,?,?)').run(key(scope),'da',month,JSON.stringify(data));}
   db.prepare('INSERT INTO has_mu_email_events VALUES(?)').run(event);db.prepare('INSERT OR REPLACE INTO has_mu_email_scopes VALUES(?,?)').run(JSON.stringify(scope),now());return changed.length?scope:0;
  })();
 }
 // Gmail is not searched again for the rest of the day once today's DA has been filled for an hour.
 // Resting once the day's DA is full is off by default: the import also labels and archives MVT mail, which must keep up all day (LAKE, 2026-12-18).
 function resting(){if(!restWhenFilled)return false;const today=localDate(now());return filled?.date===today&&now()-filled.since>=DONE_GRACE_MS;}
 async function checkFilled(){
  const today=localDate(now());
  // Every account that received an MVT import in the last 3 days (and LAX/MU) must have today's DA filled.
  let done=false;try{
   let scopes=[MU];try{database().exec('CREATE TABLE IF NOT EXISTS has_mu_email_scopes(scope TEXT PRIMARY KEY,at INTEGER NOT NULL)');scopes=[MU,...database().prepare('SELECT scope FROM has_mu_email_scopes WHERE at>=?').all(now()-3*86400000).map(r=>JSON.parse(r.scope)).filter(s=>daSplit.storageKey(s)!==daSplit.storageKey(MU))];}catch{}
   const results=[];for(const scope of scopes)results.push(await dayFilled({read,template,schedule,scope,date:today,empty:null}));
   done=results.some(r=>r===true)&&results.every(r=>r!==false);
  }catch(e){console.error('MU email day check:',e.message);}
  if(!done){filled=null;return;}
  if(filled?.date!==today){filled={date:today,since:now()};log('MU email import: '+today+' DA is filled'+(restWhenFilled?'; Gmail search stops after one more hour.':'; Gmail is still checked every 10 minutes.'));}
 }
 async function tick(){if(busy)return;busy=true;try{
  // While resting, re-check the DA (no Gmail) so a cleared actual time resumes the import.
  if(resting()){await checkFilled();if(resting())return;}
  const db=database();db.exec('CREATE TABLE IF NOT EXISTS has_mu_email_events(id TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS has_mu_email_sources(id TEXT PRIMARY KEY,received INTEGER,message TEXT,kind TEXT,value TEXT); CREATE TABLE IF NOT EXISTS has_mu_email_seen2(id TEXT PRIMARY KEY,at INTEGER NOT NULL,parser TEXT); CREATE TABLE IF NOT EXISTS has_mu_email_scopes(scope TEXT PRIMARY KEY,at INTEGER NOT NULL)');
  db.prepare('DELETE FROM has_mu_email_seen2 WHERE at<?').run(now()-SEEN_DAYS*86400000);
  const {gmail,userId}=await getClient(),profile=await gmail.users.getProfile({userId},{timeout:15000});if(profile.data.emailAddress?.toLowerCase()!==mailbox.toLowerCase())throw Error('MU email mailbox does not match configured account');
  const messages=[];let pageToken;
  do{const r=await gmail.users.messages.list({userId,q:'in:anywhere -in:spam -in:trash newer_than:7d subject:MVT',maxResults:100,...(pageToken?{pageToken}:{})},{timeout:15000});messages.push(...(r.data.messages||[]));pageToken=r.data.nextPageToken;}while(pageToken);
  // A message whose records were all imported is not downloaded again (email content never changes).
  const seen=db.prepare('SELECT 1 FROM has_mu_email_seen2 WHERE id=? AND (parser IS NULL OR parser=?)'),full=[];for(const m of messages){if(seen.get(m.id,PARSER_VERSION))continue;const r=await gmail.users.messages.get({userId,id:m.id,format:'full'},{timeout:15000});full.push(r.data);}
  full.sort((a,b)=>Number(a.internalDate)-Number(b.internalDate)||a.id.localeCompare(b.id));const labelCache={};
  for(const m of full){const subject=m.payload?.headers?.find(h=>h.name.toLowerCase()==='subject')?.value||'';let complete=true;const body=mailBody(m.payload),records=parseEmail(subject,body,m.internalDate);
   // An MVT email the parser cannot read is retried when PARSER_VERSION changes; its first lines are logged once.
   if(!records.length)log('MU email import: no flight read from "'+subject.slice(0,80)+'" '+m.id+' · '+clean(body).replace(/\s+/g,' ').trim().slice(0,160));
   const names=new Set(records.map(scopeOf).filter(Boolean).map(labelName));await labelMessage(gmail,userId,m,names,labelCache);
   for(const record of records){try{const changed=await apply(record,m.id,Number(m.internalDate));if(changed)live.publish(changed,'da',record.date.slice(0,7));}catch(e){if(e.unmatched){log('MVT import: '+e.message);continue;}complete=false;console.error('MU email flight import:',record.flightNo,record.date,e.message);}}
   if(complete)db.prepare('INSERT OR REPLACE INTO has_mu_email_seen2 VALUES(?,?,?)').run(m.id,now(),records.length?null:PARSER_VERSION);}
  await checkFilled();
 }catch(e){console.error('MU email import:',e.message);}finally{busy=false;}}
 return {tick,apply,resting,start(){if(timer)return;void tick();timer=setInterval(()=>void tick(),600000);timer.unref?.();},close(){clearInterval(timer);timer=null;}};
}
module.exports={parseEmail,parseDelay,delayEntries,utcTime,createImporter,dayFilled};

