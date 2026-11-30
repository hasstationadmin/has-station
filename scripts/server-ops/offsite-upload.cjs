// Installed as /home/ubuntu/has-station-backups/drive-backup-tools/offsite-upload.cjs.
// Uploads the newest encrypted database archive made by has-station-offsite-pack to
// Google Drive "HAS-STATION Server Backups" (same OAuth grant as the Excel/PBB backup),
// verifies it, keeps 30 daily + 12 monthly copies, then removes the local copy.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), { createRequire } = require('node:module');
const { google } = createRequire('/var/www/has-station/migration-runtime/package.json')('googleapis');
const tools = __dirname, owner = 'hasstation-server-backup-v1';
const outDir = '/home/ubuntu/has-station-backups/offsite';
const stateFile = path.join(tools, 'offsite-folders.json'), statusFile = path.join(tools, 'offsite-last-status.json');
const NAME = /^HAS-STATION-DB-(\d{8}T\d{6}Z)\.tar\.gz\.gpg$/;
const save = (file, data) => { fs.writeFileSync(file + '.new', JSON.stringify(data, null, 2), { mode: 0o600 }); fs.renameSync(file + '.new', file); };

async function pages(drive, q) {
  const rows = []; let pageToken;
  do {
    const r = await drive.files.list({ q, spaces: 'drive', pageSize: 1000, pageToken, fields: 'nextPageToken,files(id,name,size,md5Checksum,parents,appProperties)' }, { timeout: 60000 });
    rows.push(...r.data.files); pageToken = r.data.nextPageToken;
  } while (pageToken);
  return rows;
}

