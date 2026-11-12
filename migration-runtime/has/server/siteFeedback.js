const crypto = require('node:crypto');
const recipient = 'lake.xia@hallmark-aviation.com';
const types = new Set(['issue', 'suggestion', 'request', 'other']);
const fail = (message, status = 400) => { throw Object.assign(Error(message), {status}); };
const encoded = value => Buffer.from(value, 'utf8').toString('base64').match(/.{1,76}/g)?.join('\r\n') || '';
const subjectFor = feedback => `[HAS Feedback ${feedback.id}] ${feedback.title}`;

function validate(body) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.id || '')) fail('Invalid feedback reference.');
  const text = (value, max, label) => {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)) fail(`Enter a valid ${label}.`);
    return value.trim();
  };
  if (!types.has(body.type)) fail('Choose a feedback type.');
  const title = text(body.title, 120, 'title');
  if (/[\r\n]/.test(title)) fail('Enter a single-line title.');
  const details = text(body.details, 500, 'description');
  let page = '/';
  try { const url = new URL(body.page || '/', 'https://has-station.com'); if (url.origin === 'https://has-station.com') page = url.pathname.slice(0, 300); } catch {}
  if (!Array.isArray(body.attachments || []) || (body.attachments || []).length > 3) fail('Attach up to three files.');
  let size = 0;
  const attachments = (body.attachments || []).map(file => {
    if (typeof file.data !== 'string' || file.data.length > 7 * 1024 * 1024 || !/^[A-Za-z0-9+/]*={0,2}$/.test(file.data)) fail('Invalid attachment.');
    const bytes = Buffer.from(file.data, 'base64'); size += bytes.length;
    const valid = file.type === 'image/png' && bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')) || file.type === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 || file.type === 'application/pdf' && bytes.subarray(0,5).toString() === '%PDF-' || file.type === 'image/webp' && bytes.subarray(0,4).toString() === 'RIFF' && bytes.subarray(8,12).toString() === 'WEBP';
    if (!valid || !bytes.length || size > 5 * 1024 * 1024) fail('Attach PNG, JPEG, WebP or PDF files totaling up to 5 MB.');
    const name = String(file.name || 'attachment').replace(/[^A-Za-z0-9._ -]/g,'_').slice(0,100);
    return {name, type:file.type, data:bytes.toString('base64')};
  });
  return {id:body.id, type:body.type, title, details, page, attachments};
}