async function run() {
  const c = JSON.parse(fs.readFileSync(path.join(tools, 'drive-oauth.json')));
  const auth = new google.auth.OAuth2(c.clientId, c.clientSecret, c.redirectUri);
  auth.setCredentials({ refresh_token: c.refreshToken });
  const drive = google.drive({ version: 'v3', auth });
  await drive.about.get({ fields: 'user(emailAddress)' }, { timeout: 30000 });

  const folders = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile)) : {};
  async function folder(role, name, parent) {
    if (folders[role]) {
      const { data } = await drive.files.get({ fileId: folders[role], fields: 'id,mimeType,trashed,appProperties,parents' }, { timeout: 30000 });
      if (data.trashed || data.mimeType !== 'application/vnd.google-apps.folder' || data.appProperties?.backupOwner !== owner || (parent && !data.parents?.includes(parent))) throw Error('Backup folder validation failed: ' + role);
      return folders[role];
    }
    const q = "trashed=false and mimeType='application/vnd.google-apps.folder' and appProperties has { key='backupOwner' and value='" + owner + "' } and appProperties has { key='role' and value='" + role + "' }";
    const found = await pages(drive, q);
    if (found.length > 1) throw Error('Duplicate backup folders require review: ' + role);
    const f = found[0] || (await drive.files.create({ requestBody: { name, mimeType: 'application/vnd.google-apps.folder', ...(parent ? { parents: [parent] } : {}), appProperties: { backupOwner: owner, role } }, fields: 'id' }, { timeout: 30000 })).data;
    folders[role] = f.id; save(stateFile, folders); return f.id;
  }
  const root = await folder('root', 'HAS-STATION Server Backups');
  const daily = await folder('db-daily', 'Encrypted Databases - Daily 30 days', root);
  const monthly = await folder('db-monthly', 'Encrypted Databases - Monthly 12 months', root);

  const pending = fs.readdirSync(outDir).filter(n => NAME.test(n) && fs.existsSync(path.join(outDir, n + '.json'))).sort();
  if (!pending.length) throw Error('No encrypted archive to upload');
  const name = pending[pending.length - 1], archive = path.join(outDir, name);
  const meta = JSON.parse(fs.readFileSync(archive + '.json'));
  if (meta.archive !== archive || meta.createdAtUtc !== NAME.exec(name)[1]) throw Error('Archive metadata mismatch');
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(archive)) hash.update(chunk);
  if (hash.digest('hex') !== meta.sha256 || fs.statSync(archive).size !== meta.size) throw Error('Local archive checksum mismatch');

  const existing = await pages(drive, "'" + daily + "' in parents and trashed=false and name='" + name + "'");
  if (existing.length > 1) throw Error('Duplicate daily archive');
  const uploaded = existing[0] || (await drive.files.create({
    requestBody: { name, parents: [daily], appProperties: { backupOwner: owner, role: 'db-daily', createdAtUtc: meta.createdAtUtc, keyFingerprint: meta.keyFingerprint } },
    media: { mimeType: 'application/pgp-encrypted', body: fs.createReadStream(archive) },
    fields: 'id',
  }, { timeout: 600000 })).data;
  async function verify(file, parent) {
    const { data } = await drive.files.get({ fileId: file.id, fields: 'id,name,size,md5Checksum,parents,appProperties,webViewLink' }, { timeout: 30000 });
    if (+data.size !== meta.size || data.md5Checksum !== meta.md5 || !data.parents?.includes(parent) || data.appProperties?.backupOwner !== owner) throw Error('Drive verification failed');
    return data;
  }
  const confirmed = await verify(uploaded, daily);

  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
  const monthKey = parts.find(p => p.type === 'year').value + '-' + parts.find(p => p.type === 'month').value;
  const monthName = 'HAS-STATION-DB-Monthly-' + monthKey + '.tar.gz.gpg';
  const monthFiles = await pages(drive, "'" + monthly + "' in parents and trashed=false and name='" + monthName + "'");
  if (monthFiles.length > 1) throw Error('Duplicate monthly archives');
  if (!monthFiles.length) {
    const copy = await drive.files.copy({ fileId: confirmed.id, requestBody: { name: monthName, parents: [monthly], appProperties: { backupOwner: owner, role: 'db-monthly', month: monthKey, keyFingerprint: meta.keyFingerprint } }, fields: 'id' }, { timeout: 120000 });
    await verify(copy.data, monthly);
  }

  let trashed = 0;
  for (const parent of [daily, monthly]) {
    for (const f of await pages(drive, "'" + parent + "' in parents and trashed=false and appProperties has { key='backupOwner' and value='" + owner + "' }")) {
      let expired = false;
      if (parent === daily && f.appProperties?.role === 'db-daily' && NAME.test(f.name)) {
        const x = f.appProperties.createdAtUtc || '';
        if (/^\d{8}T\d{6}Z$/.test(x)) expired = Date.parse(`${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6, 8)}T${x.slice(9, 11)}:${x.slice(11, 13)}:${x.slice(13, 15)}Z`) < Date.now() - 30 * 86400000;
      }
      if (parent === monthly && f.appProperties?.role === 'db-monthly' && /^HAS-STATION-DB-Monthly-\d{4}-\d{2}\.tar\.gz\.gpg$/.test(f.name)) {
        const m = f.appProperties.month || '';
        if (/^\d{4}-\d{2}$/.test(m)) expired = (+monthKey.slice(0, 4) - +m.slice(0, 4)) * 12 + (+monthKey.slice(5) - +m.slice(5)) >= 12;
      }
      if (expired && f.parents?.includes(parent)) { await drive.files.update({ fileId: f.id, requestBody: { trashed: true }, fields: 'id' }, { timeout: 30000 }); trashed++; }
    }
  }

  // Drive has a verified copy; local plain backups remain in /var/backups.
  for (const n of pending) { fs.rmSync(path.join(outDir, n), { force: true }); fs.rmSync(path.join(outDir, n + '.json'), { force: true }); }
  const status = { success: true, completedAt: new Date().toISOString(), ...meta, driveFileId: confirmed.id, driveUrl: confirmed.webViewLink, folders, trashed };
  save(statusFile, status);
  console.log('OFFSITE_UPLOAD_VERIFIED ' + JSON.stringify(status));
}
run().catch(e => { save(statusFile, { success: false, at: new Date().toISOString(), error: e.message }); console.error('OFFSITE_BACKUP_FAILED', e.message); process.exitCode = 1; });