function mime(feedback) {
  const boundary = 'has_feedback_' + feedback.id;
  const sender = require('./hasPbbGmail').sender;
  const text = [`Feedback type: ${feedback.type}`, `Title: ${feedback.title}`, '', feedback.details, '', `Submitted by: ${feedback.author.name}`, `Email: ${feedback.author.email}`, `Station / Account: ${feedback.author.station} / ${feedback.author.account}`, `Page: https://has-station.com${feedback.page}`, `Submitted at: ${feedback.at}`, `Reference: ${feedback.id}`].join('\n');
  const headers = [`From: HAS Station <${sender}>`, `To: ${recipient}`, `Subject: =?UTF-8?B?${Buffer.from(subjectFor(feedback)).toString('base64')}?=`, `Message-ID: <has-feedback-${feedback.id}@has-station.com>`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${boundary}"`, '', `--${boundary}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', encoded(text)];
  for (const file of feedback.attachments) headers.push(`--${boundary}`, `Content-Type: ${file.type}`, `Content-Disposition: attachment; filename="${file.name}"`, 'Content-Transfer-Encoding: base64', '', file.data.match(/.{1,76}/g).join('\r\n'));
  headers.push(`--${boundary}--`);
  return headers.join('\r\n');
}

function createSender(getClient = () => require('./hasPbbGmail').getClient()) {
  return async feedback => {
    const {gmail, userId} = await getClient();
    const profile = await gmail.users.getProfile({userId}, {timeout:10000});
    if (profile.data.emailAddress?.toLowerCase() !== require('./hasPbbGmail').sender) throw Error('Feedback sender authorization is unavailable.');
    const existing = await gmail.users.messages.list({userId, q:`in:sent to:${recipient} subject:${feedback.id}`, maxResults:10}, {timeout:10000});
    for (const item of existing.data.messages || []) {
      const message = await gmail.users.messages.get({userId, id:item.id, format:'metadata', metadataHeaders:['Subject','To']}, {timeout:10000});
      const headers = Object.fromEntries((message.data.payload?.headers || []).map(header => [header.name.toLowerCase(),header.value]));
      const subject = String(headers.subject || '').replace(/=\?UTF-8\?B\?([^?]+)\?=/gi, (_, value) => Buffer.from(value,'base64').toString());
      if (subject === subjectFor(feedback) && String(headers.to || '').toLowerCase().includes(recipient)) return item.id;
    }
    const result = await gmail.users.messages.send({userId, requestBody:{raw:Buffer.from(require('./emailTemplate').brandMime(mime(feedback))).toString('base64url')}}, {timeout:15000,retry:false});
    if (!result.data.id) throw Error('Gmail did not acknowledge the message.');
    return result.data.id;
  };
}

function createFeedbackStore({db, send = createSender(), now = () => new Date()}) {
  db.exec("CREATE TABLE IF NOT EXISTS site_feedback(id TEXT PRIMARY KEY,uid TEXT NOT NULL,data TEXT NOT NULL,content_hash TEXT NOT NULL,status TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL,next_at TEXT NOT NULL,lease_until TEXT,message_id TEXT,error TEXT)");
  let running = false;
  async function flush() {
    if (running) return;
    running = true;
    try {
      const time = now().toISOString();
      const jobs = db.prepare("SELECT * FROM site_feedback WHERE status<>'sent' AND next_at<=? AND (lease_until IS NULL OR lease_until<=?) ORDER BY created_at LIMIT 10").all(time,time);
      for (const job of jobs) {
        const claimed = db.prepare("UPDATE site_feedback SET status='sending',attempts=attempts+1,lease_until=? WHERE id=? AND status<>'sent' AND (lease_until IS NULL OR lease_until<=?)").run(new Date(+now()+300000).toISOString(),job.id,time);
        if (!claimed.changes) continue;
        try {
          const messageId = await send(JSON.parse(job.data));
          db.prepare("UPDATE site_feedback SET status='sent',message_id=?,lease_until=NULL,error=NULL WHERE id=?").run(messageId,job.id);
        } catch {
          const retry = new Date(+now()+Math.min(900000,30000*2**Math.min(job.attempts,5))).toISOString();
          db.prepare("UPDATE site_feedback SET status='pending',lease_until=NULL,next_at=?,error='Email delivery is pending.' WHERE id=?").run(retry,job.id);
        }
      }
    } finally { running = false; }
  }
  const status = (user,id) => {
    const row = db.prepare('SELECT id,status,created_at FROM site_feedback WHERE id=? AND uid=?').get(id,user.uid);
    if (!row) fail('Feedback not found.',404);
    return {id:row.id,status:row.status,createdAt:row.created_at};
  };
  const save = db.transaction((user, employee, body) => {
    const feedback = validate(body);
    const hash = crypto.createHash('sha256').update(JSON.stringify(feedback)).digest('hex');
    const old = db.prepare('SELECT uid,content_hash FROM site_feedback WHERE id=?').get(feedback.id);
    if (old) {
      if (old.uid !== user.uid || old.content_hash !== hash) fail('Feedback reference already used. Start a new submission.',409);
      return status(user,feedback.id);
    }
    const recent = db.prepare('SELECT COUNT(*) AS n FROM site_feedback WHERE uid=? AND created_at>?').get(user.uid,new Date(+now()-600000).toISOString()).n;
    if (recent >= 5) fail('Please wait before sending more feedback.',429);
    feedback.author = {name:employee.nickname || employee.name, email:user.email || '', station:employee.station || '', account:employee.account || ''};
    feedback.at = now().toISOString();
    db.prepare("INSERT INTO site_feedback(id,uid,data,content_hash,status,created_at,next_at) VALUES(?,?,?,?,'pending',?,?)").run(feedback.id,user.uid,JSON.stringify(feedback),hash,feedback.at,feedback.at);
    return status(user,feedback.id);
  });
  const timer = setInterval(() => void flush().catch(() => {}),30000); timer.unref();
  return {save,status,flush,close(){clearInterval(timer);}};
}

function registerSiteFeedback(app, {employees,profiles,authenticate,send}) {
  const store = createFeedbackStore({db:employees.db,send});
  app.use('/feedback-api',async(req,res,next)=>{
    res.set('Cache-Control','private, no-store');
    try {
      req.feedbackUser = await authenticate(req);
      req.feedbackEmployee = profiles.linked(req.feedbackUser);
      if (!req.feedbackEmployee) return res.status(403).json({error:'Link your employee profile before sending feedback.'});
      next();
    } catch { res.status(401).json({error:'Please sign in to send feedback.'}); }
  });
  app.post('/feedback-api',async(req,res)=>{
    try {
      store.save(req.feedbackUser,req.feedbackEmployee,req.body || {});
      await store.flush();
      const result = store.status(req.feedbackUser,req.body.id);
      res.status(result.status === 'sent' ? 200 : 202).json(result);
    } catch (error) { res.status(error.status || 500).json({error:error.status?error.message:'Unable to submit feedback. Please retry.'}); }
  });
  app.get('/feedback-api/:id',(req,res)=>{
    try { res.json(store.status(req.feedbackUser,req.params.id)); }
    catch (error) { res.status(error.status || 500).json({error:error.status?error.message:'Unable to load feedback status.'}); }
  });
  return store;
}
module.exports = {recipient,validate,mime,createSender,createFeedbackStore,registerSiteFeedback};
